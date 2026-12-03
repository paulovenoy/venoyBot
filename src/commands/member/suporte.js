import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BOT_EMOJI, PREFIX } from "../../config.js";
import { askVenoyAI } from "../../services/venoy-ai.js";
import { getRandomName } from "../../utils/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "../../..");

export default {
  name: "suporte",
  description: "Tire dúvidas com o suporte da Venoy Bot (IA gratuita).",
  commands: ["suporte", "help", "ajuda"],
  usage: `${PREFIX}suporte <sua dúvida>`,
  handle: async ({
    args,
    fullArgs,
    sendText,
    sendReply,
    sendReact,
    downloadImageFromMessage,
    webMessage,
    userJid,
    socket,
  }) => {
    const question = fullArgs?.trim() || "";
    if (!question) {
      await sendText(`Use: ${PREFIX}suporte <sua dúvida>`);
      return;
    }

    let imagePath = null;
    try {
      const imageBuffer = await downloadImageFromMessage(webMessage, getRandomName("jpg"));
      if (imageBuffer) {
        imagePath = path.join(ROOT_DIR, "assets", "temp", `${getRandomName("jpg")}`);
        await fs.promises.writeFile(imagePath, imageBuffer);
      }
    } catch {
      // sem imagem
    }

    try {
      const answer = await askVenoyAI({
        question,
        socket,
        userJid,
        imagePath,
      });
      await sendReact(BOT_EMOJI);
      await sendReply(answer);
    } finally {
      if (imagePath && fs.existsSync(imagePath)) {
        try {
          fs.unlinkSync(imagePath);
        } catch {}
      }
    }
  },
};
