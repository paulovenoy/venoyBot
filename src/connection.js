/**
 * Script de inicialização e conexão do bot com WhatsApp via QR Code.
 * Suporta pareamento visual instantâneo (sem necessidade de digitar número ou código),
 * reconexão automática e troca fácil de número com 'npm run trocar-numero'.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import makeWASocket, {
  Browsers,
  delay,
  DisconnectReason,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  isJidBroadcast,
  isJidNewsletter,
  isJidStatusBroadcast,
  useMultiFileAuthState,
} from "baileys";
import NodeCache from "node-cache";
import { storeBounded } from "./utils/bounded-cache.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pino from "pino";
import qrcode from "qrcode-terminal";
import { PREFIX, TEMP_DIR, WAWEB_VERSION } from "./config.js";
import { load } from "./loader.js";
import { announceNewsOnce, announceReleaseBroadcastOnce } from "./news.js";
import { startFlashPromoScheduler } from "./services/flash-promo.js";
import { bindSocietyContacts, shouldSyncContactHistory, syncSocietyContacts } from "./services/society-contacts.js";
import { setActiveSocket, setLatestQr } from "./panel/api.js";
import { getSafeGroupMetadata, registerNativeGroupMetadata } from "./services/group-cache.js";
import {
  getUptimeStats,
} from "./services/uptime-monitor.js";
import { badMacHandler } from "./utils/badMacHandler.js";
import {
  bannerLog,
  errorLog,
  infoLog,
  successLog,
  warningLog,
} from "./utils/logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

const logger = pino(
  { timestamp: () => `,"time":"${new Date().toJSON()}"` },
  pino.destination(path.join(TEMP_DIR, "wa-logs.txt")),
);

logger.level = "error";

// Sem clones: evita duplicar o corpo das mensagens (maior alocador de heap do bot).
// TTL de 5min cobre o retry do Baileys (maxMsgRetryCount: 5); msgRetryCounterCache
// fica sem maxKeys porque o próprio Baileys grava nele e não pode tomar ECACHEFULL.
const MESSAGE_STORE_MAX_KEYS = 400;
const msgRetryCounterCache = new NodeCache({
  stdTTL: 300,
  checkperiod: 60,
  useClones: false,
});
const messageStore = new NodeCache({
  stdTTL: 300,
  checkperiod: 60,
  useClones: false,
  maxKeys: MESSAGE_STORE_MAX_KEYS,
});

// 🛡️ Estado global de conexão resiliente e watchdog ativo
let activeWASocket = null;
let isReconnecting = false;
let reconnectTimer = null;
let lastSocketActivityTime = Date.now();
let watchdogInterval = null;
// Backoff de handshake: evita martelar o WhatsApp a cada 5s em caso de 405/recusa,
// que é exatamente o que faz o servidor continuar recusando a conexão.
let handshakeFailureCount = 0;
let connectionConflictCount = 0;

export function updateSocketActivity() {
  lastSocketActivityTime = Date.now();
}

export function getActiveWASocket() {
  return activeWASocket;
}

/**
 * Dispara uma reconexão segura e resiliente, garantindo que
 * conexões antigas sejam limpas e nunca haja instâncias concorrentes.
 */
export function triggerSafeReconnect(delayMs = 3000, reason = "") {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  warningLog(`[RECONEXÃO SEGURA] Agendando reconexão em ${delayMs / 1000}s. Motivo: ${reason || "desconhecido"}`);

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    if (isReconnecting) return;
    isReconnecting = true;

    try {
      if (activeWASocket) {
        try {
          activeWASocket.ev?.removeAllListeners?.();
          activeWASocket.end?.(new Error("Substituído por nova conexão limpa"));
        } catch {}
      }

      infoLog("🔄 [RECONEXÃO SEGURA] Estabelecendo nova conexão limpa com o WhatsApp...");
      const newSocket = await connect();
      setActiveSocket(newSocket);
      load(newSocket);
    } catch (err) {
      errorLog(`[RECONEXÃO SEGURA] Falha ao reconectar: ${err.message}. Nova tentativa em 5 segundos...`);
      triggerSafeReconnect(5000, "Tentativa após falha");
    } finally {
      isReconnecting = false;
    }
  }, delayMs);
}

/**
 * Watchdog de Conexão Ativo (Auto-Heal Heartbeat)
 * Monitora o WebSocket e ressuscita conexões silenciosamente mortas (zombies).
 */
