import { PREFIX } from "../../config.js";
import { getSafeGroupMetadata } from "../../services/group-cache.js";

export default {
  name: "hide-tag",
  description: "Este comando marcará todos do grupo",
  commands: ["hide-tag", "to-tag", "marcar", "marca", "tag-all", "hidetag"],
  usage: `${PREFIX}hidetag motivo`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendText, socket, remoteJid, sendReact, sendWarningReply }) => {
    const meta = await getSafeGroupMetadata(socket, remoteJid);
    const participants = meta?.participants || [];
    if (!participants.length) {
      await sendWarningReply("Não foi possível carregar a lista de membros no momento.");
      return;
    }
    const mentions = participants.map(({ id }) => id);
    await sendReact("📢");
    await sendText(`📢 Marcando todos!\n\n${fullArgs}`, mentions);
  },
};
