/**
 * Serviço de edição natalina local (gratuito, offline, Windows + Linux).
 * - Detecta rostos na foto usando o algoritmo pico + cascade facefinder (JS puro)
 *   sobre pixels de luminância 1-canal decodificados pelo Sharp.
 * - Posiciona o gorro de Natal realista proporcionalmente sobre cada cabeça detectada
 *   (com enfeite discreto no canto superior quando não há rosto humano na imagem).
 * - No modo com mensagem (/natal-mensagem), aplica acabamento festivo com
 *   flocos de neve, degradê inferior, "Feliz Natal!" e assinatura @venoystudio.
 * - No modo perfil (/natal-perfil), gera avatar quadrado 1024x1024 com enquadramento
 *   inteligente, gorro (se houver rosto) e moldura circular natalina de alto padrão.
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
  let p = 8;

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
    const offset = (scale / 2 + 1) | 0;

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

  const maxDetectDim = 480;
  const detectScale = Math.min(1, maxDetectDim / Math.max(width, height));
  const dw = Math.max(32, Math.round(width * detectScale));
  const dh = Math.max(32, Math.round(height * detectScale));

  // IMPORTANTE: removeAlpha() garante 1 único byte por pixel (sem alpha intercalado).
  const { data, info } = await sharp(imageBuffer)
    .flatten({ background: "#000000" })
    .removeAlpha()
    .resize(dw, dh, { fit: "fill" })
    .toColorspace("b-w")
    .raw()
    .toBuffer({ resolveWithObject: true });

  let grayPixels = data;
  if (info.channels > 1) {
    grayPixels = new Uint8Array(info.width * info.height);
    for (let i = 0; i < grayPixels.length; i++) {
      grayPixels[i] = data[i * info.channels];
    }
  }

  const minSide = Math.min(info.width, info.height);
  const rawDets = runCascade(
    {
      pixels: grayPixels,
      nrows: info.height,
      ncols: info.width,
      ldim: info.width,
    },
    classifyRegion,
    {
      shiftfactor: 0.08,
      minsize: Math.max(26, Math.round(minSide * 0.11)),
      maxsize: Math.round(minSide * 0.88),
      scalefactor: 1.08,
    }
  );

  const clustered = clusterDetections(rawDets, 0.22);

  // Threshold alto (6.0) evita falsos positivos em roupas/fundos;
  // se não achar nada, tenta 4.5 para rostos com menos contraste.
  let filtered = clustered.filter((d) => d[3] >= 6.0);
  if (!filtered.length) {
    filtered = clustered.filter((d) => d[3] >= 4.5);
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

function wrapTextLines(text, maxCharsPerLine = 24, maxLines = 2) {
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
 * Selo minimalista com ícone do Instagram + @venoystudio em SVG.
 */
function buildInstagramBadgeSvg(x, y, fontSize) {
  const iconSize = Math.round(fontSize * 1.15);
  const ix = x;
  const iy = Math.round(y - iconSize * 0.85);
  const strokeW = Math.max(1.4, iconSize * 0.11);

  return `
    <g opacity="0.9">
      <rect x="${ix}" y="${iy}" width="${iconSize}" height="${iconSize}" rx="${Math.round(iconSize * 0.28)}"
        fill="none" stroke="#FFE9A8" stroke-width="${strokeW}" />
      <circle cx="${ix + iconSize / 2}" cy="${iy + iconSize / 2}" r="${(iconSize * 0.24).toFixed(1)}"
        fill="none" stroke="#FFE9A8" stroke-width="${strokeW}" />
      <circle cx="${(ix + iconSize * 0.74).toFixed(1)}" cy="${(iy + iconSize * 0.26).toFixed(1)}" r="${Math.max(1, iconSize * 0.065).toFixed(1)}"
        fill="#FFE9A8" />
      <text x="${ix + iconSize + Math.round(fontSize * 0.42)}" y="${y}"
        font-family="Arial, 'DejaVu Sans', 'Liberation Sans', sans-serif"
        font-weight="bold" letter-spacing="0.8"
        font-size="${fontSize}"
        fill="#FFF5D6">@venoystudio</text>
    </g>
  `;
}

