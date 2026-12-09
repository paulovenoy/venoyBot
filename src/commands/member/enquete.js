/**
 * Comando Enquete: Cria uma enquete nativa no WhatsApp.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";

export default {
  name: "enquete",
  description: "Cria uma enquete nativa no chat separando pergunta e opções por |",
  commands: ["enquete", "poll", "votacao", "votação"],
  usage: `${PREFIX}enquete Qual melhor horário? | 19h | 20h | 21h`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    remoteJid,
    socket,
    sendWarningReply,
    sendSuccessReact,
  }) => {
    const parts = String(fullArgs || "")
      .split("|")
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length < 3) {
      return await sendWarningReply(
        `📊 *COMO CRIAR UMA ENQUETE:*\n\nSepare a pergunta e pelo menos 2 opções com \`|\`:\n\`${PREFIX}enquete Qual jogo hoje? | Futebol | CS2 | Valorant\``
      );
    }

    const [name, ...options] = parts;
    const values = options.slice(0, 12);

    await sendSuccessReact().catch(() => {});
    await socket.sendMessage(remoteJid, {
      poll: {
        name,
        values,
        selectableCount: 1,
      },
    });
  },
};
