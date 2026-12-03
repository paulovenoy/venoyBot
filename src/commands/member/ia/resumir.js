import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { generateAiText } from "../../../services/ai-client.js";

export default {
  name: "resumir",
  description: "Resume textos longos ou mensagens citadas em tópicos diretos com IA.",
  commands: ["resumir", "resumo", "tldr"],
  usage: `${PREFIX}resumir <texto> ou responda a uma mensagem`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    fullArgs,
    isReply,
    replyText,
    sendWaitReply,
    sendSuccessReply,
    sendWarningReply,
  }) => {
    const input = (fullArgs || args.join(" ") || (isReply ? replyText : "") || "").trim();

    if (!input || input.length < 20) {
      throw new InvalidParameterError(
        `Envie um texto maior ou responda a uma mensagem longa com \`${PREFIX}resumir\`.`
      );
    }

    await sendWaitReply();

    try {
      const { text } = await generateAiText({
        prompt: `Resuma o seguinte texto em Português do Brasil em no máximo 5 tópicos claros e objetivos:\n\n${input}`,
        system: "Você é um assistente especialista em síntese. Responda em PT-BR usando tópicos curtos com bullet points.",
      });

      await sendSuccessReply(`📝 *RESUMO INTELIGENTE*\n━━━━━━━━━━━━━━━━━━━━━━━━\n\n${text}`);
    } catch {
      await sendWarningReply("Não foi possível resumir este texto no momento. Tente novamente em instantes.");
    }
  },
};
