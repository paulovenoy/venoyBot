import { PREFIX } from "../../../config.js";

/**
 * Interpreta os argumentos do comando de tradução.
 * Formatos aceitos:
 *   - `<texto>`               → traduz pt → en (padrão)
 *   - `<de> > <para> <texto>` → ex: `en > pt good morning`
 *
 * @param {string} fullArgs
 * @returns {{ from: string, to: string, text: string } | null}
 */
export function parseTranslationArgs(fullArgs) {
  const raw = String(fullArgs || "").trim();
  if (!raw) return null;

  const explicit = raw.match(
    /^([a-zA-Z]{2})\s*(?:>|-{1,2}>|\||:)\s*([a-zA-Z]{2})\s+([\s\S]+)$/,
  );

  if (explicit) {
    return {
      from: explicit[1].toLowerCase(),
      to: explicit[2].toLowerCase(),
      text: explicit[3].trim(),
    };
  }

  return { from: "pt", to: "en", text: raw };
}

export default {
  name: "traduzir",
  description: "Traduz textos entre idiomas em tempo real.",
  commands: ["traduzir", "translate", "tr"],
  usage: `${PREFIX}traduzir <texto> ou ${PREFIX}traduzir en > pt good morning`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendReact, sendWarningReply }) => {
    const parsed = parseTranslationArgs(fullArgs);

    if (!parsed) {
      await sendWarningReply(
        `Informe o texto que deseja traduzir!\n\n` +
          `👉 *Exemplos:* \`${PREFIX}traduzir bom dia\`\n` +
          `👉 \`${PREFIX}traduzir en > pt good morning\`\n` +
          `👉 \`${PREFIX}traduzir pt > es buenos días\``,
      );
      return;
    }

    await sendReact("🌐");

    try {
      const endpoint =
        `https://api.mymemory.translated.net/get` +
        `?q=${encodeURIComponent(parsed.text)}` +
        `&langpair=${encodeURIComponent(`${parsed.from}|${parsed.to}`)}`;

      const response = await fetch(endpoint, {
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const translated = data?.responseData?.translatedText;

      if (!translated || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(translated)) {
        await sendReply(
          "❌ Não foi possível traduzir esse texto agora. Tente reduzir o tamanho ou usar outro idioma.",
        );
        return;
      }

      await sendReply(
        `🌐 *TRADUÇÃO (${parsed.from.toUpperCase()} → ${parsed.to.toUpperCase()})*\n\n` +
          `• *Original:* ${parsed.text}\n` +
          `• *Tradução:* ${translated}`,
      );
    } catch {
      await sendReply(
        "❌ O serviço de tradução está indisponível no momento. Tente novamente em instantes.",
      );
    }
  },
};
