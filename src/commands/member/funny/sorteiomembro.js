import { PREFIX } from "../../../config.js";
import { getSafeGroupMetadata } from "../../../services/group-cache.js";
import { onlyNumbers } from "../../../utils/index.js";

export default {
  name: "sorteiomembro",
  description: "Sorteia um membro aleatório entre todos os participantes do grupo.",
  commands: ["sorteiomembro", "sorteio-membro", "sortearmembro"],
  usage: `${PREFIX}sorteiomembro`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ remoteJid, socket, sendReply, sendWarningReply, sendReact }) => {
    if (!remoteJid.endsWith("@g.us")) {
      await sendWarningReply("Este comando de sorteio só funciona em grupos de WhatsApp!");
      return;
    }

    const meta = await getSafeGroupMetadata(socket, remoteJid);
    const participants = meta?.participants || [];

    if (!participants.length) {
      await sendWarningReply("Não foi possível carregar a lista de membros do grupo.");
      return;
    }

    await sendReact("🎯");

    const winner = participants[Math.floor(Math.random() * participants.length)];
    const cleanNumber = onlyNumbers(winner.id);

    await sendReply(`🎯 *SORTEIO DE MEMBRO DO GRUPO* 🏆\n\n✨ E o grande sorteado(a) da vez foi:\n👉 @${cleanNumber}! Parabéns! 👏🎉`, [winner.id]);
  },
};