function initConnectionWatchdog() {
  if (watchdogInterval) return;

  watchdogInterval = setInterval(() => {
    if (!activeWASocket) return;

    const ws = activeWASocket.ws;
    const wsState = ws?.readyState;

    // readyState: 0 = CONNECTING, 1 = OPEN, 2 = CLOSING, 3 = CLOSED
    if (wsState === 3 || wsState === 2) {
      warningLog(`[WATCHDOG] WebSocket do WhatsApp em estado fechado/fechando (${wsState}). Acionando reconexão...`);
      triggerSafeReconnect(2000, "WebSocket fechado detectado pelo watchdog");
      return;
    }

    if (wsState === 1) {
      const now = Date.now();
      const idleTime = now - lastSocketActivityTime;

      // Se passou mais de 90 segundos sem atividade, envia ping silencioso
      if (idleTime > 90_000) {
        try {
          activeWASocket.sendPresenceUpdate("available").catch(() => {});
          lastSocketActivityTime = now;
        } catch {}
      }

      // Se passou mais de 4 minutos sem absolutamente nenhum dado recebido (zombie silencioso)
      if (idleTime > 240_000) {
        warningLog("[WATCHDOG] Conexão zombie detectada (sem atividade há mais de 4 minutos). Forçando reconexão limpa...");
        triggerSafeReconnect(1000, "Zombie connection timeout");
      }
    }
  }, 25_000);

  if (typeof watchdogInterval.unref === "function") {
    watchdogInterval.unref();
  }
}

function clearScreenWithBanner() {
  console.clear();
  bannerLog();
}

