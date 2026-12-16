import fs from "node:fs";
import path from "node:path";
import { proto } from "baileys";
import { normalizeBotChatId } from "../utils/database.js";
import { warningLog } from "../utils/logger.js";

const blockedContactsBySocket = new WeakMap();

export function shouldSyncContactHistory({ syncType }) {
  const { INITIAL_BOOTSTRAP, RECENT } = proto.HistorySync.HistorySyncType;
  return syncType === INITIAL_BOOTSTRAP || syncType === RECENT;
}

function contactId(value) {
  const id = normalizeBotChatId(value);
  return id && !id.endsWith("@g.us") ? id : null;
}

export function bindSocietyContacts(socket, sessionFolder, keys) {
  const filename = path.join(sessionFolder, "society-contacts.json");
  const blocked = new Map();
  try {
    const saved = JSON.parse(fs.readFileSync(filename, "utf8"));
    if (Array.isArray(saved)) {
      for (const group of saved.filter(Array.isArray)) {
        const ids = new Set(group.map(contactId).filter(Boolean));
        for (const id of ids) blocked.set(id, ids);
      }
    }
  } catch (error) {
    if (error.code !== "ENOENT") warningLog(`Erro ao ler filtro Society: ${error.message}`);
  }

  blockedContactsBySocket.set(socket, { blocked, keys });

  function update(contacts, isHistory = false) {
    let changed = false;
    for (const contact of contacts || []) {
      if (!Object.hasOwn(contact, "name") || (isHistory && !contact.name)) continue;
      const ids = new Set([contact.id, contact.lid, contact.phoneNumber].map(contactId).filter(Boolean));
      for (const id of ids) {
        for (const alias of blocked.get(id) || []) ids.add(alias);
      }
      const shouldBlock = /society/i.test(contact.name || "");
      for (const id of ids) {
        if (shouldBlock && blocked.get(id)?.size !== ids.size) {
          blocked.set(id, ids);
          changed = true;
        } else if (!shouldBlock && blocked.delete(id)) {
          changed = true;
        }
      }
    }
    if (!changed) return;

    try {
      const temporary = `${filename}.tmp`;
      const groups = [...new Set(blocked.values())].map((ids) => [...ids]);
      fs.writeFileSync(temporary, JSON.stringify(groups), "utf8");
      fs.renameSync(temporary, filename);
    } catch (error) {
      warningLog(`Erro ao salvar filtro Society: ${error.message}`);
    }
  }

  socket.ev.on("contacts.upsert", (contacts) => update(contacts));
  socket.ev.on("contacts.update", (contacts) => update(contacts));
  socket.ev.on("messaging-history.set", ({ contacts }) => update(contacts, true));
}

export async function syncSocietyContacts(socket, credentials) {
  if (!credentials.myAppStateKeyId) return;
  try {
    await socket.resyncAppState(["critical_unblock_low"], false);
  } catch (error) {
    warningLog(`Erro ao sincronizar a agenda para o filtro Society: ${error.message}`);
  }
}

export async function isSocietyContact(socket, ...candidates) {
  const { blocked, keys } = blockedContactsBySocket.get(socket) || {};
  if (!blocked?.size) return false;

  const ids = candidates.map(contactId).filter(Boolean);
  if (ids.some((id) => blocked.has(id))) return true;

  // O mesmo contato pode aparecer como telefone no privado e LID no grupo.
  const [id] = ids;
  if (!id || ids.some((alias) => alias.endsWith("@lid") !== id.endsWith("@lid"))) return false;
  const [user, domain] = id.split("@");
  const isLid = domain === "lid";
  const mappingKey = isLid ? `${user}_reverse` : user;
  try {
    const mapping = await keys.get("lid-mapping", [mappingKey]);
    const alias = contactId(`${mapping[mappingKey]}@${isLid ? "s.whatsapp.net" : "lid"}`);
    return blocked.has(alias);
  } catch {
    return false;
  }
}

export function isSocietySender(socket, { key } = {}) {
  if (key?.fromMe) return false;
  if (key?.remoteJid?.endsWith("@g.us")) {
    return isSocietyContact(socket, key.participant, key.participantAlt);
  }
  return isSocietyContact(socket, key?.remoteJid, key?.remoteJidAlt);
}
