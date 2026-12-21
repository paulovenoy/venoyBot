import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import test from "node:test";
import { Worker } from "node:worker_threads";
import { exceedsThreshold } from "../services/sticker-classifier.js";
import { getContent } from "../utils/index.js";

test("Exige confiança alta para agir sobre uma figurinha", () => {
  for (const [className, probability, expected] of [
    ["Porn", 0.96, true], ["Hentai", 0.95, true], ["Sexy", 0.99, true],
    ["Porn", 0.94, false], ["Sexy", 0.93, false], ["Neutral", 1, false],
  ]) {
    assert.equal(exceedsThreshold([{ className, probability }]), expected);
  }
});

test("Uma resposta de texto a uma figurinha não contém figurinha própria", () => {
  const message = { extendedTextMessage: { text: "olha isso", contextInfo: {
    quotedMessage: { stickerMessage: { mimetype: "image/webp" } },
  } } };
  assert.equal(getContent({ message }, "sticker", { includeQuoted: false }), null);
});

test("Worker carrega o modelo local, rejeita dados inválidos e libera a figurinha de dado", async t => {
  const worker = new Worker(new URL("../services/sticker-classifier.js", import.meta.url));
  t.after(() => worker.terminate());
  worker.postMessage(Buffer.from("webp inválido"));
  const [invalid] = await once(worker, "message");
  assert.ok(invalid.error);
  const dice = await readFile(new URL("../../assets/stickers/dice/1.webp", import.meta.url));
  worker.postMessage(dice);
  const [result] = await once(worker, "message");
  assert.deepEqual(result, { sexual: false });
});
