import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { generateAiText } from "../../../services/ai-client.js";

export default {
  name: "gemini",
  description: "Use a inteligência artificial da Google Gemini!",
  commands: ["gemini"],
  usage: `${PREFIX}gemini com quantos paus se faz uma canoa?`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    sendSuccessReply,
    sendWarningReply,
    sendWaitReply,
    args,
    fullArgs,
  }) => {
    const text = (fullArgs || args[0] || "").trim();

    if (!text) {
      throw new InvalidParameterError(
        "Você precisa me dizer o que eu devo responder!"
      );
    }

    await sendWaitReply();

    try {
      const { text: responseText } = await generateAiText({
        prompt: text,
        system: "Responda em Português do Brasil de forma direta, útil e sem enrolação.",
      });

      await sendSuccessReply(responseText);
    } catch {
      await sendWarningReply(
        "A IA está indisponível no momento. Tente novamente em instantes!"
      );
    }
  },
};
