import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  buildDownloadArgs,
  buildResult,
  describeError,
  downloadWithYtDlp,
} from "../services/local-downloader.js";

const DOWNLOAD_DIR = path.join(os.tmpdir(), "venoy-downloader");

test("buildDownloadArgs monta download de vídeo em mp4", () => {
  const args = buildDownloadArgs({
    id: "abc-123",
    target: "https://www.tiktok.com/@user/video/123",
  });

  assert.ok(args.includes("mp4"));
  assert.ok(args.includes("--merge-output-format"));
  assert.ok(args.includes("-o"));
  assert.equal(args.at(-1), "https://www.tiktok.com/@user/video/123");
  assert.ok(
    args.some((arg) => typeof arg === "string" && arg.endsWith("abc-123.%(ext)s")),
  );
});

test("buildDownloadArgs monta extração de áudio em mp3", () => {
  const args = buildDownloadArgs({
    id: "abc-123",
    target: "ytsearch1:mc hariel",
    audio: true,
  });

  assert.ok(args.includes("-x"));
  assert.ok(args.includes("--audio-format"));
  assert.ok(args.includes("mp3"));
  assert.ok(args.includes("bestaudio/best"));
  assert.ok(!args.includes("--merge-output-format"));
  assert.equal(args.at(-1), "ytsearch1:mc hariel");
});

test("describeError devolve mensagem curta e legível", () => {
  assert.equal(
    describeError({ stderr: "ERROR: [youtube] Video unavailable" }),
    "Video unavailable",
  );

  const timeout = describeError({
    message: "Command failed: C:\\Python\\yt-dlp.exe --no-playlist",
  });

  assert.match(timeout, /expirou|bloqueado/);
  assert.ok(!timeout.includes("yt-dlp.exe"));
});

test("buildResult devolve caminhos locais e metadados compatíveis", () => {
  fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });

  const id = `test-${Date.now()}`;
  const video = path.join(DOWNLOAD_DIR, `${id}.mp4`);
  const thumbnail = path.join(DOWNLOAD_DIR, `${id}.jpg`);

  fs.writeFileSync(video, Buffer.from("video"));
  fs.writeFileSync(thumbnail, Buffer.from("thumb"));

  try {
    const result = buildResult({
      id,
      audio: false,
      info: {
        title: "Reel de teste",
        description: "descrição",
        duration: 42,
        channel: "Canal Teste",
      },
    });

    assert.equal(result.filePath, video);
    assert.equal(result.url, video);
    assert.equal(result.download_link, video);
    assert.equal(result.thumbnailPath, thumbnail);
    assert.equal(result.title, "Reel de teste");
    assert.equal(result.total_duration_in_seconds, 42);
    assert.equal(result.channel.name, "Canal Teste");
    assert.equal(result.source, "yt-dlp");
  } finally {
    fs.rmSync(video, { force: true });
    fs.rmSync(thumbnail, { force: true });
  }
});

test("downloadWithYtDlp valida URL vazia sem chamar yt-dlp", async () => {
  await assert.rejects(
    () => downloadWithYtDlp("instagram", "   "),
    /informar uma URL/,
  );
});

if (process.env.VENOY_LIVE_DOWNLOAD === "1") {
  test("download real de TikTok via yt-dlp", { timeout: 180000 }, async () => {
    const result = await downloadWithYtDlp(
      "tik-tok",
      "https://www.tiktok.com/@yrrefutavel/video/7359413022483287301",
    );

    assert.ok(fs.existsSync(result.filePath));
    assert.ok(fs.statSync(result.filePath).size > 10_000);
  });
}
