/**
 * Serviço de Auto-Anúncio Periódico Exclusivo para Grupos Oficiais do Venoy Bot.
 * Dispara comunicados e anúncios VIP a cada X minutos APENAS em grupos oficiais
 * que contenham "VENOY" ou "PATH" no nome, e NUNCA nos grupos de clientes.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { DATABASE_DIR, PREFIX } from "../config.js";
import {
  getOfficialGroupId,
  getVipGroups,
  isOfficialGroup,
} from "./access-control.js";
import { getSafeGroupMetadata } from "./group-cache.js";
import { getOnlyChatId } from "../utils/database.js";
import { errorLog, infoLog, successLog } from "../utils/logger.js";
import { sendInteractiveVenoyStore } from "../utils/interactive-menu.js";
import { buildFlashPromoMessage, isFlashPromoActive } from "./flash-promo.js";

const CONFIG_FILE = path.resolve(DATABASE_DIR, "auto-announcer.json");
const EXTRA_GROUPS_FILE = path.resolve(DATABASE_DIR, "official-groups.json");

// Grupos oficiais do Venoy: nome contendo VENOY ou PATH
const OFFICIAL_NAME_PATTERN = /(venoy|path)/i;

let timer = null;
let activeSocket = null;

/**
 * Um grupo é oficial (recebe auto-anúncio) quando o nome contém VENOY ou PATH.
 */
export function isOfficialAnnounceName(subject = "") {
  return OFFICIAL_NAME_PATTERN.test(`${subject}`);
}

/**
 * Grupos oficiais cadastrados manualmente em database/official-groups.json.
 * Formato aceito: ["120363...@g.us"] ou [{ id, name }]
 */
function readExtraOfficialGroups() {
  try {
    if (!fs.existsSync(EXTRA_GROUPS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(EXTRA_GROUPS_FILE, "utf8"));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => (typeof item === "string" ? item : item?.id))
      .filter((id) => typeof id === "string" && id.endsWith("@g.us"));
  } catch {
    return [];
  }
}

function readConfig() {
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      const initial = {
        enabled: true,
        intervalMinutes: 15,
        lastIndex: 0,
        lastTimestamp: 0,
      };
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(initial, null, 2), "utf8");
      return initial;
    }
    return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
  } catch {
    return {
      enabled: true,
      intervalMinutes: 15,
      lastIndex: 0,
      lastTimestamp: 0,
    };
  }
}

function writeConfig(cfg) {
  try {
    if (!fs.existsSync(DATABASE_DIR)) {
      fs.mkdirSync(DATABASE_DIR, { recursive: true });
    }
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), "utf8");
  } catch (err) {
    errorLog(`Erro ao salvar ${CONFIG_FILE}: ${err.message}`);
  }
}

export function getAutoAnnouncerConfig() {
  return readConfig();
}

export function setAutoAnnouncerEnabled(enabled) {
  const cfg = readConfig();
  cfg.enabled = !!enabled;
  writeConfig(cfg);
  infoLog(`Auto-anúncio: ${cfg.enabled ? "ATIVADO" : "DESATIVADO"}`);
  return cfg;
}

export function setAutoAnnouncerInterval(minutes) {
  const cleanMin = Math.max(1, parseInt(minutes, 10) || 15);
  const cfg = readConfig();
  cfg.intervalMinutes = cleanMin;
  writeConfig(cfg);
  infoLog(`Intervalo do auto-anúncio alterado para ${cleanMin} minutos.`);
  return cfg;
}

/**
 * Anúncios Oficiais com o texto exato solicitado pelo criador:
 * Assine por R$ 7,99, contribua com o bot e tenha vitalício no privado
 * para criar figurinhas ilimitadas nos grupos oficiais com o nome VENOY.
 */
export const ANNOUNCEMENT_MESSAGES = [
  // 1. VenoyStore - clean e direto
  `🛒 *VENOYSTORE — ENTREGA AUTOMÁTICA*

Assinaturas e serviços digitais com ativação imediata e suporte no WhatsApp:
• Netflix, Spotify, YouTube Premium, CapCut Pro, Canva Pro e Disney+
• ⭐ +1000 usuários satisfeitos

🌐 https://venoystore.sharpify.online/
💡 Use *${PREFIX}venoystore* · VIP Privado *VITALÍCIO* (R$ 7,99): *${PREFIX}vip 1*`,

  // 2. VIP Vitalício + VenoyStore
  `💎 *VIP PRIVADO VITALÍCIO — R$ 7,99*

Pague uma única vez (R$ 7,99) e use no privado para sempre:
• Figurinhas ilimitadas (\`${PREFIX}s\`) e com som (\`${PREFIX}som\`)
• Comandos de Natal (\`${PREFIX}natal\`, \`${PREFIX}natal-perfil\`) e \`${PREFIX}to-video\`

💬 Envie *${PREFIX}vip 1* para ativar via PIX
🛒 Loja digital: https://venoystore.sharpify.online/`,

  // 3. Prova social + CTA loja
  `🚀 *VENOYSTORE — RÁPIDA E CONFIÁVEL*

⭐ +1000 clientes atendidos com entrega automática imediata.
🌐 https://venoystore.sharpify.online/ · \`${PREFIX}venoystore\``,
];

/**
 * Identifica rigorosamente os grupos oficiais que contenham "VENOY" ou "PATH" no nome,
 * garantindo que JAMAIS seja enviado nos grupos dos clientes.
 */
