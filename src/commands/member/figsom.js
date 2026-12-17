import { downloadContentFromMessage } from "baileys";
import fs from "node:fs";
import path from "node:path";
import {
  ASSETS_DIR,
  BOT_EMOJI,
  DEFAULT_PACK_AUTHOR,
  DEFAULT_PACK_NAME,
  PREFIX,
  TEMP_DIR,
} from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import {
  extractOggOpusAudio,
  normalizeAudioToOpus,
  sendSoundSticker,
} from "../../services/sound-sticker.js";
import { convertMediaToStickerBuffer } from "../../services/sticker.js";
import { getGroupBranding } from "../../utils/database.js";
import { getRandomName, onlyNumbers } from "../../utils/index.js";
import { checkMediaDuplicate, getMediaFingerprint } from "../../services/media-dedup.js";
import { isBotOwner } from "../../middlewares/index.js";
import { isVipUser } from "../../services/access-control.js";
import { recordStickerCreation } from "../../services/economy.js";

function safeUnlink(filePath) {
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {}
  }
}

/**
 * Extrai áudio de mensagens citadas ou da mensagem atual com busca profunda
 */
async function downloadQuotedAudio(webMessage) {
  const rawMsg =
    webMessage?.message?.ephemeralMessage?.message ||
    webMessage?.message?.viewOnceMessage?.message ||
    webMessage?.message?.viewOnceMessageV2?.message ||
    webMessage?.message?.documentWithCaptionMessage?.message ||
    webMessage?.message;

  const contextInfo =
    rawMsg?.extendedTextMessage?.contextInfo ||
    rawMsg?.imageMessage?.contextInfo ||
    rawMsg?.videoMessage?.contextInfo ||
    rawMsg?.stickerMessage?.contextInfo ||
    rawMsg?.audioMessage?.contextInfo;

  const quotedRaw =
    contextInfo?.quotedMessage?.ephemeralMessage?.message ||
    contextInfo?.quotedMessage?.viewOnceMessage?.message ||
    contextInfo?.quotedMessage?.viewOnceMessageV2?.message ||
    contextInfo?.quotedMessage;

  const audioMessage =
    quotedRaw?.audioMessage ||
    rawMsg?.audioMessage ||
    (quotedRaw?.documentMessage?.mimetype?.includes("audio")
      ? quotedRaw.documentMessage
      : null);

  if (!audioMessage) {
    return null;
  }

  try {
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Timeout ao baixar áudio citado (20s)")), 20000);
    });

    const downloadTask = (async () => {
      const stream = await downloadContentFromMessage(audioMessage, "audio");
      const chunks = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    })();

    let audioBuffer;
    try {
      audioBuffer = await Promise.race([downloadTask, timeoutPromise]);
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (!fs.existsSync(TEMP_DIR)) {
      fs.mkdirSync(TEMP_DIR, { recursive: true });
    }

    const audioPath = path.resolve(TEMP_DIR, getRandomName("ogg"));
    await fs.promises.writeFile(audioPath, audioBuffer);
    return audioPath;
  } catch (err) {
    console.error("[VENOY BOT | AUDIO DOWNLOAD ERROR]", err.message);
    return null;
  }
}

