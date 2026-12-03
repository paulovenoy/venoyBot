import { PREFIX } from "../../../config.js";
import { onlyNumbers } from "../../../utils/index.js";

export default {
  name: "gadometro",
  description: "Mede o nível de gado e bajulação de alguém.",
  commands: ["gadometro", "gado", "gadisse"],
  usage: `${PREFIX}gadometro ou ${PREFIX}gadometro @membro`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ webMessage, userLid, pushName, sendReply, sendReact }) => {
    await sendReact("🐃");

    const mentioned = webMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    const target = mentioned[0] || userLid;
    const cleanNumber = onlyNumbers(target);
    const percent = Math.floor(Math.random() * 101);

    let phrase = "";
    if (percent < 20) {
      phrase = "Coração de pedra, postura inabalável! 💪";
    } else if (percent < 60) {
      phrase = "Manda bom dia todo dia e curte story de comida... Tá no caminho! ☕";
    } else if (percent < 90) {
      phrase = "Gado de elite! Paga lanche, empresta cartão e ainda agradece! 🍔";
    } else {
      phrase = "Muuuuuu! O pasto inteiro se curva perante a sua gadisse suprema! 🌾🐃";
    }

    const nameDisplay = target === userLid ? (pushName ? `*${pushName}*` : "Você") : `@${cleanNumber}`;
    const text = `🐃 *GADÔMETRO OFICIAL* 🐃\n\n📌 Alvo: ${nameDisplay}\n📊 Nível de Gado: *${percent}%*\n📝 *Situação:* ${phrase}`;

    await sendReply(text, [target]);
  },
};