export async function connect() {
  const baileysFolder = path.resolve(
    __dirname,
    "..",
    "assets",
    "auth",
    "baileys",
  );
  const botPhoneFile = path.resolve(__dirname, "..", "database", "bot-phone.json");

  // Troca rápida de número via flag de inicialização
  const shouldReset =
    process.argv.includes("--reset") ||
    process.argv.includes("--trocar-numero") ||
    process.argv.includes("--novo-numero") ||
    process.argv.includes("-r");

  if (shouldReset) {
    warningLog("🔄 [TROCA DE NÚMERO] Flag detectada! Limpando sessão anterior para gerar novo QR Code...");
    try {
      if (fs.existsSync(baileysFolder)) {
        fs.rmSync(baileysFolder, { recursive: true, force: true });
      }
      if (fs.existsSync(botPhoneFile)) {
        fs.unlinkSync(botPhoneFile);
      }
      infoLog("✅ Sessão anterior removida com sucesso!");
    } catch (rmErr) {
      errorLog(`Erro ao limpar pasta de sessão: ${rmErr.message}`);
    }
  }

  const { state, saveCreds } = await useMultiFileAuthState(baileysFolder);

  let version = WAWEB_VERSION;
  try {
    // 🔑 Versão ao vivo do WhatsApp Web. O `fetchLatestBaileysVersion` lê um
    // JSON estático do repositório que costuma ficar atrasado e o WhatsApp
    // rejeita o handshake com 405 (client_too_old).
    const live = await fetchLatestWaWebVersion();
    if (live?.version) {
      version = live.version;
    }
  } catch {
    try {
      const latest = await fetchLatestBaileysVersion();
      if (latest?.version) {
        version = latest.version;
      }
    } catch {
      version = WAWEB_VERSION;
    }
  }

  let originalGroupMetadata = null;

  const socket = makeWASocket({
    version,
    logger,
    // Identidade de navegador explícita: identidades "Baileys" genéricas
    // podem ser recusadas no handshake (falha 405).
    browser: Browsers.ubuntu("Chrome"),
    defaultQueryTimeoutMs: 60_000,
    retryRequestDelayMs: 3000,
    auth: state,
    cachedGroupMetadata: async (jid) => {
      return await getSafeGroupMetadata(socket, jid, { originalGroupMetadata });
    },
    shouldIgnoreJid: (jid) =>
      isJidBroadcast(jid) || isJidStatusBroadcast(jid) || isJidNewsletter(jid),
    connectTimeoutMs: 30_000,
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

  bindSocietyContacts(socket, baileysFolder, state.keys);
  originalGroupMetadata = socket.groupMetadata.bind(socket);
  registerNativeGroupMetadata(originalGroupMetadata);

  activeWASocket = socket;
  updateSocketActivity();

  socket.ev.on("messages.upsert", ({ messages }) => {
    updateSocketActivity();
    for (const m of messages || []) {
      if (m?.key?.id && m?.message) {
        storeBounded(messageStore, m.key.id, m, MESSAGE_STORE_MAX_KEYS);
      }
    }
  });

  // Intercepta chamadas de groupMetadata contra rate-overlimit sem recursão
  socket.groupMetadata = async (jid, opts = {}) => {
    return await getSafeGroupMetadata(socket, jid, { ...opts, originalGroupMetadata });
  };

  socket.ev.on("connection.update", async (update) => {
    updateSocketActivity();
    const { connection, lastDisconnect, qr } = update;

    // Emite e renderiza o QR Code no terminal quando não autenticado
    if (qr) {
      setLatestQr(qr);
      clearScreenWithBanner();
      console.log("\n╔════════════════════════════════════════════════════════════════╗");
      console.log("║           📸 CONECTE SEU WHATSAPP PELO QR CODE                ║");
      console.log("║                                                                ║");
      console.log("║  1. Abra o WhatsApp no seu celular                             ║");
      console.log("║  2. Toque em 'Configurações' ou 'Mais opções' (3 pontinhos)    ║");
      console.log("║  3. Selecione 'Aparelhos Conectados' > 'Conectar um aparelho'  ║");
      console.log("║  4. Aponte a câmera para o QR Code abaixo:                     ║");
      console.log("╚════════════════════════════════════════════════════════════════╝\n");

      qrcode.generate(qr, { small: true });

      console.log("\n────────────────────────────────────────────────────────────────");
      console.log("⏳ Aguardando leitura do QR Code pelo celular...");
      console.log("🔄 O QR Code atualiza automaticamente quando expirar.");
      console.log("💡 Para trocar de número no futuro, use: 'npm run trocar-numero'");
      console.log("────────────────────────────────────────────────────────────────\n");
    }

    if (connection === "close") {
      const error = lastDisconnect?.error;
      const statusCode = error?.output?.statusCode;
      errorLog(`[DETALHE DESCONEXÃO] status: ${statusCode}, mensagem: ${error?.message}`);

      if (
        error?.message?.includes("Bad MAC") ||
        error?.toString()?.includes("Bad MAC")
      ) {
        errorLog("Bad MAC error na desconexão detectado");

        if (badMacHandler.handleError(error, "connection.update")) {
          if (badMacHandler.hasReachedLimit()) {
            warningLog(
              "Limite de erros Bad MAC atingido. Limpando arquivos de sessão problemáticos...",
            );
            badMacHandler.clearProblematicSessionFiles();
            badMacHandler.resetErrorCount();

            triggerSafeReconnect(1500, "Bad MAC limite atingido");
            return;
          }
        }
      }

      // Desconexão voluntária pelo celular (logout): limpa credenciais e gera novo QR Code imediatamente
      if (statusCode === DisconnectReason.loggedOut) {
        errorLog("⚠️ Bot desconectado! A sessão foi encerrada no WhatsApp.");
        warningLog("🧹 Limpando dados da sessão para permitir conexão de novo número via QR Code...");
        try {
          if (fs.existsSync(baileysFolder)) {
            fs.rmSync(baileysFolder, { recursive: true, force: true });
          }
          if (fs.existsSync(botPhoneFile)) {
            fs.unlinkSync(botPhoneFile);
          }
          infoLog("✅ Sessão limpa com sucesso!");
        } catch (cleanErr) {
          errorLog(`Erro ao limpar pasta de sessão: ${cleanErr.message}`);
        }

        triggerSafeReconnect(3000, "Logout voluntário - Gerar novo QR Code");
        return;
      }

      // Sessão assumida por outra instância (440). Reconnectar aqui só cria um
      // cabo de guerra entre as duas instâncias. Espera e desiste após 3 tentativas.
      if (statusCode === DisconnectReason.connectionReplaced) {
        connectionConflictCount += 1;

        if (connectionConflictCount >= 3) {
          errorLog(
            "🛑 Sessão assumida por outra instância (440). Encerrando as reconexões automáticas. " +
              "Feche a outra instância do bot e reinicie este processo."
          );
          return;
        }

        warningLog(
          `⚠️ Conexão substituída (440). Outra instância está usando esta mesma sessão. ` +
            `Tentando retomar em 30s (${connectionConflictCount}/3).`
        );
        triggerSafeReconnect(30_000, "Sessão substituída por outra instância (440)");
        return;
      }

      // Handshake recusado pelo servidor (405 / Connection Failure).
      // Causa típica: excesso de tentativas em pouco tempo (o bot estava
      // reconectando a cada 5s). Aplica backoff progressivo e para de martelar.
      if (statusCode === 405) {
        handshakeFailureCount += 1;
        const backoffDelays = [30_000, 60_000, 120_000, 300_000, 600_000];
        const wait =
          backoffDelays[Math.min(handshakeFailureCount - 1, backoffDelays.length - 1)];
        warningLog(
          `🚫 WhatsApp recusou o handshake (405). Tentativa ${handshakeFailureCount}. ` +
            `Aguardando ${Math.round(wait / 1000)}s antes de tentar de novo para não agravar o bloqueio.`
        );
        triggerSafeReconnect(wait, `Handshake recusado (405) — backoff ${handshakeFailureCount}`);
        return;
      }

      switch (statusCode) {
        case DisconnectReason.badSession:
          warningLog("Sessão inválida!");
          const sessionError = new Error("Bad session detected");
          if (badMacHandler.handleError(sessionError, "badSession")) {
            if (badMacHandler.hasReachedLimit()) {
              warningLog(
                "Limite de erros de sessão atingido. Limpando arquivos de sessão...",
              );
              badMacHandler.clearProblematicSessionFiles();
              badMacHandler.resetErrorCount();
            }
          }
          break;
        case DisconnectReason.connectionClosed:
          warningLog("Conexão fechada pelo servidor. Reconectando...");
          break;
        case DisconnectReason.connectionLost:
          warningLog("Conexão com a internet perdida. Reconectando...");
          break;
        case DisconnectReason.connectionReplaced:
          warningLog("Conexão substituída por outra sessão ativa!");
          break;
        case DisconnectReason.multideviceMismatch:
          warningLog("Dispositivo incompatível!");
          break;
        case DisconnectReason.forbidden:
          warningLog("Conexão proibida pelo WhatsApp!");
          break;
        case DisconnectReason.restartRequired:
          infoLog("WhatsApp solicitou reinicialização de conexão (código 515). Reconectando em 2s...");
          break;
        case DisconnectReason.unavailableService:
          warningLog("Serviço do WhatsApp temporariamente indisponível. Aguardando...");
          break;
        default:
          warningLog(`Desconexão detectada (código: ${statusCode || "desconhecido"}). Reconectando...`);
          break;
      }

      const reconnectDelay =
        statusCode === DisconnectReason.forbidden
          ? 15000
          : statusCode === DisconnectReason.restartRequired
          ? 2000
          : 5000;

      triggerSafeReconnect(reconnectDelay, `Desconexão status ${statusCode}`);
    } else if (connection === "open") {
      void syncSocietyContacts(socket, state.creds);
      handshakeFailureCount = 0;
      connectionConflictCount = 0;
      setLatestQr(null);
      clearScreenWithBanner();
      setActiveSocket(socket);
      isReconnecting = false;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      updateSocketActivity();
      initConnectionWatchdog();

      const botJid = socket?.user?.id || "";
      const botPhone = botJid.split(":")[0]?.replace(/\D/g, "") || "Desconhecido";

      // Salva o número detectado dinamicamente para consultas internas
      try {
        const dbDir = path.dirname(botPhoneFile);
        if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
        fs.writeFileSync(botPhoneFile, JSON.stringify({ phone: botPhone }, null, 2), "utf-8");
      } catch {}

      successLog(`✅ Bot iniciado e conectado com sucesso no número: +${botPhone}!`);
      infoLog("Versão do WhatsApp Web: " + version.join("."));
      const uptimeData = getUptimeStats();
      infoLog(`⏱️ Tempo Online: Iniciado em ${uptimeData.startTime}`);
      successLog(
        `✅ Estou pronto para uso! 
Verifique o prefixo, digitando a palavra "prefixo" no WhatsApp. 
O prefixo padrão definido no config.js é ${PREFIX}`,
      );
      badMacHandler.resetErrorCount();

      // Anuncia o changelog da versão uma única vez nos grupos oficiais,
      // dispara o comunicado geral da novidade e inicia o agendador da promoção.
      announceNewsOnce(socket).catch(() => {});
      announceReleaseBroadcastOnce(socket).catch(() => {});
      startFlashPromoScheduler(socket);
    } else if (connection === "connecting") {
      infoLog("Conectando ao WhatsApp...");
    }
  });

  socket.ev.on("creds.update", saveCreds);

  return socket;
}
