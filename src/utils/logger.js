/**
 * Logs
 *
 * @author Paulo Venoy
 */
import fs from "node:fs";
import path from "node:path";
import pkg from "../../package.json" with { type: "json" };
import { TEMP_DIR } from "../config.js";

const memoryLogs = [];
const MAX_MEMORY_LOGS = 250;

function pushMemoryLog(level, message) {
  const cleanMsg = typeof message === "object" ? JSON.stringify(message) : String(message);
  memoryLogs.push({
    time: new Date().toLocaleTimeString("pt-BR"),
    timestamp: new Date().toISOString(),
    level,
    message: cleanMsg,
  });
  if (memoryLogs.length > MAX_MEMORY_LOGS) {
    memoryLogs.shift();
  }
}

export function getRecentLogs(limit = 100) {
  if (memoryLogs.length > 0) {
    return memoryLogs.slice(-limit);
  }
  try {
    const logPath = path.join(TEMP_DIR, "bot-output.log");
    if (!fs.existsSync(logPath)) return [];
    // Lê apenas a cauda do arquivo (máx. 128KB) em vez do arquivo inteiro:
    // evita picos de heap quando o log cresce ao longo de dias.
    const content = readLogTail(logPath, 128 * 1024);
    const lines = content.trim().split("\n").filter(Boolean);
    return lines.slice(-limit).map((l) => {
      const match = l.match(/^\[(.*?)\]\s*\[(.*?)\]\s*(.*)$/);
      if (match) {
        return {
          time: new Date(match[1]).toLocaleTimeString("pt-BR") || match[1],
          timestamp: match[1],
          level: match[2],
          message: match[3],
        };
      }
      return { time: new Date().toLocaleTimeString("pt-BR"), timestamp: new Date().toISOString(), level: "INFO", message: l };
    });
  } catch {
    return [];
  }
}

export function clearRecentLogs() {
  memoryLogs.length = 0;
}

function writeToLogFile(prefix, message) {
  try {
    if (!fs.existsSync(TEMP_DIR)) {
      fs.mkdirSync(TEMP_DIR, { recursive: true });
    }
    const logPath = path.join(TEMP_DIR, "bot-output.log");
    const cleanMsg = typeof message === "object" ? JSON.stringify(message) : String(message);
    const line = `[${new Date().toISOString()}] ${prefix} ${cleanMsg}\n`;
    // Escritas serializadas: garante que a rotação nunca misture conteúdo antigo com novo
    logWriteChain = logWriteChain
      .then(() => fs.promises.appendFile(logPath, line, "utf8"))
      .then(() => {
        logBytesAppended += Buffer.byteLength(line, "utf8");
        if (logBytesAppended >= MAX_LOG_FILE_BYTES) {
          rotateLogIfNeeded(logPath);
        }
      })
      .catch(() => {});
  } catch {}
}

// Rotação do bot-output.log: mantém o arquivo pequeno (disco e leitura do painel)
const MAX_LOG_FILE_BYTES = 512 * 1024; // 512KB
const LOG_TAIL_KEEP_BYTES = 64 * 1024; // 64KB de cauda preservados
let logWriteChain = Promise.resolve();
let logBytesAppended = 0;

/**
 * Lê apenas os últimos `maxBytes` de um arquivo, cortando a primeira linha parcial.
 *
 * @param {string} filePath
 * @param {number} maxBytes
 * @returns {string}
 */
function readLogTail(filePath, maxBytes) {
  const fd = fs.openSync(filePath, "r");
  try {
    const stat = fs.fstatSync(fd);
    const start = Math.max(0, stat.size - maxBytes);
    const length = stat.size - start;
    if (length <= 0) return "";
    const buf = Buffer.alloc(length);
    fs.readSync(fd, buf, 0, length, start);
    let text = buf.toString("utf8");
    if (start > 0) {
      const nl = text.indexOf("\n");
      if (nl !== -1) text = text.slice(nl + 1);
    }
    return text;
  } finally {
    fs.closeSync(fd);
  }
}

function rotateLogIfNeeded(logPath) {
  try {
    if (!fs.existsSync(logPath)) return;
    const text = readLogTail(logPath, LOG_TAIL_KEEP_BYTES);
    fs.writeFileSync(logPath, text, "utf8");
    logBytesAppended = Buffer.byteLength(text, "utf8");
  } catch {}
}

export function sayLog(message) {
  console.log("\x1b[36m[VENOY BOT | TALK]\x1b[0m", message);
  pushMemoryLog("TALK", message);
  writeToLogFile("[TALK]", message);
}

export function inputLog(message) {
  console.log("\x1b[30m[VENOY BOT | INPUT]\x1b[0m", message);
  pushMemoryLog("INPUT", message);
  writeToLogFile("[INPUT]", message);
}

export function infoLog(message) {
  console.log("\x1b[34m[VENOY BOT | INFO]\x1b[0m", message);
  pushMemoryLog("INFO", message);
  writeToLogFile("[INFO]", message);
}

export function successLog(message) {
  console.log("\x1b[94m[VENOY BOT | SUCCESS]\x1b[0m", message);
  pushMemoryLog("SUCCESS", message);
  writeToLogFile("[SUCCESS]", message);
}

export function errorLog(message) {
  console.log("\x1b[31m[VENOY BOT | ERROR]\x1b[0m", message);
  pushMemoryLog("ERROR", message);
  writeToLogFile("[ERROR]", message);
}

export function warningLog(message) {
  console.log("\x1b[33m[VENOY BOT | WARNING]\x1b[0m", message);
  pushMemoryLog("WARNING", message);
  writeToLogFile("[WARNING]", message);
}

export function bannerLog() {
  console.log(`\x1b[36m░█░█░█▀▀░█▀█░█▀█░█░█░░░█▀▄░█▀█░▀█▀\x1b[0m`);
  console.log(`\x1b[34m░▀▄▀░█▀▀░█░█░█░█░░█░░░░█▀▄░█░█░░█░\x1b[0m`);
  console.log(`\x1b[36m░░▀░░▀▀▀░▀░▀░▀▀▀░░▀░░░░▀▀░░▀▀▀░░▀░\x1b[0m`);
  console.log(`\x1b[94m💙 VENOY BOT - Versão: \x1b[0m${pkg.version}\n`);
}

