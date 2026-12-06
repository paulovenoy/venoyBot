/**
 * Serviço de edição natalina local (gratuito, offline, Windows + Linux).
 * - Detecta rostos na foto usando o algoritmo pico + cascade facefinder (JS puro)
 *   sobre pixels RGBA decodificados pelo Sharp.
 * - Posiciona o gorro de Natal proporcionalmente sobre cada cabeça detectada
 *   (com fallback elegante quando não há rosto humano na imagem).
 * - No modo com mensagem (/natal-mensagem), aplica acabamento festivo com
 *   flocos de neve, degradê inferior e texto "Feliz Natal!" (ou personalizado).
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { ASSETS_DIR, TEMP_DIR } from "../config.js";
import { getRandomNumber } from "../utils/index.js";

const SANTA_HAT_PATH = path.resolve(ASSETS_DIR, "images", "natal", "santa-hat.png");
const FACEFINDER_PATH = path.resolve(ASSETS_DIR, "models", "facefinder");

let cachedClassifyRegion = null;

/**
 * Desempacota o cascade binário `facefinder` do algoritmo pico (JS puro).
 */
function unpackCascade(bytes) {
  const dview = new DataView(new ArrayBuffer(4));
  let p = 8; // pula 8 bytes de cabeçalho

  dview.setUint8(0, bytes[p + 0]);
  dview.setUint8(1, bytes[p + 1]);
  dview.setUint8(2, bytes[p + 2]);
  dview.setUint8(3, bytes[p + 3]);
  const tdepth = dview.getInt32(0, true);
  p += 4;

  dview.setUint8(0, bytes[p + 0]);
  dview.setUint8(1, bytes[p + 1]);
  dview.setUint8(2, bytes[p + 2]);
  dview.setUint8(3, bytes[p + 3]);
  const ntrees = dview.getInt32(0, true);
  p += 4;

  const tcodesU8 = [];
  const tpredsF32 = [];
  const threshF32 = [];

  for (let t = 0; t < ntrees; t++) {
    tcodesU8.push(0, 0, 0, 0);
    const numNodes = Math.pow(2, tdepth) - 1;
    for (let n = 0; n < numNodes; n++) {
      tcodesU8.push(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);
      p += 4;
    }

    const numLeaves = Math.pow(2, tdepth);
    for (let l = 0; l < numLeaves; l++) {
      dview.setUint8(0, bytes[p + 0]);
      dview.setUint8(1, bytes[p + 1]);
      dview.setUint8(2, bytes[p + 2]);
      dview.setUint8(3, bytes[p + 3]);
      tpredsF32.push(dview.getFloat32(0, true));
      p += 4;
    }

    dview.setUint8(0, bytes[p + 0]);
    dview.setUint8(1, bytes[p + 1]);
    dview.setUint8(2, bytes[p + 2]);
    dview.setUint8(3, bytes[p + 3]);
    threshF32.push(dview.getFloat32(0, true));
    p += 4;
  }

  const tcodes = new Int8Array(tcodesU8);
  const tpreds = new Float32Array(tpredsF32);
  const thresh = new Float32Array(threshF32);

  return function classifyRegion(r, c, s, pixels, ldim) {
    r = (256 * r) | 0;
    c = (256 * c) | 0;
    let root = 0;
    let o = 0.0;
    const pow2tdepth = Math.pow(2, tdepth) >> 0;

    for (let i = 0; i < ntrees; i++) {
      let idx = 1;
      for (let j = 0; j < tdepth; j++) {
        const off = root + 4 * idx;
        const r1 = (r + tcodes[off + 0] * s) >> 8;
        const c1 = (c + tcodes[off + 1] * s) >> 8;
        const r2 = (r + tcodes[off + 2] * s) >> 8;
        const c2 = (c + tcodes[off + 3] * s) >> 8;
        idx = 2 * idx + (pixels[r1 * ldim + c1] <= pixels[r2 * ldim + c2] ? 1 : 0);
      }
      o += tpreds[pow2tdepth * i + idx - pow2tdepth];
      if (o <= thresh[i]) {
        return -1.0;
      }
      root += 4 * pow2tdepth;
    }
    return o - thresh[ntrees - 1];
  };
}

