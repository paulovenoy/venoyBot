/**
 * Funções comuns de uso geral
 * do bot. Não há
 * necessidade de modificar
 * este arquivo.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { delay } from "baileys";
import fs from "node:fs";
import path from "node:path";
import { ASSETS_DIR, BOT_EMOJI, TIMEOUT_IN_MILLISECONDS_BY_EVENT } from "../config.js";
import { getSafeGroupMetadata } from "../services/group-cache.js";
import {
  ajustAudioByBuffer,
  baileysIs,
  download,
  extractDataFromMessage,
  getPhoneFromLid,
  onlyNumbers,
  removeFileWithTimeout,
} from "./index.js";

/**
 * Mídia baixada pelo downloader local chega como caminho absoluto.
 * Nesses casos o envio deve usar o arquivo, não um fetch de URL.
 */
function isLocalMediaPath(value) {
  if (typeof value !== "string" || !path.isAbsolute(value)) return false;
  try {
    return fs.existsSync(value);
  } catch {
    return false;
  }
}

export function loadCommonFunctions({ socket, webMessage }) {
  const {
    args,
    commandName,
    fullArgs,
    fullMessage,
    isReply,
    prefix,
    remoteJid,
    replyLid,
    userLid,
    userAlt,
    userPhone,
    fromMe,
    replyText,
  } = extractDataFromMessage(webMessage);

  if (!remoteJid) {
    return null;
  }

  const isAudio = baileysIs(webMessage, "audio");
  const isImage = baileysIs(webMessage, "image");
  const isVideo = baileysIs(webMessage, "video");
  const isSticker = baileysIs(webMessage, "sticker");

  const withRetry = async (fn, maxRetries = 2, delayMs = 500) => {
    let lastError;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        let timer;
        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Timeout de envio do socket (8s)")), 8000);
        });

        try {
          return await Promise.race([fn(), timeoutPromise]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      } catch (error) {
        lastError = error;
        if (attempt < maxRetries) {
          await delay(delayMs * attempt);
        }
      }
    }

    throw new Error(
      `Falha após ${maxRetries} tentativas. Último erro: ${lastError?.message || "Desconhecido"}`
    );
  };

  const sendTypingState = async (anotherJid = "") => {
    const sendToJid = anotherJid || remoteJid;
    if (socket && typeof socket.sendPresenceUpdate === "function") {
      socket.sendPresenceUpdate("composing", sendToJid).catch(() => {});
    }
  };

  const sendRecordState = async (anotherJid = "") => {
    const sendToJid = anotherJid || remoteJid;
    if (socket && typeof socket.sendPresenceUpdate === "function") {
      socket.sendPresenceUpdate("recording", sendToJid).catch(() => {});
    }
  };

  const downloadAudio = async (webMessage, fileName) => {
    return await download(webMessage, fileName, "audio", "mpeg");
  };

  const downloadImage = async (webMessage, fileName) => {
    return await download(webMessage, fileName, "image", "png");
  };

  const downloadSticker = async (webMessage, fileName) => {
    return await download(webMessage, fileName, "sticker", "webp");
  };

  const downloadVideo = async (webMessage, fileName) => {
    return await download(webMessage, fileName, "video", "mp4");
  };

  const sendText = async (text, mentions) => {
    sendTypingState().catch(() => {});

    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await socket.sendMessage(remoteJid, {
      text: `${BOT_EMOJI} ${text}`,
      ...optionalParams,
    });
  };

  const sendEditedText = async (text, messageToEdit, mentions) => {
    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await socket.sendMessage(remoteJid, {
      text: `${BOT_EMOJI} ${text}`,
      ...optionalParams,
      edit: messageToEdit.key,
    });
  };

  const sendReply = async (text, mentions) => {
    sendTypingState().catch(() => {});

    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    // 1ª Tentativa: Envio com citação formal (quoted)
    try {
      return await socket.sendMessage(
        remoteJid,
        { text: `${BOT_EMOJI} ${text}`, ...optionalParams },
        webMessage?.message ? { quoted: webMessage } : {}
      );
    } catch (quoteErr) {
      // 2ª Tentativa: Envio direto no chat atual sem quoted (contorna SessionError: No sessions de participantes)
      try {
        return await socket.sendMessage(
          remoteJid,
          { text: `${BOT_EMOJI} ${text}`, ...optionalParams }
        );
      } catch (secondErr) {
        // 3ª Tentativa: Texto puro sem mentions nem quoted
        try {
          return await socket.sendMessage(remoteJid, {
            text: `${BOT_EMOJI} ${text}`,
          });
        } catch (thirdErr) {
          // 4ª Tentativa (Privado com LID): Se o envio para @lid falhar, envia para o número de telefone (@s.whatsapp.net)
          if (remoteJid && remoteJid.endsWith("@lid")) {
            try {
              let targetPhone = userPhone || "";
              if (!targetPhone) {
                targetPhone = getPhoneFromLid(remoteJid) || "";
              }

              if (targetPhone) {
                const phoneJid = `${onlyNumbers(targetPhone)}@s.whatsapp.net`;
                return await socket.sendMessage(phoneJid, {
                  text: `${BOT_EMOJI} ${text}`,
                });
              }
            } catch {}
          }
        }
      }
    }
  };

  const sendEditedReply = async (text, messageToEdit, mentions) => {
    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await socket.sendMessage(
      remoteJid,
      {
        text: `${BOT_EMOJI} ${text}`,
        ...optionalParams,
        edit: messageToEdit.key,
      },
      { quoted: JSON.parse(JSON.stringify(webMessage)) }
    );
  };

  const sendContact = async (phoneNumber, displayName) => {
    const phoneNumberHidrated = onlyNumbers(phoneNumber);

    const vcard =
      "BEGIN:VCARD\n" +
      "VERSION:3.0\n" +
      `FN:${displayName}\n` +
      `TEL;type=CELL;type=VOICE;waid=${phoneNumberHidrated}:${phoneNumber}\n` +
      "END:VCARD";

    await socket.sendMessage(remoteJid, {
      contacts: {
        displayName,
        contacts: [{ vcard }],
      },
    });
  };

  const sendLocation = async (latitude, longitude) => {
    await socket.sendMessage(remoteJid, {
      location: {
        degreesLatitude: latitude,
        degreesLongitude: longitude,
      },
    });
  };

  let didReact = false;

  const sendReact = async (emoji, msgKey = webMessage.key) => {
    didReact = true;
    try {
      return await socket.sendMessage(remoteJid, {
        react: {
          text: emoji,
          key: msgKey,
        },
      });
    } catch {
      return null;
    }
  };

  const hasReacted = () => didReact;

  const sendSuccessReact = async () => {
    return await sendReact("✅");
  };

  const sendWaitReact = async () => {
    return await sendReact("⏳");
  };

  const sendWarningReact = async () => {
    return await sendReact("⚠️");
  };

  const sendErrorReact = async () => {
    return await sendReact("❌");
  };

  const sendSuccessReply = async (text, mentions) => {
    sendSuccessReact().catch(() => {});
    return await sendReply(`✅ ${text}`, mentions);
  };

  const sendWaitReply = async (text, mentions) => {
    sendWaitReact().catch(() => {});
    return await sendReply(
      `⏳ Aguarde! ${text || "Carregando dados..."}`,
      mentions
    );
  };

  const sendWarningReply = async (text, mentions) => {
    sendWarningReact().catch(() => {});
    return await sendReply(`⚠️ Atenção! ${text}`, mentions);
  };

  const sendErrorReply = async (text, mentions) => {
    sendErrorReact().catch(() => {});
    return await sendReply(`❌ Erro! ${text}`, mentions);
  };

  const sendStickerFromFile = async (file, quoted = true) => {
    const quoteOpts = quoted && webMessage?.message ? { quoted: webMessage } : {};
    const buffer = Buffer.isBuffer(file) ? file : fs.readFileSync(file);
    const isAnim =
      buffer.includes(Buffer.from("ANIM")) ||
      buffer.includes(Buffer.from("ANMF"));

    try {
      return await socket.sendMessage(
        remoteJid,
        {
          sticker: buffer,
          isAnimated: isAnim,
        },
        quoteOpts
      );
    } catch (firstErr) {
      try {
        return await socket.sendMessage(remoteJid, {
          sticker: buffer,
          isAnimated: isAnim,
        });
      } catch (secondErr) {
        if (remoteJid && remoteJid.endsWith("@lid")) {
          try {
            let targetPhone = userPhone || "";
            if (!targetPhone) {
              targetPhone = getPhoneFromLid(remoteJid) || "";
            }
            if (targetPhone) {
              const phoneJid = `${onlyNumbers(targetPhone)}@s.whatsapp.net`;
              return await socket.sendMessage(phoneJid, {
                sticker: buffer,
                isAnimated: isAnim,
              });
            }
          } catch {}
        }
        throw secondErr;
      }
    }
  };

  const sendStickerFromURL = async (url, quoted = true) => {
    const quoteOpts = quoted && webMessage?.message ? { quoted: webMessage } : {};
    try {
      return await socket.sendMessage(
        remoteJid,
        {
          sticker: { url },
        },
        quoteOpts
      );
    } catch {
      return await socket.sendMessage(remoteJid, {
        sticker: { url },
      });
    }
  };

  const sendImageFromFile = async (
    file,
    caption = "",
    mentions = null,
    quoted = true
  ) => {
    const quoteOpts = quoted && webMessage?.message ? { quoted: webMessage } : {};

    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await withRetry(async () => {
      try {
        return await socket.sendMessage(
          remoteJid,
          {
            image: fs.readFileSync(file),
            caption: caption ? `${BOT_EMOJI} ${caption}` : "",
            ...optionalParams,
          },
          quoteOpts
        );
      } catch {
        return await socket.sendMessage(
          remoteJid,
          {
            image: fs.readFileSync(file),
            caption: caption ? `${BOT_EMOJI} ${caption}` : "",
            ...optionalParams,
          }
        );
      }
    });
  };

  const sendImageFromURL = async (
    url,
    caption = "",
    mentions = null,
    quoted = true
  ) => {
    if (isLocalMediaPath(url)) {
      return await sendImageFromFile(url, caption, mentions, quoted);
    }

    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};

    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await withRetry(async () => {
      return await socket.sendMessage(
        remoteJid,
        {
          image: { url },
          caption: caption ? `${BOT_EMOJI} ${caption}` : "",
          ...optionalParams,
        },
        { url, ...quotedObject }
      );
    });
  };

  const sendImageFromBuffer = async (
    buffer,
    caption = "",
    mentions = null,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};

    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await withRetry(async () => {
      return await socket.sendMessage(
        remoteJid,
        {
          image: buffer,
          caption: caption ? `${BOT_EMOJI} ${caption}` : "",
          ...optionalParams,
        },
        {
          ...quotedObject,
        }
      );
    });
  };

  const sendVideoFromFile = async (
    file,
    caption = "",
    mentions = null,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};

    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await socket.sendMessage(
      remoteJid,
      {
        video: fs.readFileSync(file),
        caption: caption ? `${BOT_EMOJI} ${caption}` : "",
        ...optionalParams,
      },
      {
        ...quotedObject,
      }
    );
  };

  const sendAudioFromFile = async (
    filePath,
    asVoice = false,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};

    const audioBuffer = fs.readFileSync(filePath);

    const {
      audioPath,
      audioBuffer: processedBuffer,
      oldAudioPath,
    } = await ajustAudioByBuffer(audioBuffer, asVoice);

    const mimetype = asVoice ? "audio/ogg; codecs=opus" : "audio/mpeg";

    if (asVoice) {
      await sendRecordState();
    }

    removeFileWithTimeout(audioPath);
    removeFileWithTimeout(oldAudioPath);

    return await socket.sendMessage(
      remoteJid,
      {
        audio: processedBuffer,
        mimetype,
        ptt: asVoice,
      },
      {
        ...quotedObject,
      }
    );
  };

  const sendAudioFromBuffer = async (
    buffer,
    asVoice = false,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};

    const {
      audioPath,
      audioBuffer: processedBuffer,
      oldAudioPath,
    } = await ajustAudioByBuffer(buffer, asVoice);

    const mimetype = asVoice ? "audio/ogg; codecs=opus" : "audio/mpeg";

    if (asVoice) {
      await sendRecordState();
    }

    removeFileWithTimeout(audioPath);
    removeFileWithTimeout(oldAudioPath);

    return await socket.sendMessage(
      remoteJid,
      {
        audio: processedBuffer,
        mimetype,
        ptt: asVoice,
      },
      {
        ...quotedObject,
      }
    );
  };

  const sendAudioFromURL = async (url, asVoice = false, quoted = true) => {
    if (isLocalMediaPath(url)) {
      return await sendAudioFromFile(url, asVoice, quoted);
    }

    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Failed to fetch audio from URL: ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = Buffer.from(arrayBuffer);

    const {
      audioPath,
      audioBuffer: processedBuffer,
      oldAudioPath,
    } = await ajustAudioByBuffer(audioBuffer, asVoice);

    const mimetype = asVoice ? "audio/ogg; codecs=opus" : "audio/mpeg";

    if (asVoice) {
      await sendRecordState();
    }

    removeFileWithTimeout(audioPath);
    removeFileWithTimeout(oldAudioPath);

    return await socket.sendMessage(
      remoteJid,
      {
        audio: processedBuffer,
        mimetype,
        ptt: asVoice,
      },
      {
        ...quotedObject,
      }
    );
  };

  const sendVideoFromURL = async (
    url,
    caption = "",
    mentions = null,
    quoted = true
  ) => {
    if (isLocalMediaPath(url)) {
      return await sendVideoFromFile(url, caption, mentions, quoted);
    }

    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};

    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await socket.sendMessage(
      remoteJid,
      {
        video: { url },
        caption: caption ? `${BOT_EMOJI} ${caption}` : "",
        ...optionalParams,
      },
      { url, ...quotedObject }
    );
  };

  const sendGifFromFile = async (
    file,
    caption = "",
    mentions = null,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};
    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await socket.sendMessage(
      remoteJid,
      {
        video: fs.readFileSync(file),
        caption: caption ? `${BOT_EMOJI} ${caption}` : "",
        gifPlayback: true,
        ...optionalParams,
      },
      {
        ...quotedObject,
      }
    );
  };

  const sendGifFromURL = async (
    url,
    caption = "",
    mentions = null,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};
    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await socket.sendMessage(
      remoteJid,
      {
        video: { url },
        caption: caption ? `${BOT_EMOJI} ${caption}` : "",
        gifPlayback: true,
        ...optionalParams,
      },
      { url, ...quotedObject }
    );
  };

  const sendGifFromBuffer = async (
    buffer,
    caption = "",
    mentions = null,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};
    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await socket.sendMessage(
      remoteJid,
      {
        video: buffer,
        caption: caption ? `${BOT_EMOJI} ${caption}` : "",
        gifPlayback: true,
        ...optionalParams,
      },
      {
        ...quotedObject,
      }
    );
  };

  const sendDocumentFromFile = async (
    file,
    mimetype,
    fileName,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};
    return await socket.sendMessage(
      remoteJid,
      {
        document: fs.readFileSync(file),
        mimetype: mimetype || "application/octet-stream",
        fileName: fileName || "documento.pdf",
      },
      {
        ...quotedObject,
      }
    );
  };

  const sendDocumentFromURL = async (
    url,
    mimetype,
    fileName,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};
    return await socket.sendMessage(
      remoteJid,
      {
        document: { url },
        mimetype: mimetype || "application/octet-stream",
        fileName: fileName || "documento.pdf",
      },
      { url, ...quotedObject }
    );
  };

  const sendDocumentFromBuffer = async (
    buffer,
    mimetype,
    fileName,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};
    return await socket.sendMessage(
      remoteJid,
      {
        document: buffer,
        mimetype: mimetype || "application/octet-stream",
        fileName: fileName || "documento.pdf",
      },
      {
        ...quotedObject,
      }
    );
  };

  const sendVideoFromBuffer = async (
    buffer,
    caption = "",
    mentions = null,
    quoted = true
  ) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};

    let optionalParams = {};

    if (mentions?.length) {
      optionalParams = { mentions };
    }

    return await socket.sendMessage(
      remoteJid,
      {
        video: buffer,
        caption: caption ? `${BOT_EMOJI} ${caption}` : "",
        ...optionalParams,
      },
      {
        ...quotedObject,
      }
    );
  };

  const sendStickerFromBuffer = async (buffer, quoted = true) => {
    const quotedObject = quoted
      ? { quoted: JSON.parse(JSON.stringify(webMessage)) }
      : {};
    return await socket.sendMessage(
      remoteJid,
      {
        sticker: buffer,
      },
      {
        ...quotedObject,
      }
    );
  };

  const sendPoll = async (title, options, singleChoice = false) => {
    return await socket.sendMessage(remoteJid, {
      poll: {
        name: `${BOT_EMOJI} ${title}`,
        selectableCount: singleChoice ? 1 : 0,
        toAnnouncementGroup: true,
        values: options.map((option) => option.optionName),
      },
    });
  };

  const isGroup = !!remoteJid?.endsWith("@g.us");
  const isGroupWithLid = !!userLid?.endsWith("@lid");

  const deleteMessage = async (key) => {
    const { id, remoteJid, participant } = key;

    const deleteKey = {
      remoteJid,
      fromMe: false,
      id,
      participant,
    };

    await socket.sendMessage(remoteJid, { delete: deleteKey });
  };

  const getGroupMetadata = async (groupJid = remoteJid) => {
    if (!groupJid.endsWith("@g.us")) {
      return null;
    }

    return await getSafeGroupMetadata(socket, groupJid);
  };

  const getGroupName = async (groupJid = remoteJid) => {
    if (!groupJid.endsWith("@g.us")) {
      return null;
    }

    const metadata = await getGroupMetadata(groupJid);
    return metadata?.subject || "";
  };

  const getGroupOwner = async (groupJid = remoteJid) => {
    if (!groupJid.endsWith("@g.us")) {
      return null;
    }

    const metadata = await getGroupMetadata(groupJid);
    return metadata?.owner || "";
  };

  const getGroupParticipants = async (groupJid = remoteJid) => {
    if (!groupJid.endsWith("@g.us")) {
      return [];
    }

    const metadata = await getGroupMetadata(groupJid);
    return metadata?.participants || [];
  };

  const getGroupAdmins = async (groupJid = remoteJid) => {
    if (!groupJid.endsWith("@g.us")) {
      return [];
    }

    const participants = await getGroupParticipants(groupJid);
    return participants
      .filter((p) => p.admin === "admin" || p.admin === "superadmin")
      .map((p) => p.id);
  };

  return {
    args,
    commandName,
    fullArgs,
    fullMessage,
    isGroup,
    isGroupWithLid,
    isAudio,
    isImage,
    isReply,
    isSticker,
    isVideo,
    prefix,
    remoteJid,
    replyLid,
    socket,
    userLid,
    userAlt,
    userPhone,
    fromMe,
    replyText,
    webMessage,
    deleteMessage,
    downloadAudio,
    downloadImage,
    downloadSticker,
    downloadVideo,
    getGroupAdmins,
    getGroupMetadata,
    getGroupName,
    getGroupOwner,
    getGroupParticipants,
    sendAudioFromBuffer,
    sendAudioFromFile,
    sendAudioFromURL,
    sendContact,
    sendDocumentFromBuffer,
    sendDocumentFromFile,
    sendDocumentFromURL,
    sendEditedReply,
    sendEditedText,
    sendErrorReact,
    sendErrorReply,
    sendGifFromBuffer,
    sendGifFromFile,
    sendGifFromURL,
    sendImageFromBuffer,
    sendImageFromFile,
    sendImageFromURL,
    sendLocation,
    sendPoll,
    sendReact,
    hasReacted,
    sendRecordState,
    sendReply,
    sendStickerFromBuffer,
    sendStickerFromFile,
    sendStickerFromURL,
    sendSuccessReact,
    sendSuccessReply,
    sendText,
    sendTypingState,
    sendVideoFromBuffer,
    sendVideoFromFile,
    sendVideoFromURL,
    sendWaitReact,
    sendWaitReply,
    sendWarningReact,
    sendWarningReply,
  };
}
