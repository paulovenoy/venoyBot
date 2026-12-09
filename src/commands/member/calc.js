/**
 * Comando Calc: Calculadora rápida e segura para expressões matemáticas.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";

export default {
  name: "calc",
  description: "Calcula expressões matemáticas rápidas (+, -, *, /, %, potências).",
  commands: ["calc", "calcular", "conta"],
  usage: `${PREFIX}calc (250 * 0.15) + 10`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    sendReply,
    sendWarningReply,
    sendSuccessReact,
  }) => {
    const expr = String(fullArgs || "")
      .replace(/,/g, ".")
      .replace(/x/gi, "*")
      .trim();

    if (!expr || !/^[0-9+\-*/().%\s^]+$/.test(expr)) {
      return await sendWarningReply(
        `🧮 *CALCULADORA*\n\nDigite uma expressão válida.\nExemplo: \`${PREFIX}calc (150 + 50) * 0.1\``
      );
    }

    try {
      const normalized = expr.replace(/\^/g, "**");
      const result = Function(`"use strict"; return (${normalized});`)();

      if (typeof result !== "number" || !Number.isFinite(result)) {
        throw new Error("Resultado inválido");
      }

      await sendSuccessReact().catch(() => {});
      await sendReply(`🧮 *Resultado:*\n\n\`${expr}\` = *${result.toLocaleString("pt-BR", { maximumFractionDigits: 6 })}*`);
    } catch {
      await sendWarningReply("⚠️ Não foi possível calcular essa expressão.");
    }
  },
};
