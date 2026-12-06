/**
 * Servico de Monitoramento de Tempo de Atividade (Uptime).
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { BOT_NAME } from "../config.js";

const START_TIMESTAMP = Date.now();

export function formatUptime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts = [];
  if (days > 0) parts.push(`${days} dia${days !== 1 ? "s" : ""}`);
  if (hours > 0) parts.push(`${hours} hora${hours !== 1 ? "s" : ""}`);
  if (minutes > 0) parts.push(`${minutes} minuto${minutes !== 1 ? "s" : ""}`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds} segundo${seconds !== 1 ? "s" : ""}`);

  return parts.join(", ");
}

export function getUptimeStats() {
  const uptimeMs = Date.now() - START_TIMESTAMP;
  const startDate = new Date(START_TIMESTAMP);

  return {
    formatted: formatUptime(uptimeMs),
    rawMs: uptimeMs,
    startTime: startDate.toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "medium" }),
    botName: BOT_NAME,
    heapMB: (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2),
  };
}
