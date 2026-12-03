/**
 * Serviço de Gerenciamento e Processamento de Pacotes / Álbuns de Mídia.
 * Quando o usuário envia múltiplos vídeos ou imagens juntos ("pacote" ou álbum do WhatsApp)
 * e coloca o comando (/som ou /s) apenas no envio principal, este serviço propaga
 * o comando automaticamente para todos os itens do lote.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { onlyNumbers } from "../utils/index.js";
import { infoLog } from "../utils/logger.js";
import { extractDataFromMessage, baileysIs } from "../utils/index.js";

// Armazena sessões ativas de lotes: `${remoteJid}_${userKey}` -> BatchSession
const activeMediaBatches = new Map();

// Tempo limite em milissegundos para considerar mídias consecutivas como parte do mesmo pacote (15 segundos)
const BATCH_TTL_MS = 15_000;

export const SOM_ALIASES = [
  "som",
  "figsom",
  "stickersom",
  "somfig",
  "fs",
  "figurasom",
  "fig-som",
];

export const STICKER_ALIASES = [
  "s",
  "f",
  "fig",
  "figu",
  "sticker",
  "figurinha",
  "stk",
];

/**
 * Normaliza o nome do comando para "figsom" ou "sticker".
 *
 * @param {string} text
 * @returns {"figsom" | "sticker" | null}
 */
export function resolveMediaCommandName(text) {
  if (!text) return null;
  const clean = text
    .trim()
    .toLowerCase()
    .replace(/^[/.!#=]+/, "")
    .split(/\s+/)[0];

  if (SOM_ALIASES.includes(clean)) return "som";
  if (STICKER_ALIASES.includes(clean)) return "sticker";
  return null;
}

/**
 * Registra o início ou renovação de um lote de mídias com comando ativo (/som ou /s).
 *
 * @param {Object} options
 * @param {string} options.remoteJid JID do chat
 * @param {string} options.userKey Telefone ou identificador do usuário
 * @param {string} options.commandName Nome do comando ("figsom" ou "sticker")
 * @param {string} [options.prefix="/"] Prefixo utilizado
 * @param {string[]} [options.args=[]] Argumentos do comando (ex: [pack, author])
 * @param {string} [options.fullMessage=""] Mensagem completa da legenda
 * @returns {Object} Sessão do lote registrada
 */
export function registerMediaBatch({
  remoteJid,
  userKey,
  commandName,
  prefix = "/",
  args = [],
  fullMessage = "",
}) {
  const cleanUser = onlyNumbers(userKey);
  if (!remoteJid || !cleanUser || !commandName) return null;

  const batchKey = `${remoteJid}_${cleanUser}`;
  const now = Date.now();
  const existing = activeMediaBatches.get(batchKey);

  const session = {
    commandName,
    prefix: prefix || "/",
    args: Array.isArray(args) ? [...args] : [],
    fullMessage: fullMessage || `/${commandName}`,
    timestamp: now,
    expiresAt: now + BATCH_TTL_MS,
    count: existing ? existing.count + 1 : 1,
  };

  activeMediaBatches.set(batchKey, session);

  if (commandName !== "som" && commandName !== "figsom") {
    if (session.count === 1) {
      infoLog(
        `📦 [PACOTE DE MÍDIA] Iniciando novo pacote para ${cleanUser} no comando "${commandName}" (Chat: ${remoteJid}).`
      );
    } else {
      infoLog(
        `📦 [PACOTE DE MÍDIA] Item #${session.count} do pacote herdando comando "${commandName}" para ${cleanUser}.`
      );
    }
  }

  return session;
}

/**
 * Consulta se há um lote de mídia ativo para o remetente e renova a expiração.
 *
 * @param {Object} options
 * @param {string} options.remoteJid JID do chat
 * @param {string} options.userKey Telefone ou identificador do usuário
 * @returns {Object | null} Sessão de lote ativa ou null
 */
export function getActiveMediaBatch({ remoteJid, userKey }) {
  const cleanUser = onlyNumbers(userKey);
  if (!remoteJid || !cleanUser) return null;

  const batchKey = `${remoteJid}_${cleanUser}`;
  const session = activeMediaBatches.get(batchKey);
  if (!session) return null;

  const now = Date.now();
  if (now > session.expiresAt) {
    activeMediaBatches.delete(batchKey);
    return null;
  }

  // Renova a validade da sessão para receber os próximos itens do lote que ainda estão chegando
  session.count += 1;
  session.timestamp = now;
  session.expiresAt = now + BATCH_TTL_MS;

  if (session.commandName !== "som" && session.commandName !== "figsom") {
    infoLog(
      `📦 [PACOTE DE MÍDIA] Aplicando comando "${session.commandName}" no item #${session.count} do pacote para ${cleanUser}.`
    );
  }

  return {
    commandName: session.commandName,
    prefix: session.prefix,
    args: [...session.args],
    fullMessage: session.fullMessage,
    count: session.count,
    isBatchItem: true,
  };
}

/**
 * Pré-escaneia mensagens recebidas em um mesmo evento de upsert para detectar se algum item
 * do lote possui comando de mídia (/som ou /s) e aplicar antecipadamente.
 *
 * @param {Array<Object>} messages Lista de WAMessage
 */
export function scanUpsertMessagesForBatch(messages) {
  if (!Array.isArray(messages) || messages.length <= 1) return;

  for (const webMessage of messages) {
    try {
      const isMedia =
        baileysIs(webMessage, "image") ||
        baileysIs(webMessage, "video") ||
        baileysIs(webMessage, "sticker");

      if (!isMedia) continue;

      const data = extractDataFromMessage(webMessage);
      const cmdName = resolveMediaCommandName(data.fullMessage || data.commandName);

      if (cmdName) {
        registerMediaBatch({
          remoteJid: data.remoteJid,
          userKey: data.userPhone || data.userLid || data.remoteJid,
          commandName: cmdName,
          prefix: data.prefix,
          args: data.args,
          fullMessage: data.fullMessage,
        });
      }
    } catch {}
  }
}

/**
 * Limpa periodicamente sessões de lote expiradas da memória RAM.
 */
function cleanupExpiredBatches() {
  const now = Date.now();
  for (const [key, session] of activeMediaBatches.entries()) {
    if (now > session.expiresAt) {
      activeMediaBatches.delete(key);
    }
  }
}

let cleanupInterval = setInterval(cleanupExpiredBatches, 30_000);
if (typeof cleanupInterval.unref === "function") {
  cleanupInterval.unref();
}

/**
 * Limpa todas as sessões ativas (para testes).
 */
export function clearMediaBatches() {
  activeMediaBatches.clear();
}
