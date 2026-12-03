import { PREFIX } from "../../../config.js";

export default {
  name: "ppt",
  description: "Jogo de Pedra, Papel ou Tesoura (Jokenpô) contra o bot.",
  commands: ["ppt", "jokenpo", "pedrapapeltesoura"],
  usage: `${PREFIX}ppt pedra | papel | tesoura`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, sendReply, sendWarningReply, sendReact }) => {
    const validChoices = ["pedra", "papel", "tesoura"];
    const userChoice = (args[0] || "").toLowerCase().trim();

    if (!validChoices.includes(userChoice)) {
      await sendWarningReply(`Escolha sua jogada!\n\n👉 *Uso:* \`${PREFIX}ppt pedra\` ou \`${PREFIX}ppt papel\` ou \`${PREFIX}ppt tesoura\``);
      return;
    }

    const botChoice = validChoices[Math.floor(Math.random() * validChoices.length)];

    const icons = {
      pedra: "✊ Pedra",
      papel: "✋ Papel",
      tesoura: "✌️ Tesoura",
    };

    const isWin =
      (userChoice === "pedra" && botChoice === "tesoura") ||
      (userChoice === "papel" && botChoice === "pedra") ||
      (userChoice === "tesoura" && botChoice === "papel");

    const isDraw = userChoice === botChoice;

    if (isDraw) {
      await sendReact("🤝");
      await sendReply(`🤝 *DEU EMPATE!*\n\n• Você jogou: ${icons[userChoice]}\n• O bot jogou: ${icons[botChoice]}\n\nBora jogar de novo!`);
      return;
    }

    if (isWin) {
      await sendReact("🎉");
      await sendReply(`🎉 *VOCÊ VENCEU!*\n\n• Você jogou: ${icons[userChoice]}\n• O bot jogou: ${icons[botChoice]}\n\nMandou bem demais! 🔥`);
    } else {
      await sendReact("🤖");
      await sendReply(`🤖 *O BOT VENCEU!*\n\n• Você jogou: ${icons[userChoice]}\n• O bot jogou: ${icons[botChoice]}\n\nMais sorte na próxima rodada! 😂`);
    }
  },
};
