import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { PREFIX, TEMP_DIR } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { downloadImageMessage } from "../../../utils/index.js";

const execAsync = promisify(exec);

function extractImageMessage(webMessage) {
  if (webMessage.message?.imageMessage) {
    return webMessage.message.imageMessage;
  }
  if (
    webMessage.message?.extendedTextMessage?.contextInfo?.quotedMessage
      ?.imageMessage
  ) {
    return webMessage.message.extendedTextMessage.contextInfo.quotedMessage
      .imageMessage;
  }
  if (webMessage.message?.viewOnceMessageV2?.message?.imageMessage) {
    return webMessage.message.viewOnceMessageV2.message.imageMessage;
  }
  return null;
}

export default {
  name: "inverter",
  description: "Inverte cores da imagem (local, gratuito).",
  commands: ["inverter"],
  usage: `${PREFIX}inverter (marque/responda uma imagem)`,
  handle: async ({
    isImage,
    isQuotedImage,
    webMessage,
    sendErrorReply,
    sendWaitReact,
    sendSuccessReact,
    sendImageFromFile,
  }) => {
    if (!isImage && !isQuotedImage) {
      throw new InvalidParameterError(
        "Você precisa marcar uma imagem ou responder a uma imagem!"
      );
    }
    const imageMessage = extractImageMessage(webMessage);
    if (!imageMessage) {
      throw new InvalidParameterError("Não foi possível obter a imagem.");
    }
    await sendWaitReact();
    const stamp = Date.now();
    const inFile = path.join(TEMP_DIR, `${stamp}-inv-in.jpg`);
    const outFile = path.join(TEMP_DIR, `${stamp}-inv-out.jpg`);
    try {
      const downloaded = await downloadImageMessage(imageMessage);
      await fs.promises.writeFile(inFile, downloaded);
      const cmd = `ffmpeg -y -i "${inFile}" -vf "negate" "${outFile}"`;
      await execAsync(cmd, { timeout: 60000 });
      await sendSuccessReact();
      await sendImageFromFile(outFile);
    } catch (error) {
      console.error("inverter error:", error);
      await sendErrorReply("Falha ao inverter a imagem. Verifique ffmpeg.");
    } finally {
      try {
        if (fs.existsSync(inFile)) fs.unlinkSync(inFile);
      } catch {}
      try {
        if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
      } catch {}
    }
  },
};