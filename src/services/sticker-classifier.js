import { parentPort } from "node:worker_threads";
import * as tf from "@tensorflow/tfjs";
import "@tensorflow/tfjs-backend-wasm";
import { load } from "nsfwjs/core";
import { MobileNetV2Model } from "nsfwjs/models/mobilenet_v2";
import sharp from "sharp";

let model;
export function exceedsThreshold(predictions) {
  return predictions.some(({ className, probability }) =>
    (["Porn", "Hentai"].includes(className) && probability >= 0.95)
    || (className === "Sexy" && probability >= 0.99));
}

export async function classifySticker(buffer) {
  const options = { limitInputPixels: 1024 * 1024 };
  const { format, pages = 1 } = await sharp(buffer, options).metadata();
  if (format !== "webp") throw new Error("Formato de figurinha não suportado");
  if (!model) {
    if (!(await tf.setBackend("wasm"))) await tf.setBackend("cpu");
    model = await load("MobileNetV2", { modelDefinitions: [MobileNetV2Model] });
  }
  for (const page of new Set([0, Math.floor(pages / 2), pages - 1])) {
    const pixels = await sharp(buffer, { ...options, page })
      .resize(224, 224, { fit: "contain", background: "white" })
      .flatten({ background: "white" }).toColourspace("srgb").raw().toBuffer();
    const tensor = tf.tensor3d(new Uint8Array(pixels), [224, 224, 3], "int32");
    try {
      if (exceedsThreshold(await model.classify(tensor))) return true;
    } finally {
      tensor.dispose();
    }
  }
  return false;
}

parentPort?.on("message", async bytes => {
  try {
    parentPort.postMessage({ sexual: await classifySticker(Buffer.from(bytes)) });
  } catch (error) {
    parentPort.postMessage({ error: error.message });
  }
});
