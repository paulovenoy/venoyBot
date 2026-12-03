import { exec } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PREFIX, TEMP_DIR } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { getRandomNumber } from "../../utils/index.js";
import { errorLog } from "../../utils/logger.js";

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
  name: "toimage",
  description: "Transformo figurinhas estáticas em imagem",
  commands: ["toimage", "toimg"],
  usage: `${PREFIX}toimage (marque a figurinha) ou ${PREFIX}toimage (responda a figurinha)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    isSticker,
    downloadSticker,
    webMessage,
    sendWaitReact,
    sendSuccessReact,
    sendImageFromFile,
  }) => {
    if (!isSticker) {
      throw new InvalidParameterError("Você precisa enviar uma figurinha!");
    }

    await sendWaitReact();

    let inputPath = null;
    let outputPath = null;

    try {
      inputPath = await downloadSticker(webMessage, "input");
      outputPath = path.resolve(
        TEMP_DIR,
        `${getRandomNumber(10_000, 99_999)}.png`
      );

      await execAsync(`ffmpeg -y -i "${inputPath}" "${outputPath}"`);

      await sendSuccessReact();
      await sendImageFromFile(outputPath);
    } catch (error) {
      errorLog(`Erro no comando toimage: ${error.message}`);
      throw new Error("Erro ao converter figurinha em imagem.");
    } finally {
      safeUnlink(inputPath);
      safeUnlink(outputPath);
    }
  },
};
