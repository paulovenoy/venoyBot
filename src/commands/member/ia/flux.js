import { PREFIX } from "../../../config.js";
import { generateAiImage } from "../../../services/ai-client.js";

export default {
  name: "flux",
  description: "Cria uma imagem usando a IA Flux",
  commands: ["flux"],
  usage: `${PREFIX}flux descrição`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    sendWaitReply,
    sendWarningReply,
    sendImageFromURL,
    sendSuccessReact,
    fullArgs,
  }) => {
    if (!args[0]) {
      return sendWarningReply(
        "Você precisa fornecer uma descrição para a imagem."
      );
    }

    await sendWaitReply("gerando imagem...");

    try {
      const { url } = await generateAiImage(fullArgs);
      await sendSuccessReact();
      await sendImageFromURL(url);
    } catch {
      return sendWarningReply(
        "Não foi possível gerar a imagem! Tente novamente em instantes."
      );
    }
  },
};
