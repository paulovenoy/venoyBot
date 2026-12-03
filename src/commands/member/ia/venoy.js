/**
 * Comando de Inteligência Artificial VENOY.
 * Responde a qualquer pergunta ou mensagem com a assinatura [VENOY].
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { askVenoyAI } from "../../../services/venoy-ai.js";

export default {
  name: "venoy",
  description: "Pergunte qualquer coisa para a inteligência artificial do Venoy Bot!",
  commands: ["venoy", "ia", "ai", "pergunta", "bot"],
  usage: `${PREFIX}venoy como funciona o universo?`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    fullArgs,
    pushName,
    remoteJid,
    sendReply,
    sendWaitReact,
    sendReact,
  }) => {
    const question = fullArgs.trim();

    if (!question) {
      throw new InvalidParameterError(
        `Você precisa me fazer uma pergunta! Exemplo: *${PREFIX}venoy como criar figurinhas com som?*`
      );
    }

    await sendWaitReact();

    const answer = await askVenoyAI(question, {
      userName: pushName,
      isGroup: remoteJid.endsWith("@g.us"),
    });

    await sendReact("🤖");
    await sendReply(answer);
  },
};
