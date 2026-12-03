/**
 * Serviço de limpeza automática de arquivos temporários, logs e conversas antigas.
 * Garante que mídias geradas não acumulem no disco e que o cache do WhatsApp permaneça limpo.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { BOT_LID, DATABASE_DIR, OWNER_LID, TEMP_DIR } from "../config.js";
import { errorLog, infoLog, successLog, warningLog } from "../utils/logger.js";
import { onlyNumbers } from "../utils/index.js";

const CHAT_ACTIVITY_FILE = path.resolve(DATABASE_DIR, "chat-activity.json");
const WA_LOGS_FILE = path.resolve(TEMP_DIR, "wa-logs.txt");
const PROTECTED_FILES = new Set(["bot.pid", "wa-logs.txt"]);

const MEDIA_EXTENSIONS = new Set([
  ".webp",
  ".mp4",
  ".ogg",
  ".mp3",
  ".png",
  ".jpg",
  ".jpeg",
  ".aac",
  ".gif",
]);

let memoryChatActivity = null;
let saveActivityTimeout = null;
let autoCleanerStarted = false;

function readJsonSafe(filePath, defaultValue) {
  try {
    if (!fs.existsSync(filePath)) {
      return defaultValue;
    }
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return defaultValue;
  }
}

function writeJsonSafe(filePath, data) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    warningLog(`Erro ao gravar ${filePath}: ${err.message}`);
  }
}

function getChatActivityMap() {
  if (memoryChatActivity) {
    return memoryChatActivity;
  }
  const loaded = readJsonSafe(CHAT_ACTIVITY_FILE, {});
  memoryChatActivity = new Map(Object.entries(loaded));
  return memoryChatActivity;
}

/**
 * Registra a última atividade de um chat privado.
 */
export function recordChatActivity(jid) {
  if (!jid || jid.endsWith("@g.us") || jid.endsWith("@broadcast")) {
    return;
  }

  const map = getChatActivityMap();
  map.set(jid, Date.now());

  if (saveActivityTimeout) {
    clearTimeout(saveActivityTimeout);
  }

  saveActivityTimeout = setTimeout(() => {
    try {
      const plainObj = Object.fromEntries(map);
      writeJsonSafe(CHAT_ACTIVITY_FILE, plainObj);
    } catch (e) {
      warningLog(`Erro ao persistir atividade de chats: ${e.message}`);
    }
  }, 10_000);

  if (typeof saveActivityTimeout.unref === "function") {
    saveActivityTimeout.unref();
  }
}

/**
 * Remove arquivos temporários de mídia do diretório assets/temp/.
 * @param {number} maxAgeMs Idade máxima em milissegundos para exclusão (padrão: 60s). Se 0, apaga todos os arquivos de mídia.
 */
export function cleanTempMediaFiles(maxAgeMs = 60_000) {
  if (!fs.existsSync(TEMP_DIR)) {
    return { deletedFiles: 0, freedBytes: 0, freedMb: "0.00" };
  }

  let deletedFiles = 0;
  let freedBytes = 0;
  const now = Date.now();

  try {
    const entries = fs.readdirSync(TEMP_DIR, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isFile()) continue;

      const fileName = entry.name;
      if (PROTECTED_FILES.has(fileName)) continue;

      const ext = path.extname(fileName).toLowerCase();
      const isMedia =
        MEDIA_EXTENSIONS.has(ext) ||
        fileName.startsWith("venoy_temp_") ||
        fileName.startsWith("input") ||
        /^[0-9]+\.(png|jpg|webp|mp4|ogg|mp3|aac)$/i.test(fileName);

      if (!isMedia) continue;

      const fullPath = path.join(TEMP_DIR, fileName);

      try {
        const stats = fs.statSync(fullPath);
        const age = now - stats.mtimeMs;

        if (maxAgeMs === 0 || age >= maxAgeMs) {
          freedBytes += stats.size;
          fs.unlinkSync(fullPath);
          deletedFiles++;
        }
      } catch (err) {
        // Ignora arquivos que possam estar em uso no exato instante
      }
    }
  } catch (err) {
    warningLog(`Erro ao escanear pasta temp para limpeza: ${err.message}`);
  }

  const freedMb = (freedBytes / (1024 * 1024)).toFixed(2);
  return { deletedFiles, freedBytes, freedMb };
}

/**
 * Rotaciona o arquivo de logs para que não ultrapasse o tamanho limite.
 */