/**
 * Gera o overlay SVG festivo com flocos de neve, degradê inferior, texto "Feliz Natal!"
 * (ou mensagem personalizada) e assinatura @venoystudio.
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
  const subFontSize = Math.max(13, Math.round(baseFontSize * 0.32));
  const brandFontSize = Math.max(12, Math.round(Math.min(width, height) * 0.024));
  const bannerHeight = Math.round(
    Math.max(height * 0.29, baseFontSize * (lines.length === 2 ? 2.9 : 2.2) + 62)
  );

  const snowSeeds = [
    [0.08, 0.08, 0.008, 0.52],
    [0.17, 0.14, 0.005, 0.42],
    [0.86, 0.09, 0.009, 0.55],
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
  const bottomPad = Math.max(28, Math.round(height * 0.052));
  const lastLineY = height - bottomPad - Math.round(subFontSize * 2.1);
  const firstLineY = lastLineY - (lines.length - 1) * lineHeight;

  const textElements = lines
    .map((line, idx) => {
      const y = firstLineY + idx * lineHeight;
      return `
        <text x="${Math.round(width / 2)}" y="${y}" text-anchor="middle"
          font-family="Georgia, 'DejaVu Serif', 'Liberation Serif', serif"
          font-weight="bold" font-style="italic"
          font-size="${baseFontSize}"
          fill="#000000" fill-opacity="0.58" dx="0" dy="3">${escapeXml(line)}</text>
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

  const subtitleY = hasCustom
    ? firstLineY - Math.round(baseFontSize * 0.92)
    : lastLineY + Math.round(subFontSize * 1.5);
  const subtitleText = hasCustom ? "FELIZ NATAL" : "QUE A MAGIA DO NATAL ILUMINE SEU DIA";

  const frameInset = Math.max(6, Math.round(Math.min(width, height) * 0.015));
  const badgeW = Math.round(brandFontSize * 9.2);
  const badgeX = Math.round(width / 2 - badgeW / 2);
  const badgeY = height - Math.max(14, Math.round(bottomPad * 0.42));

  return Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="bottomFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1A0406" stop-opacity="0"/>
          <stop offset="52%" stop-color="#220508" stop-opacity="0.6"/>
          <stop offset="100%" stop-color="#140204" stop-opacity="0.92"/>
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

      ${buildInstagramBadgeSvg(badgeX, badgeY, brandFontSize)}
    </svg>
  `);
}

/**
 * Gera moldura circular natalina de alto padrão para foto de perfil (1024x1024).
 */
