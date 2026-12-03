/**
 * Serviço de Controle de Acesso e Monetização VIP / Doações.
 * Restringe o uso gratuito ao grupo oficial e oferece planos VIP para privado e outros grupos.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { DATABASE_DIR, NIGHT_MODE_ENABLED, NIGHT_MODE_END_HOUR, NIGHT_MODE_START_HOUR, OWNER_LID } from "../config.js";
import { isBotOwner } from "../middlewares/index.js";
import { formatCommand, onlyNumbers } from "../utils/index.js";
import { errorLog, infoLog, successLog } from "../utils/logger.js";
import { getAdminGroupsForUser } from "./group-admin-bridge.js";

export const OFFICIAL_GROUP_INVITE_CODE = "L9dzJSUeNW51DaNGFoFC5I";
export const OFFICIAL_GROUP_LINK = "https://chat.whatsapp.com/L9dzJSUeNW51DaNGFoFC5I";
export const VIP_STICKER_GROUP_INVITE_CODE = "L9dzJSUeNW51DaNGFoFC5I";
export const VIP_STICKER_GROUP_LINK = "https://chat.whatsapp.com/L9dzJSUeNW51DaNGFoFC5I";
export const OFFICIAL_GROUP_INVITE_CODES = [
  "L9dzJSUeNW51DaNGFoFC5I",
  "EXzGNdrquLD42hldTia0zk",
];
export const KNOWN_OFFICIAL_GROUPS = [
  "120363413093844448@g.us",
  "120363417158525686@g.us",
  "120363413114427868@g.us",
];

const OFFICIAL_GROUP_FILE = path.resolve(DATABASE_DIR, "official-group.json");
const VIP_USERS_FILE = path.resolve(DATABASE_DIR, "vip-users.json");
const VIP_GROUPS_FILE = path.resolve(DATABASE_DIR, "vip-groups.json");
const PENDING_GROUP_SETUP_FILE = path.resolve(DATABASE_DIR, "pending-group-setup.json");
const PENDING_VIP_INVITES_FILE = path.resolve(DATABASE_DIR, "pending-vip-invites.json");

const accessControlCache = new Map();
const ACCESS_CACHE_TTL_MS = 3000; // 3 segundos de cache em memória para fluidez máxima

function readJsonSafe(filePath, defaultValue) {
  const now = Date.now();
  const cached = accessControlCache.get(filePath);

  if (cached && (now - cached.timestamp < ACCESS_CACHE_TTL_MS)) {
    return structuredClone ? structuredClone(cached.data) : JSON.parse(JSON.stringify(cached.data));
  }

  try {
    if (!fs.existsSync(filePath)) {
      if (!fs.existsSync(DATABASE_DIR)) {
        fs.mkdirSync(DATABASE_DIR, { recursive: true });
      }
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2), "utf8");
      accessControlCache.set(filePath, { data: defaultValue, timestamp: now });
      return defaultValue;
    }
    const raw = fs.readFileSync(filePath, "utf8");
    const data = JSON.parse(raw);
    accessControlCache.set(filePath, { data, timestamp: now });
    return structuredClone ? structuredClone(data) : JSON.parse(JSON.stringify(data));
  } catch {
    return defaultValue;
  }
}

function writeJsonSafe(filePath, data) {
  try {
    if (!fs.existsSync(DATABASE_DIR)) {
      fs.mkdirSync(DATABASE_DIR, { recursive: true });
    }
    accessControlCache.set(filePath, { data, timestamp: Date.now() });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error(`Erro ao salvar ${filePath}:`, err.message);
  }
}

/**
 * Retorna o JID do grupo oficial salvo no banco.
 */
export function getOfficialGroupId() {
  const data = readJsonSafe(OFFICIAL_GROUP_FILE, { groupId: null, inviteCode: OFFICIAL_GROUP_INVITE_CODE });
  return data?.groupId || null;
}

/**
 * Define manualmente ou atualiza o JID do grupo oficial.
 */
