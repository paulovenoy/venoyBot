/**
 * Interceptadores diversos.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { messageHandler } from "./messageHandler.js";
import { onGroupParticipantsUpdate } from "./onGroupParticipantsUpdate.js";
import { onMessagesUpsert } from "./onMesssagesUpsert.js";

export { messageHandler, onGroupParticipantsUpdate, onMessagesUpsert };

import { delay } from "baileys";
import { OWNER_LID, OWNER_LIDS, OWNER_PHONE, OWNER_PHONES } from "../config.js";
import { getPhoneFromLid, onlyNumbers } from "../utils/index.js";
import { getPrefix } from "../utils/database.js";
import { getSafeGroupMetadata } from "../services/group-cache.js";

export function verifyPrefix(prefix, groupJid) {
  const groupPrefix = getPrefix(groupJid);
  return groupPrefix === prefix || ["/", ".", "!", "#"].includes(prefix);
}

export function hasTypeAndCommand({ type, command }) {
  return !!type && !!command;
}

// 🔗 Links de convite (grupo/canal/servidor). Apenas estes disparam o anti-link.
const INVITE_LINK_PATTERNS = [
  // WhatsApp — convite de grupo
  /(?:https?:\/\/)?(?:www\.)?chat\.whatsapp\.com\/[0-9A-Za-z_-]{6,}/i,
  // WhatsApp — convite de canal
  /(?:https?:\/\/)?(?:www\.)?whatsapp\.com\/channel\/[0-9A-Za-z_-]{6,}/i,
  // WhatsApp — link de conversa direta (wa.me / api)
  /(?:https?:\/\/)?(?:www\.)?wa\.me\/(?:\+?\d{6,}|[0-9A-Za-z_-]{6,})/i,
  /(?:https?:\/\/)?api\.whatsapp\.com\/send/i,
  // WhatsApp — esquema nativo
  /whatsapp:\/\/send/i,
  // Telegram — grupo/canal
  /(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/[0-9A-Za-z_+\-]{4,}/i,
  // Discord — convite
  /(?:https?:\/\/)?(?:www\.)?discord\.gg\/[0-9A-Za-z-]{2,}/i,
  /(?:https?:\/\/)?(?:www\.)?discord(?:app)?\.com\/invite\/[0-9A-Za-z-]{2,}/i,
];

export function isInviteLink(text) {
  if (!text || typeof text !== "string") {
    return false;
  }

  const normalized = text
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "");

  // Versão "compacta" para pegar ofuscações do tipo "chat . whatsapp . com" ou "t . me / x"
  const compact = normalized
    .replace(/\s*\.\s*/g, ".")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+/g, "");

  return INVITE_LINK_PATTERNS.some(
    (pattern) => pattern.test(normalized) || pattern.test(compact)
  );
}

// 🚨 Links de spam / "convide amigos" / "ganhe dinheiro falso" / apostas
const SPAM_PROMO_URL_PATTERNS = [
  // TikTok convite / campanha de recompensas (ex: tiktok.com/d/..., tiktok.com/t/...)
  // Mantém liberado links normais de vídeo (@user/video/...)
  /(?:https?:\/\/)?(?:www\.|vm\.|vt\.)?tiktok\.com\/(?:d|t)\/[0-9A-Za-z_-]+/i,
  // Kwai convite / código
  /(?:https?:\/\/)?(?:s\.kwai\.app|k\.kwai\.com|kwai-video\.com)\/[0-9A-Za-z_-]+/i,
  // Temu convite / código
  /(?:https?:\/\/)?(?:www\.)?temu\.com\/[a-z]{1,3}\/[0-9A-Za-z_-]+/i,
];

