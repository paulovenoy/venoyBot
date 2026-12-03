import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { downloadWithYtDlp } from "../../../services/local-downloader.js";
import { errorLog } from "../../../utils/logger.js";

export default {
  name: "yt-mp3",
  description: "Faço o download de áudios do YouTube pelo link (yt-dlp local, sem API paga)!",
  commands: ["yt-mp3", "youtube-mp3", "yt-audio", "youtube-audio", "mp3"],
  usage: `${PREFIX}yt-mp3 <url>`,
  handle: async ({
    args,
    sendErrorReply,
    sendSuccessReact,
    sendWaitReact,
    sendReply,
    sendAudioFromURL,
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
      const data = await downloadWithYtDlp(url, "audio");

      await sendReply(
        `*Título*: ${data.title || "Áudio"}\n` +
          `*Duração*: ${data.duration || 0} segundos\n` +
          `*Canal*: ${data.channel?.name || "Desconhecido"}`
      );

      await sendSuccessReact();
      await sendAudioFromURL(data.fileUrl);
    } catch (error) {
      errorLog(JSON.stringify(error, null, 2));
      await sendErrorReply(error.message || "Erro ao baixar áudio.");
    }
  },
};
