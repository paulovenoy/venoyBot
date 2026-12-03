import { PREFIX } from "../../../config.js";

export default {
  name: "filmes",
  description: "Exibe os filmes e produções cinematográficas mais assistidos em alta no momento.",
  commands: ["filmes", "filme", "emalta", "cinema"],
  usage: `${PREFIX}filmes`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendReact }) => {
    await sendReact("🍿");

    try {
      const res = await fetch("https://api.themoviedb.org/3/trending/movie/day?api_key=6618ac868ff51ffa77d586ee89223f49&language=pt-BR");
      if (!res.ok) throw new Error("Erro TMDB");
      const data = await res.json();
      const list = (data.results || []).slice(0, 5);

      if (!list.length) {
        throw new Error("Sem filmes");
      }

      let text = "🍿 *TOP 5 FILMES EM ALTA NO MOMENTO* 🎬\n\n";
      list.forEach((m, idx) => {
        const title = m.title || m.original_title || "Sem título";
        const date = (m.release_date || "").split("-")[0] || "";
        const rating = m.vote_average ? m.vote_average.toFixed(1) : "--";
        const overview = m.overview ? m.overview.slice(0, 160) + "..." : "Sinopse não disponível em português.";
        text += `*${idx + 1}️⃣ ${title}* ${date ? `(${date})` : ""} ⭐ *${rating}/10*\n${overview}\n\n`;
      });

      await sendReply(text.trim());
    } catch {
      await sendReply("❌ Não foi possível carregar a lista de filmes no momento. Tente novamente mais tarde.");
    }
  },
};