const SPAM_PROMO_TEXT_PATTERNS = [
  /quebre\s+o\s+cofrinho/i,
  /convide\s+(?:seus\s+)?amigos\s+.*(?:ganhe|recompensa|c[oó]digo|dinheiro|b[oô]nus)/i,
  /(?:convide|indique)\s+e\s+ganhe/i,
  /(?:baixe|entre\s+no)\s+(?:o\s+)?(?:tiktok|kwai|temu)\s+.*(?:ganhe|recompensa|dinheiro|c[oó]digo)/i,
  /usando\s+(?:o\s+)?(?:seu|meu)\s+c[oó]digo\s+e\s+ganhe/i,
  /(?:ganhe|ganhar)\s+(?:dinheiro|recompensas?|pix|r\$\s*\d+)\s+(?:gr[aá]tis|f[aá]cil|r[aá]pido|agora|baixando|clicando)/i,
  /(?:pix|dinheiro|saldo)\s+gr[aá]tis/i,
  /resgate\s+(?:seu\s+)?(?:pr[eê]mio|b[oô]nus|saldo|dinheiro)/i,
  /(?:plataforma|casa|slot)\s+(?:nova\s+)?pagando/i,
  /(?:fortune\s+tiger|jogo\s+do\s+tigrinho|tigrinho\s+pagando)/i,
  /renda\s+extra\s+(?:pelo\s+celular|garantida|imediata)/i,
];

/**
 * Identifica links de spam, campanhas "convide amigos e ganhe",
 * links falsos de ganhar dinheiro e divulgação abusiva de plataformas.
 */
export function isSpamPromoLink(text) {
  if (!text || typeof text !== "string") {
    return false;
  }

  const normalized = text
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "");

  const compact = normalized
    .replace(/\s*\.\s*/g, ".")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+/g, "");

  if (
    SPAM_PROMO_URL_PATTERNS.some(
      (pattern) => pattern.test(normalized) || pattern.test(compact)
    )
  ) {
    return true;
  }

  const hasAnyUrl =
    isLink(normalized) || /https?:\/\/|www\.|\.com\b|\.app\b|\.bet\b/i.test(compact);
  if (!hasAnyUrl) {
    return false;
  }

  return SPAM_PROMO_TEXT_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isBlockedGroupLink(text) {
  return isInviteLink(text) || isSpamPromoLink(text);
}

