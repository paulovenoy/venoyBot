/**
 * Downloader local baseado em yt-dlp.
 *
 * Usado como fallback automático quando a API Spider X não consegue entregar
 * o mídia (créditos esgotados, timeout, link fora do catálogo etc).
 * Os arquivos ficam em uma pasta temporária e são servidos aos comandos por
 * caminho local, sem depender de CDN externa nem de headers de download.
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const DOWNLOAD_DIR = path.join(os.tmpdir(), "venoy-downloader");
const KEEP_FILES_MS = 30 * 60 * 1000;
const DOWNLOAD_TIMEOUT_MS = 90000;
const INFO_TIMEOUT_MS = 45000;
const NETWORK_ARGS = [
  "--socket-timeout",
  "15",
  "--retries",
  "2",
  "--fragment-retries",
  "2",
];
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_TRACKED_FILES = 80;

const trackedFiles = new Map();
const resultCache = new Map();
const MAX_RESULT_CACHE_ENTRIES = 60;
let launcherPromise = null;

/**
 * Mantém o cache de resultados limitado: remove expirados e, se ainda
 * passar do teto, descarta as entradas mais antigas (ordem de inserção).
 */
function pruneResultCache() {
  const now = Date.now();
  for (const [key, entry] of resultCache.entries()) {
    if (entry.expires <= now) {
      resultCache.delete(key);
    }
  }
  if (resultCache.size > MAX_RESULT_CACHE_ENTRIES) {
    for (const key of resultCache.keys()) {
      if (resultCache.size <= MAX_RESULT_CACHE_ENTRIES) break;
      resultCache.delete(key);
    }
  }
}

/**
 * Descobre onde o yt-dlp está instalado nesta máquina.
 * Ordem: variável de ambiente, instalações Python do Windows, PATH, python -m.
 */
function buildLauncherCandidates() {
  const candidates = [];

  if (process.env.YTDLP_PATH) {
    candidates.push({ command: process.env.YTDLP_PATH, prefix: [] });
  }

  const pythonRoot = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "Programs", "Python")
    : null;

  if (pythonRoot) {
    try {
      for (const entry of fs.readdirSync(pythonRoot, { withFileTypes: true })) {
        if (!entry.isDirectory() || !/^Python3\d+$/i.test(entry.name)) continue;

        const executable = path.join(
          pythonRoot,
          entry.name,
          "Scripts",
          "yt-dlp.exe",
        );

        if (fs.existsSync(executable)) {
          candidates.push({ command: executable, prefix: [] });
        }
      }
    } catch {
      // Sem permissão de leitura em LOCALAPPDATA: segue para o PATH.
    }
  }

  candidates.push({ command: "yt-dlp", prefix: [] });

  for (const python of [process.env.PYTHON_PATH, "python", "py", "python3"].filter(
    Boolean,
  )) {
    candidates.push({ command: python, prefix: ["-m", "yt_dlp"] });
  }

  return candidates;
}

async function getLauncher() {
  if (!launcherPromise) {
    launcherPromise = (async () => {
      for (const candidate of buildLauncherCandidates()) {
        try {
          await execFileAsync(
            candidate.command,
            [...candidate.prefix, "--version"],
            { timeout: 15000, windowsHide: true },
          );
          return candidate;
        } catch {
          // Tenta o próximo candidato.
        }
      }

      throw new Error(
        "yt-dlp não encontrado nesta máquina. Instale com: pip install -U yt-dlp",
      );
    })();
  }

  return launcherPromise;
}

async function runYtDlp(args, timeout) {
  const launcher = await getLauncher();

  const { stdout } = await execFileAsync(
    launcher.command,
    [...launcher.prefix, ...args],
    {
      timeout,
      windowsHide: true,
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    },
  );

  return stdout;
}

function ensureDownloadDir() {
  fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
}

function removeFile(file) {
  trackedFiles.delete(file);
  try {
    fs.rmSync(file, { force: true });
  } catch {
    // Arquivo já removido ou em uso: limpeza é best-effort.
  }
}

function trackFile(file) {
  trackedFiles.set(file, Date.now());

  const timer = setTimeout(() => removeFile(file), KEEP_FILES_MS);
  if (typeof timer.unref === "function") timer.unref();

  if (trackedFiles.size > MAX_TRACKED_FILES) {
    const excess = [...trackedFiles.entries()]
      .sort((a, b) => a[1] - b[1])
      .slice(0, trackedFiles.size - MAX_TRACKED_FILES);

    for (const [oldFile] of excess) removeFile(oldFile);
  }
}

/** Argumentos usados para baixar a mídia. Exportado para testes. */
export function buildDownloadArgs({ id, target, audio = false }) {
  const args = [
    "--no-playlist",
    "--playlist-end",
    "1",
    "--no-warnings",
    "--no-part",
    "--no-mtime",
    "--write-thumbnail",
    ...NETWORK_ARGS,
    "-o",
    path.join(DOWNLOAD_DIR, `${id}.%(ext)s`),
  ];

  if (process.env.YTDLP_COOKIES_FILE) {
    args.push("--cookies", process.env.YTDLP_COOKIES_FILE);
  }

  if (audio) {
    args.push(
      "-f",
      "bestaudio/best",
      "-x",
      "--audio-format",
      "mp3",
      "--audio-quality",
      "192K",
    );
  } else {
    args.push(
      "-f",
      "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[ext=mp4]/best",
      "--merge-output-format",
      "mp4",
    );
  }

  args.push(target);
  return args;
}