function runCascade(image, classifyRegion, params) {
  const { pixels, nrows, ncols, ldim } = image;
  const shiftfactor = params.shiftfactor;
  const scalefactor = params.scalefactor;
  const minsize = params.minsize;
  const maxsize = params.maxsize;

  const detections = [];
  let scale = minsize;

  while (scale <= maxsize) {
    const step = Math.max(1, (shiftfactor * scale) | 0);
    const offset = ((scale / 2 + 1) | 0);

    for (let r = offset; r <= nrows - offset; r += step) {
      for (let c = offset; c <= ncols - offset; c += step) {
        const q = classifyRegion(r, c, scale, pixels, ldim);
        if (q > 0.0) {
          detections.push([r, c, scale, q]);
        }
      }
    }
    scale *= scalefactor;
  }

  return detections;
}

function calcIoU(det1, det2) {
  const r1 = det1[0], c1 = det1[1], s1 = det1[2];
  const r2 = det2[0], c2 = det2[1], s2 = det2[2];

  const overr = Math.max(
    0,
    Math.min(r1 + s1 / 2, r2 + s2 / 2) - Math.max(r1 - s1 / 2, r2 - s2 / 2)
  );
  const overc = Math.max(
    0,
    Math.min(c1 + s1 / 2, c2 + s2 / 2) - Math.max(c1 - s1 / 2, c2 - s2 / 2)
  );

  return (overr * overc) / (s1 * s1 + s2 * s2 - overr * overc);
}

function clusterDetections(dets, iouThreshold) {
  dets.sort((a, b) => b[3] - a[3]);
  const assignments = new Array(dets.length).fill(0);
  const clusters = [];

  for (let i = 0; i < dets.length; i++) {
    if (assignments[i] !== 0) continue;

    let r = 0, c = 0, s = 0, q = 0, n = 0;
    for (let j = i; j < dets.length; j++) {
      if (calcIoU(dets[i], dets[j]) > iouThreshold) {
        assignments[j] = 1;
        r += dets[j][0];
        c += dets[j][1];
        s += dets[j][2];
        q += dets[j][3];
        n += 1;
      }
    }
    clusters.push([r / n, c / n, s / n, q]);
  }

  return clusters;
}

function getFaceClassifier() {
  if (cachedClassifyRegion) return cachedClassifyRegion;
  if (!fs.existsSync(FACEFINDER_PATH)) {
    return null;
  }
  const buf = fs.readFileSync(FACEFINDER_PATH);
  const bytes = new Int8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  cachedClassifyRegion = unpackCascade(bytes);
  return cachedClassifyRegion;
}

/**
 * Detecta rostos na imagem já orientada e retorna lista ordenada de { x, y, size, score }
 * nas coordenadas reais da imagem (width x height).
 */