export function rotateLogsFile(maxSizeBytes = 2 * 1024 * 1024) {
  if (!fs.existsSync(WA_LOGS_FILE)) {
    return false;
  }

  try {
    const stats = fs.statSync(WA_LOGS_FILE);
    if (stats.size > maxSizeBytes) {
      const buffer = fs.readFileSync(WA_LOGS_FILE);
      const keepBytes = 250 * 1024; // Mantém os últimos 250 KB
      const sliceStart = Math.max(0, buffer.length - keepBytes);
      const preserved = buffer.subarray(sliceStart);

      const header = Buffer.from(
        `\n--- [LOG ROTACIONADO AUTOMATICAMENTE PELO VENOY BOT EM ${new Date().toISOString()}] ---\n`,
        "utf-8"
      );

      fs.writeFileSync(WA_LOGS_FILE, Buffer.concat([header, preserved]));
      infoLog("Arquivo de logs rotacionado com sucesso (tamanho excedeu 2MB).");
      return true;
    }
  } catch (err) {
    warningLog(`Erro ao rotacionar log: ${err.message}`);
  }

  return false;
}

/**
 * Limpa ou apaga conversas antigas inativas de usuários privados para desocupar o cache do WhatsApp.
 * NUNCA apaga grupos ou conversas com o dono.
 */
export async function cleanOldChats(socket, options = {}) {
  const maxAgeHours = options.maxAgeHours || 24;
  const maxAgeMs = maxAgeHours * 60 * 60 * 1000;
  const now = Date.now();

  const ownerClean = onlyNumbers(OWNER_LID || "");
  const botClean = onlyNumbers(BOT_LID || "");
  const protectedJids = new Set([
    OWNER_LID,
    BOT_LID,
    `${ownerClean}@s.whatsapp.net`,
    `${ownerClean}@lid`,
    `${botClean}@s.whatsapp.net`,
    `${botClean}@lid`,
  ]);

  const map = getChatActivityMap();
  const candidates = [];

  for (const [jid, lastActive] of map.entries()) {
    if (jid.endsWith("@g.us")) continue;
    if (protectedJids.has(jid)) continue;

    if (now - lastActive >= maxAgeMs) {
      candidates.push(jid);
    }
  }

  if (candidates.length === 0) {
    return { cleanedCount: 0 };
  }

  let cleanedCount = 0;

  for (const jid of candidates) {
    try {
      if (typeof socket?.chatModify === "function") {
        // Envia instrução ao WhatsApp para limpar o histórico do chat privado
        await socket.chatModify(
          {
            clear: {
              messages: [],
            },
          },
          jid
        );
      }

      map.delete(jid);
      cleanedCount++;
    } catch (err) {
      // Se falhar a limpeza remota, apenas remove do mapa local para não travar
      map.delete(jid);
    }
  }

  try {
    const plainObj = Object.fromEntries(map);
    writeJsonSafe(CHAT_ACTIVITY_FILE, plainObj);
  } catch {}

  if (cleanedCount > 0) {
    infoLog(
      `Limpeza de cache: ${cleanedCount} conversa(s) privada(s) inativa(s) limpa(s).`
    );
  }

  return { cleanedCount };
}

/**
 * Inicia o ciclo periódico de auto-limpeza em segundo plano.
 */
export function startAutoCleaner(socket) {
  // Evita empilhar intervalos a cada reconexão do WhatsApp.
  if (autoCleanerStarted) {
    return;
  }
  autoCleanerStarted = true;

  // 1. Limpeza imediata no boot (apaga mídias residuais anteriores)
  const initialCleanup = cleanTempMediaFiles(0);
  if (initialCleanup.deletedFiles > 0) {
    successLog(
      `[AUTO-CLEANER] Limpeza inicial: ${initialCleanup.deletedFiles} mídias apagadas (${initialCleanup.freedMb} MB liberados).`
    );
  }

  rotateLogsFile();

  // 2. Intervalo a cada 5 minutos para limpar mídias temporárias com mais de 1 minuto
  setInterval(() => {
    try {
      const result = cleanTempMediaFiles(60_000);
      if (result.deletedFiles > 0) {
        infoLog(
          `[AUTO-CLEANER] ${result.deletedFiles} arquivos de mídia temporária apagados (${result.freedMb} MB liberados).`
        );
      }
    } catch (e) {
      warningLog(`[AUTO-CLEANER] Erro no ciclo de mídias: ${e.message}`);
    }
  }, 5 * 60 * 1000);

  // 3. Intervalo a cada 30 minutos para rotacionar wa-logs.txt se passar de 2MB
  setInterval(() => {
    try {
      rotateLogsFile();
    } catch {}
  }, 30 * 60 * 1000);

  // 4. Intervalo a cada 6 horas para limpar conversas privadas inativas há mais de 24 horas
  setInterval(async () => {
    try {
      if (socket) {
        await cleanOldChats(socket, { maxAgeHours: 24 });
      }
    } catch (e) {
      warningLog(`[AUTO-CLEANER] Erro no ciclo de conversas: ${e.message}`);
    }
  }, 6 * 60 * 60 * 1000);

  infoLog(
    "💙 [AUTO-CLEANER] Serviço de limpeza contínua de mídias e cache iniciado com sucesso."
  );
}
