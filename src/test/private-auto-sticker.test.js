import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { addVipUser, removeVipUser } from "../services/access-control.js";
import { SOUND_STICKER_BYTES } from "../services/sound-sticker.js";
import { isAnimatedSticker } from "../services/sticker.js";
import { dynamicCommand } from "../utils/dynamicCommand.js";
import { loadCommonFunctions } from "../utils/loadCommonFunctions.js";

test("converte mídias recebidas no privado VIP conforme o formato e a faixa de áudio", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "venoy-auto-sticker-"));
  const vipJid = "5511999997740@s.whatsapp.net";
  const guestJid = "5511999997741@s.whatsapp.net";
  addVipUser(vipJid, "privado");
  t.after(() => {
    removeVipUser(vipJid);
    fs.rmSync(folder, { recursive: true, force: true });
  });

  const imageFile = path.join(folder, "image.png");
  const videoFile = path.join(folder, "video.mp4");
  const soundFile = path.join(folder, "sound.mp4");
  const gifFile = path.join(folder, "animation.gif");
  const frameSource = ["-f", "lavfi", "-i", "testsrc2=size=96x96:rate=10:duration=1"];
  const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
  ffmpeg(...frameSource, "-frames:v", "1", imageFile);
  ffmpeg(...frameSource, "-pix_fmt", "yuv420p", videoFile);
  ffmpeg(...frameSource, "-f", "lavfi", "-i", "sine=frequency=440:duration=1",
    "-pix_fmt", "yuv420p", "-shortest", soundFile);
  ffmpeg(...frameSource, gifFile);

  const stickers = [];
  const soundStickers = [];
  const replies = [];
  const downloads = [];
  const socket = {
    user: { id: "5511999997742@s.whatsapp.net" },
    sendMessage: async (_jid, content) => {
      if (content.text) replies.push(content.text);
      return { key: { id: "reply" } };
    },
    waUploadToServer: async () => ({
      mediaUrl: "https://example.test/media",
      directPath: "/media",
    }),
    relayMessage: async (_jid, content) => soundStickers.push(content[SOUND_STICKER_BYTES]),
  };

  const dispatch = async (id, message, { file, jid = vipJid, fromMe = false } = {}) => {
    const webMessage = { key: { id, remoteJid: jid, fromMe }, message };
    const params = loadCommonFunctions({ socket, webMessage });
    const download = async () => {
      downloads.push(id);
      assert.ok(file, "Mensagem fora da conversão automática");
      const copy = path.join(folder, "download-" + id + path.extname(file));
      fs.copyFileSync(file, copy);
      return copy;
    };
    await dynamicCommand({
      ...params,
      downloadImage: download,
      downloadVideo: download,
      sendStickerFromFile: async (filename) => stickers.push(fs.readFileSync(filename)),
    }, Date.now());
  };

  await dispatch("image", { imageMessage: { caption: "Legenda comum" } }, { file: imageFile });
  await dispatch("silent", { videoMessage: { seconds: 1 } }, { file: videoFile });
  await dispatch("gif", { documentMessage: { mimetype: "image/gif" } }, { file: gifFile });
  await dispatch("sound", { videoMessage: { seconds: 1 } }, { file: soundFile });

  assert.deepEqual(await Promise.all(stickers.map(isAnimatedSticker)), [false, true, true]);
  assert.equal(soundStickers.length, 1);
  assert.ok(soundStickers[0]?.length > 0);

  await dispatch("guest", { imageMessage: {} }, { jid: guestJid });
  await dispatch("sent-by-bot", { imageMessage: {} }, { fromMe: true });
  await dispatch("view-once", { viewOnceMessageV2: { message: { imageMessage: { viewOnce: true } } } });
  await dispatch("voice-note", { audioMessage: {} });
  await dispatch("explicit-sticker", { videoMessage: { caption: "/s", seconds: 1 } }, { file: soundFile });
  assert.equal(replies.filter((text) => text.includes("6,99")).length, 1);
  assert.deepEqual(downloads, ["image", "silent", "gif", "sound", "explicit-sticker"]);
  assert.equal(stickers.length, 4);
  assert.equal(soundStickers.length, 1);
});
