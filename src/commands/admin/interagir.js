/**
 * Comando de Controle de Interação Espontânea em Grupo.
 * Permite aos administradores ativar ou desativar o bot conversando e soltando piadas aleatórias no grupo.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import {
  activateGroupChatter,
  deactivateGroupChatter,
  isActiveGroupChatter,
} from "../../services/group-chatter.js";

export default {
  name: "interagir",
  description:
    "Ativa ou desativa a interação e piadas espontâneas do bot no grupo.",
  commands: ["interagir", "chatter", "modo-fala", "modo-conversa"],
  usage: `${PREFIX}interagir (1/0)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, sendReply, sendSuccessReact, remoteJid }) => {
    if (!args.length) {
      throw new InvalidParameterError(
        "Você precisa digitar 1 ou 0 (1 para ativar, 0 para desativar)!"
      );
    }

    const chatterOn = args[0] === "1" || args[0] === "on" || args[0] === "ativar";
    const chatterOff = args[0] === "0" || args[0] === "off" || args[0] === "desativar";

    if (!chatterOn && !chatterOff) {
      throw new InvalidParameterError(
        "Você precisa digitar 1 ou 0 (1 para ativar, 0 para desativar)!"
      );
    }

    const currentlyActive = isActiveGroupChatter(remoteJid);

    if (chatterOn && currentlyActive) {
      throw new WarningError("O modo de interação já está ativado neste grupo!");
    }

    if (chatterOff && !currentlyActive) {
      throw new WarningError("O modo de interação já está desativado neste grupo!");
    }

    if (chatterOn) {
      activateGroupChatter(remoteJid);
    } else {
      deactivateGroupChatter(remoteJid);
    }

    await sendSuccessReact();

    const statusMsg = chatterOn
      ? "ativado! O bot agora lerá conversas, responderá e soltará piadas e frases aleatórias de tempos em tempos!"
      : "desativado! O bot só responderá comandos diretos ou menções.";

    await sendReply(`🤖 Modo de interação do [VENOY] ${statusMsg}`);
  },
};
