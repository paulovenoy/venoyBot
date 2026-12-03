import { PREFIX } from "../../../config.js";

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Detecta se uma string parece Base64 válido.
 *
 * @param {string} input
 * @returns {boolean}
 */
export function looksLikeBase64(input) {
  const trimmed = String(input || "").trim().replace(/\s+/g, "");
  if (trimmed.length < 4 || trimmed.length % 4 !== 0) return false;
  if (!BASE64_PATTERN.test(trimmed)) return false;
  try {
    const decoded = Buffer.from(trimmed, "base64").toString("utf8");
    // Descarta decodificações com lixo binário (não é texto válido)
    return decoded.length > 0 && !decoded.includes("\uFFFD");
  } catch {
    return false;
  }
}

/**
 * Decodifica Base64 → texto (lança erro em entradas inválidas).
 *
 * @param {string} encoded
 * @returns {string}
 */
export function decodeBase64(encoded) {
  const cleaned = String(encoded || "").trim().replace(/\s+/g, "");
  if (!looksLikeBase64(cleaned)) {
    throw new Error("INVALID_BASE64");
  }
  return Buffer.from(cleaned, "base64").toString("utf8");
}

/**
 * Codifica texto → Base64.
 *
 * @param {string} text
 * @returns {string}
 */
export function encodeBase64(text) {
  return Buffer.from(String(text || ""), "utf8").toString("base64");
}

/**
 * Interpreta os argumentos: `encode|decodificar <...>` ou auto-detecção.
 *
 * @param {string} fullArgs
 * @returns {{ mode: "encode" | "decode", payload: string }}
 */
export function parseBase64Args(fullArgs) {
  const raw = String(fullArgs || "").trim();
  if (!raw) return { mode: "encode", payload: "" };

  const sub = raw.match(/^(encod|codific|decode|decodific|b64d|b64e)\b\s*([\s\S]+)$/i);
  if (sub) {
    const isDecode = /^decod/i.test(sub[1]);
    return { mode: isDecode ? "decode" : "encode", payload: sub[2].trim() };
  }

  return { mode: looksLikeBase64(raw) ? "decode" : "encode", payload: raw };
}

export default {
  name: "base64",
  description: "Codifica e decodifica textos em Base64.",
  commands: ["base64", "b64"],
  usage: `${PREFIX}base64 <texto> ou ${PREFIX}base64 decode <codigo>`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    const { mode, payload } = parseBase64Args(fullArgs);

    if (!payload) {
      await sendWarningReply(
        `Informe o texto ou o código Base64!\n\n` +
          `👉 *Codificar:* \`${PREFIX}base64 Venoy Bot\`\n` +
          `👉 *Decodificar:* \`${PREFIX}base64 decode VmVub3kgQm90\``,
      );
      return;
    }

    await sendReact("🧬");

    if (mode === "decode") {
      try {
        const decoded = decodeBase64(payload);
        await sendReply(
          `🧬 *BASE64 → TEXTO*\n\n• *Código:* \`${payload.slice(0, 180)}\`\n• *Resultado:* ${decoded}`,
        );
      } catch {
        await sendReply("❌ Código Base64 inválido ou corrompido. Verifique e tente novamente.");
      }
      return;
    }

    const encoded = encodeBase64(payload);
    await sendReply(
      `🧬 *TEXTO → BASE64*\n\n• *Texto:* ${payload}\n• *Código:* \`${encoded}\``,
    );
  },
};
