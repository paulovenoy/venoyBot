import { PREFIX } from "../../../config.js";

const ENCODE_MAP = {
  a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.",
  g: "--.", h: "....", i: "..", j: ".---", k: "-.-", l: ".-..",
  m: "--", n: "-.", o: "---", p: ".--.", q: "--.-", r: ".-.",
  s: "...", t: "-", u: "..-", v: "...-", w: ".--", x: "-..-",
  y: "-.--", z: "--..",
  0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-",
  5: ".....", 6: "-....", 7: "--...", 8: "---..", 9: "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "!": "-.-.--",
  "-": "-....-", "/": "-..-.", "(": "-.--.", ")": "-.--.-",
  "@": ".--.-.", "&": ".-...", ":": "---...", ";": "-.-.-.",
  "=": "-...-", "+": ".-.-.", _: "..--.-", '"': ".-..-.",
  "$": "...-..-", " ": "/",
};

const DECODE_MAP = Object.fromEntries(
  Object.entries(ENCODE_MAP).map(([char, code]) => [code, char]),
);

/**
 * Texto → código Morse (palavras separadas por `/`).
 *
 * @param {string} text
 * @returns {string}
 */
export function encodeMorse(text) {
  return String(text || "")
    .toLowerCase()
    .split("")
    .map((char) => ENCODE_MAP[char] ?? "")
    .filter(Boolean)
    .join(" ");
}

/**
 * Código Morse → texto. Aceita `/`, `|` ou 3+ espaços como separador de palavra.
 *
 * @param {string} code
 * @returns {string}
 */
export function decodeMorse(code) {
  return String(code || "")
    .trim()
    .replace(/\s*\|\s*/g, " / ")
    .replace(/\s{3,}/g, " / ")
    .split(/\s*\/\s*/)
    .map((word) =>
      word
        .trim()
        .split(/\s+/)
        .map((letter) => DECODE_MAP[letter] ?? "")
        .join(""),
    )
    .join(" ");
}

/**
 * Detecta se a entrada é mais provável de ser código Morse do que texto puro.
 *
 * @param {string} input
 * @returns {boolean}
 */
export function looksLikeMorse(input) {
  const trimmed = String(input || "").trim();
  if (!trimmed) return false;
  return /^[.\-\/|]+(\s+[.\-\/|]+)*$/.test(trimmed) && /[.\-]/.test(trimmed);
}

export default {
  name: "morse",
  description: "Converte texto para código Morse e vice-versa.",
  commands: ["morse", "codigomorse"],
  usage: `${PREFIX}morse <texto> ou ${PREFIX}morse .... . .-.. .-.. ---`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    const raw = (fullArgs || "").trim();
    if (!raw) {
      await sendWarningReply(
        `Informe o texto ou o código Morse!\n\n` +
          `👉 *Codificar:* \`${PREFIX}morse soca morse\`\n` +
          `👉 *Decodificar:* \`${PREFIX}morse ... --- -.-. .- \``,
      );
      return;
    }

    await sendReact("📡");

    if (looksLikeMorse(raw)) {
      const decoded = decodeMorse(raw);
      if (!decoded) {
        await sendReply("❌ Não foi possível decodificar esse código Morse.");
        return;
      }
      await sendReply(`📡 *MORSE → TEXTO*\n\n• *Código:* \`${raw}\`\n• *Resultado:* ${decoded}`);
      return;
    }

    const encoded = encodeMorse(raw);
    if (!encoded) {
      await sendReply("❌ Essa entrada não contém caracteres convertíveis para Morse.");
      return;
    }

    await sendReply(
      `📡 *TEXTO → MORSE*\n\n• *Texto:* ${raw}\n• *Código:* \`${encoded}\`\n\n💡 Envie o código acima para ver a tradução automática.`,
    );
  },
};
