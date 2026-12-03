import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { searchWithYtDlp } from "../../../services/local-downloader.js";
import { errorLog } from "../../../utils/logger.js";
import {
  formatSecondsToMinutesAndSeconds,
  getRandomNumber,
} from "../../../utils/index.js";

export default {
  name: "play-audio",
  description: "Faço o download de músicas (via yt-dlp, grátis).",
  commands: ["play-audio", "play", "pa"],
  usage: `${PREFIX}play-audio MC Hariel`,
  async handle({
    sendAudioFromURL,
    sendErrorReply,
    sendSuccessReply,
    sendWaitReply,
    fullArgs,
  }) {
    if (!fullArgs) {
      throw new InvalidParameterError(
        "Você precisa digitar o nome da música que deseja buscar!"
      );
    }

    await sendWaitReply("Pesquisando e baixando (yt-dlp, grátis)...");

    try {
      const data = await searchWithYtDlp(fullArgs, "audio");
      const randomSeconds = getRandomNumber(0, 30);
      const videoDuration = formatSecondsToMinutesAndSeconds(data.seconds);

      await sendSuccessReply(
        `*Música encontrada e baixada*\n\n*Título*: ${data.title}\n*Canal*: ${data.channel.name}\n\n> 0:${String(randomSeconds).padStart(2, "0")} ▷──●── ${videoDuration} 🔉 🔁 ⎇ ↻`
      );

      await sendAudioFromURL(data.url);
    } catch (error) {
      errorLog(JSON.stringify(error, null, 2));
      await sendErrorReply(error.message || "Falha ao baixar/obter áudio.");
    }
  },
};
