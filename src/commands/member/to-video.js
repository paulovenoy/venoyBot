/**
 * Converte figurinhas (estáticas ou animadas) ou GIFs para vídeo MP4.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { exec } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PREFIX, TEMP_DIR } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { getRandomName } from "../../utils/index.js";

function execAsync(command) {
  return new Promise((resolve, reject) => {
    exec(command, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(stderr || error.message));
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

function safeUnlink(filePath) {
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {}
  }
}

export default {
  name: "to-video",
  description: "Transforma figurinhas (estáticas ou animadas) ou GIFs em vídeo MP4!",
  commands: ["to-video", "tovideo", "tomp4", "video", "mp4"],
  usage: `${PREFIX}to-video (marque ou responda uma figurinha ou gif)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    isSticker,
    downloadSticker,
    webMessage,
    sendWaitReact,
    sendSuccessReact,
    sendVideoFromFile,
  }) => {
    if (!isSticker) {
      throw new InvalidParameterError(
        `Você precisa marcar ou responder a uma figurinha com *${PREFIX}to-video*!`
      );
    }

    await sendWaitReact();

    let inputStickerPath = null;
    let outputVideoPath = null;

    try {
      inputStickerPath = await downloadSticker(webMessage, getRandomName());

      if (!fs.existsSync(TEMP_DIR)) {
        fs.mkdirSync(TEMP_DIR, { recursive: true });
      }

      outputVideoPath = path.resolve(TEMP_DIR, getRandomName("mp4"));

      // Converte WebP para MP4 garantindo dimensões pares com yuv420p (compatível com todos os players)
      const cmd = `ffmpeg -y -i "${inputStickerPath}" -c:v libx264 -pix_fmt yuv420p -movflags +faststart -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${outputVideoPath}"`;
      await execAsync(cmd);

      if (
        !fs.existsSync(outputVideoPath) ||
        fs.statSync(outputVideoPath).size === 0
      ) {
        throw new Error("Falha ao gerar o arquivo de vídeo com FFmpeg.");
      }

      await sendVideoFromFile(outputVideoPath, "🎥 Aqui está o seu vídeo!");
      await sendSuccessReact();
    } catch (error) {
      console.error("Erro no comando to-video:", error);
      throw error;
    } finally {
      safeUnlink(inputStickerPath);
      safeUnlink(outputVideoPath);
    }
  },
};