export async function detectFacesInBuffer(imageBuffer, width, height) {
  const classifyRegion = getFaceClassifier();
  if (!classifyRegion) return [];

  const maxDetectDim = 440;
  const detectScale = Math.min(1, maxDetectDim / Math.max(width, height));
  const dw = Math.max(32, Math.round(width * detectScale));
  const dh = Math.max(32, Math.round(height * detectScale));

  const { data, info } = await sharp(imageBuffer)
    .resize(dw, dh, { fit: "fill" })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const minSide = Math.min(info.width, info.height);
  const rawDets = runCascade(
    {
      pixels: data,
      nrows: info.height,
      ncols: info.width,
      ldim: info.width,
    },
    classifyRegion,
    {
      shiftfactor: 0.1,
      minsize: Math.max(24, Math.round(minSide * 0.1)),
      maxsize: Math.round(minSide * 0.9),
      scalefactor: 1.1,
    }
  );

  const clustered = clusterDetections(rawDets, 0.2);

  // Threshold primário 5.0 (alta precisão); se vazio, tenta 3.5 para rostos mais suaves
  let filtered = clustered.filter((d) => d[3] >= 5.0);
  if (!filtered.length) {
    filtered = clustered.filter((d) => d[3] >= 3.5);
  }

  const invScale = 1 / detectScale;
  return filtered
    .slice(0, 6)
    .map(([r, c, s, q]) => ({
      x: c * invScale,
      y: r * invScale,
      size: s * invScale,
      score: q,
    }))
    .sort((a, b) => b.size - a.size);
}

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapTextLines(text, maxCharsPerLine = 26, maxLines = 2) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return ["Feliz Natal!"];

  const lines = [];
  let current = "";

  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + " " + word).length <= maxCharsPerLine) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }

  const usedWords = lines.join(" ").split(/\s+/).filter(Boolean).length;
  const remaining = words.slice(usedWords).join(" ");
  if (remaining && lines.length < maxLines) {
    lines.push(
      remaining.length > maxCharsPerLine + 4
        ? `${remaining.slice(0, maxCharsPerLine + 1)}...`
        : remaining
    );
  }

  return lines.length ? lines.slice(0, maxLines) : ["Feliz Natal!"];
}

/**
 * Gera o overlay SVG festivo com flocos de neve, degradê inferior e texto "Feliz Natal!"
 * (ou mensagem personalizada do usuário).
 */
