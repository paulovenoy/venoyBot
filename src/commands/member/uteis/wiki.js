import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";

export default {
  name: "wiki",
  description: "Pesquisa resumos e artigos na Wikipédia oficial em português.",
  commands: ["wiki", "wikipedia", "enciclopedia"],
  usage: `${PREFIX}wiki <termo> (Ex: ${PREFIX}wiki Inteligência Artificial)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact, socket, remoteJid, webMessage }) => {
    const query = (fullArgs || "").trim();
    if (!query) {
      throw new InvalidParameterError(
        `Informe o que deseja pesquisar na Wikipédia!\n\n` +
          `👉 *Exemplo:* \`${PREFIX}wiki Buraco Negro\`\n` +
          `👉 *Exemplo:* \`${PREFIX}wiki Albert Einstein\``
      );
    }

    await sendReact("📚");

    try {
      const apiUrl = `https://pt.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query.replace(/\s+/g, "_"))}`;
      const res = await fetch(apiUrl, {
        headers: { "User-Agent": "VenoyBot/7.10 (contato@venoystudio.online)" },
      });

      if (!res.ok) {
        // Tenta buscar termos parecidos via Opensearch da Wikipédia
        const searchUrl = `https://pt.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=3&namespace=0&format=json`;
        const searchRes = await fetch(searchUrl);
        const searchData = await searchRes.json();
        const suggestions = searchData?.[1] || [];

        if (suggestions.length > 0) {
          const suggestionsText = suggestions.map((s) => `• \`${PREFIX}wiki ${s}\``).join("\n");
          await sendWarningReply(
            `Não encontrei exatamente "*${query}*", mas encontrei estes assuntos parecidos:\n\n${suggestionsText}`
          );
          return;
        }

        await sendWarningReply(`Nenhum artigo encontrado na Wikipédia para "*${query}*". Tente pesquisar com outras palavras!`);
        return;
      }

      const data = await res.json();
      const title = data.title || query;
      const extract = data.extract || "Sem resumo disponível.";
      const pageUrl = data.content_urls?.desktop?.page || `https://pt.wikipedia.org/wiki/${encodeURIComponent(title)}`;
      const thumbnail = data.thumbnail?.source;

      const messageText =
        `📖 *WIKIPÉDIA: ${title.toUpperCase()}*\n\n` +
        `${extract}\n\n` +
        `🔗 *Leia o artigo completo:* ${pageUrl}`;

      if (thumbnail && socket && typeof socket.sendMessage === "function") {
        try {
          const imgRes = await fetch(thumbnail);
          if (imgRes.ok) {
            const imgBuffer = Buffer.from(await imgRes.arrayBuffer());
            await socket.sendMessage(
              remoteJid,
              {
                image: imgBuffer,
                caption: messageText,
              },
              { quoted: webMessage }
            );
            return;
          }
        } catch {}
      }

      await sendReply(messageText);
    } catch (err) {
      await sendWarningReply(`Erro ao consultar a Wikipédia: ${err.message}`);
    }
  },
};