export default {
  name: "som",
  description:
    "Cria figurinha animada com áudio embutido diretamente nela (Sound Sticker) a partir de vídeo ou imagem/figurinha respondendo a um áudio.",
  commands: [
    "som",
    "figsom",
    "stickersom",
    "somfig",
    "fs",
    "figurasom",
    "fig-som",
  ],
  usage: `${PREFIX}som (envie ou responda um vídeo com áudio, ou imagem/figurinha respondendo a um áudio)`,
  /**
   * @param {CommandHandleProps} paramsHandler
   */
  handle: async ({
    args,
    isImage,
    isVideo,
    isSticker,
    downloadImage,
    downloadVideo,
    downloadSticker,
    webMessage,
    remoteJid,
    socket,
    sendWaitReact,
    sendSuccessReact,
    sendWarningReply,
    sendWarningReact,
    sendStickerFromFile,
    sendReply,
    userLid,
    userPhone,
    userAlt,
    pushName,
    fromMe,
  }) => {
    const isGroup = remoteJid && remoteJid.endsWith("@g.us");
    if (!isGroup) {
      const isOwner = fromMe || isBotOwner({ userLid, userAlt, userPhone, fromMe });
      const isVip = isVipUser(userLid, userAlt) || isVipUser(userPhone) || isVipUser(remoteJid);
      if (!isOwner && !isVip) {
        if (typeof sendReply === "function") {
          await sendReply(
            `🔒 *ACESSO EXCLUSIVO — VENOY BOT* 🔒\n\n` +
            `A criação de figurinhas com som no Privado (PV) é *exclusiva para assinantes VIP*.\n\n` +
            `🌐 *Compre pelo site oficial:* https://venoystickers.netlify.app/\n` +
            `⚡ *Ou pague via PIX na hora:* Envie */vip 1* para gerar o código Pix Copia e Cola instantâneo (R$ 6,99)!`
          );
        }
        return;
      }
    }

    // 🛡️ Anti-duplicação: não deixa o mesmo usuário repetir a mesma figurinha com som
    const mediaFingerprint = getMediaFingerprint(webMessage);
    const userKey = onlyNumbers(userPhone || userLid || remoteJid);
    const isOwner = fromMe || isBotOwner({ userLid, userAlt, userPhone, fromMe });
    const dedupCheck = checkMediaDuplicate({
      userKey,
      mediaFingerprint,
      commandType: "figsom",
      isOwner,
    });

    if (dedupCheck.duplicate) {
      if (typeof sendWarningReact === "function") await sendWarningReact();
      await sendWarningReply(
        `⚠️ *Você já gerou esta mesma figurinha com som recentemente!*\n\nEnvie um vídeo ou áudio diferente ou aguarde ${dedupCheck.remainingSeconds}s para não sobrecarregar o bot.`
      );
      return;
    }

    if (dedupCheck.flooding) {
      if (typeof sendWarningReact === "function") await sendWarningReact();
      return;
    }

    // 1. Tenta baixar áudio citado se houver
    const quotedAudio = isVideo ? null : await downloadQuotedAudio(webMessage);
    const hasAudio = !!quotedAudio;

    if (!isVideo && !isImage && !isSticker && !hasAudio) {
      safeUnlink(quotedAudio);
      throw new InvalidParameterError(
        `🔊 *COMO USAR O COMANDO ${PREFIX}som:*\n\n` +
          `1️⃣ *Vídeo com Som:* Envie ou responda a qualquer vídeo com som digitando \`${PREFIX}som\`\n` +
          `2️⃣ *Foto/Figurinha + Áudio:* Responda a uma foto ou figurinha citando um áudio com \`${PREFIX}som\`\n` +
          `3️⃣ *Áudio direto:* Responda a qualquer áudio com \`${PREFIX}som\` para gerar a figurinha sonora oficial!`
      );
    }

    sendWaitReact().catch(() => {});

    const groupBranding = remoteJid ? getGroupBranding(remoteJid) : null;
    const defaultPack = groupBranding?.pack || DEFAULT_PACK_NAME;
    const defaultAuthor = groupBranding?.author || DEFAULT_PACK_AUTHOR;

    const metadata = {
      pack: String(defaultPack).trim(),
      author: String(defaultAuthor).trim(),
      emojis: ["🔊", BOT_EMOJI],
    };

    let mediaInputPath = null;
    let stickerOutputPath = null;
    let audioOutputPath = quotedAudio;
    let webpBuffer = null;
    let maxDuration = 7;

    try {
      if (isVideo) {
        mediaInputPath = await downloadVideo(webMessage, getRandomName());
        const rawSeconds =
          webMessage.message?.videoMessage?.seconds ||
          webMessage.message?.extendedTextMessage?.contextInfo?.quotedMessage
            ?.videoMessage?.seconds;

        // Suporte a áudio de até 30 segundos completo!
        const audioDuration =
          typeof rawSeconds === "number" && rawSeconds > 0
            ? Math.min(Math.max(rawSeconds, 1), 30)
            : 30;

        maxDuration = audioDuration;

        // Sticker animado: até 15s, mantendo qualidade/límite WhatsApp
        const videoDuration = Math.min(audioDuration, 15);

        // Processa o vídeo em WebP e extrai o áudio em PARALELO simultâneo (rápido e direto)
        const [generatedWebp, extractedAudio] = await Promise.all([
          convertMediaToStickerBuffer({
            isImage: false,
            isVideo: true,
            inputPath: mediaInputPath,
            seconds: videoDuration,
            metadata,
            crop: true,
          }),
          extractOggOpusAudio(mediaInputPath, audioDuration),
        ]);

        webpBuffer = generatedWebp;
        stickerOutputPath = path.resolve(TEMP_DIR, getRandomName("webp"));
        await fs.promises.writeFile(stickerOutputPath, webpBuffer);
        audioOutputPath = extractedAudio;
      } else {
        // Se for áudio citado, normaliza para até 30 segundos em Ogg Opus mono
        if (quotedAudio) {
          const rawAudioSec =
            webMessage.message?.extendedTextMessage?.contextInfo?.quotedMessage
              ?.audioMessage?.seconds ||
            webMessage.message?.audioMessage?.seconds;

          maxDuration =
            typeof rawAudioSec === "number" && rawAudioSec > 0
              ? Math.min(Math.max(rawAudioSec, 1), 30)
              : 30;

          audioOutputPath = await normalizeAudioToOpus(quotedAudio, maxDuration);
        }

        if (isImage) {
          mediaInputPath = await downloadImage(webMessage, getRandomName());
          webpBuffer = await convertMediaToStickerBuffer({
            isImage: true,
            isVideo: false,
            inputPath: mediaInputPath,
            metadata,
            crop: true,
          });

          stickerOutputPath = path.resolve(TEMP_DIR, getRandomName("webp"));
          await fs.promises.writeFile(stickerOutputPath, webpBuffer);
        } else if (isSticker) {
          // Usuário citou uma figurinha existente
          mediaInputPath = await downloadSticker(webMessage, getRandomName());
          stickerOutputPath = mediaInputPath;
          if (fs.existsSync(stickerOutputPath)) {
            webpBuffer = await fs.promises.readFile(stickerOutputPath);
          }
        } else {
          // Usuário respondeu diretamente a um áudio com /som sem enviar foto
          const defaultImagePath = path.resolve(ASSETS_DIR, "images", "venoy-bot.png");
          mediaInputPath = fs.existsSync(defaultImagePath) ? defaultImagePath : null;

          if (mediaInputPath) {
            webpBuffer = await convertMediaToStickerBuffer({
              isImage: true,
              isVideo: false,
              inputPath: mediaInputPath,
              metadata,
              crop: true,
            });

            stickerOutputPath = path.resolve(TEMP_DIR, getRandomName("webp"));
            await fs.promises.writeFile(stickerOutputPath, webpBuffer);
          }
        }
      }

      let soundSent = false;

      // 1. Tenta envio sonoro oficial nativo (CoelhoBugado FutureProofMessage 134)
      if (audioOutputPath && fs.existsSync(audioOutputPath) && webpBuffer && socket?.user?.id) {
        try {
          const audioBuffer = await fs.promises.readFile(audioOutputPath);
          const rawFallbackJid =
            userPhone || (userAlt?.includes("@") ? userAlt : null);
          const fallbackJid = rawFallbackJid
            ? rawFallbackJid.includes("@")
              ? rawFallbackJid
              : `${onlyNumbers(rawFallbackJid)}@s.whatsapp.net`
            : null;

          await sendSoundSticker(socket, remoteJid, {
            sticker: webpBuffer,
            audio: audioBuffer,
            durationMs: Math.round(maxDuration * 1000),
            quoted: webMessage,
            fallbackJid,
          });
          soundSent = true;

          // Reage com 🔊 quando a figurinha com som é despachada com sucesso
          try {
            await socket.sendMessage(remoteJid, {
              react: { text: "🔊", key: webMessage.key },
            });
          } catch {
            await sendSuccessReact();
          }
        } catch (soundErr) {
          console.warn("[VENOY BOT | SOUND STICKER] Falha no relay sonoro, caindo para envio comum:", soundErr.message);
        }
      }

      // 2. Se não tinha áudio ou se o envio sonoro foi recusado, entrega figurinha visual garantida
      if (!soundSent && stickerOutputPath && fs.existsSync(stickerOutputPath)) {
        await sendStickerFromFile(stickerOutputPath, true);
        await sendSuccessReact();
      }

      // Registra na economia
      try {
        recordStickerCreation(userPhone || userAlt || userLid, pushName || "");
      } catch {}
    } catch (err) {
      console.error("[VENOY BOT | FIGURA COM SOM ERROR]", err);
      await sendReply(
        `❌ Erro ao gerar figurinha com som: ${err.message || "Falha na conversão"}. Verifique se o vídeo possui áudio válido e tente novamente.`
      ).catch(() => {});
    } finally {
      if (mediaInputPath && !mediaInputPath.includes("assets/images")) {
        safeUnlink(mediaInputPath);
      }
      safeUnlink(stickerOutputPath);
      safeUnlink(audioOutputPath);
    }
  },
};
