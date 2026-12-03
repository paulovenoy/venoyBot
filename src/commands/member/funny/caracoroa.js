import { PREFIX } from "../../../config.js";

export default {
  name: "caracoroa",
  description: "Aposte em Cara ou Coroa e teste sua sorte.",
  commands: ["caracoroa", "moeda-jogo", "caraoucoroa"],
  usage: `${PREFIX}caracoroa cara | coroa`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, sendReply, sendWarningReply, sendReact }) => {
    const userChoice = (args[0] || "").toLowerCase().trim();
    if (!["cara", "coroa"].includes(userChoice)) {
      await sendWarningReply(`Escolha Cara ou Coroa!\n\n👉 *Uso:* \`${PREFIX}caracoroa cara\` ou \`${PREFIX}caracoroa coroa\``);
      return;
    }

    await sendReact("🪙");
    const sides = ["cara", "coroa"];
    const outcome = sides[Math.floor(Math.random() * sides.length)];
    const isWin = userChoice === outcome;

    const formattedOutcome = outcome === "cara" ? "👑 CARA" : "🪙 COROA";

    if (isWin) {
      await sendReply(`🪙 *Lançando a moeda ao ar...*\n\n✨ *Caiu:* ${formattedOutcome}!\n🎉 *Parabéns, você acertou e ganhou a aposta!* 🚀`);
    } else {
      await sendReply(`🪙 *Lançando a moeda ao ar...*\n\n✨ *Caiu:* ${formattedOutcome}!\n😭 *Que pena, você errou! Tente a sorte de novo!* 🎲`);
    }
  },
};
