import { Worker } from "node:worker_threads";
import { createHash } from "node:crypto";
import { addAbortSignal } from "node:stream";
import NodeCache from "node-cache";
import { storeBounded } from "../utils/bounded-cache.js";
import { downloadContentFromMessage } from "baileys";

let worker;
let queue = Promise.resolve();
let pending = 0;
const maxBytes = 2 * 1024 * 1024;
const decisions = new NodeCache({ stdTTL: 3600, maxKeys: 2048 });

async function inspect(sticker) {
  const signal = AbortSignal.timeout(10000);
  const stream = await Promise.race([
    downloadContentFromMessage(sticker, "sticker").then(stream => addAbortSignal(signal, stream)),
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true })),
  ]);
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("Figurinha excede o limite de análise");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const key = createHash("sha256").update(bytes).digest("hex");
  const cached = decisions.get(key);
  if (cached !== undefined) return cached;
  if (!worker) {
    worker = new Worker(new URL("./sticker-classifier.js", import.meta.url));
    worker.unref();
  }
  const active = worker;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      active.off("message", onMessage);
      active.off("error", onError);
      active.off("exit", onExit);
    };
    const onMessage = result => {
      cleanup();
      if (result.error) reject(new Error(result.error));
      else {
        storeBounded(decisions, key, result.sexual, 2048);
        resolve(result.sexual);
      }
    };
    const onError = error => {
      cleanup();
      worker = undefined;
      void active.terminate();
      reject(error);
    };
    const onExit = () => onError(new Error("Classificador encerrado"));
    const timer = setTimeout(() => onError(new Error("Tempo de análise excedido")), 15000);
    active.once("message", onMessage).once("error", onError).once("exit", onExit);
    active.postMessage(bytes);
  });
}

export async function isSexualSticker(sticker) {
  if (pending >= 8) throw new Error("Fila de análise de figurinhas cheia");
  pending++;
  const enqueued = Date.now();
  const task = queue.then(() => {
    if (Date.now() - enqueued > 30000) throw new Error("Figurinha expirou na fila de análise");
    return inspect(sticker);
  });
  queue = task.catch(() => {});
  try {
    return await task;
  } finally {
    pending--;
  }
}
