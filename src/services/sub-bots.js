/**
 * Serviço de Gerenciamento de Sub-Bots (Múltiplos números rodando como bot).
 * Permite que qualquer usuário transforme seu próprio número em um bot do WhatsApp
 * usando o sistema oficial de Pairing Code (Código de Pareamento de 8 dígitos).
 *
 * @author Paulo Venoy / Venoy Studio
 */
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  isJidBroadcast,
  isJidNewsletter,
  isJidStatusBroadcast,
  useMultiFileAuthState,
} from "baileys";
import NodeCache from "node-cache";
import fs from "node:fs";
import path from "node:path";
import pino from "pino";
import { ASSETS_DIR, DATABASE_DIR, TEMP_DIR, WAWEB_VERSION } from "../config.js";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { getSafeGroupMetadata } from "./group-cache.js";
import { bindSocietyContacts, shouldSyncContactHistory, syncSocietyContacts } from "./society-contacts.js";
import { onlyNumbers } from "../utils/index.js";
import { storeBounded } from "../utils/bounded-cache.js";
import { errorLog, infoLog, successLog, warningLog } from "../utils/logger.js";

const SUB_BOTS_AUTH_DIR = path.resolve(ASSETS_DIR, "auth", "sub-bots");
const SUB_BOTS_DB_FILE = path.resolve(DATABASE_DIR, "sub-bots.json");

// Mapa de sub-bots ativos em memória: phone -> { socket, info, connectedAt }
const activeSubBots = new Map();
// Mapa de sockets temporários aguardando código de pareamento: phone -> { socket, timeout }
const pendingPairings = new Map();

function ensureDirectories() {
  if (!fs.existsSync(SUB_BOTS_AUTH_DIR)) {
    fs.mkdirSync(SUB_BOTS_AUTH_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATABASE_DIR)) {
    fs.mkdirSync(DATABASE_DIR, { recursive: true });
  }
}

function readSubBotsDb() {
  try {
    ensureDirectories();
    if (!fs.existsSync(SUB_BOTS_DB_FILE)) {
      fs.writeFileSync(SUB_BOTS_DB_FILE, JSON.stringify([], null, 2), "utf8");
      return [];
    }
    return JSON.parse(fs.readFileSync(SUB_BOTS_DB_FILE, "utf8"));
  } catch {
    return [];
  }
}

