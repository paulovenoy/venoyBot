import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { BOT_EMOJI, BOT_NAME, PREFIX, TEMP_DIR } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { processStaticSticker } from "../../services/sticker.js";
import { getRandomNumber } from "../../utils/index.js";

const execAsync = promisify(exec);

export default {
  name: "brat",
  description: "Gera figurinha estilo Brat (texto verde no fundo branco).",
  commands: ["brat"],
  usage: `${PREFIX}brat Nem judas mentiu tanto assim ☠️`,
  handle: async ({
    args,
    sendWaitReact,
    sendErrorReply,
    sendSuccessReact,
    sendStickerFromFile,
    fullArgs,
    webMessage,
    userLid,
  }) => {
    if (!args || !args.length) {
      throw new InvalidParameterError(
        "Você precisa informar o texto. Ex: " + PREFIX + "brat olá mundo"
      );
    }

    const text = (fullArgs || args.join(" ")).trim();
    if (!text) {
      throw new InvalidParameterError("Você precisa informar o texto.");
    }

    await sendWaitReact();

    const stamp = `${Date.now()}_${getRandomNumber(1000, 9999)}`;
    const textFile = path.join(TEMP_DIR, `brat_${stamp}.txt`);
    const outPng = path.join(TEMP_DIR, `brat_${stamp}.png`);

    try {
      await fs.promises.writeFile(textFile, text, "utf8");
      const tf = textFile.replace(/\\/g, "/");
      const of = outPng.replace(/\\/g, "/");
      const fontPath = "C:/Windows/Fonts/arialbd.ttf";

      // Create white 512x512 with green centered text (brat style vibe)
      const cmd = `ffmpeg -y -f lavfi -i "color=white:s=512x512" -vf "drawtext=fontfile='${fontPath}':textfile='${tf}':fontcolor=0x8ACE00:fontsize=52:x=(w-text_w)/2:y=(h-text_h)/2:line_spacing=10" -frames:v 1 "${of}"`;
      await execAsync(cmd, { timeout: 45000, windowsHide: true });

      const username =
        webMessage?.pushName ||
        webMessage?.notifyName ||
        (userLid ? String(userLid).replace(/@lid/, "") : "user");

      const metadata = {
        username,
        botName: `${BOT_EMOJI} ${BOT_NAME}`,
      };

      const finalStickerPath = await processStaticSticker(outPng, metadata);

      if (!finalStickerPath || !fs.existsSync(finalStickerPath)) {
        await sendErrorReply("Não foi possível gerar a figurinha BRAT localmente.");
        return;
      }

      await sendSuccessReact();
      await sendStickerFromFile(finalStickerPath);

      try {
        if (fs.existsSync(finalStickerPath)) fs.unlinkSync(finalStickerPath);
      } catch {}
    } catch (error) {
      console.error("BRAT local error:", error);
      await sendErrorReply(
        `Erro ao gerar BRAT localmente: ${error?.message || String(error)}`
      );
    } finally {
      try {
        if (fs.existsSync(textFile)) fs.unlinkSync(textFile);
      } catch {}
      try {
        if (fs.existsSync(outPng)) fs.unlinkSync(outPng);
      } catch {}
    }
  },
};
