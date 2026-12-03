import { PREFIX } from "../../config.js";
import { getUptimeStats } from "../../services/uptime-monitor.js";

export default {
  name: "uptime",
  description: "Exibe o tempo de atividade (uptime), status de conexão e memória do bot.",
  commands: ["uptime", "on", "tempo-online", "status-bot"],
  usage: `${PREFIX}uptime`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendSuccessReact, startProcess }) => {
    await sendSuccessReact();

    const stats = getUptimeStats();
    const ping = Math.max(10, Date.now() - (startProcess || Date.now()));

    const message =
      `⏱️ *STATUS & UPTIME — VENOY BOT* ⏱️\n\n` +
      `🟢 *Status da Conexão:* 100% Online e Conectado\n` +
      `⏳ *Tempo Ativo:* ${stats.formatted}\n` +
      `📅 *Iniciado em:* ${stats.startTime}\n` +
      `💾 *Memória RAM:* ${stats.ramMB}\n` +
      `⚡ *Tempo de Resposta:* ${ping}ms\n\n` +
      `💙 *Venoy Studio* — @paulovenoy | venoystudio.online`;

    await sendReply(message);
  },
};
