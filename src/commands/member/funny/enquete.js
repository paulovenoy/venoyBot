import { PREFIX } from "../../../config.js";

export default {
  name: "enquete",
  description: "Cria uma votação no grupo com até 10 opções.",
  commands: ["enquete", "votacao", "poll", "criarenquete"],
  usage: `${PREFIX}enquete Pergunta? | Opção 1 | Opção 2 | Opção 3`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    sendPoll,
    sendReply,
    sendWarningReply,
    sendReact,
    isGroup,
  }) => {
    if (!isGroup) {
      await sendWarningReply(
        "Enquetes só funcionam em grupos! Adicione o bot a um grupo e tente novamente."
      );
      return;
    }

    const raw = (fullArgs || "").trim();
    if (!raw) {
      await sendWarningReply(
        "*COMO CRIAR UMA ENQUETE* 🗳️\n\n" +
          `👉 \`${PREFIX}enquete Melhor sabor? | Pizza | Hamburguer | Sushi\`\n\n` +
          "• Separe a pergunta e cada opção com *|* (barra vertical)\n" +
          "• Máximo de 10 opções\n" +
          "• Mínimo de 2 opções"
      );
      return;
    }

    const parts = raw
      .split("|")
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length < 3) {
      await sendWarningReply(
        "Preciso da pergunta + pelo menos 2 opções.\n\n" +
          `👉 Exemplo: \`${PREFIX}enquete Melhor time? | Flamengo | Palmeiras\``
      );
      return;
    }

    const [question, ...options] = parts;

    if (options.length > 10) {
      await sendWarningReply("Máximo de 10 opções por enquete!");
      return;
    }

    await sendReact("🗳️");

    await sendPoll(
      question,
      options.map((optionName) => ({ optionName })),
      true
    );

    await sendReply(
      `✅ Enquete criada com *${options.length}* opções!\n📊 Toque para votar.`
    );
  },
};
