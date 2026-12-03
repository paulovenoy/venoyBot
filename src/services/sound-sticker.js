/**
 * Sistema de Envio de Figurinhas com Som do WhatsApp.
 * Baseado no repositório de referência: https://github.com/coelhobugado/whatsapp-figurinhas-com-som
 *
 * Estrutura Protobuf:
 *   Message
 *    └─ 134 FutureProofMessage
 *         └─ 1 Message
 *              └─ 26 StickerMessage (WebP animado)
 *                   └─ 26 AudioMessage (Ogg/Opus + streamingSidecar)
 */
import { exec } from "node:child_process";
import {
  createCipheriv,
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  generateWAMessageFromContent,
  getMediaKeys,
  prepareWAMessageMedia,
  proto,
} from "baileys";
import { TEMP_DIR } from "../config.js";
import { getRandomName } from "../utils/index.js";

const FIELD_STICKER = 26;          // Message.stickerMessage
const FIELD_STICKER_AUDIO = 26;    // StickerMessage.<áudio>, ausente no proto do Baileys
const FIELD_SOUND_WRAPPER = 134;   // Message.<FutureProofMessage da figurinha sonora>
const FIELD_FUTURE_PROOF_MESSAGE = 1;
const SIDECAR_CHUNK = 64 * 1024;

/**
 * Marca o objeto Message que deve sair no formato sonoro. É um Symbol enumerável para
 * sobreviver aos `{ ...message }` que o Baileys faz em alguns caminhos (grupos, reenvio).
 */
export const SOUND_STICKER_BYTES = Symbol.for("bot-figurinha-som.wrapper");

function varint(value) {
  const bytes = [];
  let current = value;
  do {
    let byte = current % 128;
    current = Math.floor(current / 128);
    if (current) byte |= 0x80;
    bytes.push(byte);
  } while (current);
  return Buffer.from(bytes);
}

/** Campo protobuf do tipo "length-delimited" (wire type 2). */
function lengthField(field, payload) {
  return Buffer.concat([
    varint(field * 8 + 2),
    varint(payload.length),
    payload,
  ]);
}

/** Números dos campos no primeiro nível de um Message já codificado. */
function topLevelFieldNumbers(buffer) {
  const fields = new Set();
  let offset = 0;
  while (offset < buffer.length) {
    let key = 0;
    let shift = 0;
    let byte;
    do {
      byte = buffer[offset++];
      key += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    } while (byte & 0x80);
    const field = Math.floor(key / 8);
    const wire = key & 7;
    fields.add(field);
    if (wire === 2) {
      let length = 0;
      shift = 0;
      do {
        byte = buffer[offset++];
        length += (byte & 0x7f) * 2 ** shift;
        shift += 7;
      } while (byte & 0x80);
      offset += length;
    } else if (wire === 0) {
      do {
        byte = buffer[offset++];
      } while (byte & 0x80);
    } else if (wire === 1) {
      offset += 8;
    } else if (wire === 5) {
      offset += 4;
    } else {
      break;
    }
    if (offset > buffer.length) break;
  }
  return fields;
}

/** Bytes do FutureProofMessage que vai no campo 134. */
export function buildSoundStickerWrapper(sticker, audio) {
  const stickerBytes = Buffer.concat([
    proto.Message.StickerMessage.encode(sticker).finish(),
    lengthField(FIELD_STICKER_AUDIO, proto.Message.AudioMessage.encode(audio).finish()),
  ]);
  const innerMessage = lengthField(FIELD_STICKER, stickerBytes);
  return lengthField(FIELD_FUTURE_PROOF_MESSAGE, innerMessage);
}

let encoderInstalled = false;

/**
 * Troca `proto.Message.encode` por uma versão que, para mensagens marcadas, envia o
 * envelope 134 no lugar do campo 26. As demais mensagens passam direto pelo original.
 */
