/**
 * Serviço de Ponte Administrativa Remota (Group Admin Bridge).
 * Permite que administradores de grupos VIP gerenciem seus grupos diretamente pelo privado do bot.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { DATABASE_DIR, OWNER_LID } from "../config.js";
import { getOfficialGroupId, getVipGroups, KNOWN_OFFICIAL_GROUPS } from "./access-control.js";
import { getSafeGroupMetadata, invalidateGroupCache } from "./group-cache.js";
import { isBotOwner as checkIsBotOwner } from "../middlewares/index.js";
import { onlyNumbers } from "../utils/index.js";
import { errorLog, infoLog } from "../utils/logger.js";

const SELECTED_GROUPS_FILE = path.resolve(
  DATABASE_DIR,
  "admin-selected-groups.json"
);

// Cache temporário em memória para metadados de grupos (TTL 3 minutos)
const groupMetadataCache = new Map();
const CACHE_TTL_MS = 180_000;

function readJsonSafe(filePath, defaultValue) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2), "utf8");
      return defaultValue;
    }
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return defaultValue;
  }
}

function writeJsonSafe(filePath, data) {
  try {
    if (!fs.existsSync(DATABASE_DIR)) {
      fs.mkdirSync(DATABASE_DIR, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    errorLog(`Erro ao salvar ${filePath}: ${err.message}`);
  }
}

/**
 * Obtém os metadados do grupo com cache temporário.
 */
export async function getCachedGroupMetadata(socket, groupId) {
  return await getSafeGroupMetadata(socket, groupId);
}

export function invalidateGroupMetadataCache(groupId) {
  invalidateGroupCache(groupId);
}

/**
 * Identifica todos os grupos VIP nos quais o usuário atual é Administrador ou Dono.
 *
 * @param {Object} props
 * @param {string} props.userLid
 * @param {string} props.remoteJid
 * @param {Object} props.socket
 * @returns {Promise<Array<{groupId: string, subject: string, role: string, isSuperAdmin: boolean}>>}
 */
export async function getAdminGroupsForUser({ userLid, remoteJid, socket }) {
  const isOwner =
    checkIsBotOwner({ userLid, remoteJid, userAlt: userLid, userPhone: remoteJid }) ||
    userLid === OWNER_LID ||
    remoteJid === OWNER_LID;

  const userClean = onlyNumbers(userLid) || onlyNumbers(remoteJid);
  const rawUserLid = String(userLid || "").trim().replace(/:[0-9]+@/g, "@");
  const rawRemoteJid = String(remoteJid || "").trim().replace(/:[0-9]+@/g, "@");

  const vipGroups = getVipGroups();
  const allTargetGroups = new Map();

  for (const item of vipGroups) {
    const groupId = typeof item === "string" ? item : item?.groupId || item?.id;
    if (groupId) {
      const name = typeof item === "object" ? item?.name || "Grupo VIP" : "Grupo VIP";
      allTargetGroups.set(groupId, name);
    }
  }

  // Se for o dono do bot, inclui também todos os grupos oficiais
  if (isOwner) {
    const officialId = getOfficialGroupId();
    if (officialId) allTargetGroups.set(officialId, "Grupo Oficial Venoy");
    for (const gid of KNOWN_OFFICIAL_GROUPS || []) {
      if (gid) allTargetGroups.set(gid, "Grupo Oficial Venoy");
    }
  }

  const result = [];

  for (const [groupId, fallbackName] of allTargetGroups.entries()) {
    if (!groupId) continue;

    // Se o usuário for o dono do bot, ele tem controle administrativo imediato de todos os grupos
    if (isOwner) {
      let subject = fallbackName || "Grupo VIP / Oficial";
      // Tenta obter metadados apenas se já estiverem em cache local sem travar
      try {
        const cached = groupMetadataCache.get(groupId);
        if (cached?.subject) subject = cached.subject;
      } catch {}

      result.push({
        groupId,
        subject,
        role: "owner",
        isSuperAdmin: true,
      });
      continue;
    }

    let meta = null;
    try {
      meta = await getCachedGroupMetadata(socket, groupId);
    } catch {}

    const participants = meta?.participants || [];
    const groupOwner = meta?.owner;
    const subject = meta?.subject || fallbackName || "Grupo VIP";

    // Procura o usuário entre os participantes
    const participant = participants.find((p) => {
      const pId = p.id || "";
      const pClean = onlyNumbers(pId);
      if (userClean && pClean === userClean) return true;
      if (rawUserLid && (pId === rawUserLid || pId.includes(rawUserLid))) return true;
      if (rawRemoteJid && (pId === rawRemoteJid || pId.includes(rawRemoteJid))) return true;
      return false;
    });

    if (participant) {
      const isGroupOwner =
        (groupOwner && (groupOwner === rawUserLid || groupOwner === rawRemoteJid)) ||
        participant.admin === "superadmin";
      const isGroupAdmin = isGroupOwner || participant.admin === "admin";

      if (isGroupAdmin) {
        result.push({
          groupId,
          subject,
          role: isGroupOwner ? "superadmin" : "admin",
          isSuperAdmin: isGroupOwner,
        });
      }
    }
  }

  return result;
}

/**
 * Retorna o grupo VIP selecionado atualmente para o administrador.
 */
export async function getActiveTargetGroupForUser({ userLid, remoteJid, socket }) {
  const userKey = onlyNumbers(userLid) || onlyNumbers(remoteJid) || userLid || remoteJid;
  if (!userKey) return null;

  const adminGroups = await getAdminGroupsForUser({ userLid, remoteJid, socket });
  if (!adminGroups.length) return null;

  const selectedMap = readJsonSafe(SELECTED_GROUPS_FILE, {});
  const preferredGroupId = selectedMap[userKey];

  if (preferredGroupId) {
    const found = adminGroups.find((g) => g.groupId === preferredGroupId);
    if (found) return found;
  }

  // Padrão: retorna o primeiro grupo que ele administra
  return adminGroups[0];
}

/**
 * Define o grupo ativo para o administrador no privado.
 */
export function setSelectedGroupForUser(userKey, groupId) {
  const cleanKey = onlyNumbers(userKey) || userKey;
  if (!cleanKey || !groupId) return false;

  const selectedMap = readJsonSafe(SELECTED_GROUPS_FILE, {});
  selectedMap[cleanKey] = groupId;
  writeJsonSafe(SELECTED_GROUPS_FILE, selectedMap);
  return true;
}
