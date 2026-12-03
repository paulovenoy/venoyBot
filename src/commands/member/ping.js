/**
 * Melhorado por: Mkg
 *
 * @author Paulo Venoy / Venoy Studio
 */
import pkg from "../../../package.json" with { type: "json" };
import { PREFIX } from "../../config.js";

export default {
  name: "ping",
  description:
    "Verificar se o bot está online, o tempo de resposta, RAM, versão e atividade.",
  commands: ["ping", "pong", "status"],
  usage: `${PREFIX}ping`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendReact, startProcess, fullMessage }) => {
    const response = fullMessage.slice(1).toLowerCase().startsWith("ping")
      ? "🏓 Pong!"
      : "🏓 Online!";

    await sendReact("⚡");

    const uptime = process.uptime();
    const d = Math.floor(uptime / 86400);
    const h = Math.floor((uptime % 86400) / 3600);
    const m = Math.floor((uptime % 3600) / 60);
    const s = Math.floor(uptime % 60);
    const uptimeStr = d > 0 ? `${d}d ${h}h ${m}m ${s}s` : `${h}h ${m}m ${s}s`;

    const ping = Math.max(1, Date.now() - startProcess);
    const memoryUsage = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
    const baileysVer = pkg.dependencies?.baileys || "v7";

    await sendReply(
      `💙 *Venoy Bot v${pkg.version} — Status do Sistema*\n\n` +
      `${response}\n` +
      `⚡ *Latência:* ${ping}ms\n` +
      `⏱️ *Uptime:* ${uptimeStr}\n` +
      `💾 *RAM Em Uso:* ${memoryUsage} MB\n` +
      `💠 *Node.js:* ${process.version} | *Baileys:* ${baileysVer}`
    );
  },
};
