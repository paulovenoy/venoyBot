import { PREFIX } from "../../../config.js";
import { getSafeGroupMetadata } from "../../../services/group-cache.js";
import { onlyNumbers } from "../../../utils/index.js";

export default {
  name: "casal",
  description: "Sorteia um casal aleatório entre os membros do grupo.",
  commands: ["casal", "shippar"],
  usage: `${PREFIX}casal`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ remoteJid, socket, sendReply, sendWarningReply, sendReact }) => {
    if (!remoteJid.endsWith("@g.us")) {
      await sendWarningReply("Este comando de casal só funciona dentro de grupos de WhatsApp!");
      return;
    }

    const meta = await getSafeGroupMetadata(socket, remoteJid);
    const participants = meta?.participants || [];

    if (participants.length < 2) {
      await sendWarningReply("O grupo precisa ter no mínimo 2 participantes para formar um casal!");
      return;
    }

    await sendReact("💘");

    const pool = [...participants];
    const idx1 = Math.floor(Math.random() * pool.length);
    const member1 = pool.splice(idx1, 1)[0].id;

    const idx2 = Math.floor(Math.random() * pool.length);
    const member2 = pool[idx2].id;

    const phone1 = onlyNumbers(member1);
    const phone2 = onlyNumbers(member2);
    const lovePercent = Math.floor(Math.random() * 51) + 50; // 50% a 100%

    const message =
      `👩‍❤️‍👨 *CASAL SORTEADO DO GRUPO* 💖\n\n` +
      `🔥 O amor está no ar entre:\n` +
      `❤️ @${phone1} + @${phone2}\n\n` +
      `📊 *Nível de Química:* *${lovePercent}%*!\n` +
      `💍 Quando vai sair esse casamento? Já formam um belo par! 🥰`;

    await sendReply(message, [member1, member2]);
  },
};
