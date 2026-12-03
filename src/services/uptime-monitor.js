/**
 * Serviço de Monitoramento de Tempo de Atividade (Uptime).
 * Exibe tempo online no terminal, atualiza o título da janela do console e responde comandos de status.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { BOT_NAME } from "../config.js";

const START_TIMESTAMP = Date.now();
let monitorInterval = null;

/**
 * Formata milissegundos em texto legível em português.
 * Ex: "2 dias, 4 horas, 15 minutos e 30 segundos"
 */
export function formatUptime(ms = Date.now() - START_TIMESTAMP) {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts = [];
  if (days > 0) parts.push(`${days} dia${days > 1 ? "s" : ""}`);
  if (hours > 0) parts.push(`${hours} hora${hours > 1 ? "s" : ""}`);
  if (minutes > 0) parts.push(`${minutes} minuto${minutes > 1 ? "s" : ""}`);
  if (seconds > 0 || parts.length === 0) {
    parts.push(`${seconds} segundo${seconds > 1 ? "s" : ""}`);
  }

  if (parts.length === 1) return parts[0];
  const last = parts.pop();
  return `${parts.join(", ")} e ${last}`;
}

/**
 * Formata em formato curto. Ex: "1d 04h 32m 10s"
 */
export function formatShortUptime(ms = Date.now() - START_TIMESTAMP) {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n) => String(n).padStart(2, "0");
  if (days > 0) {
    return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
}

/**
 * Retorna estatísticas completas de tempo ativo e memória do processo.
 */
export function getUptimeStats() {
  const uptimeMs = Date.now() - START_TIMESTAMP;
  const memory = process.memoryUsage();
  const rssMB = (memory.rss / (1024 * 1024)).toFixed(1);
  const heapUsedMB = (memory.heapUsed / (1024 * 1024)).toFixed(1);

  return {
    startTime: new Date(START_TIMESTAMP).toLocaleString("pt-BR"),
    startTimestamp: START_TIMESTAMP,
    uptimeMs,
    formatted: formatUptime(uptimeMs),
    short: formatShortUptime(uptimeMs),
    ramMB: `${rssMB} MB`,
    heapMB: `${heapUsedMB} MB`,
  };
}

/**
 * Atualiza o título da janela do terminal (Windows CMD / PowerShell / Terminal).
 */
export function updateTerminalTitle(shortUptime, ramMB) {
  try {
    if (process.stdout.isTTY) {
      process.stdout.write(`\x1b]0;💙 ${BOT_NAME} | Online: ${shortUptime} | RAM: ${ramMB}\x07`);
    }
  } catch {}
}

/**
 * Inicia o monitor de terminal periódico (a cada 60 segundos).
 */
export function startUptimeTerminalMonitor(intervalMs = 60_000) {
  if (monitorInterval) return;

  // Atualiza imediatamente na inicialização
  const initialStats = getUptimeStats();
  updateTerminalTitle(initialStats.short, initialStats.ramMB);

  monitorInterval = setInterval(() => {
    try {
      const stats = getUptimeStats();
      updateTerminalTitle(stats.short, stats.ramMB);

      // Log limpo e estilizado no terminal
      console.log(
        `\x1b[36m[VENOY BOT | UPTIME]\x1b[0m ⏱️ Online há: \x1b[1m\x1b[94m${stats.formatted}\x1b[0m | 💾 RAM: \x1b[32m${stats.ramMB}\x1b[0m`
      );
    } catch {}
  }, intervalMs);

  // Não segura o event loop caso o processo queira finalizar
  if (monitorInterval?.unref) {
    monitorInterval.unref();
  }
}

export function stopUptimeTerminalMonitor() {
  if (monitorInterval) {
    clearInterval(monitorInterval);
    monitorInterval = null;
  }
}