export async function getOfficialVenoyGroups(socket = activeSocket) {
  const eligibleGroups = [];
  const seenGroupIds = new Set();

  // Lista de grupos de clientes registrados para NUNCA enviar anúncio
  const clientVipGroups = getVipGroups();
  const clientGroupIds = new Set();
  for (const g of clientVipGroups) {
    const gid = typeof g === "object" ? g.groupId || g.id : g;
    // Se não for grupo oficial fixo, trata como grupo de cliente
    if (gid && !isOfficialGroup(gid)) {
      clientGroupIds.add(gid);
    }
  }

  // 1. Busca dinâmica de todos os grupos participantes onde o bot está presente
  if (socket && typeof socket.groupFetchAllParticipating === "function") {
    try {
      const allGroups = await socket.groupFetchAllParticipating();
      for (const [gid, meta] of Object.entries(allGroups || {})) {
        if (clientGroupIds.has(gid)) continue;
        if (isOfficialAnnounceName(meta?.subject || "")) {
          eligibleGroups.push({ id: gid, subject: meta.subject });
          seenGroupIds.add(gid);
        }
      }
    } catch {}
  }

  // 2. Grupos candidatos oficiais fixos conhecidos (VENOY, PATH e cadastrados manualmente)
  const officialCandidates = [
    ...new Set([
      getOfficialGroupId(),
      ...readExtraOfficialGroups(),
      "120363413093844448@g.us",
      "120363417158525686@g.us",
    ].filter(Boolean)),
  ];

  for (const gid of officialCandidates) {
    if (clientGroupIds.has(gid) || seenGroupIds.has(gid)) {
      continue;
    }

    try {
      if (socket) {
        const meta = await getSafeGroupMetadata(socket, gid);
        const subject = meta?.subject || "";

        if (isOfficialAnnounceName(subject)) {
          eligibleGroups.push({ id: gid, subject: meta.subject });
          seenGroupIds.add(gid);
          continue;
        }
      }
    } catch {}

    if (isOfficialGroup(gid) && !clientGroupIds.has(gid)) {
      eligibleGroups.push({ id: gid, subject: "Grupo Oficial Venoy" });
      seenGroupIds.add(gid);
    }
  }

  return eligibleGroups;
}

/**
 * Executa o anúncio nos grupos oficiais elegíveis com o nome VENOY.
 */
export async function triggerAnnouncementNow(socket = activeSocket) {
  if (!socket || typeof socket.sendMessage !== "function") {
    throw new Error("Socket do WhatsApp não está conectado.");
  }

  const onlyChat = getOnlyChatId();
  if (onlyChat) {
    infoLog("Auto-anúncio suspenso: bot em modo restrito/exclusivo (ONLY_CHAT_ID ativo).");
    return { success: false, sentCount: 0 };
  }

  const eligibleGroups = await getOfficialVenoyGroups(socket);

  if (!eligibleGroups.length) {
    infoLog("Nenhum grupo oficial (VENOY/PATH) encontrado para auto-anúncio.");
    return { success: false, sentCount: 0 };
  }

  const cfg = readConfig();
  const index = (cfg.lastIndex || 0) % ANNOUNCEMENT_MESSAGES.length;
  const messageText =
    isFlashPromoActive() && index === 0
      ? buildFlashPromoMessage(PREFIX)
      : ANNOUNCEMENT_MESSAGES[index];

  let sentCount = 0;
  for (const group of eligibleGroups) {
    try {
      infoLog(`Disparando auto-anuncio no grupo oficial [${group.subject} (${group.id})]...`);
      await socket.sendPresenceUpdate("composing", group.id);
      await socket.sendMessage(group.id, { text: messageText });
      await sendInteractiveVenoyStore(
        socket,
        group.id,
        "🛒 *VenoyStore* — Assinaturas, streaming e serviços digitais.\n⚡ Entrega automática | ✅ +1000 usuários satisfeitos\n👉 https://venoystore.sharpify.online/"
      ).catch(async () => {
        await socket.sendMessage(group.id, {
          text: "🛒 VenoyStore: https://venoystore.sharpify.online/\n⚡ Entrega automática | ✅ +1000 usuários satisfeitos",
        }).catch(() => {});
      });
      sentCount++;
    } catch (err) {
      errorLog(`Erro ao enviar auto-anuncio para ${group.id}: ${err.message}`);
    }
  }

    cfg.lastIndex = (index + 1) % ANNOUNCEMENT_MESSAGES.length;
  cfg.lastTimestamp = Date.now();
  writeConfig(cfg);

  successLog(`Auto-anúncio enviado com sucesso em ${sentCount} grupo(s) oficial(is) com nome VENOY!`);
  return { success: true, sentCount, totalEligible: eligibleGroups.length };
}

/**
 * Inicia o loop do auto-anúncio periódico nos grupos oficiais do Venoy.
 */
export function startAutoAnnouncer(socket) {
  activeSocket = socket;

  if (timer) {
    clearInterval(timer);
  }

  infoLog("Iniciando serviço de auto-anúncio periódico nos grupos oficiais VENOY/PATH...");

  timer = setInterval(async () => {
    try {
      const cfg = readConfig();
      if (!cfg.enabled) {
        return;
      }

      const intervalMs = (cfg.intervalMinutes || 15) * 60 * 1000;
      const now = Date.now();
      const elapsed = now - (cfg.lastTimestamp || 0);

      if (elapsed >= intervalMs) {
        await triggerAnnouncementNow(activeSocket);
      }
    } catch (err) {
      errorLog(`Erro no ciclo do auto-anúncio: ${err.message}`);
    }
  }, 30_000);
}

export function stopAutoAnnouncer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
