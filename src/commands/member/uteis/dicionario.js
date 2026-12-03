import axios from "axios";
import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";

export default {
  name: "dicionario",
  description: "Consulta o significado de uma palavra em português.",
  commands: ["dicionario", "dicio", "significado"],
  usage: `${PREFIX}dicionario <palavra>`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, fullArgs, sendReact, sendReply, sendErrorReply }) => {
    const word = (fullArgs || args[0] || "").trim().toLowerCase().split(/\s+/)[0];
    if (!word) {
      throw new InvalidParameterError(`Informe uma palavra. Ex: \`${PREFIX}dicionario efêmero\``);
    }

    await sendReact("📖");

    try {
      const { data } = await axios.get(
        `https://api.dicionario-aberto.net/word/${encodeURIComponent(word)}`,
        { timeout: 10000 }
      );

      if (!Array.isArray(data) || !data.length || !data[0]?.xml) {
        await sendErrorReply(`Palavra "*${word}*" não encontrada no dicionário.`);
        return;
      }

      const rawXml = String(data[0].xml);
      const defs = [...rawXml.matchAll(/<def>([\s\S]*?)<\/def>/g)]
        .map((m) => m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .slice(0, 5);

      if (!defs.length) {
        await sendErrorReply(`Não encontrei definições legíveis para "*${word}*".`);
        return;
      }

      await sendReply(
        `📖 *DICIONÁRIO: ${word.toUpperCase()}*\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
          defs.map((d, i) => `${i + 1}. ${d}`).join("\n\n")
      );
    } catch {
      await sendErrorReply(`Erro ao consultar o dicionário para "*${word}*".`);
    }
  },
};