function buildProfileFrameSvg(size = 1024, badgeText = "") {
  const cx = size / 2;
  const cy = size / 2;
  const cleanLabel = String(badgeText || "").trim().slice(0, 28) || "FELIZ NATAL";

  // Bolinhas/enfeites dourados e vermelhos ao redor do aro circular
  const ornamentAngles = [
    -155, -135, -115, -65, -45, -25,
    25, 45, 135, 155,
  ];
  const ornamentsSvg = ornamentAngles
    .map((deg, i) => {
      const rad = (deg * Math.PI) / 180;
      const rRing = size * 0.468;
      const ox = (cx + Math.cos(rad) * rRing).toFixed(1);
      const oy = (cy + Math.sin(rad) * rRing).toFixed(1);
      const isGold = i % 2 === 0;
      const radius = isGold ? 10 : 8;
      return `
        <circle cx="${ox}" cy="${oy}" r="${radius + 3}" fill="#0B2E1E" fill-opacity="0.65" />
        <circle cx="${ox}" cy="${oy}" r="${radius}" fill="${isGold ? "url(#goldRing)" : "#D91E2A"}" />
        <circle cx="${Number(ox) - 2.5}" cy="${Number(oy) - 2.5}" r="${(radius * 0.32).toFixed(1)}" fill="#FFFFFF" fill-opacity="0.7" />
      `;
    })
    .join("\n");

  // Estrelinhas brilhantes ao redor do aro
  const stars = [
    [-168, 0.44, 9],
    [-90, 0.472, 13],
    [-12, 0.44, 9],
    [16, 0.445, 7],
    [164, 0.445, 7],
  ];
  const starsSvg = stars
    .map(([deg, distR, sr]) => {
      const rad = (deg * Math.PI) / 180;
      const sx = (cx + Math.cos(rad) * size * distR).toFixed(1);
      const sy = (cy + Math.sin(rad) * size * distR).toFixed(1);
      return `
        <path d="M ${sx} ${Number(sy) - sr} L ${Number(sx) + sr * 0.28} ${Number(sy) - sr * 0.28} L ${Number(sx) + sr} ${sy} L ${Number(sx) + sr * 0.28} ${Number(sy) + sr * 0.28} L ${sx} ${Number(sy) + sr} L ${Number(sx) - sr * 0.28} ${Number(sy) + sr * 0.28} L ${Number(sx) - sr} ${sy} L ${Number(sx) - sr * 0.28} ${Number(sy) - sr * 0.28} Z"
          fill="#FFF7D6" fill-opacity="0.92" />
      `;
    })
    .join("\n");

  const ribbonY = Math.round(size * 0.855);
  const ribbonW = Math.round(size * 0.42);
  const ribbonH = Math.round(size * 0.072);
  const ribbonX = Math.round(cx - ribbonW / 2);

  return Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <defs>
        <radialGradient id="cornerVignette" cx="50%" cy="50%" r="55%">
          <stop offset="76%" stop-color="#091C13" stop-opacity="0"/>
          <stop offset="93%" stop-color="#0A2116" stop-opacity="0.65"/>
          <stop offset="100%" stop-color="#06140D" stop-opacity="0.92"/>
        </radialGradient>
        <linearGradient id="goldRing" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FFF5C8"/>
          <stop offset="35%" stop-color="#F6C84C"/>
          <stop offset="70%" stop-color="#C98A1B"/>
          <stop offset="100%" stop-color="#FFE89C"/>
        </linearGradient>
        <linearGradient id="redRibbon" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#7A0912"/>
          <stop offset="50%" stop-color="#C91423"/>
          <stop offset="100%" stop-color="#7A0912"/>
        </linearGradient>
      </defs>

      <!-- Vinheta nas bordas externas para destacar o avatar circular -->
      <rect width="${size}" height="${size}" fill="url(#cornerVignette)" />

      <!-- Anel verde pinheiro externo -->
      <circle cx="${cx}" cy="${cy}" r="${Math.round(size * 0.478)}"
        fill="none" stroke="#144D31" stroke-width="26" stroke-opacity="0.88" />

      <!-- Anel vermelho natalino -->
      <circle cx="${cx}" cy="${cy}" r="${Math.round(size * 0.456)}"
        fill="none" stroke="#B7121F" stroke-width="14" stroke-opacity="0.95" />

      <!-- Aros dourados metálicos -->
      <circle cx="${cx}" cy="${cy}" r="${Math.round(size * 0.49)}"
        fill="none" stroke="url(#goldRing)" stroke-width="6" />
      <circle cx="${cx}" cy="${cy}" r="${Math.round(size * 0.445)}"
        fill="none" stroke="url(#goldRing)" stroke-width="5" />

      ${ornamentsSvg}
      ${starsSvg}

      <!-- Faixa festiva inferior dentro da área segura do círculo -->
      <rect x="${ribbonX}" y="${ribbonY}" width="${ribbonW}" height="${ribbonH}" rx="${Math.round(ribbonH / 2)}"
        fill="url(#redRibbon)" stroke="url(#goldRing)" stroke-width="3.5" />

      <text x="${cx}" y="${ribbonY + Math.round(ribbonH * 0.68)}" text-anchor="middle"
        font-family="Georgia, 'DejaVu Serif', 'Liberation Serif', serif"
        font-weight="bold" letter-spacing="2"
        font-size="${cleanLabel.length > 16 ? 24 : 30}"
        fill="#FFF7DB">${escapeXml(cleanLabel)}</text>

      <text x="${cx}" y="${Math.round(size * 0.955)}" text-anchor="middle"
        font-family="Arial, 'DejaVu Sans', 'Liberation Sans', sans-serif"
        font-weight="bold" letter-spacing="1"
        font-size="18"
        fill="#FFE8A8" fill-opacity="0.9">@venoystudio</text>
    </svg>
  `);
}

/**
 * Recorta/prepara o gorro redimensionado para caber dentro dos limites (width x height)
 * sem estourar o sharp.composite quando o topo da cabeça está próximo da borda.
 */
async function prepareHatComposite({
  hatBuffer,
  hatSize,
  left,
  top,
  canvasWidth,
  canvasHeight,
  rotateDeg = 0,
}) {
  let hatPipe = sharp(hatBuffer).resize(hatSize, hatSize, { fit: "contain" });
  if (rotateDeg !== 0) {
    hatPipe = hatPipe.rotate(rotateDeg, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  }
  const { data: resizedHat, info } = await hatPipe.png().toBuffer({ resolveWithObject: true });
  const rw = info.width;
  const rh = info.height;

  const srcX = Math.max(0, -left);
  const srcY = Math.max(0, -top);
  const dstX = Math.max(0, left);
  const dstY = Math.max(0, top);

  const visibleW = Math.min(rw - srcX, canvasWidth - dstX);
  const visibleH = Math.min(rh - srcY, canvasHeight - dstY);

  if (visibleW <= 12 || visibleH <= 12) {
    return null;
  }

  let finalInput = resizedHat;
  if (srcX > 0 || srcY > 0 || visibleW < rw || visibleH < rh) {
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
 * Monta os composites do gorro de Natal para rostos detectados (ou enfeite no canto se não houver rosto).
 */
async function buildHatComposites({ workingBuffer, width, height, hatBuffer }) {
  const faces = await detectFacesInBuffer(workingBuffer, width, height);
  const composites = [];

  if (faces.length > 0) {
    for (const face of faces) {
      const hatSize = Math.max(
        64,
        Math.round(Math.min(face.size * 1.56, width * 0.9))
      );
      const hatLeft = Math.round(face.x - hatSize * 0.455);
      const browTopY = face.y - face.size * 0.40;
      const idealTop = Math.round(browTopY - hatSize * 0.80);
      const hatTop = Math.max(Math.round(-hatSize * 0.56), idealTop);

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

  // Fallback discreto e limpo quando não há rosto humano na imagem:
  // coloca um gorro proporcional inclinado no canto superior direito sem tampar o centro.
  if (composites.length === 0) {
    const hatSize = Math.max(72, Math.min(280, Math.round(Math.min(width, height) * 0.28)));
    const margin = Math.max(8, Math.round(Math.min(width, height) * 0.025));
    const hatLeft = Math.max(0, width - hatSize - margin);
    const hatTop = margin;

    const comp = await prepareHatComposite({
      hatBuffer,
      hatSize,
      left: hatLeft,
      top: hatTop,
      canvasWidth: width,
      canvasHeight: height,
      rotateDeg: 10,
    });
    if (comp) {
      composites.push(comp);
    }
  }

  return { composites, facesDetected: faces.length };
}

/**
 * Aplica o gorro de Natal (e opcionalmente a mensagem de Feliz Natal + @venoystudio) em uma foto.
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
  const hatBuffer = fs.readFileSync(SANTA_HAT_PATH);

  const { composites, facesDetected } = await buildHatComposites({
    workingBuffer,
    width,
    height,
    hatBuffer,
  });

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
    facesDetected,
  };
}

/**
 * Gera uma foto de perfil quadrada (1024x1024) com moldura circular natalina,
 * gorro de Natal (quando houver rosto detectado) e selo @venoystudio.
 *
 * @param {string} inputPath Caminho da imagem recebida
 * @param {object} [options]
 * @param {string} [options.label=""] Texto opcional na faixa da moldura
 * @returns {Promise<{ outputPath: string, facesDetected: number }>}
 */
export async function applyChristmasProfileFrame(inputPath, { label = "" } = {}) {
  if (!fs.existsSync(SANTA_HAT_PATH)) {
    throw new Error("Asset santa-hat.png não encontrado em assets/images/natal/");
  }

  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }

  const size = 1024;
  const origMeta = await sharp(inputPath).rotate().metadata();
  const cropPos = (origMeta.height || 0) > (origMeta.width || 0) ? "top" : "centre";

  const workingBuffer = await sharp(inputPath)
    .rotate()
    .resize(size, size, { fit: "cover", position: cropPos })
    .png()
    .toBuffer();

  const hatBuffer = fs.readFileSync(SANTA_HAT_PATH);
  const faces = await detectFacesInBuffer(workingBuffer, size, size);
  const composites = [];

  if (faces.length > 0) {
    const face = faces[0];
    const hatSize = Math.max(96, Math.round(Math.min(face.size * 1.44, size * 0.76)));
    const hatLeft = Math.round(face.x - hatSize * 0.455);
    const browTopY = face.y - face.size * 0.40;
    const idealTop = Math.round(browTopY - hatSize * 0.80);
    const hatTop = Math.max(-Math.round(hatSize * 0.60), idealTop);

    const comp = await prepareHatComposite({
      hatBuffer,
      hatSize,
      left: hatLeft,
      top: hatTop,
      canvasWidth: size,
      canvasHeight: size,
    });

    if (comp) {
      composites.push(comp);
    }
  }

  composites.push({
    input: buildProfileFrameSvg(size, label),
    left: 0,
    top: 0,
  });

  const outputPath = path.join(
    TEMP_DIR,
    `natal_perfil_${Date.now()}_${getRandomNumber(1000, 9999)}.jpg`
  );

  await sharp(workingBuffer)
    .composite(composites)
    .jpeg({ quality: 93, mozjpeg: true })
    .toFile(outputPath);

  return {
    outputPath,
    facesDetected: faces.length,
  };
}
