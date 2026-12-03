import { PREFIX } from "../../../config.js";
import { onlyNumbers } from "../../../utils/index.js";

export default {
  name: "bafometro",
  description: "Mede o teor alcoólico e estado de embriaguez.",
  commands: ["bafometro", "alcool", "bebado", "etiloteste"],
  usage: `${PREFIX}bafometro ou ${PREFIX}bafometro @membro`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ webMessage, userLid, pushName, sendReply, sendReact }) => {
    await sendReact("🍺");

    const mentioned = webMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    const target = mentioned[0] || userLid;
    const cleanNumber = onlyNumbers(target);
    const percent = Math.floor(Math.random() * 101);

    let phrase = "";
    if (percent < 15) {
      phrase = "Só na água mineral com gás! 100% sóbrio! 💧";
    } else if (percent < 50) {
      phrase = "Tomou uma cervejinha gelada, tá alegre e conversador! 🍻";
    } else if (percent < 85) {
      phrase = "Já tá ligando pro ex e mandando áudio de 5 minutos cantando pagode! 🎤🥴";
    } else {
      phrase = "Perdeu o rumo de casa, tá abraçado no poste chamando de meu amor! 🍾😵";
    }

    const nameDisplay = target === userLid ? (pushName ? `*${pushName}*` : "Você") : `@${cleanNumber}`;
    const text = `🍺 *BAFÔMETRO DO GRUPO* 🍺\n\n📌 Alvo: ${nameDisplay}\n🩸 Teor Alcoólico: *${percent}%*\n📝 *Estado:* ${phrase}`;

    await sendReply(text, [target]);
  },
};
