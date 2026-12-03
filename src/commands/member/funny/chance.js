import { PREFIX } from "../../../config.js";

export default {
  name: "chance",
  description: "Calcula a probabilidade de qualquer acontecimento de 0% a 100%.",
  commands: ["chance", "probabilidade"],
  usage: `${PREFIX}chance <assunto> (Ex: ${PREFIX}chance ganhar na loteria)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    const query = (fullArgs || "").trim();
    if (!query) {
      await sendWarningReply(`Envie o que deseja calcular a chance!\n\n👉 *Exemplo:* \`${PREFIX}chance ficar milionário hoje\` ou \`${PREFIX}chance chover\``);
      return;
    }

    await sendReact("🎲");
    const percent = Math.floor(Math.random() * 101);

    await sendReply(`🎲 *ORÁCULO DE PROBABILIDADES*\n\n🔮 *Pergunta:* "${query}"\n📊 *Chance Calculada:* *${percent}%*!`);
  },
};