/** Resume o erro do yt-dlp em uma linha legível para o usuário. */
export function describeError(error) {
  const stderr = String(error?.stderr || "");
  const lines = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const relevant =
    lines.findLast((line) =>
      /ERROR:|Video unavailable|Private video|Sign in to confirm|HTTP Error|Unsupported URL|Unable to download|Forbidden|Not Found/i.test(
        line,
      ),
    ) || lines.at(-1);

  if (relevant) {
    return relevant
      .replace(/^ERROR:\s*/i, "")
      .replace(/^\[[^\]]+\]\s*/i, "")
      .slice(0, 260);
  }

  const message = String(error?.message || error || "Falha ao baixar a mídia.");

  if (message.startsWith("Command failed:")) {
    const detail = message
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .find((line) => !line.startsWith("Command failed:"));

    return detail
      ? detail.replace(/^ERROR:\s*/i, "").slice(0, 200)
      : "O download expirou ou foi bloqueado pela origem.";
  }

  if (/timed out|timeout/i.test(message)) {
    return "O download expirou. Tente novamente em instantes.";
  }

  return message.slice(0, 260);
}

function pickRemoteThumbnail(info) {
  return (
    info?.thumbnail ||
    info?.thumbnails?.at(-1)?.url ||
    info?.formats?.find((format) => format.thumbnail)?.thumbnail ||
    null
  );
}

/** Monta o resultado compatível com os comandos de download do bot. */
export function buildResult({ id, info = {}, audio = false }) {
  const files = fs
    .readdirSync(DOWNLOAD_DIR)
    .filter((file) => file.startsWith(`${id}.`));

  const mediaFile = files.find((file) =>
    audio
      ? /\.(mp3|m4a|ogg|opus|wav|webm)$/i.test(file)
      : /\.(mp4|mkv|webm|mov)$/i.test(file),
  );

  if (!mediaFile) {
    throw new Error("O yt-dlp não gerou o arquivo de mídia esperado.");
  }

  const thumbnailFile = files.find((file) =>
    /\.(jpg|jpeg|png|webp)$/i.test(file),
  );

  const filePath = path.join(DOWNLOAD_DIR, mediaFile);
  const thumbnailPath = thumbnailFile
    ? path.join(DOWNLOAD_DIR, thumbnailFile)
    : null;

  trackFile(filePath);
  if (thumbnailPath) trackFile(thumbnailPath);

  return {
    // Caminho local: loadCommonFunctions detecta e envia como arquivo.
    url: filePath,
    download_link: filePath,
    filePath,
    thumbnail: thumbnailPath || pickRemoteThumbnail(info),
    thumbnailPath,
    title: info.title || (audio ? "Áudio" : "Vídeo"),
    description: info.description || "",
    total_duration_in_seconds: Number(info.duration) || 0,
    channel: {
      name: info.channel || info.uploader || info.creator || "Desconhecido",
    },
    source: "yt-dlp",
  };
}

async function fetchAndBuild({ target, audio }) {
  ensureDownloadDir();

  const cacheKey = `${audio ? "audio" : "video"}:${target}`;
  const cached = resultCache.get(cacheKey);

  if (cached && cached.expires > Date.now()) {
    return cached.result;
  }

  const id = randomUUID();

  try {
    const info = JSON.parse(
      await runYtDlp(
        [
          "-J",
          "--no-playlist",
          "--skip-download",
          "--no-warnings",
          ...NETWORK_ARGS,
          target,
        ],
        INFO_TIMEOUT_MS,
      ),
    );

    await runYtDlp(buildDownloadArgs({ id, target, audio }), DOWNLOAD_TIMEOUT_MS);

    const result = buildResult({ id, info, audio });
    resultCache.set(cacheKey, {
      result,
      expires: Date.now() + CACHE_TTL_MS,
    });
    pruneResultCache();
    return result;
  } catch (error) {
    throw new Error(describeError(error));
  }
}

/**
 * O resultado de ytsearch vem como playlist. Resolve para o primeiro vídeo
 * real antes de baixar, senão o yt-dlp percorre centenas de itens.
 */
async function resolveSearchTarget(term) {
  const stdout = await runYtDlp(
    [
      "-J",
      "--flat-playlist",
      "--playlist-end",
      "1",
      "--no-warnings",
      ...NETWORK_ARGS,
      `ytsearch1:${term}`,
    ],
    INFO_TIMEOUT_MS,
  );

  const parsed = JSON.parse(stdout);
  const entry =
    parsed?._type === "playlist"
      ? parsed.entries?.find(Boolean)
      : parsed;
  const id = entry?.id;

  if (typeof entry?.url === "string" && entry.url.startsWith("http")) {
    return entry.url;
  }

  if (!id) {
    throw new Error("Nenhum vídeo encontrado para essa busca.");
  }

  return `https://www.youtube.com/watch?v=${id}`;
}

/**
 * Baixa uma URL (Instagram, TikTok, Facebook, YouTube etc) localmente.
 *
 * @param {string} type Tipo usado pela API Spider X (yt-mp3, yt-mp4, instagram...).
 * @param {string} input URL informada pelo usuário.
 */
export async function downloadWithYtDlp(type, input) {
  const target = String(input || "").trim();

  if (!target) {
    throw new Error("Você precisa informar uma URL do que deseja baixar!");
  }

  const normalizedType = String(type || "").toLowerCase();
  const audio =
    normalizedType.includes("mp3") || normalizedType.includes("audio");

  return fetchAndBuild({ target, audio });
}

/**
 * Busca um vídeo/áudio no YouTube pelo termo informado e baixa localmente.
 */
export async function searchWithYtDlp(type, search) {
  const term = String(search || "").trim();

  if (!term) {
    throw new Error("Você precisa informar o que deseja buscar!");
  }

  const audio = String(type || "").toLowerCase().includes("audio");
  const target = await resolveSearchTarget(term);
  return fetchAndBuild({ target, audio });
}
