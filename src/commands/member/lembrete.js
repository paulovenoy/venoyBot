/**
 * Comando Lembrete: Agenda um lembrete rápido no chat atual.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { isBotChatActive } from "../../utils/database.js";

export default {
  name: "lembrete",
  description: "Agenda um lembrete rápido (ex: 10s, 5m, 2h) e te avisa no chat.",
  commands: ["lembrete", "lembrar", "alarme"],
  usage: `${PREFIX}lembrete 10m Tomar água`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    remoteJid,
    userLid,
    socket,
    sendReply,
    sendWarningReply,
    sendSuccessReact,
    webMessage,
  }) => {
    const raw = String(fullArgs || "").trim();
    const match = raw.match(/^(\d+)\s*(s|m|h)\s+(.+)$/i);

    if (!match) {
      return await sendWarningReply(
        `⏰ *USO INCORRETO!*\n\nExemplo:\n• \`${PREFIX}lembrete 10m Tomar água\`\n• \`${PREFIX}lembrete 30s Tirar do forno\`\n• \`${PREFIX}lembrete 2h Reunião\``
      );
    }

    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    const text = match[3].trim();

    const multipliers = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000 };
    const delayMs = amount * multipliers[unit];

    if (delayMs <= 0 || delayMs > 24 * 60 * 60 * 1000) {
      return await sendWarningReply(
        "⚠️ O tempo do lembrete deve ser entre 1 segundo e 24 horas."
      );
    }

    await sendSuccessReact().catch(() => {});
    await sendReply(
      `⏰ *Lembrete agendado!*\n\n📝 *Mensagem:* ${text}\n⏳ *Daqui a:* ${amount}${unit}`
    );

    setTimeout(async () => {
      if (!isBotChatActive(remoteJid, webMessage?.key?.remoteJidAlt)) return;
      try {
        const mentionJid = userLid || undefined;
        await socket.sendMessage(remoteJid, {
          text: `🔔 *LEMBRETE!*\n\n📝 ${text}`,
          ...(mentionJid ? { mentions: [mentionJid] } : {}),
        });
      } catch {}
    }, delayMs);
  },
};
