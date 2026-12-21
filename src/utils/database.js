/**
 * Funções úteis para trabalhar
 * com dados.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ASSETS_DIR, ONLY_CHAT_ID, ONLY_GROUP_ID, PREFIX, SPIDER_API_TOKEN } from "../config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const databasePath = path.resolve(__dirname, "..", "..", "database");

const ANTI_LINK_GROUPS_FILE = "anti-link-groups";
const AUTO_RESPONDER_FILE = "auto-responder";
const AUTO_RESPONDER_GROUPS_FILE = "auto-responder-groups";
const AUTO_STICKER_GROUPS_FILE = "auto-sticker-groups";
const CONFIG_FILE = "config";
const EXIT_GROUPS_FILE = "exit-groups";
const GROUP_RESTRICTIONS_FILE = "group-restrictions";
const CHAT_ACTIVATION_FILE = "chat-activation";
const INACTIVE_GROUPS_FILE = "inactive-groups";
const MUTE_FILE = "muted";
const ONLY_ADMINS_FILE = "only-admins";
const PREFIX_GROUPS_FILE = "prefix-groups";
const RESTRICTED_MESSAGES_FILE = "restricted-messages";
const WELCOME_GROUPS_FILE = "welcome-groups";
const INACTIVE_WELCOME_GROUPS_FILE = "inactive-welcome-groups";
const BLOCK_STICKERS_GROUPS_FILE = "block-stickers-groups";

const dbMemoryCache = new Map();
const DB_CACHE_TTL_MS = 5000; // 5 segundos de cache em memória para resposta instantânea

function createIfNotExists(fullPath, formatIfNotExists = []) {
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(databasePath, { recursive: true });
    fs.writeFileSync(fullPath, JSON.stringify(formatIfNotExists));
  }
}

function readJSON(jsonFile, formatIfNotExists = []) {
  const fullPath = path.resolve(databasePath, `${jsonFile}.json`);
  const now = Date.now();
  const cached = dbMemoryCache.get(fullPath);

  if (cached && (now - cached.timestamp < DB_CACHE_TTL_MS)) {
    return structuredClone ? structuredClone(cached.data) : JSON.parse(JSON.stringify(cached.data));
  }

  createIfNotExists(fullPath, formatIfNotExists);

  try {
    const raw = fs.readFileSync(fullPath, "utf8");
    const data = JSON.parse(raw);
    dbMemoryCache.set(fullPath, { data, timestamp: now });
    return structuredClone ? structuredClone(data) : JSON.parse(JSON.stringify(data));
  } catch {
    return formatIfNotExists;
  }
}

function writeJSON(jsonFile, data, formatIfNotExists = []) {
  const fullPath = path.resolve(databasePath, `${jsonFile}.json`);

  createIfNotExists(fullPath, formatIfNotExists);

  fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), "utf8");
  dbMemoryCache.set(fullPath, { data, timestamp: Date.now() });
}

export function activateExitGroup(groupId) {
  const filename = EXIT_GROUPS_FILE;

  const exitGroups = readJSON(filename);

  if (!exitGroups.includes(groupId)) {
    exitGroups.push(groupId);
  }

  writeJSON(filename, exitGroups);
}

export function deactivateExitGroup(groupId) {
  const filename = EXIT_GROUPS_FILE;

  const exitGroups = readJSON(filename);

  const index = exitGroups.indexOf(groupId);

  if (index === -1) {
    return;
  }

  exitGroups.splice(index, 1);

  writeJSON(filename, exitGroups);
}

export function isActiveExitGroup(groupId) {
  const filename = EXIT_GROUPS_FILE;

  const exitGroups = readJSON(filename);

  return exitGroups.includes(groupId);
}

export function activateWelcomeGroup(groupId) {
  const filename = INACTIVE_WELCOME_GROUPS_FILE;
  const inactiveWelcomeGroups = readJSON(filename);
  const index = inactiveWelcomeGroups.indexOf(groupId);
  if (index !== -1) {
    inactiveWelcomeGroups.splice(index, 1);
    writeJSON(filename, inactiveWelcomeGroups);
  }
}

export function deactivateWelcomeGroup(groupId) {
  const filename = INACTIVE_WELCOME_GROUPS_FILE;
  const inactiveWelcomeGroups = readJSON(filename);
  if (!inactiveWelcomeGroups.includes(groupId)) {
    inactiveWelcomeGroups.push(groupId);
    writeJSON(filename, inactiveWelcomeGroups);
  }
}

export function isActiveWelcomeGroup(groupId) {
  const filename = INACTIVE_WELCOME_GROUPS_FILE;
  const inactiveWelcomeGroups = readJSON(filename);
  // Boas-vindas ativadas por padrão para todos os grupos (exceto se desativado manualmente)
  return !inactiveWelcomeGroups.includes(groupId);
}

export function activateGroup(groupId) {
  setBotChatActive(groupId, true);
}

export function deactivateGroup(groupId) {
  setBotChatActive(groupId, false);
}

export function isActiveGroup(groupId) {
  return !!groupId?.endsWith("@g.us") && isBotChatActive(groupId);
}

export function normalizeBotChatId(value) {
  if (typeof value !== "string") return null;
  const id = value.trim().replace(/:[0-9]+@/, "@");
  return /^[0-9]+(?:-[0-9]+)?@g\.us$|^[0-9]+@(?:s\.whatsapp\.net|lid)$/.test(id)
    ? id
    : null;
}

export function getBotChatOverrides() {
  return readJSON(CHAT_ACTIVATION_FILE, {});
}

export function getBotContactIds(chatId, alternateId) {
  const id = normalizeBotChatId(chatId);
  if (!id || id.endsWith("@g.us")) return [];

  const [user, domain] = id.split("@");
  const isLid = domain === "lid";
  const alternateDomain = isLid ? "@s.whatsapp.net" : "@lid";
  const ids = new Set([id]);
  const alias = normalizeBotChatId(alternateId);
  if (alias?.endsWith(alternateDomain)) ids.add(alias);

  // Reutiliza o mapeamento local da sessão, inclusive após reiniciar.
  const mappingKey = isLid ? `${user}_reverse` : user;
  const mappingPath = path.join(ASSETS_DIR, "auth", "baileys", `lid-mapping-${mappingKey}.json`);
  if (fs.existsSync(mappingPath)) {
    try {
      const mappedUser = JSON.parse(fs.readFileSync(mappingPath, "utf8"));
      const mappedId = normalizeBotChatId(`${mappedUser}${alternateDomain}`);
      if (mappedId) ids.add(mappedId);
    } catch {}
  }
  return [...ids];
}

export function getGroupPassExpiry() {
  return readJSON("group-pass", {}).expiresAt || 0;
}

export function setGroupPassExpiry(expiresAt) {
  writeJSON("group-pass", { expiresAt }, {});
}

export function hasTemporaryGroupAccess(chatId) {
  return Boolean(chatId?.endsWith("@g.us")) && Date.now() < getGroupPassExpiry();
}

export function isBotChatActive(chatId, alternateId) {
  const id = normalizeBotChatId(chatId);
  if (!id) return false;

  const overrides = getBotChatOverrides();
  if (id.endsWith("@g.us")) return overrides[id] ?? hasTemporaryGroupAccess(id);

  return getBotContactIds(id, alternateId).every((contactId) => overrides[contactId] !== false);
}

export function setBotChatActive(chatId, active, alternateId) {
  const id = normalizeBotChatId(chatId);
  if (!id || typeof active !== "boolean") return;

  const overrides = getBotChatOverrides();
  if (id.endsWith("@g.us")) {
    overrides[id] = active;
  } else {
    for (const contactId of getBotContactIds(id, alternateId)) {
      if (active) delete overrides[contactId];
      else overrides[contactId] = false;
    }
  }
  writeJSON(CHAT_ACTIVATION_FILE, overrides, {});
}

export function getAutoResponderResponse(match) {
  const filename = AUTO_RESPONDER_FILE;

  const responses = readJSON(filename);

  const matchUpperCase = match.toLocaleUpperCase();

  const data = responses.find(
    (response) => response.match.toLocaleUpperCase() === matchUpperCase
  );

  if (!data) {
    return null;
  }

  return data.answer;
}

export function activateAutoResponderGroup(groupId) {
  const filename = AUTO_RESPONDER_GROUPS_FILE;

  const autoResponderGroups = readJSON(filename);

  if (!autoResponderGroups.includes(groupId)) {
    autoResponderGroups.push(groupId);
  }

  writeJSON(filename, autoResponderGroups);
}

export function deactivateAutoResponderGroup(groupId) {
  const filename = AUTO_RESPONDER_GROUPS_FILE;

  const autoResponderGroups = readJSON(filename);

  const index = autoResponderGroups.indexOf(groupId);

  if (index === -1) {
    return;
  }

  autoResponderGroups.splice(index, 1);

  writeJSON(filename, autoResponderGroups);
}

export function isActiveAutoResponderGroup(groupId) {
  const filename = AUTO_RESPONDER_GROUPS_FILE;

  const autoResponderGroups = readJSON(filename);

  return autoResponderGroups.includes(groupId);
}

export function activateAntiLinkGroup(groupId) {
  const filename = ANTI_LINK_GROUPS_FILE;

  const antiLinkGroups = readJSON(filename);

  if (!antiLinkGroups.includes(groupId)) {
    antiLinkGroups.push(groupId);
  }

  writeJSON(filename, antiLinkGroups);
}

export function deactivateAntiLinkGroup(groupId) {
  const filename = ANTI_LINK_GROUPS_FILE;

  const antiLinkGroups = readJSON(filename);

  const index = antiLinkGroups.indexOf(groupId);

  if (index === -1) {
    return;
  }

  antiLinkGroups.splice(index, 1);

  writeJSON(filename, antiLinkGroups);
}

export function isActiveAntiLinkGroup(groupId) {
  const filename = ANTI_LINK_GROUPS_FILE;

  const antiLinkGroups = readJSON(filename);

  return antiLinkGroups.includes(groupId);
}

export function activateAutoStickerGroup(groupId) {
  const filename = AUTO_STICKER_GROUPS_FILE;

  const autoStickerGroups = readJSON(filename);

  if (!autoStickerGroups.includes(groupId)) {
    autoStickerGroups.push(groupId);
  }

  writeJSON(filename, autoStickerGroups);
}

export function deactivateAutoStickerGroup(groupId) {
  const filename = AUTO_STICKER_GROUPS_FILE;

  const autoStickerGroups = readJSON(filename);

  const index = autoStickerGroups.indexOf(groupId);

  if (index === -1) {
    return;
  }

  autoStickerGroups.splice(index, 1);

  writeJSON(filename, autoStickerGroups);
}

export function isActiveAutoStickerGroup(groupId) {
  const filename = AUTO_STICKER_GROUPS_FILE;

  const autoStickerGroups = readJSON(filename);

  return autoStickerGroups.includes(groupId);
}

export function activateBlockStickersGroup(groupId) {
  const filename = BLOCK_STICKERS_GROUPS_FILE;
  const groups = readJSON(filename, []);
  if (!groups.includes(groupId)) {
    groups.push(groupId);
  }
  writeJSON(filename, groups);
}

export function deactivateBlockStickersGroup(groupId) {
  const filename = BLOCK_STICKERS_GROUPS_FILE;
  const groups = readJSON(filename, []);
  const index = groups.indexOf(groupId);
  if (index === -1) return;
  groups.splice(index, 1);
  writeJSON(filename, groups);
}

export function isBlockStickersGroup(groupId) {
  if (!groupId) return false;
  const filename = BLOCK_STICKERS_GROUPS_FILE;
  const groups = readJSON(filename, []);
  return groups.includes(groupId);
}

export function muteMember(groupId, memberId) {
  const filename = MUTE_FILE;

  const mutedMembers = readJSON(filename, JSON.stringify({}));

  if (!mutedMembers[groupId]) {
    mutedMembers[groupId] = [];
  }

  if (!mutedMembers[groupId]?.includes(memberId)) {
    mutedMembers[groupId].push(memberId);
  }

  writeJSON(filename, mutedMembers);
}

export function unmuteMember(groupId, memberId) {
  const filename = MUTE_FILE;

  const mutedMembers = readJSON(filename, JSON.stringify({}));

  if (!mutedMembers[groupId]) {
    return;
  }

  const index = mutedMembers[groupId].indexOf(memberId);

  if (index !== -1) {
    mutedMembers[groupId].splice(index, 1);
  }

  writeJSON(filename, mutedMembers);
}

export function checkIfMemberIsMuted(groupId, memberId) {
  const filename = MUTE_FILE;

  const mutedMembers = readJSON(filename, JSON.stringify({}));

  if (!mutedMembers[groupId]) {
    return false;
  }

  return mutedMembers[groupId]?.includes(memberId);
}

export function activateOnlyAdmins(groupId) {
  const filename = ONLY_ADMINS_FILE;

  const onlyAdminsGroups = readJSON(filename, []);

  if (!onlyAdminsGroups.includes(groupId)) {
    onlyAdminsGroups.push(groupId);
  }

  writeJSON(filename, onlyAdminsGroups);
}

export function deactivateOnlyAdmins(groupId) {
  const filename = ONLY_ADMINS_FILE;

  const onlyAdminsGroups = readJSON(filename, []);

  const index = onlyAdminsGroups.indexOf(groupId);
  if (index === -1) {
    return;
  }

  onlyAdminsGroups.splice(index, 1);

  writeJSON(filename, onlyAdminsGroups);
}

export function isActiveOnlyAdmins(groupId) {
  const filename = ONLY_ADMINS_FILE;

  const onlyAdminsGroups = readJSON(filename, []);

  return onlyAdminsGroups.includes(groupId);
}

export function readGroupRestrictions() {
  return readJSON(GROUP_RESTRICTIONS_FILE, {});
}

export function saveGroupRestrictions(restrictions) {
  writeJSON(GROUP_RESTRICTIONS_FILE, restrictions, {});
}

export function isActiveGroupRestriction(groupId, restriction) {
  const restrictions = readGroupRestrictions();

  if (!restrictions[groupId]) {
    return false;
  }

  return restrictions[groupId][restriction] === true;
}

export function updateIsActiveGroupRestriction(groupId, restriction, isActive) {
  const restrictions = readGroupRestrictions();

  if (!restrictions[groupId]) {
    restrictions[groupId] = {};
  }

  restrictions[groupId][restriction] = isActive;

  saveGroupRestrictions(restrictions);
}

export function readRestrictedMessageTypes() {
  return readJSON(RESTRICTED_MESSAGES_FILE, {
    sticker: "stickerMessage",
    video: "videoMessage",
    image: "imageMessage",
    audio: "audioMessage",
    product: "productMessage",
    document: "documentMessage",
    event: "eventMessage",
  });
}

export function setPrefix(groupJid, prefix) {
  const filename = PREFIX_GROUPS_FILE;

  const prefixGroups = readJSON(filename, {});

  prefixGroups[groupJid] = prefix;

  writeJSON(filename, prefixGroups, {});
}

export function getPrefix(groupJid) {
  const filename = PREFIX_GROUPS_FILE;

  const prefixGroups = readJSON(filename, {});

  return prefixGroups[groupJid] || PREFIX;
}

const GROUP_BRANDING_FILE = "group-branding";

export function getGroupBranding(groupJid) {
  if (!groupJid) return null;
  const filename = GROUP_BRANDING_FILE;
  const list = readJSON(filename, {});
  return list[groupJid] || null;
}

export function setGroupBranding(groupJid, { pack, author }) {
  if (!groupJid) return;
  const filename = GROUP_BRANDING_FILE;
  const list = readJSON(filename, {});
  list[groupJid] = {
    pack: pack ? String(pack).trim() : undefined,
    author: author ? String(author).trim() : undefined,
    updatedAt: new Date().toISOString(),
  };
  writeJSON(filename, list, {});
}

export function removeGroupBranding(groupJid) {
  if (!groupJid) return false;
  const filename = GROUP_BRANDING_FILE;
  const list = readJSON(filename, {});
  if (list[groupJid]) {
    delete list[groupJid];
    writeJSON(filename, list, {});
    return true;
  }
  return false;
}

export function listAutoResponderItems() {
  const filename = AUTO_RESPONDER_FILE;
  const responses = readJSON(filename, []);

  return responses.map((item, index) => ({
    key: index + 1,
    match: item.match,
    answer: item.answer,
  }));
}

export function addAutoResponderItem(match, answer) {
  const filename = AUTO_RESPONDER_FILE;
  const responses = readJSON(filename, []);

  const matchUpperCase = match.toLocaleUpperCase();

  const existingItem = responses.find(
    (response) => response.match.toLocaleUpperCase() === matchUpperCase
  );

  if (existingItem) {
    return false;
  }

  responses.push({
    match: match.trim(),
    answer: answer.trim(),
  });

  writeJSON(filename, responses, []);

  return true;
}

export function removeAutoResponderItemByKey(key) {
  const filename = AUTO_RESPONDER_FILE;
  const responses = readJSON(filename, []);

  const index = key - 1;

  if (index < 0 || index >= responses.length) {
    return false;
  }

  responses.splice(index, 1);

  writeJSON(filename, responses, []);

  return true;
}

export function setSpiderApiToken(token) {
  const filename = CONFIG_FILE;

  const config = readJSON(filename, {});

  config.spider_api_token = token;

  writeJSON(filename, config, {});
}

export function getSpiderApiToken() {
  const filename = CONFIG_FILE;

  const config = readJSON(filename, {});

  return config.spider_api_token || SPIDER_API_TOKEN;
}

const CUSTOM_MESSAGES_FILE = "custom-messages";

export function getCustomWelcomeMessage(groupId) {
  if (!groupId) return null;
  const data = readJSON(CUSTOM_MESSAGES_FILE, {});
  return data[groupId]?.welcome || null;
}

export function setCustomWelcomeMessage(groupId, message) {
  if (!groupId) return;
  const data = readJSON(CUSTOM_MESSAGES_FILE, {});
  if (!data[groupId]) data[groupId] = {};
  data[groupId].welcome = message ? String(message).trim() : null;
  data[groupId].updatedAt = new Date().toISOString();
  writeJSON(CUSTOM_MESSAGES_FILE, data, {});
}

export function getCustomExitMessage(groupId) {
  if (!groupId) return null;
  const data = readJSON(CUSTOM_MESSAGES_FILE, {});
  return data[groupId]?.exit || null;
}

export function setCustomExitMessage(groupId, message) {
  if (!groupId) return;
  const data = readJSON(CUSTOM_MESSAGES_FILE, {});
  if (!data[groupId]) data[groupId] = {};
  data[groupId].exit = message ? String(message).trim() : null;
  data[groupId].updatedAt = new Date().toISOString();
  writeJSON(CUSTOM_MESSAGES_FILE, data, {});
}

export function getOnlyChatId() {
  const cfg = readJSON(CONFIG_FILE, {});
  if (typeof cfg.onlyChatId === "string" && cfg.onlyChatId.trim()) {
    return cfg.onlyChatId.trim();
  }
  return (ONLY_CHAT_ID || ONLY_GROUP_ID || "").trim();
}

export function setOnlyChatId(chatId) {
  const cfg = readJSON(CONFIG_FILE, {});
  cfg.onlyChatId = (chatId || "").trim();
  writeJSON(CONFIG_FILE, cfg);
}

/**
 * Purga completamente todas as configurações locais de um grupo removido ou fantasma.
 * @param {string} groupId
 * @returns {boolean}
 */
