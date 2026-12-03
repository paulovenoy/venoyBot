import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { searchWithYtDlp } from "../../../services/local-downloader.js";
import { errorLog } from "../../../utils/logger.js";

export default {
  name: "play-video",
  description: "Faço o download de vídeos (via yt-dlp, grátis).",
  commands: ["play-video", "pv"],
  usage: `${PREFIX}play-video MC Hariel`,
  async handle({
    sendVideoFromURL,
    sendErrorReply,
    sendSuccessReply,
    sendWaitReply,
    fullArgs,
  }) {
    if (!fullArgs) {
      throw new InvalidParameterError(
        "Você precisa digitar o nome do vídeo que deseja buscar!"
      );
    }

    await sendWaitReply("Pesquisando e baixando (yt-dlp, grátis)...");

    try {
      const data = await searchWithYtDlp(fullArgs, "video");
      await sendSuccessReply(
        `*Vídeo encontrado e baixado*\n\n*Título*: ${data.title}\n*Canal*: ${data.channel.name}`
      );
      await sendVideoFromURL(data.url);
    } catch (error) {
      errorLog(JSON.stringify(error, null, 2));
      await sendErrorReply(error.message || "Falha ao baixar/obter vídeo.");
    }
  },
};
