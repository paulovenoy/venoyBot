import { PREFIX } from "../../../config.js";
import { onlyNumbers } from "../../../utils/index.js";

export default {
  name: "par",
  description: "Mede a compatibilidade amorosa e química entre duas pessoas mencionadas.",
  commands: ["par", "compatibilidade", "ship"],
  usage: `${PREFIX}par @pessoa1 @pessoa2`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ webMessage, remoteJid, sendReply, sendWarningReply, sendReact }) => {
    const mentioned = webMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];

    if (mentioned.length < 2) {
      await sendWarningReply(`Marque 2 pessoas para medir a compatibilidade!\n\n👉 *Exemplo:* \`${PREFIX}par @membro1 @membro2\``);
      return;
    }

    await sendReact("💞");

    const m1 = mentioned[0];
    const m2 = mentioned[1];
    const p1 = onlyNumbers(m1);
    const p2 = onlyNumbers(m2);

    const percent = Math.floor(Math.random() * 101);

    let status = "";
    if (percent >= 80) {
      status = "🔥 *Almas Gêmeas!* Casamento marcado e padrinhos prontos!";
    } else if (percent >= 50) {
      status = "✨ *Tem futuro!* Um chamego e uma conversa boa resolvem.";
    } else if (percent >= 25) {
      status = "👀 *Zona de Amizade!* Melhor manter só no café mesmo.";
    } else {
      status = "⚡ *Perigo!* Se juntar dá faísca e discussão na hora!";
    }

    const message =
      `💞 *TESTE DE COMPATIBILIDADE* 💞\n\n` +
      `👤 @${p1} ➕ @${p2}\n\n` +
      `📊 *Compatibilidade:* *${percent}%*\n` +
      `📝 *Veredito:* ${status}`;

    await sendReply(message, [m1, m2]);
  },
};
