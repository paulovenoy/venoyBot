import assert from "node:assert";
import { proto } from "baileys";
import {
  buildSoundStickerWrapper,
  installSoundStickerEncoder,
  createStreamingSidecar,
  sendSoundSticker,
  SOUND_STICKER_BYTES,
  addStickerMetadata,
  inspectWebp,
} from "../services/sound-sticker.js";

function protoFields(buffer) {
  const fields = new Map();
  let offset = 0;
  while (offset < buffer.length) {
    let key = 0, mul = 1;
    while (true) {
      const b = buffer[offset++];
      key += (b & 0x7f) * mul;
      if (!(b & 0x80)) break;
      mul *= 128;
    }
    const wireType = key & 7;
    const fieldNum = key >> 3;

    if (wireType === 2) {
      let len = 0, lmul = 1;
      while (true) {
        const b = buffer[offset++];
        len += (b & 0x7f) * lmul;
        if (!(b & 0x80)) break;
        lmul *= 128;
      }
      const data = buffer.subarray(offset, offset + len);
      offset += len;
      if (!fields.has(fieldNum)) fields.set(fieldNum, []);
      fields.get(fieldNum).push(data);
    } else if (wireType === 0) {
      while (buffer[offset++] & 0x80) {}
    } else {
      break;
    }
  }
  return fields;
}

export async function runSoundStickerTests() {
  console.log("🧪 Iniciando testes do Sistema de Figurinhas com Som (CoelhoBugado)...");

  // 1. Mensagens comuns não mudam depois de instalar o encoder
  const sample = { conversation: "oi", stickerMessage: { mimetype: "image/webp", isAnimated: true } };
  const before = Buffer.from(proto.Message.encode(sample).finish());
  installSoundStickerEncoder();
  assert.deepStrictEqual(Buffer.from(proto.Message.encode(sample).finish()), before);
  console.log("✅ 1. Encoder de figurinhas não altera mensagens normais.");

  // 2. Mensagem sonorizada marcada sai exatamente como 134 -> 1 -> 26 -> 26
  const sticker = { mimetype: "image/webp", isAnimated: true, width: 512, height: 512 };
  const audio = { mimetype: "audio/ogg; codecs=opus", seconds: 3, streamingSidecar: Buffer.alloc(10, 7) };
  const wrapper = buildSoundStickerWrapper(sticker, audio);
  const message = {
    stickerMessage: sticker,
    messageContextInfo: {},
    [SOUND_STICKER_BYTES]: wrapper,
  };

  const encodedBytes = proto.Message.encode(message).finish();
  const top = protoFields(encodedBytes);
  assert.ok(!top.has(26), "Campo 26 (stickerMessage) não pode estar no primeiro nível");
  assert.ok(top.has(134), "Campo 134 (FutureProofMessage) deve estar no primeiro nível");

  const field134Payload = top.get(134)[0];
  const innerMsg1 = protoFields(field134Payload);
  assert.ok(innerMsg1.has(1), "Campo 1 da FutureProofMessage deve existir");

  const innerMsgContent = protoFields(innerMsg1.get(1)[0]);
  assert.ok(innerMsgContent.has(26), "Campo 26 (StickerMessage) deve existir dentro de FutureProofMessage");

  const stickerFields = protoFields(innerMsgContent.get(26)[0]);
  assert.ok(stickerFields.has(26), "Campo 26 (AudioMessage) deve existir dentro da StickerMessage");
  console.log("✅ 2. Estrutura Protobuf 134 -> 1 -> 26 -> 26 validada com 100% de precisão.");

  // 3. Streaming Sidecar
  const fakeAudio = Buffer.alloc(1024, 0x42);
  const fakeMediaKey = Buffer.alloc(32, 0x11);
  const { getMediaKeys } = await import("baileys");
  const { iv, cipherKey, macKey } = await getMediaKeys(fakeMediaKey, "audio");
  const { createCipheriv, createHmac, createHash } = await import("node:crypto");
  const cipher = createCipheriv("aes-256-cbc", cipherKey, iv);
  const encrypted = Buffer.concat([cipher.update(fakeAudio), cipher.final()]);
  const mac = createHmac("sha256", macKey).update(iv).update(encrypted).digest().subarray(0, 10);
  const fakeEncSha = createHash("sha256").update(encrypted).update(mac).digest();

  const sidecar = await createStreamingSidecar(fakeAudio, fakeMediaKey, fakeEncSha);
  assert.strictEqual(sidecar.length, 10);
  console.log("✅ 3. Streaming Sidecar criptográfico derivado com sucesso.");

  // 4. Fluxo completo de sendSoundSticker com socket mock
  const uploads = [];
  let relayedMessage = null;
  const mockSocket = {
    user: { id: "5511999990001@s.whatsapp.net" },
    waUploadToServer: async (_file, opts) => {
      uploads.push(opts.mediaType);
      return { mediaUrl: "https://mmg.whatsapp.net/fake", directPath: "/fake" };
    },
    relayMessage: async (targetJid, content, extra) => {
      relayedMessage = { targetJid, content, extra };
      return "fake_msg_id_123";
    },
  };

  const fakeWebp = Buffer.alloc(512, 0x00);
  const msgId = await sendSoundSticker(mockSocket, "120363413093844448@g.us", {
    sticker: fakeWebp,
    audio: fakeAudio,
    durationMs: 4000,
  });

  assert.ok(typeof msgId === "string" && msgId.length > 5);
  assert.ok(uploads.includes("sticker"));
  assert.ok(uploads.includes("audio"));
  assert.ok(relayedMessage);
  assert.strictEqual(relayedMessage.targetJid, "120363413093844448@g.us");
  console.log("✅ 4. sendSoundSticker executado com upload paralelo e relayMessage verificado.");

  console.log("\n🎉 TODOS OS TESTES DO COELHOBUGADO PASSARAM COM 100% DE SUCESSO!");
}

if (process.argv[1]?.includes("sound-sticker.test.js")) {
  runSoundStickerTests().catch((err) => {
    console.error("❌ Erro no teste sound-sticker:", err);
    process.exit(1);
  });
}
