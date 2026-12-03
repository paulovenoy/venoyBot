import { PREFIX } from "../../../config.js";
import { getSafeGroupMetadata } from "../../../services/group-cache.js";
import { onlyNumbers } from "../../../utils/index.js";

export default {
  name: "top5",
  description: "Cria um ranking Top 5 aleatório e divertido de membros do grupo para qualquer tema.",
  commands: ["top5", "ranking-tema"],
  usage: `${PREFIX}top5 <tema> (Ex: ${PREFIX}top5 mais dorminhocos)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, remoteJid, socket, sendReply, sendWarningReply, sendReact }) => {
    if (!remoteJid.endsWith("@g.us")) {
      await sendWarningReply("Este comando de ranking só funciona em grupos de WhatsApp!");
      return;
    }

    const theme = (fullArgs || "").trim();
    if (!theme) {
      await sendWarningReply(`Envie o tema do Top 5!\n\n👉 *Exemplo:* \`${PREFIX}top5 mais engraçados\` ou \`${PREFIX}top5 mais viciados no WhatsApp\``);
      return;
    }

    const meta = await getSafeGroupMetadata(socket, remoteJid);
    const participants = meta?.participants || [];

    if (participants.length < 5) {
      await sendWarningReply("O grupo precisa ter no mínimo 5 membros para gerar um Top 5!");
      return;
    }

    await sendReact("🏆");

    const pool = [...participants];
    const medals = ["🥇 1º Lugar:", "🥈 2º Lugar:", "🥉 3º Lugar:", "🏅 4º Lugar:", "🎖️ 5º Lugar:"];
    const mentions = [];
    let text = `🏆 *TOP 5 DO GRUPO — ${theme.toUpperCase()}* 🏆\n\n`;

    for (let i = 0; i < 5; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      const chosen = pool.splice(idx, 1)[0].id;
      mentions.push(chosen);
      text += `${medals[i]} @${onlyNumbers(chosen)}\n`;
    }

    text += "\nConcordam ou não com esse pódio? 👀🔥";
    await sendReply(text, mentions);
  },
};
