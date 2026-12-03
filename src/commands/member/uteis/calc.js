import { PREFIX } from "../../../config.js";

export default {
  name: "calc",
  description: "Calculadora matemática rápida e segura.",
  commands: ["calc", "calculadora", "calcular", "conta"],
  usage: `${PREFIX}calc <expressão> (Ex: ${PREFIX}calc 250 * 0.15)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    const expr = (fullArgs || "").trim();
    if (!expr) {
      await sendWarningReply(`Digite a conta que deseja calcular!\n\n👉 *Exemplo:* \`${PREFIX}calc 1500 / 12\` ou \`${PREFIX}calc 50 * 4\``);
      return;
    }

    // Sanitiza expressão matemática para segurança total (apenas números e operadores permitidos)
    const sanitized = expr
      .replace(/[xX×]/g, "*")
      .replace(/÷/g, "/")
      .replace(/,/g, ".")
      .replace(/(\d+)%/g, "($1/100)");

    if (!/^[0-9+\-*/().\s^%]+$/.test(sanitized)) {
      await sendWarningReply("Expressão contém caracteres inválidos! Use apenas números e operadores (+, -, *, /).");
      return;
    }

    await sendReact("🧮");

    try {
      // Avaliação matemática isolada
      const cleanMath = sanitized.replace(/\^/g, "**");
      // eslint-disable-next-line no-new-func
      const result = Function(`"use strict"; return (${cleanMath})`)();

      if (typeof result !== "number" || isNaN(result) || !isFinite(result)) {
        throw new Error("Resultado inválido");
      }

      const formatted = Number(result.toFixed(6))
        .toString()
        .replace(".", ",");

      await sendReply(`🧮 *CALCULADORA*\n\n📌 *Expressão:* \`${expr}\`\n👉 *Resultado:* *${formatted}*`);
    } catch {
      await sendReply(`❌ Não foi possível calcular a expressão "*${expr}*". Verifique a sintaxe.`);
    }
  },
};
