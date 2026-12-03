import axios from "axios";
import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";

export default {
  name: "letra",
  description: "Busca a letra completa de uma música.",
  commands: ["letra", "lyrics", "musica-letra"],
  usage: `${PREFIX}letra Artista - Nome da Música`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, args, sendReact, sendReply, sendErrorReply }) => {
    const raw = (fullArgs || args.join(" ") || "").trim();
    if (!raw || !raw.includes("-")) {
      throw new InvalidParameterError(
        `Use o formato *Artista - Música*.\nEx: \`${PREFIX}letra Coldplay - Yellow\``
      );
    }

    const [artistPart, ...songParts] = raw.split("-");
    const artist = artistPart.trim();
    const title = songParts.join("-").trim();

    if (!artist || !title) {
      throw new InvalidParameterError(`Informe artista e música. Ex: \`${PREFIX}letra Queen - Bohemian Rhapsody\``);
    }

    await sendReact("🎵");

    try {
      const { data } = await axios.get(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
        { timeout: 12000 }
      );

      if (!data?.lyrics) {
        await sendErrorReply(`Não encontrei a letra de *${artist} - ${title}*.`);
        return;
      }

      const lyrics = String(data.lyrics).trim().slice(0, 3500);
      await sendReply(
        `🎵 *LETRA: ${artist.toUpperCase()} — ${title.toUpperCase()}*\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
          `${lyrics}`
      );
    } catch {
      await sendErrorReply(`Não foi possível encontrar a letra de *${artist} - ${title}*.`);
    }
  },
};
