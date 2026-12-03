import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";

export default {
  name: "yt-search",
  description: "Busca no YouTube indisponível (API paga removida). Use yt-mp3/yt-mp4 ou play-audio/play-video.",
  commands: ["yt-search", "youtube-search"],
  usage: `${PREFIX}yt-search termo`,
  async handle({ sendErrorReply }) {
    await sendErrorReply(
      "Pesquisa paga removida. Use comandos gratuitos: yt-mp3/yt-mp4 com link ou play-audio/play-video com termo (yt-dlp)."
    );
  },
};