function saveSubBotsDb(data) {
  try {
    ensureDirectories();
    fs.writeFileSync(SUB_BOTS_DB_FILE, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    errorLog(`Erro ao salvar sub-bots no banco: ${err.message}`);
  }
}

/**
 * Formata o código de pareamento para exibição clara com hífen no meio (ex: ABCD-1234)
 */
function formatPairingCode(code) {
  if (!code) return "";
  const clean = String(code).replace(/[^a-zA-Z0-9]/g, "");
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return clean;
}

/**
 * Inicializa e conecta uma sessão de sub-bot
 */
async function launchSubBotSession(phone, { ownerJid, mainSocket, autoReconnect = true } = {}) {
  const cleanPhone = onlyNumbers(phone);
  const sessionFolder = path.resolve(SUB_BOTS_AUTH_DIR, cleanPhone);

  if (!fs.existsSync(sessionFolder)) {
    fs.mkdirSync(sessionFolder, { recursive: true });
  }

  const { state, saveCreds } = await useMultiFileAuthState(sessionFolder);

  const subLogger = pino({ level: "silent" });
  // Sem clones + maxKeys limitado: cada sub-bot deixa de segurar o histórico
  // de mensagens em dobro nem crescer sem teto (retenção via storeBounded)
  const SUB_MESSAGE_STORE_MAX_KEYS = 200;
  const msgRetryCounterCache = new NodeCache({
    stdTTL: 300,
    checkperiod: 60,
    useClones: false,
  });
  const messageStore = new NodeCache({
    stdTTL: 300,
    checkperiod: 60,
    useClones: false,
    maxKeys: SUB_MESSAGE_STORE_MAX_KEYS,
  });

  let version = WAWEB_VERSION;
  try {
    const latest = await fetchLatestBaileysVersion();
    if (latest?.version) version = latest.version;
  } catch {}

  const subSocket = makeWASocket({
    version,
    logger: subLogger,
    defaultQueryTimeoutMs: 60_000,
    retryRequestDelayMs: 3000,
    auth: state,
    cachedGroupMetadata: async (jid) => {
      return await getSafeGroupMetadata(subSocket, jid);
    },
    shouldIgnoreJid: (jid) =>
      isJidBroadcast(jid) || isJidStatusBroadcast(jid) || isJidNewsletter(jid),
    connectTimeoutMs: 40_000,
    keepAliveIntervalMs: 25_000,
    maxMsgRetryCount: 5,
    markOnlineOnConnect: true,
    syncFullHistory: false,
    emitOwnEvents: false,
    msgRetryCounterCache,
    shouldSyncHistoryMessage: shouldSyncContactHistory,
    getMessage: async (key) => {
      const msg = messageStore.get(key.id);
      return msg?.message || undefined;
    },
  });

  bindSocietyContacts(subSocket, sessionFolder, state.keys);
  subSocket.ev.on("creds.update", saveCreds);

  subSocket.ev.on("messages.upsert", async (data) => {
    for (const m of data?.messages || []) {
      if (m?.key?.id && m?.message) {
        storeBounded(messageStore, m.key.id, m, SUB_MESSAGE_STORE_MAX_KEYS);
      }
    }

    // Processa os comandos normalmente pelo motor do bot
    const startProcess = Date.now();
    try {
      await onMessagesUpsert({
        socket: subSocket,
        messages: data.messages,
        startProcess,
      });
    } catch (err) {
      errorLog(`[SUB-BOT ${cleanPhone}] Erro ao processar mensagem: ${err.message}`);
    }
  });

  subSocket.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === "open") {
      void syncSocietyContacts(subSocket, state.creds);
      successLog(`🎉 [SUB-BOT] Número ${cleanPhone} conectado com sucesso como sub-bot!`);

      activeSubBots.set(cleanPhone, {
        socket: subSocket,
        phone: cleanPhone,
        ownerJid: ownerJid || `${cleanPhone}@s.whatsapp.net`,
        connectedAt: new Date().toISOString(),
      });

      // Limpa pendência de pareamento
      pendingPairings.delete(cleanPhone);

      // Atualiza banco persistente
      const db = readSubBotsDb();
      const existingIdx = db.findIndex((s) => s.phone === cleanPhone);
      const subInfo = {
        phone: cleanPhone,
        ownerJid: ownerJid || `${cleanPhone}@s.whatsapp.net`,
        connectedAt: new Date().toISOString(),
        status: "active",
      };

      if (existingIdx !== -1) {
        db[existingIdx] = subInfo;
      } else {
        db.push(subInfo);
      }
      saveSubBotsDb(db);

      // Notifica o usuário no WhatsApp que o sub-bot está online e ativo
      const targetJid = ownerJid || `${cleanPhone}@s.whatsapp.net`;
      try {
        await subSocket.sendMessage(targetJid, {
          text:
            `🤖 *VENOY BOT ATIVADO NO SEU NÚMERO!*\n\n` +
            `✅ Seu WhatsApp agora é um bot oficial ativo 24h!\n\n` +
            `🔥 *Comandos liberados:*\n` +
            `• */s* ou */fig* — Criar figurinhas\n` +
            `• */som* — Figurinha animada com som\n` +
            `• */voz <texto>* — Mensagem falada com áudio nativo\n` +
            `• */venoy <texto>* — IA Inteligente\n` +
            `• */menu* — Ver todos os 169 comandos\n\n` +
            `💡 Para desconectar a qualquer momento, digite */desconectar*`,
        });
      } catch {}
    }

    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

      warningLog(
        `[SUB-BOT ${cleanPhone}] Conexão fechada (Código: ${statusCode}). Reconectar: ${shouldReconnect}`
      );

      activeSubBots.delete(cleanPhone);

      if (statusCode === DisconnectReason.loggedOut) {
        // Usuário desconectou pelo celular: limpa sessão
        try {
          if (fs.existsSync(sessionFolder)) {
            fs.rmSync(sessionFolder, { recursive: true, force: true });
          }
        } catch {}

        const db = readSubBotsDb().filter((s) => s.phone !== cleanPhone);
        saveSubBotsDb(db);
      } else if (shouldReconnect && autoReconnect) {
        setTimeout(() => {
          infoLog(`[SUB-BOT ${cleanPhone}] Tentando reconectar...`);
          launchSubBotSession(cleanPhone, { ownerJid, mainSocket, autoReconnect });
        }, 5000);
      }
    }
  });

  return subSocket;
}