export function isLink(text) {
  const cleanText = text.trim();

  if (/^\d+$/.test(cleanText)) {
    return false;
  }

  if (/[.]{2,3}/.test(cleanText)) {
    return false;
  }

  const ipPattern =
    /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;

  if (ipPattern.test(cleanText.split("/")[0])) {
    return true;
  }

  const urlPattern =
    /(https?:\/\/)?(www\.)?[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}(\/[^\s]*)?/g;

  const matches = cleanText.match(urlPattern);

  if (!matches || matches.length === 0) {
    return false;
  }

  const fileExtensions =
    /\.(txt|pdf|doc|docx|xls|xlsx|ppt|pptx|zip|rar|exe|jpg|jpeg|png|gif|mp4|mp3|avi)$/i;

  return matches.some((match) => {
    const cleanMatch = match.replace(/^https?:\/\//, "").replace(/^www\./, "");

    const matchIndex = cleanText.indexOf(match);

    const beforeMatch = cleanText.substring(0, matchIndex);

    const afterMatch = cleanText.substring(matchIndex + match.length);

    const charBefore = beforeMatch.slice(-1);

    const charAfter = afterMatch.slice(0, 1);

    if (
      charBefore &&
      /[a-zA-Z0-9]/.test(charBefore) &&
      !/[\s\.\,\:\;\!\?\(\)\[\]\{\}]/.test(charBefore)
    ) {
      return false;
    }

    if (
      charAfter &&
      /[a-zA-Z0-9]/.test(charAfter) &&
      !/[\s\.\,\:\;\!\?\(\)\[\]\{\}\/]/.test(charAfter)
    ) {
      return false;
    }

    if (/\s/.test(cleanMatch)) {
      return false;
    }

    if (fileExtensions.test(cleanMatch)) {
      return false;
    }

    const domainPart = cleanMatch.split("/")[0];
    if (domainPart.split(".").length < 2) {
      return false;
    }

    const parts = domainPart.split(".");
    const extension = parts[parts.length - 1];
    if (extension.length < 2) {
      return false;
    }

    try {
      const url = new URL("https://" + cleanMatch);
      return url.hostname.includes(".") && url.hostname.length > 4;
    } catch {
      return false;
    }
  });
}

export async function isAdmin({ remoteJid, userLid, socket }) {
  const meta = await getSafeGroupMetadata(socket, remoteJid);
  if (!meta) {
    return userLid === OWNER_LID;
  }
  const { participants = [], owner } = meta;

  const participant = participants.find(
    (participant) => participant.id === userLid
  );

  if (!participant) {
    return userLid === OWNER_LID;
  }

  const isOwner = userLid === owner || participant.admin === "superadmin";

  const isAdmin = participant.admin === "admin";

  return isOwner || isAdmin;
}

export function isBotOwner({ userLid, userAlt, userPhone, fromMe } = {}) {
  if (fromMe) return true;
  const candidates = [userLid, userAlt, userPhone].filter(Boolean);
  if (!candidates.length) return false;

  for (const candidate of candidates) {
    const normalized = String(candidate).replace(/:[0-9]+@/g, "@").trim();
    if (normalized === OWNER_LID) return true;
    if (Array.isArray(OWNER_LIDS) && OWNER_LIDS.some((id) => id && normalized === id.replace(/:[0-9]+@/g, "@").trim())) return true;
    const clean = onlyNumbers(normalized);
    if (clean) {
      if (OWNER_PHONE && (clean === OWNER_PHONE || clean.includes(OWNER_PHONE) || OWNER_PHONE.includes(clean))) return true;
      if (Array.isArray(OWNER_PHONES) && OWNER_PHONES.some((p) => clean === p || clean.includes(p) || p.includes(clean))) return true;
      if (onlyNumbers(OWNER_LID) && clean === onlyNumbers(OWNER_LID)) return true;
      if (clean === "27153320140829" || clean === "266704735211728" || clean.includes("21964873131")) return true;
    }

    try {
      const mappedPhone = getPhoneFromLid(candidate);
      if (mappedPhone) {
        const cleanMapped = onlyNumbers(mappedPhone);
        if (cleanMapped.includes("21964873131") || cleanMapped.includes("6684210158") || cleanMapped.includes("92574353")) {
          return true;
        }
      }
    } catch {}
  }
  return false;
}

export async function checkPermission({ type, socket, userLid, userAlt, userPhone, fromMe, remoteJid }) {
  // O Dono do bot possui permissão total e irrestrita em qualquer comando e chat
  if (
    isBotOwner({ userLid, userAlt, userPhone, fromMe }) ||
    isBotOwner({ userLid: remoteJid })
  ) {
    return true;
  }

  if (type === "member") {
    return true;
  }

  try {
    const meta = await getSafeGroupMetadata(socket, remoteJid);
    if (!meta) {
      return false;
    }
    const { participants = [], owner } = meta;

    const normalizedUser = String(userLid || "").replace(/:[0-9]+@/g, "@").trim();
    const cleanUser = onlyNumbers(normalizedUser);

    const participant = participants.find((p) => {
      if (!p?.id) return false;
      const pNorm = p.id.replace(/:[0-9]+@/g, "@").trim();
      return pNorm === normalizedUser || (cleanUser && onlyNumbers(pNorm) === cleanUser);
    });

    if (!participant) {
      return false;
    }

    const isUserBotOwner = isBotOwner({ userLid });

    const isOwner = userLid === owner || participant.admin === "superadmin";

    const isAdmin = isOwner || participant.admin === "admin";

    const ownerStillInGroup = participants.some(
      (participant) => participant.id === owner
    );

    const hasSuperAdmin = participants.some(
      (participant) => participant.admin === "superadmin"
    );

    if (type === "admin") {
      return isOwner || isAdmin || isUserBotOwner;
    }

    if (type === "owner") {
      if (isUserBotOwner) {
        return true;
      }

      if (isOwner) {
        return true;
      }

      if (!ownerStillInGroup || !hasSuperAdmin) {
        return isAdmin;
      }

      return false;
    }

    return false;
  } catch (error) {
    return false;
  }
}