export function purgeGroupData(groupId) {
  if (!groupId) return false;

  const arrayFiles = [
    ANTI_LINK_GROUPS_FILE,
    AUTO_RESPONDER_GROUPS_FILE,
    AUTO_STICKER_GROUPS_FILE,
    EXIT_GROUPS_FILE,
    INACTIVE_GROUPS_FILE,
    ONLY_ADMINS_FILE,
    INACTIVE_WELCOME_GROUPS_FILE,
    BLOCK_STICKERS_GROUPS_FILE,
  ];

  for (const file of arrayFiles) {
    try {
      const arr = readJSON(file, []);
      const idx = arr.indexOf(groupId);
      if (idx !== -1) {
        arr.splice(idx, 1);
        writeJSON(file, arr, []);
      }
    } catch {}
  }

  const objectFiles = [
    CHAT_ACTIVATION_FILE,
    CUSTOM_MESSAGES_FILE,
    GROUP_BRANDING_FILE,
    PREFIX_GROUPS_FILE,
    GROUP_RESTRICTIONS_FILE,
    MUTE_FILE,
  ];

  for (const file of objectFiles) {
    try {
      const obj = readJSON(file, {});
      if (obj[groupId]) {
        delete obj[groupId];
        writeJSON(file, obj, {});
      }
    } catch {}
  }

  return true;
}