/**
 * Solicita um código de pareamento oficial para o número do usuário
 *
 * @param {string} rawPhone - Telefone com DDD (ex: 5511999999999)
 * @param {string} ownerJid - JID de quem solicitou
 * @param {Object} mainSocket - Socket do bot principal
 * @returns {Promise<{ pairingCode: string, cleanPhone: string }>}
 */
export async function requestSubBotPairing(rawPhone, ownerJid, mainSocket) {
  let cleanPhone = onlyNumbers(rawPhone);

  // Adiciona DDI do Brasil (55) caso falte
  if (cleanPhone.length === 10 || cleanPhone.length === 11) {
    cleanPhone = `55${cleanPhone}`;
  }

  if (cleanPhone.length < 12 || cleanPhone.length > 14) {
    throw new Error(
      `Número de telefone inválido: "${rawPhone}". Digite com DDD (Ex: 5511999999999).`
    );
  }

  // Se já existe sub-bot ativo para este número, encerra primeiro
  if (activeSubBots.has(cleanPhone)) {
    await disconnectSubBot(cleanPhone);
  }

  // Limpa tentativa pendente anterior se houver
  if (pendingPairings.has(cleanPhone)) {
    const existing = pendingPairings.get(cleanPhone);
    try {
      existing.socket?.end();
    } catch {}
    pendingPairings.delete(cleanPhone);
  }

  // Cria pasta de sessão limpa para pareamento
  const sessionFolder = path.resolve(SUB_BOTS_AUTH_DIR, cleanPhone);
  if (fs.existsSync(sessionFolder)) {
    try {
      fs.rmSync(sessionFolder, { recursive: true, force: true });
    } catch {}
  }
  fs.mkdirSync(sessionFolder, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(sessionFolder);
  const subLogger = pino({ level: "silent" });

  let version = WAWEB_VERSION;
  try {
    const latest = await fetchLatestBaileysVersion();
    if (latest?.version) version = latest.version;
  } catch {}

  const subSocket = makeWASocket({
    version,
    logger: subLogger,
    auth: state,
    printQRInTerminal: false,
    markOnlineOnConnect: true,
    connectTimeoutMs: 60_000,
  });

  subSocket.ev.on("creds.update", saveCreds);

  // Aguarda 3 segundos para o socket inicializar antes de pedir o pairing code
  await new Promise((r) => setTimeout(r, 3000));

  let rawCode = "";
  try {
    rawCode = await subSocket.requestPairingCode(cleanPhone);
  } catch (err) {
    try {
      subSocket.end();
    } catch {}
    throw new Error(`Falha ao gerar código de pareamento: ${err.message}`);
  }

  const formattedCode = formatPairingCode(rawCode);

  // Registra listener para quando o usuário digitar o código no WhatsApp
  subSocket.ev.on("connection.update", async (update) => {
    const { connection } = update;
    if (connection === "open") {
      // Pareou com sucesso! Passa a sessão para o ciclo de vida completo
      try {
        subSocket.end();
      } catch {}
      pendingPairings.delete(cleanPhone);
      await launchSubBotSession(cleanPhone, { ownerJid, mainSocket });
    }
  });

  // Timeout de 2 minutos para expirar o código pendente
  const timeout = setTimeout(() => {
    if (pendingPairings.has(cleanPhone)) {
      try {
        const item = pendingPairings.get(cleanPhone);
        item?.socket?.end();
      } catch {}
      pendingPairings.delete(cleanPhone);
    }
  }, 120_000);

  pendingPairings.set(cleanPhone, { socket: subSocket, timeout });

  return {
    pairingCode: formattedCode,
    rawCode,
    cleanPhone,
  };
}

/**
 * Desconecta e remove a sessão de um sub-bot
 */
export async function disconnectSubBot(phone) {
  const cleanPhone = onlyNumbers(phone);
  let removed = false;

  if (activeSubBots.has(cleanPhone)) {
    const item = activeSubBots.get(cleanPhone);
    try {
      item.socket?.logout?.().catch(() => {});
      item.socket?.end?.();
    } catch {}
    activeSubBots.delete(cleanPhone);
    removed = true;
  }

  if (pendingPairings.has(cleanPhone)) {
    const item = pendingPairings.get(cleanPhone);
    try {
      clearTimeout(item.timeout);
      item.socket?.end?.();
    } catch {}
    pendingPairings.delete(cleanPhone);
  }

  // Remove a pasta de sessão
  const sessionFolder = path.resolve(SUB_BOTS_AUTH_DIR, cleanPhone);
  if (fs.existsSync(sessionFolder)) {
    try {
      fs.rmSync(sessionFolder, { recursive: true, force: true });
      removed = true;
    } catch {}
  }

  // Atualiza banco
  const db = readSubBotsDb().filter((s) => s.phone !== cleanPhone);
  saveSubBotsDb(db);

  return removed;
}

/**
 * Retorna o status de um sub-bot por telefone
 */
export function getSubBotStatus(phone) {
  const cleanPhone = onlyNumbers(phone);
  const active = activeSubBots.get(cleanPhone);
  if (active) {
    return {
      connected: true,
      phone: cleanPhone,
      connectedAt: active.connectedAt,
    };
  }

  const db = readSubBotsDb();
  const found = db.find((s) => s.phone === cleanPhone);
  return {
    connected: false,
    phone: cleanPhone,
    lastSeen: found?.connectedAt || null,
  };
}

/**
 * Retorna a lista de todos os sub-bots registrados e ativos
 */
export function listSubBots() {
  const db = readSubBotsDb();
  return db.map((sub) => ({
    ...sub,
    online: activeSubBots.has(sub.phone),
  }));
}

/**
 * Inicializa e reconecta automaticamente todos os sub-bots salvos no banco.
 * Chamado durante o boot do bot principal (em index.js ou loader.js).
 */
export async function initSubBotsManager(mainSocket) {
  ensureDirectories();
  const db = readSubBotsDb();

  if (!db || !db.length) {
    infoLog("ℹ️ [SUB-BOTS] Nenhum sub-bot cadastrado para reconectar.");
    return;
  }

  infoLog(`🔄 [SUB-BOTS] Reconectando ${db.length} sub-bot(s) salvos...`);

  for (const sub of db) {
    try {
      const sessionFolder = path.resolve(SUB_BOTS_AUTH_DIR, sub.phone);
      if (fs.existsSync(sessionFolder)) {
        await launchSubBotSession(sub.phone, {
          ownerJid: sub.ownerJid,
          mainSocket,
          autoReconnect: true,
        });
        infoLog(`✅ [SUB-BOT] Sessão restaurada para: ${sub.phone}`);
      }
    } catch (err) {
      errorLog(`❌ [SUB-BOT] Falha ao restaurar ${sub.phone}: ${err.message}`);
    }
  }
}
