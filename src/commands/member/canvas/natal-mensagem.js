/**
 * Comando /natal-mensagem: coloca um gorro de Natal e uma mensagem de
 * Feliz Natal (padrão ou personalizada) na foto enviada ou marcada.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { applyChristmasEffect } from "../../../services/natal.js";
import { getRandomNumber } from "../../../utils/index.js";

export default {
  name: "natal-mensagem",
  description:
    "Coloca um gorro de Natal e uma mensagem de Feliz Natal na foto enviada ou respondida.",
  commands: ["natal-mensagem", "natalmensagem", "natalmsg", "feliznatal"],
  usage: `${PREFIX}natal-mensagem [mensagem opcional] (na legenda da foto ou respondendo uma foto)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    isImage,
    fullArgs,
    downloadImage,
    sendSuccessReact,
    sendWaitReact,
    sendImageFromFile,
    sendErrorReply,
    webMessage,
  }) => {
    if (!isImage) {
      throw new InvalidParameterError(
        `Você precisa enviar uma foto com ${PREFIX}natal-mensagem na legenda ou responder a uma foto!`
      );
    }

    await sendWaitReact();

    const fileName = `natal_msg_in_${Date.now()}_${getRandomNumber(1000, 9999)}`;
    let inputPath = null;
    let outputPath = null;

    try {
      inputPath = await downloadImage(webMessage, fileName);
      const customMessage = (fullArgs || "").trim();
      const result = await applyChristmasEffect(inputPath, {
        withMessage: true,
        messageText: customMessage,
      });
      outputPath = result.outputPath;

      await sendSuccessReact();
      await sendImageFromFile(
        outputPath,
        `🎄✨ *Feliz Natal!* Cartão natalino pronto!`
      );
    } catch (error) {
      console.error("Erro no comando /natal-mensagem:", error);
      await sendErrorReply("Não consegui gerar seu cartão de Natal. Tente com outra foto!");
    } finally {
      for (const file of [inputPath, outputPath]) {
        if (file && fs.existsSync(file)) {
          try {
            fs.unlinkSync(file);
          } catch {}
        }
      }
    }
  },
};
