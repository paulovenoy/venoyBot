import { PREFIX } from "../../config.js";
import { InvalidParameterError, WarningError } from "../../errors/index.js";
import {
  isActiveGroupRestriction,
  updateIsActiveGroupRestriction,
} from "../../utils/database.js";

export default {
  name: "anti-sticker",
  description:
    "Ativa/desativa o recurso de anti-sticker no grupo, apagando a figurinha se estiver ativo.",
  commands: ["anti-sticker", "anti-figu", "anti-figurinha", "anti-figurinhas"],
  usage: `${PREFIX}anti-sticker 1|0 ou ${PREFIX}anti-sticker sexual on|off`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ remoteJid, isGroup, args, sendSuccessReply }) => {
    if (!isGroup) {
      throw new WarningError("Este comando só deve ser usado em grupos!");
    }
    const [filter, mode] = args.join(" ").toLowerCase().split(/\s+/);
    if (filter === "sexual") {
      if (!["on", "off"].includes(mode)) {
        throw new InvalidParameterError(`Use ${PREFIX}anti-sticker sexual on ou off.`);
      }
      updateIsActiveGroupRestriction(remoteJid, "sexual-sticker", mode === "on");
      await sendSuccessReply(`Filtro de figurinhas sexuais ${mode === "on" ? "ativado" : "desativado"}.`);
      return;
    }
    if (!args.length) {
      throw new InvalidParameterError(
        "Você precisa digitar 1 ou 0 (ligar ou desligar)!"
      );
    }
    const antiStickerOn = args[0] == "1";
    const antiStickerOff = args[0] == "0";
    if (!antiStickerOn && !antiStickerOff) {
      throw new InvalidParameterError(
        "Você precisa digitar 1 ou 0 (ligar ou desligar)!"
      );
    }
    const hasActive =
      antiStickerOn && isActiveGroupRestriction(remoteJid, "anti-sticker");
    const hasInactive =
      antiStickerOff && !isActiveGroupRestriction(remoteJid, "anti-sticker");
    if (hasActive || hasInactive) {
      throw new WarningError(
        `O recurso de anti-sticker já está ${
          antiStickerOn ? "ativado" : "desativado"
        }!`
      );
    }
    updateIsActiveGroupRestriction(remoteJid, "anti-sticker", antiStickerOn);
    const status = antiStickerOn ? "ativado" : "desativado";
    await sendSuccessReply(`Anti-sticker ${status} com sucesso!`);
  },
};
