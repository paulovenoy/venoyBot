import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { PREFIX, TEMP_DIR } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { processStaticSticker } from "../../services/sticker.js";
import { getRandomNumber } from "../../utils/index.js";

const execAsync = promisify(exec);

export default {
  name: "ttp",
  description: "Faz figurinhas de texto (local, gratuito).",
  commands: ["ttp"],
  usage: `${PREFIX}ttp teste`,
  handle: async ({
    args,
    sendWaitReact,
    sendSuccessReact,
    sendErrorReply,
    sendStickerFromFile,
    fullArgs,
    webMessage,
    userLid,
  }) => {
    if (!args || !args.length) {
      throw new InvalidParameterError("Você precisa informar um texto!");
    }

    const text = (fullArgs || args.join(" ")).trim();
    if (!text) {
      throw new InvalidParameterError("Você precisa informar um texto!");
    }

    await sendWaitReact();

    const stamp = `${Date.now()}_${getRandomNumber(1000, 9999)}`;
    const textFile = path.join(TEMP_DIR, `ttp_${stamp}.txt`);
    const outPng = path.join(TEMP_DIR, `ttp_${stamp}.png`);

    try {
      await fs.promises.writeFile(textFile, text, "utf8");
      const tf = textFile.replace(/\\/g, "/");
      const op = outPng.replace(/\\/g, "/");
      const fontPath = "C:/Windows/Fonts/arialbd.ttf";

      // White bg, black text
      const cmd = `ffmpeg -y -f lavfi -i "color=white:s=512x512" -vf "drawtext=fontfile='${fontPath}':textfile='${tf}':fontcolor=black:fontsize=52:x=(w-text_w)/2:y=(h-text_h)/2:line_spacing=10:borderw=1:bordercolor=black" -frames:v 1 "${op}"`;
      await execAsync(cmd, { timeout: 45000, windowsHide: true });

      const username =
        webMessage?.pushName ||
        webMessage?.notifyName ||
        (userLid ? String(userLid).replace(/@lid/, "") : "user");
      const metadata = {
        username,
        botName: "💙 Venoy Bot",
      };

      const finalStickerPath = await processStaticSticker(outPng, metadata);
      if (!finalStickerPath || !fs.existsSync(finalStickerPath)) {
        await sendErrorReply("Não foi possível gerar o TTP localmente.");
        return;
      }
      await sendSuccessReact();
      await sendStickerFromFile(finalStickerPath);
      try { if (fs.existsSync(finalStickerPath)) fs.unlinkSync(finalStickerPath); } catch {}
    } catch (error) {
      console.error("TTP local error:", error);
      await sendErrorReply(`Erro ao gerar TTP localmente: ${error?.message || String(error)}`);
    } finally {
      try { if (fs.existsSync(textFile)) fs.unlinkSync(textFile); } catch {}
      try { if (fs.existsSync(outPng)) fs.unlinkSync(outPng); } catch {}
    }
  },
};
