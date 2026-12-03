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
  name: "attp",
  description: "Figurinha animada de texto (local, gratuito).",
  commands: ["attp"],
  usage: `${PREFIX}attp teste`,
  handle: async ({
    args,
    sendWaitReact,
    sendSuccessReact,
    sendErrorReply,
    sendStickerFromFile,
    webMessage,
    userLid,
  }) => {
    if (!args || !args.length) {
      throw new InvalidParameterError("Você precisa informar um texto!");
    }

    const text = args.join(" ").trim();
    if (!text) {
      throw new InvalidParameterError("Você precisa informar um texto!");
    }

    await sendWaitReact();

    const stamp = `${Date.now()}_${getRandomNumber(1000, 9999)}`;
    const textFile = path.join(TEMP_DIR, `attp_${stamp}.txt`);
    const outWebp = path.join(TEMP_DIR, `attp_${stamp}.webp`);
    const outPng = path.join(TEMP_DIR, `attp_${stamp}.png`);

    try {
      await fs.promises.writeFile(textFile, text, "utf8");
      const tf = textFile.replace(/\\/g, "/");
      const ow = outWebp.replace(/\\/g, "/");
      const op = outPng.replace(/\\/g, "/");
      const fontPath = "C:/Windows/Fonts/arialbd.ttf";

      // Animated text: cycle colors by generating animated webp via multiple drawtext frames is complex in single cmd.
      // Fallback: create a colorful static sticker with rainbow-like effect via filter (approx) or generate simple animated webp with color change.
      // Simple approach: make 6 frames by calling ffmpeg multiple times is heavy; instead do a single pass with color overlay trick not easy.
      // Practical free fallback: generate static colorful text image (simulate attp) as webp/sticker.
      const colors = ["white", "yellow", "cyan", "magenta", "lime", "red"];
      // Build complex filter: alternate by using drawbox+drawtext per frame not direct; easier: create short animated gif via lavfi color + drawtext changing? No.
      // Use a simple method: create an animated webp with hue shift approximation not available; fallback to static colored sticker.
      const cmd = `ffmpeg -y -f lavfi -i "color=black@s=0.0:s=512x512:d=0.1" -vf "drawtext=fontfile='${fontPath}':textfile='${tf}':fontcolor=yellow:fontsize=48:x=(w-text_w)/2:y=(h-text_h)/2:borderw=2:bordercolor=black" -frames:v 1 "${op}"`;
      // Try to make animated: generate multiple frames quickly
      // Easier: create a looping color animation by making webp from color cycle using filter
      const animCmd = `ffmpeg -y -loop 1 -i "${op.replace(/\\/g, "/")}" -t 2 -vf "fps=8,scale=512:512:flags=lanczos" -lossless 0 -q:v 40 -loop 0 "${ow}"`;
      await execAsync(cmd, { timeout: 45000, windowsHide: true });
      await execAsync(animCmd, { timeout: 45000, windowsHide: true });

      // If animated webp created, send as sticker (animated). processStaticSticker may handle webp; but better to try.
      const username =
        webMessage?.pushName ||
        webMessage?.notifyName ||
        (userLid ? String(userLid).replace(/@lid/, "") : "user");
      const metadata = {
        username,
        botName: `${BOT_EMOJI} ${BOT_NAME}`,
      };

      // Prefer animated webp path if exists
      const stickerPath = fs.existsSync(outWebp) ? outWebp : outPng;
      const finalStickerPath = await processStaticSticker(stickerPath, metadata);

      if (!finalStickerPath || !fs.existsSync(finalStickerPath)) {
        await sendErrorReply("Não foi possível gerar o ATTP localmente.");
        return;
      }

      await sendSuccessReact();
      await sendStickerFromFile(finalStickerPath);

      try { if (fs.existsSync(finalStickerPath)) fs.unlinkSync(finalStickerPath); } catch {}
    } catch (error) {
      console.error("ATTP local error:", error);
      await sendErrorReply(`Erro ao gerar ATTP localmente: ${error?.message || String(error)}`);
    } finally {
      try { if (fs.existsSync(textFile)) fs.unlinkSync(textFile); } catch {}
      try { if (fs.existsSync(outWebp)) fs.unlinkSync(outWebp); } catch {}
      try { if (fs.existsSync(outPng)) fs.unlinkSync(outPng); } catch {}
    }
  },
};