function buildChristmasMessageSvg(width, height, customText = "") {
  const cleanText = String(customText || "").trim();
  const hasCustom = cleanText.length > 0;
  const mainText = hasCustom ? cleanText : "Feliz Natal!";
  const lines = wrapTextLines(mainText, 24, 2);

  const baseFontSize = Math.max(
    28,
    Math.min(Math.round(width * (lines.length > 1 ? 0.068 : 0.088)), Math.round(height * 0.11))
  );
  const subFontSize = Math.max(14, Math.round(baseFontSize * 0.34));
  const bannerHeight = Math.round(
    Math.max(height * 0.27, baseFontSize * (lines.length === 2 ? 2.8 : 2.1) + 46)
  );

  // Flocos decorativos deterministicos nos cantos superiores e rodapé
  const snowSeeds = [
    [0.08, 0.08, 0.009, 0.55],
    [0.17, 0.14, 0.006, 0.45],
    [0.86, 0.09, 0.01, 0.6],
    [0.92, 0.18, 0.006, 0.4],
    [0.06, 0.82, 0.007, 0.45],
    [0.93, 0.84, 0.008, 0.5],
    [0.14, 0.91, 0.005, 0.38],
    [0.83, 0.92, 0.006, 0.42],
  ];

  const snowflakesSvg = snowSeeds
    .map(([rx, ry, rr, op]) => {
      const cx = Math.round(width * rx);
      const cy = Math.round(height * ry);
      const r = Math.max(2.5, Math.round(Math.min(width, height) * rr));
      return `
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFFFF" fill-opacity="${op}" />
        <line x1="${cx - r * 1.8}" y1="${cy}" x2="${cx + r * 1.8}" y2="${cy}" stroke="#FFF7D6" stroke-opacity="${(op * 0.7).toFixed(2)}" stroke-width="${Math.max(1, r * 0.35)}" stroke-linecap="round" />
        <line x1="${cx}" y1="${cy - r * 1.8}" x2="${cx}" y2="${cy + r * 1.8}" stroke="#FFF7D6" stroke-opacity="${(op * 0.7).toFixed(2)}" stroke-width="${Math.max(1, r * 0.35)}" stroke-linecap="round" />
      `;
    })
    .join("\n");

  const lineHeight = Math.round(baseFontSize * 1.14);
  const bottomPad = Math.max(24, Math.round(height * 0.045));
  const lastLineY = height - bottomPad - (hasCustom ? 4 : Math.round(subFontSize * 1.35));
  const firstLineY = lastLineY - (lines.length - 1) * lineHeight;

  const textElements = lines
    .map((line, idx) => {
      const y = firstLineY + idx * lineHeight;
      return `
        <text x="${Math.round(width / 2)}" y="${y}" text-anchor="middle"
          font-family="Georgia, 'DejaVu Serif', 'Liberation Serif', serif"
          font-weight="bold" font-style="italic"
          font-size="${baseFontSize}"
          fill="#000000" fill-opacity="0.55" dx="0" dy="3">${escapeXml(line)}</text>
        <text x="${Math.round(width / 2)}" y="${y}" text-anchor="middle"
          font-family="Georgia, 'DejaVu Serif', 'Liberation Serif', serif"
          font-weight="bold" font-style="italic"
          font-size="${baseFontSize}"
          stroke="#7A0B14" stroke-width="${Math.max(2, Math.round(baseFontSize * 0.07))}"
          paint-order="stroke"
          fill="url(#goldText)">${escapeXml(line)}</text>
      `;
    })
    .join("\n");

  const subtitleY = hasCustom ? firstLineY - Math.round(baseFontSize * 0.92) : height - Math.round(bottomPad * 0.55);
  const subtitleText = hasCustom ? "FELIZ NATAL" : "QUE A MAGIA DO NATAL ILUMINE SEU DIA";

  const frameInset = Math.max(6, Math.round(Math.min(width, height) * 0.015));

  return Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="bottomFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1A0406" stop-opacity="0"/>
          <stop offset="55%" stop-color="#220508" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#140204" stop-opacity="0.88"/>
        </linearGradient>
        <linearGradient id="goldText" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFFDF5"/>
          <stop offset="55%" stop-color="#FFE49E"/>
          <stop offset="100%" stop-color="#F6B93B"/>
        </linearGradient>
      </defs>

      <rect x="0" y="${height - bannerHeight}" width="${width}" height="${bannerHeight}" fill="url(#bottomFade)" />

      <rect x="${frameInset}" y="${frameInset}" width="${width - frameInset * 2}" height="${height - frameInset * 2}"
        rx="${Math.round(frameInset * 1.4)}" fill="none"
        stroke="#F6D365" stroke-opacity="0.45" stroke-width="${Math.max(1.5, Math.round(Math.min(width, height) * 0.004))}" />

      ${snowflakesSvg}

      ${textElements}

      <text x="${Math.round(width / 2)}" y="${subtitleY}" text-anchor="middle"
        font-family="Arial, 'DejaVu Sans', 'Liberation Sans', sans-serif"
        font-weight="bold" letter-spacing="2"
        font-size="${subFontSize}"
        fill="#FFE9A8" fill-opacity="0.92">${escapeXml(subtitleText)}</text>
    </svg>
  `);
}

/**
 * Recorta/prepara o gorro redimensionado para caber dentro dos limites (width x height)
 * sem estourar o sharp.composite quando o topo da cabeça está próximo da borda.
 */
async function prepareHatComposite({ hatBuffer, hatSize, left, top, canvasWidth, canvasHeight }) {
  const resizedHat = await sharp(hatBuffer)
    .resize(hatSize, hatSize, { fit: "contain" })
    .png()
    .toBuffer();

  const srcX = Math.max(0, -left);
  const srcY = Math.max(0, -top);
  const dstX = Math.max(0, left);
  const dstY = Math.max(0, top);

  const visibleW = Math.min(hatSize - srcX, canvasWidth - dstX);
  const visibleH = Math.min(hatSize - srcY, canvasHeight - dstY);

  if (visibleW <= 12 || visibleH <= 12) {
    return null;
  }

  let finalInput = resizedHat;
  if (srcX > 0 || srcY > 0 || visibleW < hatSize || visibleH < hatSize) {
    finalInput = await sharp(resizedHat)
      .extract({
        left: srcX,
        top: srcY,
        width: visibleW,
        height: visibleH,
      })
      .png()
      .toBuffer();
  }

  return {
    input: finalInput,
    left: dstX,
    top: dstY,
  };
}

/**
 * Aplica o gorro de Natal (e opcionalmente a mensagem de Feliz Natal) em uma imagem.
 *
 * @param {string} inputPath Caminho da imagem recebida
 * @param {object} [options]
 * @param {boolean} [options.withMessage=false] Se true, adiciona faixa e mensagem de Feliz Natal
 * @param {string} [options.messageText=""] Texto customizado opcional para o modo com mensagem
 * @returns {Promise<{ outputPath: string, facesDetected: number }>}
 */
export async function applyChristmasEffect(
  inputPath,
  { withMessage = false, messageText = "" } = {}
) {
  if (!fs.existsSync(SANTA_HAT_PATH)) {
    throw new Error("Asset santa-hat.png não encontrado em assets/images/natal/");
  }

  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }

  // Orienta pela tag EXIF e normaliza resolução para boa qualidade
  const baseSharp = sharp(inputPath).rotate();
  const rawMeta = await baseSharp.metadata();
  const origW = rawMeta.width || 800;
  const origH = rawMeta.height || 800;
  const maxDim = Math.max(origW, origH);

  let workingBuffer;
  if (maxDim > 1440) {
    workingBuffer = await baseSharp
      .resize({
        width: origW >= origH ? 1440 : undefined,
        height: origH > origW ? 1440 : undefined,
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
  } else if (maxDim < 512) {
    const scaleUp = Math.min(2.2, 640 / maxDim);
    workingBuffer = await baseSharp
      .resize(Math.round(origW * scaleUp), Math.round(origH * scaleUp))
      .png()
      .toBuffer();
  } else {
    workingBuffer = await baseSharp.png().toBuffer();
  }

  const workMeta = await sharp(workingBuffer).metadata();
  const width = workMeta.width;
  const height = workMeta.height;

  const faces = await detectFacesInBuffer(workingBuffer, width, height);
  const hatBuffer = fs.readFileSync(SANTA_HAT_PATH);
  const composites = [];

  if (faces.length > 0) {
    for (const face of faces) {
      // No santa-hat.png (1024x1024), a aba vai de x=0.13..0.81 (centro 0.46) e base em y=0.81
      const hatSize = Math.max(
        64,
        Math.round(Math.min(face.size * 1.62, width * 0.92))
      );
      const hatLeft = Math.round(face.x - hatSize * 0.46);
      // Posiciona a base da aba branca (y=0.81 do PNG) logo acima das sobrancelhas/testa,
      // sem nunca empurrar o gorro para baixo sobre os olhos quando a cabeça está perto do topo.
      const browTopY = face.y - face.size * 0.38;
      const idealTop = Math.round(browTopY - hatSize * 0.81);
      const hatTop = Math.max(Math.round(-hatSize * 0.58), idealTop);

      const comp = await prepareHatComposite({
        hatBuffer,
        hatSize,
        left: hatLeft,
        top: hatTop,
        canvasWidth: width,
        canvasHeight: height,
      });

      if (comp) {
        composites.push(comp);
      }
    }
  }

  // Fallback elegante caso nenhum rosto seja detectado (foto de pet, objeto, avatar estilizado, etc.)
  if (composites.length === 0) {
    const hatSize = Math.max(96, Math.round(Math.min(width, height) * 0.48));
    const hatLeft = Math.round(width * 0.5 - hatSize * 0.46);
    const hatTop = Math.round(height * 0.03);

    const comp = await prepareHatComposite({
      hatBuffer,
      hatSize,
      left: hatLeft,
      top: hatTop,
      canvasWidth: width,
      canvasHeight: height,
    });
    if (comp) {
      composites.push(comp);
    }
  }

  if (withMessage) {
    const svgOverlay = buildChristmasMessageSvg(width, height, messageText);
    composites.push({
      input: svgOverlay,
      left: 0,
      top: 0,
    });
  }

  const outputPath = path.join(
    TEMP_DIR,
    `natal_${Date.now()}_${getRandomNumber(1000, 9999)}.jpg`
  );

  await sharp(workingBuffer)
    .composite(composites)
    .jpeg({ quality: 92, mozjpeg: true })
    .toFile(outputPath);

  return {
    outputPath,
    facesDetected: faces.length,
  };
}
