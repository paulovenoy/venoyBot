/**
 * Fila de execução sequencial e controle de delay/cooldown por pessoa.
 * Impõe um delay/cooldown de 10 a 25 segundos por pessoa para evitar
 * travamentos, spam e bloqueios de rate-overlimit no WhatsApp.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { delay } from "baileys";
import {
  COMMON_USER_DELAY_SECONDS,
  MAX_COMMAND_DELAY_MS,
  MAX_USER_DELAY_SECONDS,
  MIN_COMMAND_DELAY_MS,
  MIN_USER_DELAY_SECONDS,
  OWNER_LID,
  OWNER_LIDS,
  OWNER_PHONE,
  OWNER_PHONES,
} from "../config.js";
import { isBotOwner } from "../middlewares/index.js";
import { isVipUser } from "./access-control.js";
import { getRandomNumber, onlyNumbers } from "../utils/index.js";

// Filas de promessas ativas por chat (remoteJid)
const chatQueues = new Map();

// Mapa de cooldown por pessoa (userLid -> timestamp de expiração)
const userCooldowns = new Map();

// Mapa da última notificação de cooldown enviada para não fazer spam de aviso (userLid -> timestamp)
const lastCooldownWarn = new Map();

/**
 * Verifica se o processo está em ambiente de testes automatizados.
 */
export function isTestEnvironment() {
  return (
    process.env.NODE_ENV === "test" ||
    process.env.VENOY_TEST === "1" ||
    process.argv.some(
      (arg) => arg.includes("test") || arg.includes("test.js")
    )
  );
}

/**
 * Verifica se o usuário é isento do cooldown (dono do bot ou assinante VIP Vitalício).
 */
export function isUserExempt(userLid, userAlt = null) {
  if (!userLid && !userAlt) {
    return false;
  }

  if (isBotOwner({ userLid, userAlt })) {
    return true;
  }

  if (userLid === OWNER_LID || userAlt === OWNER_LID) return true;
  if (Array.isArray(OWNER_LIDS) && (OWNER_LIDS.includes(userLid) || OWNER_LIDS.includes(userAlt))) return true;

  const cleanUser = userLid ? onlyNumbers(userLid) : "";
  const cleanAlt = userAlt ? onlyNumbers(userAlt) : "";
  const cleanOwner = onlyNumbers(OWNER_LID || "");

  for (const c of [cleanUser, cleanAlt].filter(Boolean)) {
    if (
      c === OWNER_PHONE ||
      c === cleanOwner ||
      c.includes("21964873131") ||
      c.includes("6684210158") ||
      c.includes("92574353") ||
      c.includes("938087721")
    ) {
      return true;
    }
  }

  // Assinantes VIP Vitalício (R$ 6,99) são 100% isentos de delay (respostas instantâneas!)
  if (isVipUser(userLid, userAlt)) {
    return true;
  }

  return false;
}

/**
 * Verifica se uma pessoa está no período de espera obrigatório.
 * (Cooldown desativado para resposta 100% lisa e instantânea).
 *
 * @param {string} userLid LID ou JID do usuário
 * @returns {{ allowed: boolean, remainingSeconds: number, shouldNotify: boolean, isVip: boolean }}
 */
export function checkUserCooldown(userLid, userAlt = null) {
  return { allowed: true, remainingSeconds: 0, shouldNotify: false, isVip: true };
}

/**
 * Registra o cooldown (Desativado para execução lisa e instantânea).
 *
 * @param {string} userLid LID ou JID do usuário
 * @param {number} [customSeconds] Segundos customizados (opcional)
 * @returns {number} Segundos de cooldown aplicados
 */
export function applyUserCooldown(userLid, customSeconds) {
  return 0;
}

/**
 * Aplica um delay dinâmico (ou 0ms para execução instantânea e lisa).
 *
 * @param {object} socket Instância do Baileys
 * @param {string} remoteJid JID do grupo ou chat privado
 * @param {object} options Opções de customização { minMs, maxMs, presence }
 * @returns {Promise<number>} Tempo de delay aplicado em milissegundos
 */
export async function applyHumanizedDelay(socket, remoteJid, options = {}) {
  const min = options.minMs ?? MIN_COMMAND_DELAY_MS ?? 0;
  const max = options.maxMs ?? MAX_COMMAND_DELAY_MS ?? 0;
  if (min === 0 && max === 0) {
    return 0;
  }

  const delayMs = getRandomNumber(min, max);
  if (delayMs > 0) {
    await delay(delayMs);
  }
  return delayMs;
}

/**
 * Executa comandos de forma imediata e sem bloqueios entre mensagens.
 *
 * @param {string} remoteJid JID do chat
 * @param {Function} task Função assíncrona do comando a ser executado
 * @returns {Promise<any>}
 */
export async function enqueueCommand(remoteJid, task) {
  return await task();
}

/**
 * Retorna estatísticas das filas e cooldowns ativos.
 */
export function getQueueStats() {
  const now = Date.now();
  let activeCooldownsCount = 0;

  for (const [_, exp] of userCooldowns.entries()) {
    if (exp > now) activeCooldownsCount++;
  }

  return {
    activeQueues: chatQueues.size,
    activeUserCooldowns: activeCooldownsCount,
  };
}