export function installSoundStickerEncoder() {
  if (encoderInstalled) return;
  const original = proto.Message.encode;
  const patched = function encode(message, writer) {
    const wrapper = message?.[SOUND_STICKER_BYTES];
    if (!wrapper) return original.call(proto.Message, message, writer);
    // `stickerMessage` fica no objeto só para o Baileys marcar mediatype="sticker" na stanza.
    const { stickerMessage: _visibleOnlyToBaileys, ...rest } = message;
    const out = original.call(proto.Message, rest, writer);
    out.uint32(FIELD_SOUND_WRAPPER * 8 + 2).bytes(wrapper);
    return out;
  };
  proto.Message.encode = patched;
  encoderInstalled = true;
}

/**
 * streamingSidecar do áudio: um HMAC-SHA256 truncado em 10 bytes para cada bloco de 64 KiB
 * do arquivo cifrado, encadeado com os 16 bytes anteriores (o IV, no primeiro bloco).
 */
export async function createStreamingSidecar(audioBuffer, mediaKey, fileEncSha256) {
  const { iv, cipherKey, macKey } = await getMediaKeys(
    Buffer.from(mediaKey),
    "audio"
  );
  if (!iv || !cipherKey || !macKey) {
    throw new Error("Não consegui derivar as chaves do áudio.");
  }

  const cipher = createCipheriv("aes-256-cbc", cipherKey, iv);
  const encrypted = Buffer.concat([cipher.update(audioBuffer), cipher.final()]);
  const mac = createHmac("sha256", macKey).update(iv).update(encrypted).digest().subarray(0, 10);
  const hash = createHash("sha256").update(encrypted).update(mac).digest();

  if (hash.length !== fileEncSha256.length || !timingSafeEqual(hash, Buffer.from(fileEncSha256))) {
    throw new Error("O áudio cifrado não confere com o que foi enviado ao servidor.");
  }

  const parts = [];
  for (let start = 0; start < encrypted.length; start += SIDECAR_CHUNK) {
    const previous = start === 0 ? iv : encrypted.subarray(start - 16, start);
    const chunk = encrypted.subarray(start, start + SIDECAR_CHUNK);
    parts.push(createHmac("sha256", macKey).update(previous).update(chunk).digest().subarray(0, 10));
  }
  return Buffer.concat(parts);
}

const uploadOptions = (socket) => ({
  upload: socket.waUploadToServer,
  mediaUploadTimeoutMs: 60_000,
});

/**
 * Sobe o áudio da figurinha (com o streamingSidecar).
 */
export async function uploadStickerAudio(socket, audio) {
  const sound = await prepareWAMessageMedia(
    { audio, mimetype: "audio/ogg; codecs=opus", seconds: 1 },
    uploadOptions(socket)
  );
  const audioMessage = sound.audioMessage;
  if (!audioMessage?.mediaKey || !audioMessage.fileEncSha256) {
    throw new Error("Falha ao preparar o áudio da figurinha.");
  }
  audioMessage.streamingSidecar = await createStreamingSidecar(
    audio,
    audioMessage.mediaKey,
    audioMessage.fileEncSha256
  );
  return audioMessage;
}

/**
 * Faz upload das duas mídias (ao mesmo tempo), monta a mensagem sonora com o padrão CoelhoBugado e envia.
 */
