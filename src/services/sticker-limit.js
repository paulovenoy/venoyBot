/**
 * Limite anti-flood de figurinhas para usuários sem VIP.
 *
 * Regra: no plano grátis o usuário consegue criar 1 figurinha por janela de tempo.
 * Se mandar 2 (ou mais) de uma vez, a partir da segunda o bot responde com o aviso
 * e a oferta de VIP Vitalício (figurinhas ilimitadas, sem delay).
 *
 * Dono do bot, administradores e usuários VIP passam direto.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { onlyNumbers } from "../utils/index.js";
import { isTestEnvironment } from "./command-queue.js";

// Janela em que pedidos simultâneos são considerados "do mesmo tempo"
const STICKER_WINDOW_MS = 8_000;

// Quantas figurinhas o plano grátis consegue criar dentro da janela
const FREE_STICKER_LIMIT = 1;

// Intervalo mínimo entre dois avisos para o mesmo usuário (evita spam de oferta)
const LIMIT_NOTIFY_COOLDOWN_MS = 60_000;

// `${chatId}_${userKey}` -> timestamps
const stickerRequests = new Map();

// `${chatId}_${userKey}` -> timestamp do último aviso
const lastLimitNotice = new Map();

// Quantas vezes a oferta já foi disparada (para métrica do painel)
let blockedCount = 0;

function buildKey(chatId, userKey) {
  const chat = `${chatId || ""}`.trim();
  const user = onlyNumbers(userKey) || `${userKey || ""}`.trim();
  return `${chat}_${user}`;
}

function pruneWindow(timestamps, now) {
  return timestamps.filter((ts) => now - ts < STICKER_WINDOW_MS);
}

/**
 * Registra a tentativa de criação de figurinha e diz se pode seguir.
 *
 * @param {Object} options
 * @param {string} options.chatId JID do grupo ou do privado
 * @param {string} options.userKey Telefone, LID ou JID do usuário
 * @param {boolean} [options.exempt=false] Dono, admin ou VIP (sem limite)
 * @returns {{ allowed: boolean, count: number, limit: number, blockedCount: number }}
 */
export function registerStickerAttempt({ chatId, userKey, exempt = false }) {
  if (exempt || isTestEnvironment()) {
    return { allowed: true, count: 1, limit: FREE_STICKER_LIMIT, blockedCount };
  }

  const key = buildKey(chatId, userKey);
  if (key === "_") {
    return { allowed: true, count: 1, limit: FREE_STICKER_LIMIT, blockedCount };
  }

  const now = Date.now();
  const window = pruneWindow(stickerRequests.get(key) || [], now);
  window.push(now);
  stickerRequests.set(key, window);

  if (window.length > FREE_STICKER_LIMIT) {
    blockedCount++;
    return {
      allowed: false,
      count: window.length,
      limit: FREE_STICKER_LIMIT,
      blockedCount,
      remainingMs: STICKER_WINDOW_MS - (now - window[0]),
    };
  }

  return { allowed: true, count: window.length, limit: FREE_STICKER_LIMIT, blockedCount };
}

/**
 * Controla o envio do aviso de limite + oferta VIP (no máximo 1 por minuto por usuário).
 */
export function shouldNotifyStickerLimit({ chatId, userKey }) {
  const key = buildKey(chatId, userKey);
  const now = Date.now();
  const last = lastLimitNotice.get(key) || 0;

  if (now - last < LIMIT_NOTIFY_COOLDOWN_MS) {
    return false;
  }

  lastLimitNotice.set(key, now);
  return true;
}

/**
 * Texto do aviso com a oferta de VIP Vitalício.
 */
export function getStickerLimitMessage(pushName = "") {
  const name = `${pushName || ""}`.trim().split(" ")[0];
  const greeting = name ? `*${name}*` : "*amigo(a)*";

  return `🚦 *DUAS FIGURINHAS AO MESMO TEMPO NÃO ROLA* 🚦

${greeting}, no plano grátis o bot libera *1 figurinha por vez*.
A segunda chega junto e é barrada pra não travar a fila de todo mundo.

👑 *QUER FIGURINHAS ILIMITADAS E SEM DELAY?*
Vira *VIP Vitalício por R$ 7,99* — pagamento único, sem mensalidade:
├─ ♾️ Figurinhas ilimitadas (imagem, vídeo e animadas)
├─ 🔊 Figurinha com som liberada (*/som*)
├─ ⚡ Zero delay entre um pedido e outro
╰─ 🎬 Conversor */to-video* incluso

💳 *ATIVA AGORA (libera na hora):*
👉 Envie */vip 1* aqui no chat e pague via PIX
🌐 Ou acesse: https://venoystickers.netlify.app/`;
}

/**
 * Estatísticas para o painel web.
 */
export function getStickerLimitStats() {
  const now = Date.now();
  let activeUsers = 0;

  for (const [key, timestamps] of stickerRequests.entries()) {
    const alive = pruneWindow(timestamps, now);
    if (alive.length) {
      stickerRequests.set(key, alive);
      activeUsers++;
    } else {
      stickerRequests.delete(key);
    }
  }

  for (const [key, ts] of lastLimitNotice.entries()) {
    if (now - ts > LIMIT_NOTIFY_COOLDOWN_MS) {
      lastLimitNotice.delete(key);
    }
  }

  return {
    windowMs: STICKER_WINDOW_MS,
    freeLimit: FREE_STICKER_LIMIT,
    activeUsers,
    blockedCount,
  };
}

/**
 * Limpa o estado (usado em testes).
 */
export function resetStickerLimitState() {
  stickerRequests.clear();
  lastLimitNotice.clear();
  blockedCount = 0;
}

export const STICKER_LIMIT_CONFIG = {
  windowMs: STICKER_WINDOW_MS,
  freeLimit: FREE_STICKER_LIMIT,
  notifyCooldownMs: LIMIT_NOTIFY_COOLDOWN_MS,
};
