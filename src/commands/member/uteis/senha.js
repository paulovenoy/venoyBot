import { randomInt } from "node:crypto";
import { PREFIX } from "../../../config.js";

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";
const SYMBOLS = "!@#$%&*+-_=?.";
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

/**
 * Gera uma senha aleatória criptograficamente forte
 * garantindo pelo menos 1 letra minúscula, 1 maiúscula, 1 número e 1 símbolo.
 *
 * @param {number} length Tamanho final (8 a 64)
 * @returns {string}
 */
export function generatePassword(length = 16) {
  const size = Math.min(64, Math.max(8, Number(length) || 16));
  const chars = [
    LOWER[randomInt(LOWER.length)],
    UPPER[randomInt(UPPER.length)],
    DIGITS[randomInt(DIGITS.length)],
    SYMBOLS[randomInt(SYMBOLS.length)],
  ];

  while (chars.length < size) {
    chars.push(ALL[randomInt(ALL.length)]);
  }

  // Embaralhamento Fisher-Yates criptográfico
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

export default {
  name: "senha",
  description: "Gera senhas seguras e aleatórias.",
  commands: ["senha", "password", "gerar-senha"],
  usage: `${PREFIX}senha [tamanho] (Ex: ${PREFIX}senha 20)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, sendReply, sendReact }) => {
    const requested = args?.[0] ? Number(String(args[0]).replace(",", ".")) : 16;
    const password = generatePassword(requested);

    await sendReact("🔐");

    await sendReply(
      `🔐 *SENHA GERADA COM SEGURANÇA*\n\n` +
        `• *Senha:* \`${password}\`\n` +
        `• *Tamanho:* ${password.length} caracteres\n` +
        `• *Entropia:* Força altíssima (criptografia Node.js)\n\n` +
        `💡 *Dica:* Use ${PREFIX}senha 24 para uma senha ainda mais longa.`,
    );
  },
};
