import fs from "fs/promises";
import path from "node:path";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { PREFIX, TEMP_DIR } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { getRandomName } from "../../utils/index.js";

const execAsync = promisify(exec);

export default {
  name: "togif",
  description: "Transformo figurinhas animadas em GIF (local, gratuito)",
  commands: ["togif", "gif"],
  usage: `${PREFIX}togif (marque a figurinha)`,
  handle: async ({
    sendErrorReply,
    sendSuccessReact,
    sendGifFromFile,
    downloadSticker,
    webMessage,
    isSticker,
  }) => {
    if (!isSticker || !webMessage) {
      throw new InvalidParameterError(
        "Você precisa marcar uma figurinha animada para o comando funcionar."
      );
    }

    const stickerPath = await downloadSticker(webMessage, getRandomName());
    const stamp = Date.now();
    const outGif = path.join(TEMP_DIR, `togif_${stamp}.gif`);

    try {
      const inFile = stickerPath.replace(/\\/g, "/");
      const outFile = outGif.replace(/\\/g, "/");
      const cmd = `ffmpeg -y -i "${inFile}" -loop 0 "${outFile}"`;
      await execAsync(cmd, { timeout: 60000 });

      await sendSuccessReact();
      await sendGifFromFile(outGif);
    } catch (error) {
      console.error("to-gif local error:", error);
      await sendErrorReply(
        "Não foi possível converter a figurinha para GIF localmente. Certifique-se de que é uma figurinha animada e que o ffmpeg está instalado."
      );
    } finally {
      try { await fs.unlink(stickerPath); } catch {}
      try { await fs.unlink(outGif); } catch {}
    }
  },
};
