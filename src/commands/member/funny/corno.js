import { PREFIX } from "../../../config.js";
import { onlyNumbers } from "../../../utils/index.js";

export default {
  name: "corno",
  description: "Medidor científico e satírico de porcentagem de corno.",
  commands: ["corno", "cornometro", "chifre"],
  usage: `${PREFIX}corno ou ${PREFIX}corno @membro`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ webMessage, userLid, pushName, sendReply, sendReact }) => {
    await sendReact("🦌");

    const mentioned = webMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    const target = mentioned[0] || userLid;
    const cleanNumber = onlyNumbers(target);
    const percent = Math.floor(Math.random() * 101);

    let phrase = "";
    if (percent === 0) {
      phrase = "Fiel inabalável! Nunca levou chifre na vida! 😇";
    } else if (percent < 30) {
      phrase = "Quase ileso, mas tem uma pontinha de desconfiança aí... 👀";
    } else if (percent < 70) {
      phrase = "O chifre já tá crescendo, passa de lado na porta pra não bater! 🚪🦌";
    } else {
      phrase = "O chifre é tão grande que pega sinal de Wi-Fi 5G e rádio amador! 📡🐂";
    }

    const nameDisplay = target === userLid ? (pushName ? `*${pushName}*` : "Você") : `@${cleanNumber}`;
    const text = `🦌 *MEDIDOR DE CORNO* 🦌\n\n📌 Alvo: ${nameDisplay}\n📊 Nível de Corno: *${percent}%*\n📝 *Diagnóstico:* ${phrase}`;

    await sendReply(text, [target]);
  },
};