export async function sendSoundSticker(
  socket,
  jid,
  {
    sticker,
    stickerBuffer,
    audio,
    audioBuffer,
    durationMs = 5000,
    quoted,
    uploadedAudio,
    fallbackJid,
  }
) {
  if (!socket?.user?.id) throw new Error("Socket do WhatsApp ainda não autenticado.");

  const stickerData = sticker || stickerBuffer;
  const audioData = audio || audioBuffer;

  if (!stickerData) throw new Error("Buffer da figurinha (sticker) ausente.");
  if (!audioData) throw new Error("Buffer do áudio ausente.");

  const [visual, audioMessage] = await Promise.all([
    prepareWAMessageMedia(
      { sticker: stickerData, isAnimated: true, width: 512, height: 512 },
      uploadOptions(socket)
    ),
    (uploadedAudio ?? Promise.reject(new Error("sem upload prévio"))).catch(() =>
      uploadStickerAudio(socket, audioData)
    ),
  ]);

  if (!visual.stickerMessage) throw new Error("Falha ao preparar as mídias da figurinha.");
  audioMessage.seconds = Math.max(1, Math.ceil(durationMs / 1000));

  installSoundStickerEncoder();

  const relayTo = async (targetJid, quotedMsg) => {
    let message;
    try {
      message = generateWAMessageFromContent(targetJid, visual, {
        userJid: socket.user.id,
        quoted: quotedMsg,
      });
    } catch {
      message = generateWAMessageFromContent(targetJid, visual, {
        userJid: socket.user.id,
      });
    }

    const content = message.message;
    if (!content?.stickerMessage || !message.key.id) {
      throw new Error("Falha ao montar a mensagem sonora.");
    }

    content.stickerMessage.isAnimated = true;
    const wrapper = buildSoundStickerWrapper(content.stickerMessage, audioMessage);
    content[SOUND_STICKER_BYTES] = wrapper;

    const fields = topLevelFieldNumbers(proto.Message.encode(content).finish());
    if (!fields.has(FIELD_SOUND_WRAPPER) || fields.has(FIELD_STICKER)) {
      throw new Error(
        `Encoder da figurinha sonora não aplicou o envelope 134 (campos: ${[...fields].join(",")}).`
      );
    }

    await socket.relayMessage(targetJid, content, { messageId: message.key.id });
    return message.key.id;
  };

  try {
    return await relayTo(jid, quoted);
  } catch (err) {
    if (quoted) {
      try {
        return await relayTo(jid, null);
      } catch {}
    }
    if (jid && jid.endsWith("@lid") && fallbackJid && fallbackJid !== jid) {
      return await relayTo(fallbackJid, null);
    }
    throw err;
  }
}

/** Alias para manter compatibilidade com implementações existentes */
export const sendNativeSoundSticker = sendSoundSticker;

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
    try {
      fs.unlinkSync(filePath);
    } catch {}
  }
}

/**
 * Extrai áudio Ogg/Opus mono de alta compatibilidade para o WhatsApp (até 30 segundos).
 * Usa filtro de alinhamento com first_pts=0 (CoelhoBugado) para o WhatsApp nunca recusar a reprodução.
 */
export async function extractOggOpusAudio(inputVideoPath, maxDuration = 30) {
  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }

  const audioPath = path.resolve(TEMP_DIR, getRandomName("ogg"));
  const duration = Math.min(Math.max(Number(maxDuration) || 10, 1), 30);
  const fadeOut = Math.max(0, duration - 0.12).toFixed(3);

  try {
    const filter = `aresample=async=1:first_pts=0,afade=t=in:d=0.02,afade=t=out:st=${fadeOut}:d=0.12`;
    const cmd = `ffmpeg -v error -threads 0 -y -i "${inputVideoPath}" -vn -sn -dn -map 0:a:0? -ac 1 -ar 48000 -t ${duration} -af "${filter}" -c:a libopus -b:a 64k -application audio -map_metadata -1 -f ogg "${audioPath}"`;
    await execAsync(cmd);

    if (fs.existsSync(audioPath) && fs.statSync(audioPath).size > 0) {
      return audioPath;
    }

    safeUnlink(audioPath);
    return null;
  } catch (err) {
    safeUnlink(audioPath);
    return null;
  }
}

/**
 * Normaliza qualquer áudio de entrada para OGG Opus mono compatível de até 30 segundos.
 */
export async function normalizeAudioToOpus(inputAudioPath, maxDuration = 30) {
  if (!inputAudioPath || !fs.existsSync(inputAudioPath)) return inputAudioPath;
  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }

  const audioPath = path.resolve(TEMP_DIR, getRandomName("ogg"));
  const duration = Math.min(Math.max(Number(maxDuration) || 10, 1), 30);
  const fadeOut = Math.max(0, duration - 0.12).toFixed(3);

  try {
    const filter = `aresample=async=1:first_pts=0,afade=t=in:d=0.02,afade=t=out:st=${fadeOut}:d=0.12`;
    const cmd = `ffmpeg -v error -threads 0 -y -i "${inputAudioPath}" -vn -sn -dn -map 0:a:0? -ac 1 -ar 48000 -t ${duration} -af "${filter}" -c:a libopus -b:a 64k -application audio -map_metadata -1 -f ogg "${audioPath}"`;
    await execAsync(cmd);

    if (fs.existsSync(audioPath) && fs.statSync(audioPath).size > 0) {
      return audioPath;
    }

    safeUnlink(audioPath);
    return inputAudioPath;
  } catch (err) {
    safeUnlink(audioPath);
    return inputAudioPath;
  }
}

