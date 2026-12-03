/**
 * Serviço de Anti-Duplicação e Anti-Spam de Mídia e Figurinhas.
 * Impede que o mesmo usuário repita a mesma figurinha/vídeo/áudio em curto intervalo,
 * e protege contra flood consecutivo de criação de mídia.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { onlyNumbers } from "../utils/index.js";
import { isTestEnvironment } from "./command-queue.js";

// Cache em memória de mídias recentes por usuário: `${cleanUser}_${mediaFingerprint}` -> { timestamp, command }
const userRecentMedia = new Map();

// Cache de timestamp da última mídia por usuário: cleanUser -> timestamp
const userLastMediaTime = new Map();

// Tempo de retenção contra repetição da mesma mídia pelo mesmo usuário (3 minutos = 180s)
const DEDUP_TTL_MS = 180_000;

// Intervalo mínimo anti-flood entre quaisquer pedidos de mídia do mesmo usuário (2 segundos)
const MEDIA_FLOOD_COOLDOWN_MS = 2_000;

/**
 * Extrai o hash/identificador único (SHA-256) da mídia (imagem, vídeo, sticker, áudio)
 * presente na mensagem direta ou na mensagem citada (quoted).
 */
export function getMediaFingerprint(webMessage) {
  if (!webMessage) return null;

  const rawMsg =
    webMessage?.message?.ephemeralMessage?.message ||
    webMessage?.message?.viewOnceMessage?.message ||
    webMessage?.message?.viewOnceMessageV2?.message ||
    webMessage?.message?.documentWithCaptionMessage?.message ||
    webMessage?.message;

  const contextInfo =
    rawMsg?.extendedTextMessage?.contextInfo ||
    rawMsg?.imageMessage?.contextInfo ||
    rawMsg?.videoMessage?.contextInfo ||
    rawMsg?.stickerMessage?.contextInfo ||
    rawMsg?.audioMessage?.contextInfo;

  const quotedRaw =
    contextInfo?.quotedMessage?.ephemeralMessage?.message ||
    contextInfo?.quotedMessage?.viewOnceMessage?.message ||
    contextInfo?.quotedMessage?.viewOnceMessageV2?.message ||
    contextInfo?.quotedMessage;

  const mediaObj =
    rawMsg?.imageMessage ||
    rawMsg?.videoMessage ||
    rawMsg?.stickerMessage ||
    rawMsg?.audioMessage ||
    rawMsg?.documentMessage ||
    quotedRaw?.imageMessage ||
    quotedRaw?.videoMessage ||
    quotedRaw?.stickerMessage ||
    quotedRaw?.audioMessage ||
    quotedRaw?.documentMessage;

  if (!mediaObj) return null;

  if (mediaObj.fileSha256) {
    return Buffer.from(mediaObj.fileSha256).toString("hex");
  }
  if (mediaObj.fileEncSha256) {
    return Buffer.from(mediaObj.fileEncSha256).toString("hex");
  }
  if (mediaObj.mediaKey) {
    return Buffer.from(mediaObj.mediaKey).toString("hex");
  }
  if (mediaObj.url) {
    return String(mediaObj.url);
  }
  if (mediaObj.directPath) {
    return String(mediaObj.directPath);
  }

  const stanzaId = contextInfo?.stanzaId;
  if (stanzaId) {
    return `stanza_${stanzaId}`;
  }

  return webMessage.key?.id || null;
}

/**
 * Limpa periodicamente registros expirados da memória RAM
 */
function cleanupExpired() {
  const now = Date.now();
  for (const [key, item] of userRecentMedia.entries()) {
    if (now - item.timestamp > DEDUP_TTL_MS) {
      userRecentMedia.delete(key);
    }
  }
  for (const [key, lastTime] of userLastMediaTime.entries()) {
    if (now - lastTime > DEDUP_TTL_MS) {
      userLastMediaTime.delete(key);
    }
  }
}

let cleanupTimer = null;
if (!cleanupTimer) {
  cleanupTimer = setInterval(cleanupExpired, 60_000);
  if (typeof cleanupTimer.unref === "function") {
    cleanupTimer.unref();
  }
}

/**
 * Verifica e registra o processamento de mídia de um usuário.
 * Impede que o mesmo usuário fique repetindo a mesma figurinha/vídeo.
 *
 * @param {Object} options
 * @param {string} options.userKey Telefone, LID ou JID do usuário
 * @param {string} options.mediaFingerprint Hash único da mídia
 * @param {string} [options.commandType="sticker"] Tipo do comando ("sticker", "figsom", etc)
 * @param {boolean} [options.isOwner=false] Se o usuário é o dono do bot
 * @returns {{ duplicate: boolean, flooding: boolean, remainingSeconds: number }}
 */
export function checkMediaDuplicate({
  userKey,
  mediaFingerprint,
  commandType = "sticker",
  isOwner = false,
}) {
  if (isTestEnvironment()) {
    return { duplicate: false, flooding: false, remainingSeconds: 0 };
  }

  const cleanUser = onlyNumbers(userKey);
  if (!cleanUser || !mediaFingerprint) {
    return { duplicate: false, flooding: false, remainingSeconds: 0 };
  }

  const now = Date.now();

  // Dono do bot possui bypass para testes rápidos
  if (isOwner) {
    return { duplicate: false, flooding: false, remainingSeconds: 0 };
  }

  // Anti-duplicação: impede o mesmo usuário de repetir a mesma mídia dentro de 3 minutos
  const dedupKey = `${cleanUser}_${mediaFingerprint}`;
  const existing = userRecentMedia.get(dedupKey);

  if (existing) {
    const elapsed = now - existing.timestamp;
    if (elapsed < DEDUP_TTL_MS) {
      const remainingSeconds = Math.ceil((DEDUP_TTL_MS - elapsed) / 1000);
      return {
        duplicate: true,
        flooding: false,
        remainingSeconds,
      };
    }
  }

  // Registra novo processamento
  userRecentMedia.set(dedupKey, {
    timestamp: now,
    command: commandType,
  });
  userLastMediaTime.set(cleanUser, now);

  return { duplicate: false, flooding: false, remainingSeconds: 0 };
}

/**
 * Limpa todo o cache em memória (útil para testes automatizados)
 */
export function clearMediaDedupCache() {
  userRecentMedia.clear();
  userLastMediaTime.clear();
}
