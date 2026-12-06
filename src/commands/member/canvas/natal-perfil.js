/**
 * Comando /natal-perfil: cria uma foto de perfil 1024x1024 com moldura circular
 * natalina, gorro de Natal (se houver rosto) e selo @venoystudio.
 * Aceita foto enviada/respondida ou baixa automaticamente a foto de perfil do WhatsApp.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import axios from "axios";
import fs from "node:fs";
import path from "node:path";
import { PREFIX, TEMP_DIR } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { applyChristmasProfileFrame } from "../../../services/natal.js";
import { getRandomNumber } from "../../../utils/index.js";

export default {
  name: "natal-perfil",
  description:
    "Cria uma foto de perfil com moldura circular natalina e gorro de Natal.",
  commands: [
    "natal-perfil",
    "natalperfil",
    "moldura-natal",
    "molduranatal",
    "perfil-natal",
  ],
  usage: `${PREFIX}natal-perfil [texto opcional] (com foto, respondendo foto ou sem foto para usar sua foto do WhatsApp)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    isImage,
    fullArgs,
    downloadImage,
    sendSuccessReact,
    sendWaitReact,
    sendImageFromFile,
    sendErrorReply,
    socket,
    remoteJid,
    userLid,
    userPhone,
    webMessage,
  }) => {
    await sendWaitReact();

    const fileName = `natal_perfil_in_${Date.now()}_${getRandomNumber(1000, 9999)}`;
    let inputPath = null;
    let outputPath = null;

    try {
      if (isImage) {
        inputPath = await downloadImage(webMessage, fileName);
      } else {
        // Tenta baixar automaticamente a foto de perfil do usuário no WhatsApp
        const mentioned =
          webMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
        const candidates = [
          mentioned,
          userPhone ? `${String(userPhone).replace(/\D/g, "")}@s.whatsapp.net` : null,
          userLid,
          !remoteJid?.endsWith("@g.us") ? remoteJid : null,
        ].filter(Boolean);

        let picUrl = null;
        if (socket && typeof socket.profilePictureUrl === "function") {
          for (const jid of candidates) {
            try {
              picUrl = await socket.profilePictureUrl(jid, "image");
              if (picUrl) break;
            } catch {}
          }
        }

        if (!picUrl) {
          throw new InvalidParameterError(
            `Envie uma foto com ${PREFIX}natal-perfil na legenda (ou libere sua foto de perfil) para gerar sua moldura de Natal!`
          );
        }

        if (!fs.existsSync(TEMP_DIR)) {
          fs.mkdirSync(TEMP_DIR, { recursive: true });
        }

        const resp = await axios.get(picUrl, {
          responseType: "arraybuffer",
          timeout: 15_000,
        });
        inputPath = path.join(TEMP_DIR, `${fileName}.jpg`);
        fs.writeFileSync(inputPath, Buffer.from(resp.data));
      }

      const customLabel = (fullArgs || "").replace(/@\d+/g, "").trim();
      const result = await applyChristmasProfileFrame(inputPath, {
        label: customLabel,
      });
      outputPath = result.outputPath;

      await sendSuccessReact();
      await sendImageFromFile(
        outputPath,
        `🎄🖼️ *Foto de perfil natalina pronta!*\nJá está no formato ideal para usar no WhatsApp e Instagram (@venoystudio).`
      );
    } catch (error) {
      if (error instanceof InvalidParameterError) {
        throw error;
      }
      console.error("Erro no comando /natal-perfil:", error);
      await sendErrorReply(
        "Não consegui gerar a moldura de perfil natalina. Tente enviar uma foto diretamente com o comando!"
      );
    } finally {
      for (const file of [inputPath, outputPath]) {
        if (file && fs.existsSync(file)) {
          try {
            fs.unlinkSync(file);
          } catch {}
        }
      }
    }
  },
};
