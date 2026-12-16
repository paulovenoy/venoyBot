import fs from "node:fs";
import path from "node:path";
import { proto } from "baileys";
import { normalizeBotChatId } from "../utils/database.js";
import { warningLog } from "../utils/logger.js";

const contactsBySocket = new WeakMap();

export function getSavedContactDirectory(socket) {
  return contactsBySocket.get(socket)?.directory || new Map();
}

function readContactCache(filename) {
  try {
    const saved = JSON.parse(fs.readFileSync(filename, "utf8"));
    return Array.isArray(saved) ? saved : [];
  } catch (error) {
    if (error.code !== "ENOENT") warningLog(`Erro ao ler agenda local: ${error.message}`);
    return [];
  }
}

function writeContactCache(filename, entries) {
  try {
    const temporary = `${filename}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(entries), "utf8");
    fs.renameSync(temporary, filename);
  } catch (error) {
    warningLog(`Erro ao salvar agenda local: ${error.message}`);
  }
}

export function shouldSyncContactHistory({ syncType }) {
  const { INITIAL_BOOTSTRAP, RECENT, PUSH_NAME } = proto.HistorySync.HistorySyncType;
  return [INITIAL_BOOTSTRAP, RECENT, PUSH_NAME].includes(syncType);
}

function contactId(value) {
  const id = normalizeBotChatId(value);
  return id && !id.endsWith("@g.us") ? id : null;
}

export function bindSocietyContacts(socket, sessionFolder, keys) {
  const filename = path.join(sessionFolder, "society-contacts.json");
  const directoryFile = path.join(sessionFolder, "contact-directory.json");
  const directory = new Map(readContactCache(directoryFile).filter((entry) =>
    Array.isArray(entry) && contactId(entry[0]) && entry[1] && typeof entry[1] === "object"
  ));
  const blocked = new Map();
  for (const group of readContactCache(filename).filter(Array.isArray)) {
    const ids = new Set(group.map(contactId).filter(Boolean));
    for (const id of ids) blocked.set(id, ids);
  }

  contactsBySocket.set(socket, { blocked, directory, keys });

  function update(contacts, isHistory = false) {
    let changed = false;
    let directoryChanged = false;
    for (const contact of contacts || []) {
      const ids = new Set([contact.id, contact.lid, contact.phoneNumber].map(contactId).filter(Boolean));
      for (const id of ids) {
        const alias = contactId(directory.get(id)?.alternateId);
        if (alias) ids.add(alias);
      }
      const hasSavedName = Object.hasOwn(contact, "name") && (!isHistory || !!contact.name);
      const savedName = typeof contact.name === "string" ? contact.name.trim() : "";
      const observedName = contact.notify || contact.verifiedName || contact.username;
      for (const id of ids) {
        const previous = directory.get(id);
        const alternateDomain = id.endsWith("@lid") ? "@s.whatsapp.net" : "@lid";
        const alternateId = [...ids].find((alias) => alias.endsWith(alternateDomain)) || previous?.alternateId;
        const name = hasSavedName ? savedName : previous?.name;
        const profileName = typeof observedName === "string" && observedName.trim()
          ? observedName.trim()
          : previous?.profileName;
        if ((name || profileName || alternateId) &&
            (name !== previous?.name || profileName !== previous?.profileName || alternateId !== previous?.alternateId)) {
          directory.set(id, { name, profileName, alternateId });
          directoryChanged = true;
        } else if (!name && !profileName && !alternateId && directory.delete(id)) {
          directoryChanged = true;
        }
      }

      if (!hasSavedName) continue;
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
    if (directoryChanged) writeContactCache(directoryFile, [...directory]);
    if (changed) {
      const groups = [...new Set(blocked.values())].map((ids) => [...ids]);
      writeContactCache(filename, groups);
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
  const { blocked, keys } = contactsBySocket.get(socket) || {};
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
