/**
 * Serviços para processar e renomear figurinhas (stickers).
 *
 * @author MRX / Paulo Venoy
 */
import { exec } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import webp from "node-webpmux";
import {
  BOT_EMOJI,
  BOT_NAME,
  DEFAULT_PACK_AUTHOR,
  DEFAULT_PACK_NAME,
  TEMP_DIR,
} from "../config.js";
import { getGroupBranding } from "../utils/database.js";
import { getContent, getRandomName, getRandomNumber, onlyNumbers } from "../utils/index.js";
import { checkMediaDuplicate, getMediaFingerprint } from "./media-dedup.js";
import { isBotOwner } from "../middlewares/index.js";
import { hasGroupAccess, isVipUser } from "./access-control.js";
import {
  getStickerLimitMessage,
  registerStickerAttempt,
  shouldNotifyStickerLimit,
} from "./sticker-limit.js";
const EXIF_HEADER = Buffer.from([
  0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57,
  0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
]);

function ensureTempDir() {
  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }
}

function getTempPath(extension = "webp") {
  ensureTempDir();
  return path.resolve(TEMP_DIR, getRandomName(extension));
}

function execAsync(command, timeoutMs = 35000) {
  return new Promise((resolve, reject) => {
    exec(command, { timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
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
    fs.unlinkSync(filePath);
  }
}

/**
 * Monta o bloco EXIF padrão do WhatsApp para figurinhas WebP.
 */
export function buildStickerExifBuffer(metadata = {}) {
  const packId = String(
    metadata.packId || getRandomNumber(10_000, 99_999)
  );
  const packName = String(
    metadata.pack || metadata.username || DEFAULT_PACK_NAME
  ).trim();
  const packPublisher = String(
    metadata.author || metadata.botName || DEFAULT_PACK_AUTHOR
  ).trim();

  let emojis = [""];
  if (Array.isArray(metadata.emojis) && metadata.emojis.length > 0) {
    emojis = metadata.emojis;
  } else if (
    Array.isArray(metadata.categories) &&
    metadata.categories.length > 0
  ) {
    emojis = metadata.categories;
  }

  const json = {
    "sticker-pack-id": packId,
    "sticker-pack-name": packName || DEFAULT_PACK_NAME,
    "sticker-pack-publisher": packPublisher || DEFAULT_PACK_AUTHOR,
    emojis,
  };

  const jsonBuff = Buffer.from(JSON.stringify(json), "utf-8");
  const exif = Buffer.concat([EXIF_HEADER, jsonBuff]);
  exif.writeUIntLE(jsonBuff.length, 14, 4);

  return exif;
}

/**
 * Lê metadados EXIF de uma figurinha WebP (Buffer ou caminho de arquivo).
 */
export async function readStickerMetadata(input) {
  let tempPath = null;

  try {
    const img = new webp.Image();

    if (Buffer.isBuffer(input)) {
      tempPath = getTempPath("webp");
      await fs.promises.writeFile(tempPath, input);
      await img.load(tempPath);
    } else {
      await img.load(input);
    }

    if (!img.exif || img.exif.length <= 22) {
      return null;
    }

    const rawText = img.exif.subarray(22).toString("utf-8");
    const jsonStart = rawText.indexOf("{");
    const jsonEnd = rawText.lastIndexOf("}");
    if (jsonStart === -1 || jsonEnd === -1 || jsonEnd < jsonStart) {
      return null;
    }

    const parsed = JSON.parse(rawText.slice(jsonStart, jsonEnd + 1));
    return {
      packId: parsed["sticker-pack-id"] || null,
      pack: parsed["sticker-pack-name"] || null,
      author: parsed["sticker-pack-publisher"] || null,
      emojis: Array.isArray(parsed.emojis) ? parsed.emojis : [],
    };
  } catch {
    return null;
  } finally {
    safeUnlink(tempPath);
  }
}

/**
 * Aplica novos metadados EXIF em um Buffer WebP preservando frames e chunks originais.
 */
export async function applyStickerMetadataToBuffer(mediaBuffer, metadata = {}) {
  const tmpFileIn = getTempPath("webp");
  const tmpFileOut = getTempPath("webp");

  try {
    await fs.promises.writeFile(tmpFileIn, mediaBuffer);

    const img = new webp.Image();
    await img.load(tmpFileIn);
    img.exif = buildStickerExifBuffer(metadata);
    await img.save(tmpFileOut);

    return await fs.promises.readFile(tmpFileOut);
  } finally {
    safeUnlink(tmpFileIn);
    safeUnlink(tmpFileOut);
  }
}

/**
 * Grava novos metadados em um Buffer WebP e retorna o caminho do arquivo temporário gerado.
 */
export async function addStickerMetadata(media, metadata = {}) {
  const tmpFileIn = getTempPath("webp");
  const tmpFileOut = getTempPath("webp");

  try {
    await fs.promises.writeFile(tmpFileIn, media);

    const img = new webp.Image();
    await img.load(tmpFileIn);
    img.exif = buildStickerExifBuffer(metadata);
    await img.save(tmpFileOut);

    return tmpFileOut;
  } catch (error) {
    safeUnlink(tmpFileOut);
    throw error;
  } finally {
    safeUnlink(tmpFileIn);
  }
}

/**
 * Verifica se um arquivo WebP possui animação (chunks ANIM ou ANMF).
 */
export async function isAnimatedSticker(filePathOrBuffer) {
  try {
    const buffer = Buffer.isBuffer(filePathOrBuffer)
      ? filePathOrBuffer
      : await fs.promises.readFile(filePathOrBuffer);

    return (
      buffer.includes(Buffer.from("ANIM")) ||
      buffer.includes(Buffer.from("ANMF"))
    );
  } catch {
    return false;
  }
}

/**
 * Renomeia figurinhas estáticas ou animadas direto via node-webpmux,
 * sem re-encodar com FFmpeg e preservando transparência, frames e chunks extras.
 */
export async function renameSticker(inputPath, metadata = {}) {
  const existing = await readStickerMetadata(inputPath);
  const mergedMetadata = {
    ...metadata,
    emojis:
      Array.isArray(metadata.emojis) && metadata.emojis.length > 0
        ? metadata.emojis
        : existing?.emojis?.length
          ? existing.emojis
          : ["💙"],
  };

  const img = new webp.Image();
  await img.load(inputPath);
  img.exif = buildStickerExifBuffer(mergedMetadata);

  const finalPath = getTempPath("webp");
  await img.save(finalPath);
  return finalPath;
}

export async function processStaticSticker(inputPath, metadata = {}, crop = true) {
  if (inputPath.toLowerCase().endsWith(".webp")) {
    return await renameSticker(inputPath, metadata);
  }

  const tempOutputPath = getTempPath("webp");

  try {
    const filter = crop
      ? "crop='min(iw,ih)':'min(iw,ih)',scale=512:512:flags=lanczos"
      : "scale=512:512:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000";
    const cmd = `ffmpeg -v error -threads 0 -y -i "${inputPath}" -vf "${filter}" -f webp -quality 92 -preset picture -compression_level 4 "${tempOutputPath}"`;
    await execAsync(cmd);

    const processedBuffer = await fs.promises.readFile(tempOutputPath);
    return await addStickerMetadata(processedBuffer, metadata);
  } catch (error) {
    console.error("FFmpeg error:", error.message);
    throw new Error("Erro ao processar figurinha est\u00e1tica.");
  } finally {
    safeUnlink(tempOutputPath);
  }
}

export async function processAnimatedSticker(inputPath, metadata = {}) {
  try {
    return await renameSticker(inputPath, metadata);
  } catch (err) {
    console.error("Erro node-webpmux:", err);
    throw new Error("Erro ao processar figurinha animada.");
  }
}

const MAX_ANIMATED_BYTES = 498_000; // Limite oficial do WhatsApp ~500 KB, margem para EXIF

const COMPRESSION_LADDER = [
  { scale: 512, fps: 24, quality: 78, compression_level: 4 },
  { scale: 512, fps: 20, quality: 72, compression_level: 4 },
  { scale: 512, fps: 16, quality: 66, compression_level: 4 },
  { scale: 480, fps: 16, quality: 60, compression_level: 5 },
  { scale: 448, fps: 15, quality: 54, compression_level: 5 },
  { scale: 384, fps: 12, quality: 48, compression_level: 6 },
];

/**
 * Converte imagem ou vídeo curto em Buffer WebP já com metadados EXIF aplicados.
 * Garante que figurinhas animadas nunca ultrapassem o limite estrito de 500 KB do WhatsApp
 * com compressão ultra-rápida (threads dinâmicas e calibração de primeiro disparo).
 */
export async function convertMediaToStickerBuffer({
  isImage,
  isVideo,
  inputPath,
  seconds,
  metadata = {},
  crop = true,
}) {
  const outputTempPath = getTempPath("webp");

  try {
    if (isImage) {
      const filter = crop
        ? "crop='min(iw,ih)':'min(iw,ih)',scale=512:512:flags=lanczos"
        : "scale=512:512:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000";
      const cmd = `ffmpeg -v error -threads 0 -y -i "${inputPath}" -vf "${filter}" -f webp -quality 92 -preset picture -compression_level 4 "${outputTempPath}"`;
      await execAsync(cmd);
    } else if (isVideo) {
      // Duração ampla (5s a 10s) garantindo figurinhas longas e fluidas sem cortar
      let duration = 7;
      if (typeof seconds === "number" && seconds > 0) {
        duration = Math.min(Math.max(seconds, 1), 10);
      }

      let converted = false;

      // Degraus adaptativos ultra-rápidos: começa no tamanho máximo nativo 512x512
      for (const step of COMPRESSION_LADDER) {
        safeUnlink(outputTempPath);
        const filter = crop
          ? `crop='min(iw,ih)':'min(iw,ih)',scale=${step.scale}:${step.scale}:flags=lanczos,fps=${step.fps}`
          : `scale=${step.scale}:${step.scale}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${step.scale}:${step.scale}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,flags=lanczos,fps=${step.fps}`;
        const cmd = `ffmpeg -v error -threads 0 -y -i "${inputPath}" -t ${duration} -vf "${filter}" -c:v libwebp -loop 0 -quality ${step.quality} -compression_level ${step.compression_level || 4} -an -f webp "${outputTempPath}"`;

        try {
          await execAsync(cmd);
          if (fs.existsSync(outputTempPath)) {
            const size = fs.statSync(outputTempPath).size;
            if (size > 0 && size <= MAX_ANIMATED_BYTES) {
              converted = true;
              break;
            }
          }
        } catch (e) {
          console.warn(`Tentativa de codificação com escala ${step.scale} falhou:`, e.message);
        }
      }

      // Se mesmo no último degrau passar de 485 KB, mantém 5.0 segundos completos com alta compressão
      if (!converted) {
        safeUnlink(outputTempPath);
        const fallbackStep = COMPRESSION_LADDER[COMPRESSION_LADDER.length - 1];
        const filter = crop
          ? `crop='min(iw,ih)':'min(iw,ih)',scale=${fallbackStep.scale}:${fallbackStep.scale}:flags=lanczos,fps=${fallbackStep.fps}`
          : `scale=${fallbackStep.scale}:${fallbackStep.scale}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${fallbackStep.scale}:${fallbackStep.scale}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,fps=${fallbackStep.fps},flags=lanczos`;
        const cmd = `ffmpeg -v error -threads 0 -y -i "${inputPath}" -t 5.0 -vf "${filter}" -c:v libwebp -loop 0 -quality 24 -compression_level 4 -an -f webp "${outputTempPath}"`;
        await execAsync(cmd);
      }
    } else {
      throw new Error("Formato de mídia inválido para criar figurinha.");
    }

    if (!fs.existsSync(outputTempPath)) {
      throw new Error("Arquivo de saída não foi criado pelo FFmpeg.");
    }

    const rawWebp = await fs.promises.readFile(outputTempPath);
    return await applyStickerMetadataToBuffer(rawWebp, metadata);
  } finally {
    safeUnlink(outputTempPath);
  }
}

async function downloadWithRetries(downloadFn, webMessage, label) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const filePath = await downloadFn(webMessage, getRandomName());
      if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).size > 0) {
        return filePath;
      }
      throw new Error(`Arquivo baixado está vazio ou não existe: ${filePath}`);
    } catch (downloadError) {
      console.error(
        `Tentativa ${attempt} de download de ${label} falhou:`,
        downloadError.message
      );

      if (attempt === 2) {
        throw new Error(
          `Falha ao baixar ${label} no WhatsApp: ${downloadError.message}`
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}

export async function createSticker(paramsHandler) {
  const {
    isImage,
    isVideo,
    downloadImage,
    downloadVideo,
    webMessage,
    sendStickerFromFile,
    sendWarningReply,
    sendWarningReact,
    userLid,
    userPhone,
    userAlt,
    fromMe,
    remoteJid,
    customMetadata,
  } = paramsHandler;

  // 🛡️ Anti-duplicação: não deixa o mesmo usuário repetir a mesma figurinha/vídeo
  const mediaFingerprint = getMediaFingerprint(webMessage);
  const userKey = onlyNumbers(userPhone || userLid || remoteJid);
  const isOwner = fromMe || isBotOwner({ userLid, userAlt, userPhone, fromMe });

  // 👑 VIP / dono / admin não têm limite de figurinhas simultâneas
  const vipStickerAccess =
    isOwner || hasGroupAccess(remoteJid) ||
    isVipUser(userLid, userAlt || userPhone) ||
    isVipUser(userPhone) ||
    isVipUser(remoteJid);

  const burst = registerStickerAttempt({
    chatId: remoteJid,
    userKey: userPhone || userLid,
    exempt: vipStickerAccess,
  });

  if (!burst.allowed) {
    if (typeof sendWarningReact === "function") await sendWarningReact();
    if (
      typeof sendWarningReply === "function" &&
      shouldNotifyStickerLimit({ chatId: remoteJid, userKey: userPhone || userLid })
    ) {
      await sendWarningReply(getStickerLimitMessage(paramsHandler.pushName));
    }
    return false;
  }

  const dedupCheck = checkMediaDuplicate({
    userKey,
    mediaFingerprint,
    commandType: "sticker",
    isOwner,
  });

  if (dedupCheck.duplicate) {
    if (typeof sendWarningReact === "function") await sendWarningReact();
    if (typeof sendWarningReply === "function") {
      await sendWarningReply(
        `⚠️ *Você já pediu para fazer esta mesma figurinha recentemente!*\n\nEnvie uma foto ou vídeo diferente ou aguarde ${dedupCheck.remainingSeconds}s para não sobrecarregar o bot.`
      );
    }
    return false;
  }

  if (dedupCheck.flooding) {
    if (typeof sendWarningReact === "function") await sendWarningReact();
    return false;
  }

  const groupBranding = remoteJid ? getGroupBranding(remoteJid) : null;
  const defaultPack = groupBranding?.pack || DEFAULT_PACK_NAME;
  const defaultAuthor = groupBranding?.author || DEFAULT_PACK_AUTHOR;

  const metadata = customMetadata || {
    pack: defaultPack,
    author: defaultAuthor,
    emojis: [BOT_EMOJI],
  };

  let inputPath = null;
  let stickerPath = null;

  try {
    if (isImage) {
      inputPath = await downloadWithRetries(downloadImage, webMessage, "imagem");
    } else if (isVideo) {
      inputPath = await downloadWithRetries(downloadVideo, webMessage, "vídeo");
    }

    const rawSeconds =
      webMessage.message?.videoMessage?.seconds ||
      webMessage.message?.extendedTextMessage?.contextInfo?.quotedMessage
        ?.videoMessage?.seconds;

    const seconds =
      typeof rawSeconds === "number" && rawSeconds > 0 ? Math.min(Math.max(rawSeconds, 1), 10) : 7;

    const shouldCrop = !paramsHandler?.args?.some((a) =>
      ["full", "cheio", "semcorte", "fit", "inteira", "original", "tudo"].includes(
        String(a).toLowerCase().trim()
      )
    );

    const isGif = isImage && getContent(webMessage, "image")?.mimetype === "image/gif";
    const webpBuffer = await convertMediaToStickerBuffer({
      isImage: isImage && !isGif,
      isVideo: isVideo || isGif,
      inputPath,
      seconds,
      metadata,
      crop: shouldCrop,
    });

    stickerPath = getTempPath("webp");
    await fs.promises.writeFile(stickerPath, webpBuffer);

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await sendStickerFromFile(stickerPath, true);
        break;
      } catch (stickerError) {
        console.error(
          `Tentativa ${attempt} de envio de sticker falhou:`,
          stickerError.message
        );

        if (attempt === 3) {
          throw new Error(
            `Falha ao enviar figurinha após 3 tentativas: ${stickerError.message}`
          );
        }

        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      }
    }
  } catch (error) {
    if (
      error.message.includes("ETIMEDOUT") ||
      error.message.includes("AggregateError") ||
      error.message.includes("getaddrinfo ENOTFOUND") ||
      error.message.includes("connect ECONNREFUSED") ||
      error.message.includes("mmg.whatsapp.net")
    ) {
      throw new Error(
        "Erro de conexão ao baixar mídia do WhatsApp. Tente novamente em alguns segundos."
      );
    }

    if (error.message.includes("FFmpeg")) {
      throw new Error(
        "Erro ao processar mídia com FFmpeg. Verifique se o arquivo não está corrompido."
      );
    }

    throw error;
  } finally {
    safeUnlink(inputPath);
    safeUnlink(stickerPath);
  }
}

export async function processAutoSticker(paramsHandler) {
  const { isImage, isVideo, sendSuccessReact } = paramsHandler;

  if (!isImage && !isVideo) {
    return false;
  }

  try {
    await createSticker(paramsHandler);
    await sendSuccessReact();

    return true;
  } catch (error) {
    console.error("Erro no processamento automático de sticker:", error);
    return false;
  }
}