function chunk(type, payload) {
  const header = Buffer.alloc(8);
  header.write(type, 0, "ascii");
  header.writeUInt32LE(payload.length, 4);
  return Buffer.concat([header, payload, payload.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
}

/**
 * Lê os blocos RIFF de um WebP sem decodificar imagens.
 */
export function inspectWebp(data) {
  if (data.length < 20 || data.toString("ascii", 0, 4) !== "RIFF" || data.toString("ascii", 8, 12) !== "WEBP") {
    throw new Error("Não é um arquivo WebP válido.");
  }
  if (data.readUInt32LE(4) + 8 !== data.length) throw new Error("Tamanho RIFF inconsistente.");
  let offset = 12, width = 0, height = 0, animated = false, frames = 0, durationMs = 0;
  while (offset + 8 <= data.length) {
    const type = data.toString("ascii", offset, offset + 4);
    const size = data.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (body + size > data.length) throw new Error("Bloco WebP truncado.");
    if (type === "VP8X") {
      animated = (data[body] & 0x02) !== 0;
      width = data.readUIntLE(body + 4, 3) + 1;
      height = data.readUIntLE(body + 7, 3) + 1;
    } else if (type === "ANMF") {
      frames++;
      durationMs += data.readUIntLE(body + 12, 3);
    } else if ((type === "VP8 " || type === "VP8L") && !width) {
      if (type === "VP8L") {
        const bits = data.readUInt32LE(body + 1);
        width = (bits & 0x3fff) + 1; height = ((bits >> 14) & 0x3fff) + 1;
      } else {
        width = data.readUInt16LE(body + 6) & 0x3fff; height = data.readUInt16LE(body + 8) & 0x3fff;
      }
      frames = 1;
    }
    offset = body + size + (size % 2);
  }
  if (offset !== data.length) throw new Error("Final do WebP inconsistente.");
  if (!animated && !frames) frames = 1;
  return { width, height, animated, frames, durationMs };
}

/**
 * Grava nome do pacote e autor no bloco EXIF do WebP diretamente em buffer puro (CoelhoBugado).
 */
export function addStickerMetadata(webpBuffer, meta = {}) {
  const info = inspectWebp(webpBuffer);
  const json = Buffer.from(JSON.stringify({
    "sticker-pack-id": randomUUID(),
    "sticker-pack-name": meta.packName || meta.pack || "Venoy Bot",
    "sticker-pack-publisher": meta.publisher || meta.author || "Paulo Venoy",
    emojis: meta.emojis ?? ["🔊"],
  }), "utf8");

  const tiff = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57,
    0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ]);
  tiff.writeUInt32LE(json.length, 14);
  const exif = chunk("EXIF", Buffer.concat([tiff, json]));

  const chunks = [];
  let offset = 12, hasVp8x = false, hasAlpha = false;
  while (offset < webpBuffer.length) {
    const type = webpBuffer.toString("ascii", offset, offset + 4), size = webpBuffer.readUInt32LE(offset + 4);
    const end = offset + 8 + size + (size % 2);
    if (type === "ALPH" || type === "VP8L") hasAlpha = true;
    if (type !== "EXIF") chunks.push(Buffer.from(webpBuffer.subarray(offset, end)));
    if (type === "VP8X") hasVp8x = true;
    offset = end;
  }
  if (!hasVp8x) {
    const vp8x = Buffer.alloc(10);
    vp8x[0] = hasAlpha ? 0x10 : 0;
    vp8x.writeUIntLE(info.width - 1, 4, 3);
    vp8x.writeUIntLE(info.height - 1, 7, 3);
    chunks.unshift(chunk("VP8X", vp8x));
  }
  chunks[0][8] = chunks[0][8] | 0x08; // VP8X: flag EXIF
  const body = Buffer.concat([Buffer.from("WEBP", "ascii"), ...chunks, exif]);
  const riff = Buffer.alloc(8);
  riff.write("RIFF", 0, "ascii");
  riff.writeUInt32LE(body.length, 4);
  return Buffer.concat([riff, body]);
}