// === Bad Words Filter (Global + Por Grupo) ===
const BAD_WORDS_FILE = 'bad-words';
const BAD_WORDS_GROUPS_FILE = 'bad-words-groups';
const BAD_WORDS_CONFIG_FILE = 'bad-words-config';

export const DEFAULT_PTBR_BAD_WORDS = [
  'porra', 'caralho', 'puta', 'putaria', 'fdp', 'filho da puta',
  'arrombado', 'desgraçado', 'desgracado', 'cuzao', 'cuzão',
  'viado', 'otario', 'otário', 'babaca', 'idiota', 'imbecil',
  'piranha', 'vagabunda', 'vagabundo', 'merda', 'bosta',
  'buceta', 'xereca', 'pau no cu', 'vsf', 'tnc', 'krl'
];

function normalizeWordList(words) {
  const raw = Array.isArray(words)
    ? words
    : String(words || '').split(/[\n,;]+/);
  const seen = new Set();
  const result = [];
  for (const item of raw) {
    const clean = String(item || '').trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result;
}

function normalizeForMatch(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function getBadWords() {
  return readJSON(BAD_WORDS_FILE, []);
}

export function setBadWords(words) {
  const arr = normalizeWordList(words);
  writeJSON(BAD_WORDS_FILE, arr, []);
  return arr;
}

export function activateBadWordsGroup(groupId) {
  const list = readJSON(BAD_WORDS_GROUPS_FILE, []);
  if (!list.includes(groupId)) { list.push(groupId); writeJSON(BAD_WORDS_GROUPS_FILE, list, []); }
}

export function deactivateBadWordsGroup(groupId) {
  const list = readJSON(BAD_WORDS_GROUPS_FILE, []);
  const idx = list.indexOf(groupId);
  if (idx !== -1) { list.splice(idx, 1); writeJSON(BAD_WORDS_GROUPS_FILE, list, []); }
}

export function isActiveBadWordsGroup(groupId) {
  const list = readJSON(BAD_WORDS_GROUPS_FILE, []);
  return list.includes(groupId);
}

export function getGroupBadWords(groupId) {
  const configs = readJSON(BAD_WORDS_CONFIG_FILE, {});
  const entry = configs[groupId] || {};
  const globalWords = getBadWords();
  const words = Array.isArray(entry.words) ? entry.words : [];
  const validActions = ['delete', 'warn', 'mute', 'remove'];
  const action = validActions.includes(entry.action) ? entry.action : 'delete';
  const useGlobal = entry.useGlobal !== undefined ? Boolean(entry.useGlobal) : words.length === 0;
  return {
    groupId,
    active: isActiveBadWordsGroup(groupId),
    words,
    globalWords,
    discussions: entry.discussions === true,
    useGlobal,
    action,
    customMessage: typeof entry.customMessage === 'string' ? entry.customMessage : '',
    updatedAt: entry.updatedAt || null,
  };
}

export function setGroupBadWords(groupId, payload = {}) {
  const configs = readJSON(BAD_WORDS_CONFIG_FILE, {});
  const current = configs[groupId] || {};
  const validActions = ['delete', 'warn', 'mute', 'remove'];

  const nextWords = payload.words !== undefined
    ? normalizeWordList(payload.words)
    : (Array.isArray(current.words) ? current.words : []);

  const nextAction = validActions.includes(payload.action)
    ? payload.action
    : (validActions.includes(current.action) ? current.action : 'delete');

  const nextUseGlobal = payload.useGlobal !== undefined
    ? Boolean(payload.useGlobal)
    : (current.useGlobal !== undefined ? Boolean(current.useGlobal) : nextWords.length === 0);

  const nextCustomMessage = payload.customMessage !== undefined
    ? String(payload.customMessage || '').trim()
    : (current.customMessage || '');

  configs[groupId] = {
    words: nextWords,
    discussions: payload.discussions ?? current.discussions ?? false,
    action: nextAction,
    useGlobal: nextUseGlobal,
    customMessage: nextCustomMessage,
    updatedAt: new Date().toISOString(),
  };

  writeJSON(BAD_WORDS_CONFIG_FILE, configs, {});

  if (payload.active === true) activateBadWordsGroup(groupId);
  else if (payload.active === false) deactivateBadWordsGroup(groupId);

  return getGroupBadWords(groupId);
}

export function addGroupBadWord(groupId, word) {
  const cfg = getGroupBadWords(groupId);
  const additions = normalizeWordList(word);
  const merged = normalizeWordList([...cfg.words, ...additions]);
  return setGroupBadWords(groupId, { words: merged, useGlobal: cfg.useGlobal });
}

export function removeGroupBadWord(groupId, word) {
  const cfg = getGroupBadWords(groupId);
  const target = String(word || '').trim().toLowerCase();
  const filtered = cfg.words.filter((w) => w !== target);
  return setGroupBadWords(groupId, { words: filtered, useGlobal: cfg.useGlobal });
}

export function containsBadWord(text) {
  const words = getBadWords();
  const lower = normalizeForMatch(text);
  return words.some((w) => lower.includes(normalizeForMatch(w)));
}

export function containsBadWordForGroup(groupId, text) {
  const cfg = getGroupBadWords(groupId);
  const pool = cfg.useGlobal
    ? normalizeWordList([...cfg.words, ...cfg.globalWords])
    : cfg.words;
  if (!pool.length) return { matched: false, word: null, config: cfg };

  const normalizedText = normalizeForMatch(text);
  for (const w of pool) {
    const nw = normalizeForMatch(w);
    if (!nw) continue;
    // Para palavras curtas (<= 3 chars, ex: "cu", "fdp", "vsf"), exige fronteira de palavra para evitar falsos positivos
    if (nw.length <= 3 && !nw.includes(' ')) {
      const escaped = nw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
      if (re.test(normalizedText)) {
        return { matched: true, word: w, config: cfg };
      }
    } else if (normalizedText.includes(nw)) {
      return { matched: true, word: w, config: cfg };
    }
  }
  return { matched: false, word: null, config: cfg };
}

