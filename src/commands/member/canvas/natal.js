/**
 * Comando /natal: coloca um gorro de Natal na foto enviada ou marcada,
 * detectando rostos automaticamente com fallback inteligente.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { applyChristmasEffect } from "../../../services/natal.js";
import { getRandomNumber } from "../../../utils/index.js";

export default {
  name: "natal",
  description: "Coloca um gorro de Natal na foto que você enviar ou responder.",
  commands: ["natal", "gorro", "papainoel", "noel"],
  usage: `${PREFIX}natal (na legenda da foto ou respondendo a uma foto)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    isImage,
    downloadImage,
    sendSuccessReact,
    sendWaitReact,
    sendImageFromFile,
    sendErrorReply,
    webMessage,
  }) => {
    if (!isImage) {
      throw new InvalidParameterError(
        `Você precisa enviar uma foto com ${PREFIX}natal na legenda ou responder a uma foto!`
      );
    }

    await sendWaitReact();

    const fileName = `natal_in_${Date.now()}_${getRandomNumber(1000, 9999)}`;
    let inputPath = null;
    let outputPath = null;

    try {
      inputPath = await downloadImage(webMessage, fileName);
      const result = await applyChristmasEffect(inputPath, { withMessage: false });
      outputPath = result.outputPath;

      await sendSuccessReact();
      const caption =
        result.facesDetected > 0
          ? `🎅 *Ho ho ho!* Gorro de Natal aplicado em ${result.facesDetected} ${result.facesDetected === 1 ? "rosto" : "rostos"}!`
          : `🎅 *Ho ho ho!* Gorro de Natal aplicado na sua foto!`;

      await sendImageFromFile(outputPath, caption);
    } catch (error) {
      console.error("Erro no comando /natal:", error);
      await sendErrorReply("Não consegui processar a foto de Natal. Tente com outra imagem!");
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
