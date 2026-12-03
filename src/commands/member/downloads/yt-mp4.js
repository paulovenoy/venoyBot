import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { downloadWithYtDlp } from "../../../services/local-downloader.js";
import { errorLog } from "../../../utils/logger.js";

export default {
  name: "yt-mp4",
  description: "Faço o download de vídeos do YouTube pelo link (yt-dlp local, sem API paga)!",
  commands: ["yt-mp4", "youtube-mp4", "yt-video", "youtube-video", "mp4"],
  usage: `${PREFIX}yt-mp4 <url>`,
  handle: async ({
    args,
    sendErrorReply,
    sendSuccessReact,
    sendWaitReact,
    sendReply,
    sendVideoFromURL,
  }) => {
    if (!args.length) {
      throw new InvalidParameterError(
        "Você precisa informar o link do vídeo do YouTube."
      );
    }

    const url = args[0].trim();
    if (
      !url.startsWith("http://") &&
      !url.startsWith("https://") &&
      !url.startsWith("www.")
    ) {
      throw new WarningError(
        "O link informado não é válido. Informe uma URL completa (https://...)."
      );
    }

    await sendWaitReact();

    try {
      const data = await downloadWithYtDlp(url, "video");

      await sendReply(
        `*Título*: ${data.title || "Vídeo"}\n` +
          `*Duração*: ${data.duration || 0} segundos\n` +
          `*Canal*: ${data.channel?.name || "Desconhecido"}`
      );

      await sendSuccessReact();
      await sendVideoFromURL(data.fileUrl);
    } catch (error) {
      errorLog(JSON.stringify(error, null, 2));
      await sendErrorReply(error.message || "Erro ao baixar vídeo.");
    }
  },
};
