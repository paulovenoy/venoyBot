import { PREFIX } from "../../config.js";
import { WarningError } from "../../errors/index.js";
import { setOfficialGroupId } from "../../services/access-control.js";

export default {
  name: "set-official-group",
  description: "Define o grupo atual como o grupo oficial exclusivo do bot.",
  commands: ["set-official-group", "setoficial", "definiroficial"],
  usage: `${PREFIX}set-official-group`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ remoteJid, sendSuccessReply, isGroup }) => {
    if (!isGroup) {
      throw new WarningError("Este comando deve ser usado dentro de um grupo.");
    }

    setOfficialGroupId(remoteJid);
    await sendSuccessReply(
      `✅ *Grupo Oficial Configurado!*\n\nA partir de agora, o bot funcionará gratuitamente exclusivamente neste grupo:\n*JID:* \`${remoteJid}\``
    );
  },
};
