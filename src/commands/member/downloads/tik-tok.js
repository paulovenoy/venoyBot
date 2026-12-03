import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { tikTok } from "../../../services/spider-x-api.js";
import { errorLog } from "../../../utils/logger.js";

export default {
  name: "tik-tok",
  description: "Faço o download de vídeos do TikTok",
  commands: ["tik-tok", "ttk"],
  usage: `${PREFIX}tik-tok https://tiktok.com/`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    sendVideoFromURL,
    sendWaitReact,
    sendSuccessReact,
    sendErrorReply,
  }) => {
    if (!args[0]) {
      throw new InvalidParameterError(
        "Você precisa enviar uma URL do TikTok!"
      );
    }

    await sendWaitReact();

    if (!args[0].includes("tiktok.com")) {
      throw new WarningError("O link não é do TikTok!");
    }

    try {
      const data = await tikTok(args[0]);

      if (!data || !data.download_link) {
        await sendErrorReply("Nenhum resultado encontrado!");
        return;
      }

      await sendSuccessReact();

      await sendVideoFromURL(data.download_link);
    } catch (error) {
      errorLog(JSON.stringify(error, null, 2));
      await sendErrorReply(error.message);
    }
  },
};
