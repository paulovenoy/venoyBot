import { PREFIX } from "../../config.js";
import {
  sendOfficialGroupVipNotice,
  getOfficialGroupId,
} from "../../services/access-control.js";

export default {
  name: "aviso-vip",
  description:
    "Envia no grupo oficial o comunicado de que somente VIPs (Plano Executive R$ 14,99+) podem usar comandos.",
  commands: ["aviso-vip", "avisovip", "aviso-oficial", "avisooficial"],
  usage: `${PREFIX}aviso-vip`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendSuccessReply, sendErrorReply, socket }) => {
    const sent = await sendOfficialGroupVipNotice(socket);
    if (sent) {
      const officialId = getOfficialGroupId();
      await sendSuccessReply(
        `📢 *Comunicado Oficial Enviado com Sucesso!*\n\nA mensagem de exclusividade para VIPs (R$ 14,99+) foi disparada no grupo oficial:\n\`${officialId}\``
      );
    } else {
      await sendErrorReply(
        "Não foi possível enviar o aviso no grupo oficial. Verifique se o bot está conectado e se o grupo oficial está configurado."
      );
    }
  },
};