export function setOfficialGroupId(groupId) {
  writeJsonSafe(OFFICIAL_GROUP_FILE, {
    groupId,
    inviteCode: OFFICIAL_GROUP_INVITE_CODE,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Tenta resolver o JID do grupo oficial via socket caso ainda não esteja em cache.
 */
export async function resolveOfficialGroupId(socket) {
  let currentId = getOfficialGroupId();
  if (currentId) {
    return currentId;
  }

  if (socket && typeof socket.groupGetInviteInfo === "function") {
    try {
      const info = await socket.groupGetInviteInfo(OFFICIAL_GROUP_INVITE_CODE);
      if (info?.id) {
        setOfficialGroupId(info.id);
        return info.id;
      }
    } catch (err) {
      console.warn("Não foi possível resolver o código de convite do grupo oficial:", err.message);
    }
  }

  return null;
}

/**
 * Valida se um JID pertence a qualquer um dos grupos oficiais do Venoy Bot.
 * Suporta JIDs fixos conhecidos ou detecção por nome (iniciando com "VENOY").
 */
export function isOfficialGroup(groupId, subjectHint = null) {
  if (!groupId) return false;
  const officialId = getOfficialGroupId();
  if (officialId && groupId === officialId) return true;
  if (KNOWN_OFFICIAL_GROUPS.includes(groupId)) return true;

  if (subjectHint && typeof subjectHint === "string") {
    const cleanSubject = subjectHint.toUpperCase().trim();
    if (cleanSubject.includes("VENOY") || cleanSubject.includes("PATH")) {
      return true;
    }
  }

  return false;
}

export const PLAN_NAMES = {
  0: "VIP Grupo Oficial",
  oficial: "VIP Grupo Oficial",
  grupo_oficial: "VIP Grupo Oficial",

  1: "VIP Instantâneo Vitalício",
  privado: "VIP Instantâneo Vitalício",
  vitalicio: "VIP Instantâneo Vitalício",
  instantaneo: "VIP Instantâneo Vitalício",
  pv: "VIP Instantâneo Vitalício",

  2: "VIP Premium",
  premium: "VIP Premium",

  3: "VIP Executive",
  executive: "VIP Executive",
  executivo: "VIP Executive",

  4: "VIP Venoy Supremo",
  venoy: "VIP Venoy Supremo",
  supremo: "VIP Venoy Supremo",
};

export function normalizePlanName(tierInput) {
  if (!tierInput) return "VIP Instantâneo Vitalício";
  const key = String(tierInput).toLowerCase().trim();
  return PLAN_NAMES[key] || tierInput;
}

export function getVipUsers() {
  return readJsonSafe(VIP_USERS_FILE, []);
}

export function formatPhoneNumber(numStr) {
  if (!numStr) return "";
  const clean = onlyNumbers(numStr);
  if (clean.length === 13 && clean.startsWith("55")) {
    return `+55 (${clean.slice(2, 4)}) ${clean.slice(4, 9)}-${clean.slice(9)}`;
  }
  if (clean.length === 12 && clean.startsWith("55")) {
    return `+55 (${clean.slice(2, 4)}) ${clean.slice(4, 8)}-${clean.slice(8)}`;
  }
  if (clean.length === 11) {
    return `(${clean.slice(0, 2)}) ${clean.slice(2, 7)}-${clean.slice(7)}`;
  }
  if (clean.length >= 8) {
    return `+${clean}`;
  }
  return numStr;
}

/**
 * Extrai todas as variantes possíveis de um telefone brasileiro ou identificador do WhatsApp.
 * Cobre formatos de 13 dígitos (DDI 55 + DDD + 9 dígitos), 12 dígitos (sem o 9º dígito),
 * 11 dígitos, 10 dígitos e sufixos @s.whatsapp.net.
 */
export function getPhoneVariants(phoneOrId) {
  if (!phoneOrId) return [];
  const raw = String(phoneOrId).trim().replace(/:[0-9]+@/g, "@");
  const clean = onlyNumbers(phoneOrId);
  const variants = new Set();

  if (raw) variants.add(raw);
  if (clean) variants.add(clean);

  if (clean) {
    let ddd = "";
    let number = "";

    if (clean.startsWith("55") && (clean.length === 12 || clean.length === 13)) {
      ddd = clean.slice(2, 4);
      number = clean.slice(4);
    } else if (clean.length === 10 || clean.length === 11) {
      ddd = clean.slice(0, 2);
      number = clean.slice(2);
    }

    if (ddd && number) {
      let withNine = "";
      let withoutNine = "";

      if (number.length === 9 && number.startsWith("9")) {
        withNine = number;
        withoutNine = number.slice(1);
      } else if (number.length === 8) {
        withoutNine = number;
        withNine = `9${number}`;
      }

      if (withNine && withoutNine) {
        // Variações com DDI 55
        variants.add(`55${ddd}${withNine}`);
        variants.add(`55${ddd}${withoutNine}`);
        variants.add(`55${ddd}${withNine}@s.whatsapp.net`);
        variants.add(`55${ddd}${withoutNine}@s.whatsapp.net`);

        // Variações locais (DDD + número)
        variants.add(`${ddd}${withNine}`);
        variants.add(`${ddd}${withoutNine}`);
      }
    }
  }

  return Array.from(variants);
}

export function addVipUser(userIdOrNumber, tier = "privado", name = "") {
  const users = getVipUsers();
  const cleanNumber = onlyNumbers(userIdOrNumber);
  const rawId = String(userIdOrNumber || "").trim().replace(/:[0-9]+@/g, "@");
  if (!cleanNumber && !rawId) return false;

  const planName = normalizePlanName(tier);
  const identifier = cleanNumber || rawId;
  const variants = getPhoneVariants(identifier);

  const existingIdx = users.findIndex((u) => {
    if (typeof u === "string") {
      const uClean = onlyNumbers(u);
      return variants.includes(u) || (uClean && variants.includes(uClean));
    }
    const uId = u?.id || u?.number || u?.lid || "";
    const uClean = onlyNumbers(uId);
    return variants.includes(uId) || (uClean && variants.includes(uClean));
  });

  const existingUser = existingIdx !== -1 && typeof users[existingIdx] === "object" ? users[existingIdx] : null;

  const entry = {
    id: identifier,
    name: name || existingUser?.name || "",
    tier: planName,
    addedAt: existingUser?.addedAt || new Date().toISOString(),
  };

  if (existingIdx === -1) {
    users.push(entry);
  } else {
    users[existingIdx] = entry;
  }

  // Se for número brasileiro com DDD, garante que tanto a versão com 9 quanto sem 9 estejam cadastradas
  if (cleanNumber) {
    const withNineVariant = variants.find((v) => v.startsWith("55") && v.length === 13);
    const withoutNineVariant = variants.find((v) => v.startsWith("55") && v.length === 12);

    for (const variant of [withNineVariant, withoutNineVariant]) {
      if (variant && variant !== identifier) {
        const vIdx = users.findIndex((u) => {
          const uId = typeof u === "string" ? u : (u?.id || u?.number || u?.lid || "");
          return onlyNumbers(uId) === variant;
        });
        const vEntry = {
          id: variant,
          name: name || existingUser?.name || "",
          tier: planName,
          addedAt: existingUser?.addedAt || new Date().toISOString(),
        };
        if (vIdx === -1) {
          users.push(vEntry);
        } else {
          users[vIdx] = vEntry;
        }
      }
    }
  }

  writeJsonSafe(VIP_USERS_FILE, users);
  return true;
}

export function updateVipUserName(userIdOrNumber, newName) {
  const users = getVipUsers();
  const variants = getPhoneVariants(userIdOrNumber);
  let updated = false;

  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    const uId = typeof u === "string" ? u : (u?.id || u?.number || u?.lid || "");
    const cleanU = onlyNumbers(uId);

    if (variants.includes(uId) || (cleanU && variants.includes(cleanU))) {
      if (typeof u === "string") {
        users[i] = {
          id: u,
          name: newName,
          tier: "VIP Instantâneo Vitalício",
          addedAt: new Date().toISOString(),
        };
      } else {
        users[i] = {
          ...u,
          name: newName,
        };
      }
      updated = true;
    }
  }

  if (updated) {
    writeJsonSafe(VIP_USERS_FILE, users);
  }
  return updated;
}

export function removeVipUser(userIdOrNumber) {
  const users = getVipUsers();
  const variants = getPhoneVariants(userIdOrNumber);
  const filtered = users.filter((u) => {
    const uId = typeof u === "string" ? u : (u?.id || u?.number || u?.lid || "");
    const uClean = onlyNumbers(uId);
    return !variants.includes(uId) && (!uClean || !variants.includes(uClean));
  });
  writeJsonSafe(VIP_USERS_FILE, filtered);
  return filtered.length !== users.length;
}

export function isVipUser(userIdOrNumber, altId = null) {
  if (!userIdOrNumber && !altId) return false;
  const candidates = [userIdOrNumber, altId].filter(Boolean);
  const users = getVipUsers();

  const candVariants = new Set();
  for (const cand of candidates) {
    for (const v of getPhoneVariants(cand)) {
      candVariants.add(v);
    }
  }

  for (const u of users) {
    const uId = typeof u === "string" ? u : (u?.id || u?.number || u?.lid || u?.jid || "");
    const uVariants = getPhoneVariants(uId);
    for (const uv of uVariants) {
      if (candVariants.has(uv)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Valida se o usuário possui plano VIP Executive (R$ 14,99) ou VIP Venoy Supremo (R$ 24,99) ou é Dono.
 */
export function isExecutiveOrHigherVip(userIdOrNumber, altId = null) {
  if (!userIdOrNumber && !altId) return false;
  if (isBotOwner({ userLid: userIdOrNumber, userAlt: altId })) return true;

  const candidates = [userIdOrNumber, altId].filter(Boolean);
  const users = getVipUsers();

  const candVariants = new Set();
  for (const cand of candidates) {
    for (const v of getPhoneVariants(cand)) {
      candVariants.add(v);
    }
  }

  for (const u of users) {
    let uId = "";
    let tier = "";
    if (typeof u === "string") {
      uId = u;
      tier = "VIP Instantâneo Vitalício";
    } else {
      uId = u?.id || u?.number || u?.lid || "";
      tier = u?.tier || "";
    }

    const uVariants = getPhoneVariants(uId);
    const matchesUser = uVariants.some((uv) => candVariants.has(uv));

    if (!matchesUser) continue;

    const tLower = String(tier).toLowerCase();
    if (
      tLower.includes("executive") ||
      tLower.includes("executivo") ||
      tLower.includes("supremo") ||
      tLower.includes("venoy") ||
      tLower.includes("17,99") ||
      tLower.includes("14,99") ||
      tLower.includes("24,99")
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Converte o texto do plano em nível numérico:
 * 0 = Grupo Oficial (sem plano pago) · 1 = Privado 7,99 · 2 = Premium 13,99
 * 3 = Executive 17,99 · 4 = Venoy Supremo 24,99
 */
export function tierLevelFromText(tier) {
  const t = String(tier || "").toLowerCase();
  if (!t) return 0;
  if (t.includes("supremo") || t.includes("24,99")) return 4;
  if (t.includes("executive") || t.includes("executivo") || t.includes("17,99")) return 3;
  if (t.includes("premium") || t.includes("13,99")) return 2;
  if (
    t.includes("instant") ||
    t.includes("vital") ||
    t.includes("privado") ||
    t.includes("7,99") ||
    t.includes("pessoal")
  ) {
    return 1;
  }
  return 0;
}

/**
 * Retorna o nível de plano do usuário (0 a 4; 99 para o Dono).
 */
export function getVipTierLevel(userIdOrNumber, altId = null) {
  if (!userIdOrNumber && !altId) return 0;
  if (isBotOwner({ userLid: userIdOrNumber, userAlt: altId })) return 99;

  const candidates = [userIdOrNumber, altId].filter(Boolean);
  const candVariants = new Set();
  for (const cand of candidates) {
    for (const v of getPhoneVariants(cand)) candVariants.add(v);
  }

  let level = 0;
  for (const u of getVipUsers()) {
    const isPlain = typeof u === "string";
    const uId = isPlain ? u : u?.id || u?.number || u?.lid || u?.jid || "";
    const uVariants = getPhoneVariants(uId);
    const matches = uVariants.some((uv) => candVariants.has(uv));
    if (!matches) continue;

    const userLevel = isPlain ? 1 : tierLevelFromText(u?.tier);
    if (userLevel > level) level = userLevel;
  }

  return level;
}

/**
 * Nível do grupo VIP. Todo grupo registrado no plano "bot no grupo" vale no
 * mínimo nível 3 (plano de R$ 17,99).
 */
export function getVipGroupTierLevel(groupId) {
  if (!groupId || !groupId.endsWith("@g.us")) return 0;
  let level = 0;
  for (const g of getVipGroups()) {
    const isPlain = typeof g === "string";
    const gId = isPlain ? g : g?.id || g?.groupId || "";
    if (gId !== groupId) continue;
    const groupLevel = isPlain ? 3 : Math.max(3, tierLevelFromText(g?.tier));
    if (groupLevel > level) level = groupLevel;
  }
  return level;
}

/**
 * Nível efetivo considerando usuário, IDs alternativos e o grupo atual.
 */
export function getEffectiveVipLevel({ userLid, userAlt, userPhone, remoteJid } = {}) {
  let level = 0;
  for (const cand of [userLid, userAlt, userPhone]) {
    if (!cand) continue;
    level = Math.max(level, getVipTierLevel(cand));
  }
  if (remoteJid) {
    if (remoteJid.endsWith("@g.us")) {
      level = Math.max(level, getVipGroupTierLevel(remoteJid));
    } else {
      level = Math.max(level, getVipTierLevel(remoteJid));
    }
  }
  return level;
}

/**
 * Comandos pesados e o nível de plano mínimo exigido.
 * 1 = VIP Privado · 2 = VIP Premium · 3 = VIP Executive ou superior.
 */
export const HEAVY_COMMAND_REQUIREMENTS = {
  // 🔊 Voz / TTS — plano 1
  voz: 1,
  fala: 1,
  falar: 1,
  tts: 1,
  audio: 1,
  audiovoz: 1,

  // 📥 Downloads — plano 2
  download: 2,
  baixar: 2,
  facebook: 2,
  face: 2,
  fb: 2,
  instagram: 2,
  ig: 2,
  inst: 2,
  insta: 2,
  pinterest: 2,
  pin: 2,
  "play-audio": 2,
  play: 2,
  pa: 2,
  "play-video": 2,
  pv: 2,
  "tik-tok": 2,
  tiktok: 2,
  ttk: 2,
  tik: 2,
  "yt-mp3": 2,
  "youtube-mp3": 2,
  "yt-audio": 2,
  "youtube-audio": 2,
  mp3: 2,
  "yt-mp4": 2,
  "youtube-mp4": 2,
  "yt-video": 2,
  "youtube-video": 2,
  mp4: 2,
  "to-mp3": 2,
  "to-video": 2,

  // 🎨 IA de figurinha — plano 3 (ou grupo VIP)
  "ia-sticker": 3,
  "ia-fig": 3,
};

export const PLAN_LABEL_BY_LEVEL = {
  0: "Sem plano pago (Grupo Oficial)",
  1: "VIP Privado Vitalício (R$ 7,99)",
  2: "VIP Premium (R$ 13,99)",
  3: "VIP Executive (R$ 17,99)",
  4: "VIP Venoy Supremo (R$ 24,99)",
};

export function getRequiredVipLevelForCommand(cmdName) {
  const key = String(cmdName || "")
    .toLowerCase()
    .replace(/^[/.!#]+/, "")
    .trim();
  return HEAVY_COMMAND_REQUIREMENTS[key] || 0;
}

export function buildHeavyCommandMessage(commandName, requiredLevel, currentLevel) {
  const cmd = String(commandName || "").replace(/^[/.!#]+/, "");
  return `👑 *COMANDO EXCLUSIVO VIP* 👑

O comando *\/${cmd}* consome bastante processamento e por isso é liberado apenas para assinantes.

📊 *Seu nível atual:* ${PLAN_LABEL_BY_LEVEL[Math.min(currentLevel, 4)] || "Gratuito"}
🔓 *Necessário:* ${PLAN_LABEL_BY_LEVEL[requiredLevel] || "VIP"}

💳 Ative na hora com *\/vip* e escolha o plano.
🌐 Ou pague pelo site: https://venoystickers.netlify.app/`;
}

/**
 * 🌙 Modo Noturno (00:00 às 07:00): apenas VIPs usam o bot.
 */
export function isNightRestrictionActive(now = new Date()) {
  if (!NIGHT_MODE_ENABLED) return false;
  const hour = now.getHours();
  if (NIGHT_MODE_START_HOUR <= NIGHT_MODE_END_HOUR) {
    return hour >= NIGHT_MODE_START_HOUR && hour < NIGHT_MODE_END_HOUR;
  }
  // Intervalo que cruza a meia-noite (ex: 22:00 às 07:00)
  return hour >= NIGHT_MODE_START_HOUR || hour < NIGHT_MODE_END_HOUR;
}

const NIGHT_ALLOWED_COMMANDS = new Set([
  "menu",
  "comandos",
  "ajuda",
  "help",
  "prefixo",
  "vip",
  "planos",
  "plano",
  "valores",
  "precos",
  "preco",
  "tabela",
  "pix",
  "pagar",
  "comprar",
  "assinar",
]);

export function isNightAllowedCommand(cmdName, rawText = "") {
  const key = String(cmdName || "")
    .toLowerCase()
    .replace(/^[/.!#]+/, "")
    .trim();
  if (key && NIGHT_ALLOWED_COMMANDS.has(key)) return true;

  const text = String(rawText || "").trim().toLowerCase().replace(/^[/.!#]+/, "");
  return /^(menu|comandos|ajuda|help|prefixo|vip|planos|plano|pix|pagar|comprar|assinar)\b/.test(text);
}

export function buildNightModeMessage() {
  return `🌙 *MODO NOTURNO — 00:00 às 07:00* 🌙

Neste horário o bot fica em modo econômico e os comandos são *exclusivos para VIPs*.

👑 *Libere o acesso agora:*
• *VIP Privado Vitalício:* R$ 7,99
• *VIP Premium (downloads):* R$ 13,99
• *VIP Executive (IA + tudo):* R$ 17,99
• *VIP Supremo:* R$ 24,99

💳 Envie *\/vip* para gerar o PIX na hora
🌐 Ou pague pelo site: https://venoystickers.netlify.app/

⏰ O uso livre volta às *07:00*.`;
}

// Evita repetir a mesma mensagem de bloqueio a cada mensagem no mesmo chat.
const restrictionNoticeCache = new Map();

export function shouldSendRestrictionNotice(key, ttlMs = 10 * 60 * 1000) {
  const now = Date.now();
  const last = restrictionNoticeCache.get(key) || 0;
  if (now - last < ttlMs) return false;
  restrictionNoticeCache.set(key, now);
  return true;
}

/**
 * Envia notificação de boas-vindas diretamente no WhatsApp do usuário quando ele é adicionado como VIP.
 */
export async function sendVipWelcomeNotification(socket, userIdOrNumber, { tier = "privado", name = "" } = {}) {
  if (!socket || typeof socket.sendMessage !== "function") {
    warningLog("Socket não disponível para enviar notificação VIP.");
    return { success: false, error: "Socket offline" };
  }

  const clean = onlyNumbers(userIdOrNumber);
  const rawId = String(userIdOrNumber || "").trim().replace(/:[0-9]+@/g, "@");
  let planTitle = normalizePlanName(tier);

  // Resgata o nome salvo no banco de dados se não tiver sido fornecido
  if (!name && clean) {
    const allUsers = getVipUsers();
    const matchUser = allUsers.find((u) => {
      const uId = typeof u === "string" ? u : u?.id || u?.number || "";
      return uId && onlyNumbers(uId) === clean;
    });
    if (matchUser?.name) name = matchUser.name;
    if (matchUser?.tier) planTitle = normalizePlanName(matchUser.tier);
  }

  const variants = getPhoneVariants(clean || rawId);
  const jidCandidates = variants
    .filter((v) => v.endsWith("@s.whatsapp.net"))
    .concat(clean ? [`${clean}@s.whatsapp.net`] : [rawId]);

  if (rawId && (rawId.endsWith("@lid") || rawId.endsWith("@s.whatsapp.net"))) {
    jidCandidates.unshift(rawId);
  }

  const uniqueJids = Array.from(new Set(jidCandidates));

  const welcomeMessage = `👑 *PARABÉNS! VOCÊ AGORA É VIP NO VENOY BOT!* 👑\n\n` +
    `Olá *${name || "amigo(a)"}*! 👋\n` +
    `Seu acesso VIP (*${planTitle}*) foi ativado com sucesso pelo administrador! 🎉\n\n` +
    `✨ *Seus Benefícios Exclusivos Liberados:*\n` +
    `• ⚡ Acesso 100% liberado aqui no Privado (PV)\n` +
    `• 🚀 Sem delay e sem filas (Processamento instantâneo)\n` +
    `• 📸 Criação de figurinhas normais e animadas ilimitadas\n` +
    `• 🔊 Figurinhas animadas e com som nativo (*\/som*)\n` +
    `• 🎬 Conversão de figurinhas para vídeo MP4 (*\/to-video*)\n` +
    `• 🤖 Comandos de IA, Downloads e ferramentas liberadas!\n\n` +
    `👉 *Como testar agora:*\n` +
    `Envie qualquer foto ou vídeo com *\/s* ou *\/som* aqui no chat para começar a criar suas figurinhas imediatamente! 🚀\n\n` +
    `Aproveite ao máximo! 💙`;

  // Identifica os JIDs alvos prioritários (com e sem o 9º dígito para cobrir todas as versões do WhatsApp)
  const targetJids = uniqueJids.filter((j) => j && (j.endsWith("@s.whatsapp.net") || j.endsWith("@lid")));
  const sentJids = [];

  for (const jid of targetJids) {
    try {
      let timer;
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Timeout de 6s")), 6000);
      });

      await Promise.race([socket.sendMessage(jid, { text: welcomeMessage }), timeoutPromise]);
      if (timer) clearTimeout(timer);

      sentJids.push(jid);
      successLog(`[VIP NOTIFICAÇÃO] Mensagem de boas-vindas entregue para ${jid} (${name || "sem nome"}).`);
    } catch (err) {
      warningLog(`[VIP NOTIFICAÇÃO] Tentativa de envio para ${jid} falhou ou timeout: ${err.message}`);
    }
  }

  if (sentJids.length > 0) {
    return { success: true, jids: sentJids };
  }

  return { success: false, error: "Nenhum JID respondeu ao envio no prazo." };
}

export function getVipGroups() {
  return readJsonSafe(VIP_GROUPS_FILE, []);
}

export function addVipGroup(groupId, tier = "executive", name = "") {
  const groups = getVipGroups();
  if (!groupId || !groupId.endsWith("@g.us")) return false;

  const planName = normalizePlanName(tier);
  const existingIdx = groups.findIndex((g) => {
    if (typeof g === "string") return g === groupId;
    return g?.id === groupId || g?.groupId === groupId;
  });

  const entry = {
    groupId,
    name: name || "Grupo VIP",
    tier: planName,
    addedAt: new Date().toISOString(),
  };

  if (existingIdx === -1) {
    groups.push(entry);
  } else {
    if (typeof groups[existingIdx] === "object") {
      groups[existingIdx] = {
        ...groups[existingIdx],
        tier: planName,
        name: name || groups[existingIdx].name || "Grupo VIP",
      };
    } else {
      groups[existingIdx] = entry;
    }
  }

  writeJsonSafe(VIP_GROUPS_FILE, groups);
  return true;
}

export function removeVipGroup(groupId) {
  const groups = getVipGroups();
  const filtered = groups.filter((g) => {
    if (typeof g === "string") return g !== groupId;
    return g?.id !== groupId && g?.groupId !== groupId;
  });
  writeJsonSafe(VIP_GROUPS_FILE, filtered);
  return filtered.length !== groups.length;
}

export function updateVipGroupName(groupId, newName) {
  if (!groupId || !groupId.endsWith("@g.us")) return false;
  const groups = getVipGroups();

  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const gId = typeof g === "string" ? g : (g?.groupId || g?.id || "");
    if (gId === groupId) {
      if (typeof g === "string") {
        groups[i] = {
          groupId,
          name: newName || "Grupo VIP",
          tier: "VIP Executive",
          addedAt: new Date().toISOString(),
        };
      } else {
        groups[i] = {
          ...g,
          name: newName || g.name || "Grupo VIP",
        };
      }
      writeJsonSafe(VIP_GROUPS_FILE, groups);
      return true;
    }
  }
  return false;
}

export function updateVipGroupTier(groupId, newTier) {
  if (!groupId || !groupId.endsWith("@g.us")) return false;
  const groups = getVipGroups();
  const planName = normalizePlanName(newTier);

  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const gId = typeof g === "string" ? g : (g?.groupId || g?.id || "");
    if (gId === groupId) {
      if (typeof g === "string") {
        groups[i] = {
          groupId,
          name: "Grupo VIP",
          tier: planName,
          addedAt: new Date().toISOString(),
        };
      } else {
        groups[i] = {
          ...g,
          tier: planName,
        };
      }
      writeJsonSafe(VIP_GROUPS_FILE, groups);
      return true;
    }
  }
  return false;
}

export function updateVipUserTier(userIdOrNumber, newTier) {
  const users = getVipUsers();
  const cleanNumber = onlyNumbers(userIdOrNumber);
  const rawId = String(userIdOrNumber || "").trim().replace(/:[0-9]+@/g, "@");
  const planName = normalizePlanName(newTier);

  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    let uId = typeof u === "string" ? u : (u?.id || u?.number || u?.lid || "");
    const cleanU = onlyNumbers(uId);

    if ((cleanNumber && cleanU === cleanNumber) || uId === rawId) {
      if (typeof u === "string") {
        users[i] = {
          id: u,
          name: "",
          tier: planName,
          addedAt: new Date().toISOString(),
        };
      } else {
        users[i] = {
          ...u,
          tier: planName,
        };
      }
      writeJsonSafe(VIP_USERS_FILE, users);
      return true;
    }
  }
  return false;
}

/**
 * Retorna dados detalhados e enriquecidos de VIPs (usuários com nomes/telefones formatados e grupos com nomes reais).
 */
export async function getEnrichedVipData(socket = null) {
  const rawUsers = getVipUsers();
  const rawGroups = getVipGroups();
  const completedPayments = readJsonSafe(path.resolve(DATABASE_DIR, "completed-payments.json"), []);

  // Mapeamento de pagamentos para obter nomes
  const nameByNumber = new Map();
  for (const pay of completedPayments) {
    if (pay?.userName && (pay.userLid || pay.remoteJid)) {
      const clean = onlyNumbers(pay.userLid || pay.remoteJid);
      if (clean && !nameByNumber.has(clean)) {
        nameByNumber.set(clean, pay.userName);
      }
    }
  }

  // 1. Processa usuários VIP
  const users = [];
  const seenUserKeys = new Set();

  for (const item of rawUsers) {
    let id = "";
    let name = "";
    let tier = "VIP Instantâneo Vitalício";
    let addedAt = "";

    if (typeof item === "object" && item !== null) {
      id = String(item.id || item.number || item.lid || "");
      name = item.name || "";
      tier = item.tier || tier;
      addedAt = item.addedAt || "";
    } else {
      id = String(item);
    }

    if (!id) continue;
    const clean = onlyNumbers(id);
    const key = clean || id;
    if (seenUserKeys.has(key)) continue;
    seenUserKeys.add(key);

    // Se não tiver nome, tenta buscar no mapa de pagamentos
    if (!name && clean && nameByNumber.has(clean)) {
      name = nameByNumber.get(clean);
    }

    // Identifica se é Dono
    const isOwnerUser =
      (clean && (clean === "5567992574353" || clean === "5521964873131" || clean.includes("992574353") || clean.includes("964873131"))) ||
      id === OWNER_LID;

    if (isOwnerUser) {
      name = name || "Paulo Venoy (Dono)";
      tier = "💎 Dono / Administrador Geral";
    }

    users.push({
      id,
      name: name || "",
      phone: formatPhoneNumber(clean || id),
      tier: normalizePlanName(tier),
      addedAt: addedAt || new Date().toISOString(),
    });
  }

  // 2. Processa grupos VIP
  const groups = [];
  let participatingGroups = {};
  if (socket && typeof socket.groupFetchAllParticipating === "function") {
    try {
      participatingGroups = await socket.groupFetchAllParticipating();
    } catch {}
  }

  for (const g of rawGroups) {
    let groupId = "";
    let name = "";
    let tier = "VIP Executive";
    let addedAt = "";

    if (typeof g === "object" && g !== null) {
      groupId = g.groupId || g.id || "";
      name = g.name || "";
      tier = g.tier || tier;
      addedAt = g.addedAt || "";
    } else {
      groupId = String(g);
    }

    if (!groupId || !groupId.endsWith("@g.us")) continue;

    // Se o nome for genérico ou vazio, tenta resolver via socket ou metadados
    if (!name || name === "Grupo VIP" || name === "Grupo WhatsApp") {
      if (participatingGroups[groupId]?.subject) {
        name = participatingGroups[groupId].subject;
      } else if (isOfficialGroup(groupId)) {
        name = "🏰 Grupo Oficial Venoy Bot";
      }
    }

    groups.push({
      groupId,
      name: name || "Grupo VIP",
      tier: normalizePlanName(tier),
      addedAt: addedAt || new Date().toISOString(),
    });
  }

  return { users, groups };
}

export function isVipGroup(groupId) {
  if (!groupId || !groupId.endsWith("@g.us")) return false;
  const groups = getVipGroups();
  return groups.some((g) => {
    if (typeof g === "string") return g === groupId;
    return g?.id === groupId || g?.groupId === groupId;
  });
}

/**
 * Gerenciamento de usuários aguardando envio do link do grupo (Plano Executive ou Venoy).
 */
export function getPendingGroupSetups() {
  return readJsonSafe(PENDING_GROUP_SETUP_FILE, []);
}

export function addPendingGroupSetup(data) {
  const setups = getPendingGroupSetups();
  const cleanUser = onlyNumbers(data.userLid);
  const filtered = setups.filter((s) => onlyNumbers(s.userLid) !== cleanUser);
  filtered.push({
    ...data,
    userClean: cleanUser,
    timestamp: Date.now(),
  });
  writeJsonSafe(PENDING_GROUP_SETUP_FILE, filtered);
}

export function getPendingGroupSetupForUser(userLid) {
  if (!userLid) return null;
  const cleanUser = onlyNumbers(userLid);
  const setups = getPendingGroupSetups();
  return (
    setups.find(
      (s) => s.userLid === userLid || (cleanUser && s.userClean === cleanUser)
    ) || null
  );
}

export function removePendingGroupSetup(userLid) {
  if (!userLid) return;
  const cleanUser = onlyNumbers(userLid);
  const setups = getPendingGroupSetups();
  const filtered = setups.filter(
    (s) => s.userLid !== userLid && s.userClean !== cleanUser
  );
  writeJsonSafe(PENDING_GROUP_SETUP_FILE, filtered);
}

/**
 * Resolve o link/código de convite de um grupo, extrai o JID e cadastra como grupo VIP.
 */
export async function resolveAndRegisterGroupInvite({ socket, inviteCode, userLid }) {
  if (
    !inviteCode ||
    inviteCode === "KcKWqUQmNWv2fuBwm84Aq9" ||
    inviteCode === "L9dzJSUeNW51DaNGFoFC5I" ||
    inviteCode === OFFICIAL_GROUP_INVITE_CODE
  ) {
    return { success: false, error: "Código de convite oficial ou expirado." };
  }

  if (!socket || typeof socket.groupGetInviteInfo !== "function") {
    return { success: false, error: "Socket do WhatsApp não disponível." };
  }

  try {
    infoLog(`Resolvendo código de convite do grupo: ${inviteCode}...`);
    const groupInfo = await socket.groupGetInviteInfo(inviteCode);

    if (!groupInfo || !groupInfo.id) {
      return { success: false, error: "Não foi possível obter dados do grupo através do link." };
    }

    const groupId = groupInfo.id;
    const groupSubject = groupInfo.subject || "Grupo WhatsApp";

    addVipGroup(groupId);

    try {
      if (typeof socket.groupAcceptInvite === "function") {
        await socket.groupAcceptInvite(inviteCode);
        infoLog(`Bot entrou no grupo VIP: ${groupSubject} (${groupId})`);
      }
    } catch (joinErr) {
      infoLog(`Aviso ao entrar no grupo: ${joinErr.message} (o grupo foi registrado mesmo assim).`);
    }

    let remainingGroups = 0;
    let maxGroups = 1;
    if (userLid) {
      const pending = getPendingGroupSetupForUser(userLid);
      if (pending) {
        maxGroups = pending.maxGroups || 1;
        const registered = pending.registeredGroups || [];
        if (!registered.includes(groupId)) {
          registered.push(groupId);
        }
        pending.registeredGroups = registered;
        remainingGroups = maxGroups - registered.length;

        if (remainingGroups <= 0) {
          removePendingGroupSetup(userLid);
        } else {
          addPendingGroupSetup(pending);
        }
      }
    }

    successLog(`Grupo VIP registrado com sucesso: ${groupSubject} [${groupId}]`);

    return {
      success: true,
      groupId,
      subject: groupSubject,
      size: groupInfo.size,
      remainingGroups,
      maxGroups,
    };
  } catch (err) {
    const errorStr = String(err.message || "").toLowerCase();
    if (
      errorStr.includes("gone") ||
      errorStr.includes("410") ||
      errorStr.includes("not-authorized") ||
      errorStr.includes("growth-locked") ||
      errorStr.includes("growth locked") ||
      errorStr.includes("growth_locked")
    ) {
      warningLog(`Convite do grupo ${inviteCode} com restrição ou expirado no WhatsApp (${err.message}).`);
    } else {
      errorLog(`Erro ao resolver convite do grupo ${inviteCode}: ${err.message}`);
    }
    return {
      success: false,
      error: `Erro ao validar convite do WhatsApp: ${err.message}`,
    };
  }
}

export function getPendingVipInvites() {
  return readJsonSafe(PENDING_VIP_INVITES_FILE, []);
}

export function addPendingVipInvite(inviteCode) {
  if (
    !inviteCode ||
    inviteCode === "KcKWqUQmNWv2fuBwm84Aq9" ||
    inviteCode === "L9dzJSUeNW51DaNGFoFC5I" ||
    inviteCode === OFFICIAL_GROUP_INVITE_CODE
  ) return;
  const list = getPendingVipInvites();
  if (!list.includes(inviteCode)) {
    list.push(inviteCode);
    writeJsonSafe(PENDING_VIP_INVITES_FILE, list);
  }
}

export async function processPendingVipInvites(socket) {
  if (!socket || !socket.user || typeof socket.groupGetInviteInfo !== "function") return;
  const list = getPendingVipInvites();
  if (!list.length) return;

  const remaining = [];
  for (const code of list) {
    if (
      !code ||
      code === "KcKWqUQmNWv2fuBwm84Aq9" ||
      code === "L9dzJSUeNW51DaNGFoFC5I" ||
      code === OFFICIAL_GROUP_INVITE_CODE
    ) {
      continue; // descarta códigos inválidos ou oficiais da fila
    }

    try {
      const res = await resolveAndRegisterGroupInvite({ socket, inviteCode: code });
      if (res.success) {
        successLog(`🎉 Grupo VIP ativado automaticamente via convite: ${res.subject} (${res.groupId})`);
      } else {
        const errStr = String(res.error || "").toLowerCase();
        // Se o erro for permanente (gone, 404, 410, growth-locked, revogado, etc.), descarta da fila para evitar loop
        if (
          errStr.includes("gone") ||
          errStr.includes("410") ||
          errStr.includes("404") ||
          errStr.includes("expirado") ||
          errStr.includes("inválido") ||
          errStr.includes("not-authorized") ||
          errStr.includes("growth-locked") ||
          errStr.includes("growth locked") ||
          errStr.includes("growth_locked") ||
          errStr.includes("oficial")
        ) {
          warningLog(`[CONVITE] Descartando convite com erro/bloqueio da fila: ${code}`);
        } else {
          // Só mantém se for erro temporário de rede
          remaining.push(code);
        }
      }
    } catch (err) {
      const errStr = String(err.message || "").toLowerCase();
      if (
        !errStr.includes("gone") &&
        !errStr.includes("410") &&
        !errStr.includes("growth") &&
        !errStr.includes("attrs") &&
        !errStr.includes("participant")
      ) {
        remaining.push(code);
      }
    }
  }
  writeJsonSafe(PENDING_VIP_INVITES_FILE, remaining);
}

// Comandos de Figurinhas e Mídias Pesadas (Restritos nos grupos gratuitos)
export const STICKER_COMMANDS = new Set([
  "sticker",
  "s",
  "fig",
  "figu",
  "figsom",
  "som",
  "figurasom",
  "stickersom",
  "tovideo",
  "tovideo",
  "to-video",
  "tomp4",
  "to-mp4",
  "fig-video",
  "toimage",
  "to-image",
  "tofoto",
  "to-foto",
  "toimg",
  "togif",
  "to-gif",
  "tomp3",
  "to-mp3",
  "rename",
  "renomear",
  "pack",
  "padd",
  "attp",
  "brat",
  "ttp",
  "iasticker",
  "ia-sticker",
]);

// Comandos Sociais, Divertidos, IA e Informativos que são 100% GRATUITOS nos grupos!
export const FREE_GROUP_COMMANDS = new Set([
  "piada",
  "piadas",
  "aleatorio",
  "frase",
  "venoy",
  "ia",
  "ai",
  "bot",
  "pergunta",
  "dado",
  "abracar",
  "beijar",
  "socar",
  "lutar",
  "jantar",
  "matar",
  "ping",
  "info",
  "suporte",
  "perfil",
  "menu",
  "interagir",
  "chatter",
  "modofala",
  "modoconversa",
  "gemini",
  "gpt5mini",
  "exemplosdemensagens",
  "vip",
  "pix",
  "pagar",
  "comprarvip",
  "doar",
  "pixgrupo",
  "pixgrupovip",
  "grupovip",
  "addgrupovip",
  "promogrupo",
  // Novos comandos divertidos e utilitários
  "clima",
  "tempo",
  "previsao",
  "moeda",
  "cotacao",
  "cambio",
  "calc",
  "calculadora",
  "calcular",
  "conta",
  "ddd",
  "regiao",
  "encurtar",
  "tinyurl",
  "shortlink",
  "filmes",
  "filme",
  "emalta",
  "cinema",
  "ppt",
  "jokenpo",
  "pedrapapeltesoura",
  "caracoroa",
  "moeda-jogo",
  "caraoucoroa",
  "roletarussa",
  "roleta",
  "casal",
  "shippar",
  "par",
  "compatibilidade",
  "ship",
  "corno",
  "cornometro",
  "chifre",
  "gadometro",
  "gado",
  "gadisse",
  "bafometro",
  "alcool",
  "bebado",
  "etiloteste",
  "chance",
  "probabilidade",
  "sorteiomembro",
  "sorteio-membro",
  "sortearmembro",
  "top5",
  "ranking-tema",
]);

export function isStickerOrMediaCommand(cmdName) {
  if (!cmdName) return false;
  const formatted = formatCommand(cmdName);
  return STICKER_COMMANDS.has(formatted) || STICKER_COMMANDS.has(cmdName.toLowerCase());
}

export function isFreeGroupCommand(cmdName) {
  if (!cmdName) return false;
  const formatted = formatCommand(cmdName);
  return FREE_GROUP_COMMANDS.has(formatted) || FREE_GROUP_COMMANDS.has(cmdName.toLowerCase());
}

// Mensagem informativa ao tentar criar figurinha em grupo onde a criação está bloqueada
export const STICKER_RESTRICTED_MESSAGE = `⚠️ *CRIAÇÃO DE FIGURINHAS BLOQUEADA NESTE GRUPO!* ⚠️

A criação de figurinhas foi desativada neste grupo para economizar servidores e manter a velocidade.

👑 *ACESSO VIP — FIGURINHAS ILIMITADAS:*
No Privado (PV) e no Grupo VIP Oficial a criação de figurinhas normais, animadas e com som (*\/som*) é *100% liberada e ilimitada* para assinantes VIP!

💥 *PLANOS COM ATIVAÇÃO IMEDIATA:*
• *VIP Privado Vitalício:* R$ 7,99 (Pagamento Único Vitalício!)
• *VIP Privado + Grupo Oficial + Benefícios:* R$ 13,99
• *VIP Bot no seu Grupo:* R$ 17,99

💳 *COMO ASSINAR:*
🌐 *Opção 1 — Pelo Site Oficial:* https://venoystickers.netlify.app/
⚡ *Opção 2 — Via PIX na hora:* Envie *\/vip* aqui no chat para gerar seu QR Code PIX imediato!

💡 *Recursos Grátis Liberados Aqui:* Piadas (*\/piada*), IA (*\/venoy*), conversas e brincadeiras continuam liberadas para todo mundo! 🎭`;

// Cache temporário para não disparar mensagem repetida toda hora (cooldown de 2 minutos)
const vipCooldownCache = new Map();
const privateVipDebounce = new Map();

/**
 * Envia a oferta exclusiva do VIP Privado com geração automática de PIX e QR Code via AtenasPay.
 */
export async function sendPrivateVipOfferWithPix({
  socket,
  remoteJid,
  userLid,
  pushName,
  sendReply,
  sendReact,
  webMessage,
}) {
  const targetId = remoteJid || userLid;
  const now = Date.now();
  const lastSent = privateVipDebounce.get(targetId) || 0;

  // Se já enviou uma oferta completa com PIX nos últimos 30 segundos, avisa de forma breve sem duplicar cobrança
  if (now - lastSent < 30_000) {
    if (typeof sendReply === "function") {
      await sendReply(
        `💳 *Sua cobrança PIX do VIP Privado Vitalício já foi gerada acima!*\n\n` +
          `Copie a chave *Pix Copia e Cola* enviada acima ou escaneie o QR Code para ativar seu acesso vitalício instantâneo (R$ 7,99).\n\n` +
          `🌐 *Ou pague pelo site:* https://venoystickers.netlify.app/\n\n` +
          `👉 Caso precise gerar uma nova cobrança, envie */vip 1* ou */pix*.`
      );
    }
    return;
  }
  privateVipDebounce.set(targetId, now);

  if (typeof sendReact === "function") {
    try {
      await sendReact("💎");
    } catch {}
  }

  try {
    const { createPixCharge } = await import("./payment-atenaspay.js");
    const charge = await createPixCharge({
      plan: 1,
      customAmount: 7.99,
      customPlanName: "VIP Privado Vitalício",
      userLid: userLid || remoteJid,
      remoteJid,
      userName: pushName || "Cliente WhatsApp",
    });

    const captionText = `💎 *VENOY BOT — ACESSO VITALÍCIO DE FIGURINHAS* 💎

Olá, *${pushName || "amigo(a)"}*! 👋

O uso de comandos e criação de figurinhas no Privado (PV) é exclusivo para membros *VIP*.
Para garantir que suas figurinhas sejam criadas *na hora, sem filas e com som nativo de até 30s*, você pode ativar seu acesso por uma taxa única promocional:

🔥 *POR APENAS: R$ 7,99 (PAGAMENTO ÚNICO VITALÍCIO!)*
(Sem mensalidades! Pague apenas uma vez e use para sempre!)

👑 *O QUE VOCÊ TEM DIREITO:*
├─ ⚡ *Figurinhas Instantâneas:* Criação liberada direto aqui no PV!
├─ 🔊 *Figurinhas com SOM NATIVO de até 30s (*\/som*)* 100% liberadas!
├─ 🎬 *Conversor de Vídeo (*\/to-video*)* sem travamentos!
├─ 🤖 *Inteligência Artificial e Comandos* liberados!
├─ 🚀 *Fila Prioritária:* Servidor dedicado e processamento no ato!
╰─ 💎 *ACESSO PARA SEMPRE:* Nunca mais se preocupe com bloqueios!

━━━━━━━━━━━━━━━━━━━━━━━━
💳 *DUAS FORMAS FÁCEIS DE PAGAR:*

🌐 *1. Pelo Site Oficial (Cartão ou PIX):*
👉 https://venoystickers.netlify.app/

⚡ *2. Via PIX Instantâneo:*
1. Escaneie o *QR Code* acima no app do seu banco, ou
2. Copie o código *Pix Copia e Cola* enviado logo abaixo.

⚡ *Liberação Automática:* Assim que o PIX de R$ 7,99 for aprovado, seu acesso aqui no PV é liberado imediatamente pelo sistema!`;

    let imgSent = false;
    if (charge?.qrCodeBuffer && socket && typeof socket.sendMessage === "function") {
      try {
        await socket.sendMessage(
          remoteJid,
          {
            image: charge.qrCodeBuffer,
            caption: captionText,
          },
          webMessage?.message ? { quoted: JSON.parse(JSON.stringify(webMessage)) } : undefined
        );
        imgSent = true;
      } catch (imgQuoteErr) {
        try {
          await socket.sendMessage(remoteJid, {
            image: charge.qrCodeBuffer,
            caption: captionText,
          });
          imgSent = true;
        } catch (imgDirectErr) {
          imgSent = false;
        }
      }
    }

    if (!imgSent) {
      if (typeof sendReply === "function") {
        await sendReply(captionText);
      } else if (socket && typeof socket.sendMessage === "function") {
        await socket.sendMessage(remoteJid, { text: captionText }).catch(() => {});
      }
    }

    if (charge?.pixCopiaCola && socket && typeof socket.sendMessage === "function") {
      try {
        await socket.sendMessage(remoteJid, {
          text: `${charge.pixCopiaCola}`,
        });
        await socket.sendMessage(remoteJid, {
          text: `👆 *Código Pix Copia e Cola acima!* Toque e segure para copiar facilmente e pague no app do seu banco.`,
        });
      } catch (pixSendErr) {
        if (typeof sendReply === "function") {
          await sendReply(`${charge.pixCopiaCola}`).catch(() => {});
        }
      }
    }
  } catch (err) {
    errorLog(`Erro ao gerar PIX para VIP Privado: ${err.message}`);
    if (typeof sendReply === "function") {
      await sendReply(
        `💎 *VENOY BOT — ACESSO VITALÍCIO DE FIGURINHAS* 💎\n\n` +
          `Olá *${pushName || "amigo(a)"}*! Devido ao enorme volume na *AtenasPay*, a liberação para criar figurinhas ilimitadas aqui no Privado (PV) está com valor promocional de apenas *R$ 7,99* (pagamento único vitalício)!\n\n` +
          `🌟 *Benefícios:* Criação instantânea de figurinhas, figurinhas com som (*\/som*), conversor de vídeo (*\/to-video*) e IA sem filas!\n\n` +
          `👉 Envie */vip 1* ou */pix* para gerar seu QR Code Pix de ativação instantânea!`
      );
    }
  }
}

export function shouldSendVipMessage(chatId) {
  const now = Date.now();
  const lastSent = vipCooldownCache.get(chatId) || 0;
  if (now - lastSent > 120_000) {
    vipCooldownCache.set(chatId, now);
    return true;
  }
  return false;
}

export const VIP_DONATION_MESSAGE = `💙 *VENOY BOT — ACESSO EXCLUSIVO* 💙

Olá! O uso de comandos e criação de figurinhas no Privado (PV) é *exclusivo para membros VIP*.
👉 *Grupo Oficial:* ${OFFICIAL_GROUP_LINK}

━━━━━━━━━━━━━━━━━━━━━━━━
👑 *PLANOS VIP DISPONÍVEIS:*

🌟 *1️⃣ VIP PRIVADO VITALÍCIO — R$ 7,99*
├─ ⚡ Comandos e figurinhas no seu PV sem filas
├─ 🔊 Figurinhas com som nativo de até 30s (*/som*)
├─ 🎙️ Comando de voz / TTS (*/voz*)
╰─ 💎 Pagamento único vitalício (Sem mensalidade)

✨ *2️⃣ VIP PRIVADO + GRUPO OFICIAL + BENEFÍCIOS — R$ 13,99*
├─ 👑 Todos os benefícios do VIP Privado Vitalício
├─ 👑 Entrada exclusiva no Grupo VIP Oficial de Figurinhas
├─ 🏷️ Figurinhas no PV com seu nome no pacote e autor (/set-pack)
├─ 📥 Downloads: TikTok, Reels, Facebook, Pinterest e YouTube (*/play*, */yt-mp4*, */yt-mp3*)
├─ 🎬 Conversores (*/to-video*, */to-mp3*)
╰─ ⭐ Insígnia VIP no comando /perfil

🏰 *3️⃣ VIP BOT NO SEU GRUPO — R$ 17,99*
├─ 👑 Todos os benefícios do VIP Privado + Grupo Oficial
├─ 🏰 *Adicione o bot no seu próprio Grupo de WhatsApp!*
├─ 🎨 IA de figurinha liberada (*/ia-sticker*)
├─ 🏷️ Figurinhas e /som liberados para todos do seu grupo
├─ 👋 Boas-vindas automáticas aos novos membros
╰─ 🛡️ Moderação completa (anti-link, anti-spam)

━━━━━━━━━━━━━━━━━━━━━━━━
💳 *FORMAS DE PAGAMENTO:*
🌐 *1. Pelo Site Oficial:* https://venoystickers.netlify.app/
⚡ *2. Via PIX na hora:* Envie */vip 1*, */vip 2* ou */vip 3* (ou apenas 1, 2 ou 3) para gerar a chave Pix Copia e Cola imediata!`;

export const OFFICIAL_GROUP_VIP_NOTICE = `📢 *COMUNICADO OFICIAL — VENOY BOT* 📢

O uso de comandos e criação de figurinhas é *exclusivo para membros VIP*!

👑 *PLANOS DISPONÍVEIS:*
• 🌟 *VIP Privado Vitalício (R$ 7,99)* — Figurinhas, /som e /voz liberados no seu PV!
• ✨ *VIP Privado + Grupo Oficial (R$ 13,99)* — Tudo do Privado + downloads e conversores!
• 🏰 *VIP Bot no seu Grupo (R$ 17,99)* — Adicione o bot no seu grupo, com IA de figurinha (/ia-sticker)!

💳 *COMO ATIVAR:*
🌐 *Pelo Site:* https://venoystickers.netlify.app/
⚡ *Ou envie /vip no privado do bot para pagar via PIX instantâneo!*`;

/**
 * Envia o comunicado oficial de restrição VIP no grupo oficial.
 */
export async function sendOfficialGroupVipNotice(socket, forceGroupId = null) {
  if (!socket) return false;

  try {
    const targets = [];
    if (forceGroupId) {
      targets.push(forceGroupId);
    } else {
      let officialId = getOfficialGroupId();
      if (!officialId || officialId.endsWith("999999999999@g.us")) {
        officialId = await resolveOfficialGroupId(socket);
      }
      if (officialId && !officialId.endsWith("999999999999@g.us")) {
        targets.push(officialId);
      }

      // Adiciona também todos os grupos VIP registrados no banco
      const vipGroups = getVipGroups();
      for (const g of vipGroups) {
        const gId = typeof g === "string" ? g : g?.groupId || g?.id;
        if (gId && !targets.includes(gId) && !gId.endsWith("999999999999@g.us")) {
          targets.push(gId);
        }
      }
    }

    if (!targets.length) {
      targets.push("120363413093844448@g.us", "120363417158525686@g.us");
    }

    let sentAny = false;
    for (const gid of targets) {
      try {
        await socket.sendMessage(gid, { text: OFFICIAL_GROUP_VIP_NOTICE });
        infoLog(`[AVISO VIP] Comunicado de exclusividade VIP enviado no grupo (${gid}).`);
        sentAny = true;
      } catch (err) {
        errorLog(`Erro ao enviar aviso VIP para ${gid}: ${err.message}`);
      }
    }
    return sentAny;
  } catch (err) {
    errorLog(`Erro ao enviar comunicado VIP no grupo oficial: ${err.message}`);
  }
  return false;
}

export function getVipPlansCatalog(pushName = "Amigo(a)") {
  return `👑 *PLANOS VIP — VENOY BOT* 👑

Olá, *${pushName || "amigo(a)"}*! 👋
O uso de comandos e criação de figurinhas no Privado (PV) é exclusivo para membros *VIP* e *Dono*.

Para ativar seu acesso vitalício imediato, escolha uma das duas formas:

🌐 *OPÇÃO 1 — COMPRAR PELO SITE OFICIAL:* (Cartão ou PIX)
👉 https://venoystickers.netlify.app/

⚡ *OPÇÃO 2 — PAGAR VIA PIX GERADO PELO BOT:*
Escolha seu plano e responda apenas o número (*1*, *2* ou *3*):

🌟 *1️⃣ VIP PRIVADO VITALÍCIO — R$ 7,99*
├─ ⚡ Criação de figurinhas ilimitadas direto no seu PV!
├─ 🔊 Figurinhas animadas e com som nativo de até 30s (*/som*)
├─ 🎙️ Comando de voz / TTS (*/voz*)
├─ 🚀 Servidor dedicado sem filas ou lentidão
╰─ 💎 *Pagamento ÚNICO Vitalício (Sem mensalidade!)*

✨ *2️⃣ VIP PRIVADO + GRUPO OFICIAL + BENEFÍCIOS — R$ 13,99*
├─ 👑 Todos os benefícios do VIP Privado Vitalício
├─ 👑 Entrada exclusiva no Grupo VIP Oficial de Figurinhas
├─ 📥 Downloads liberados: TikTok, Reels, Facebook, Pinterest, YouTube (*/yt-mp4*, */yt-mp3*, */play*, */play-video*)
├─ 🎬 Conversores (*/to-video*, */to-mp3*)
├─ 🏷️ Figurinhas com seu nome ou @ no pacote e autor (/set-pack)
╰─ ⭐ Insígnia e Conquistas VIP no comando /perfil

🏰 *3️⃣ VIP BOT NO SEU GRUPO — R$ 17,99*
├─ 👑 Todos os benefícios do VIP Privado + Grupo Oficial
├─ 🏰 *Adicione o bot no seu próprio Grupo de WhatsApp!*
├─ 🎨 IA de figurinha liberada (*/ia-sticker*)
├─ 🏷️ Figurinhas e /som liberados para todos os membros do seu grupo
├─ 👋 Boas-vindas automáticas aos novos membros
╰─ 🛡️ Moderação completa (anti-link, anti-spam, auto-sticker)

━━━━━━━━━━━━━━━━━━━━━━━━
💳 *COMO GERAR O PIX NA HORA:*
👉 Envie *1* (ou */vip 1*) para o VIP Privado Vitalício (R$ 7,99)
👉 Envie *2* (ou */vip 2*) para o VIP Privado + Grupo Oficial (R$ 13,99)
👉 Envie *3* (ou */vip 3*) para o VIP Bot no seu Grupo (R$ 17,99)

🌐 *Ou pague pelo site:* https://venoystickers.netlify.app/`;
}

/**
 * Valida se a mensagem atual tem permissão de execução geral (grupo oficial, VIP ou dono).
 */
export async function checkChatAccess({ remoteJid, userLid, userAlt, userPhone, fromMe, socket }) {
  if (
    fromMe ||
    isBotOwner({ userLid, userAlt, userPhone, fromMe }) ||
    userLid === OWNER_LID ||
    isBotOwner({ userLid: remoteJid })
  ) {
    return { allowed: true, reason: "owner" };
  }

  const isGroup = remoteJid && remoteJid.endsWith("@g.us");
  if (!isGroup) {
    // No privado (PV): Exige plano VIP para comandos e recursos completos.
    // Usuários VIPs e Donos têm acesso 100% liberado e instantâneo sem delay.
    const isVip =
      isVipUser(userLid, userAlt || userPhone) ||
      isVipUser(remoteJid);

    if (isVip) {
      return { allowed: true, reason: "vip_user", isVip: true };
    }

    try {
      const adminGroups = await getAdminGroupsForUser({ userLid, remoteJid, socket });
      if (adminGroups && adminGroups.length > 0) {
        return { allowed: true, reason: "vip_group_admin", adminGroups, isVip: true };
      }
    } catch {}

    return { allowed: false, reason: "private_vip_required", isVip: false };
  }

  // Em grupos onde o bot está presente: Acesso 100% liberado sem mensagens chatas de bloqueio
  return { allowed: true, reason: "group_chat", isGroup: true };
}
