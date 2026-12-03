import { PREFIX } from "../../../config.js";

export default {
  name: "anime",
  description: "Busca sinopse, nota e informações de qualquer anime.",
  commands: ["anime", "myanimelist", "mal"],
  usage: `${PREFIX}anime attack on titan`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    const query = (fullArgs || "").trim();
    if (!query) {
      await sendWarningReply(
        `Informe o nome do anime!\n\n👉 *Exemplo:* \`${PREFIX}anime one piece\``
      );
      return;
    }

    await sendReact("📺");

    try {
      const res = await fetch(
        `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=1`
      );
      if (!res.ok) throw new Error("api");

      const data = await res.json();
      const anime = data?.data?.[0];

      if (!anime) {
        await sendWarningReply(
          `Não encontrei o anime "*${query}*". Confira o nome e tente de novo!`
        );
        return;
      }

      const title = anime.title || anime.title_english || query;
      const synopsis = (anime.synopsis || "Sem sinopse disponível.")
        .replace(/\s*\[Written by MAL Rewrite\]\s*$/i, "")
        .trim();
      const shortSynopsis =
        synopsis.length > 700 ? synopsis.slice(0, 700) + "..." : synopsis;

      const genres = (anime.genres || []).map((g) => g.name).join(", ") || "—";
      const score = anime.score ? `${anime.score} ⭐` : "sem nota";
      const episodes = anime.episodes || "?";
      const status = anime.status || "—";

      const text =
        `📺 *${title.toUpperCase()}*${anime.title_japanese ? ` (${anime.title_japanese})` : ""}\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `⭐ *Nota:* ${score} · 📼 *Episódios:* ${episodes}\n` +
        `📡 *Status:* ${status}\n` +
        `🎭 *Gêneros:* ${genres}\n\n` +
        `📝 *SINOPSE*\n${shortSynopsis}\n\n` +
        `🔗 ${anime.url || ""}`;

      await sendReply(text);
    } catch {
      await sendWarningReply(
        "Não consegui consultar o MyAnimeList agora. Tente novamente em instantes!"
      );
    }
  },
};
