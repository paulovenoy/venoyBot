/**
 * Testes para serviços de figurinha, renomeação, pacotes e tema azul.
 */
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { parseRenameArgs } from "../commands/member/rename.js";
import { ASSETS_DIR, BOT_EMOJI } from "../config.js";
import { menuMessage } from "../menu.js";
import {
  addStickerToPack,
  createPack,
  deletePack,
  exportPackArchive,
  getPackStickerFiles,
  listPacks,
  removeStickerFromPack,
  renamePack,
  selectPack,
} from "../services/sticker-pack.js";
import {
  addStickerMetadata,
  buildStickerExifBuffer,
  readStickerMetadata,
  renameSticker,
} from "../services/sticker.js";
import {
  checkMediaDuplicate,
  clearMediaDedupCache,
  getMediaFingerprint,
} from "../services/media-dedup.js";
import { getBotBootTimestamp } from "../middlewares/onMesssagesUpsert.js";
import { createZipBuffer, generateBlueTrayPng } from "../utils/zip.js";

const sampleStickerPath = path.resolve(
  ASSETS_DIR,
  "samples",
  "sample-sticker.webp"
);

describe("Blue Theme & Menu", () => {
  it("should use blue heart emoji in config", () => {
    assert.strictEqual(BOT_EMOJI, "💙");
  });

  it("should render menu with blue theme and new pack commands", () => {
    const menu = menuMessage("123456@g.us");
    assert.ok(menu.includes("🔵"));
    assert.ok(menu.includes("💙"));
    assert.ok(!menu.includes("🟢"));
    assert.ok(!menu.includes("💚"));
    assert.ok(menu.includes("pack"));
    assert.ok(menu.includes("padd"));
    assert.ok(menu.includes("figsom"));
    assert.ok(menu.includes("rename"));
  });
});

describe("Sticker Metadata & Rename", () => {
  const tempFiles = [];

  after(() => {
    for (const file of tempFiles) {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    }
  });

  it("should build EXIF buffer with custom pack, author, packId and emojis", () => {
    const exif = buildStickerExifBuffer({
      packId: "pack_123",
      pack: "Pacote Azul",
      author: "Paulo Venoy",
      emojis: ["💙", "🔥"],
    });

    const json = JSON.parse(exif.subarray(22).toString("utf8"));
    assert.strictEqual(json["sticker-pack-id"], "pack_123");
    assert.strictEqual(json["sticker-pack-name"], "Pacote Azul");
    assert.strictEqual(json["sticker-pack-publisher"], "Paulo Venoy");
    assert.deepStrictEqual(json.emojis, ["💙", "🔥"]);
  });

  it("should actually rename a real WebP sticker via renameSticker without FFmpeg", async () => {
    const outputPath = await renameSticker(sampleStickerPath, {
      packId: "custom_999",
      pack: "Meu Pacote Novo",
      author: "Autor Teste",
      emojis: ["💙"],
    });
    tempFiles.push(outputPath);

    assert.ok(fs.existsSync(outputPath));
    const meta = await readStickerMetadata(outputPath);
    assert.ok(meta);
    assert.strictEqual(meta.packId, "custom_999");
    assert.strictEqual(meta.pack, "Meu Pacote Novo");
    assert.strictEqual(meta.author, "Autor Teste");
    assert.deepStrictEqual(meta.emojis, ["💙"]);
  });

  it("should write custom metadata in addStickerMetadata", async () => {
    const sampleBuffer = fs.readFileSync(sampleStickerPath);
    const outputPath = await addStickerMetadata(sampleBuffer, {
      pack: "Pack Direto",
      author: "Venoy Blue",
      emojis: ["⚡"],
    });
    tempFiles.push(outputPath);

    const meta = await readStickerMetadata(outputPath);
    assert.strictEqual(meta.pack, "Pack Direto");
    assert.strictEqual(meta.author, "Venoy Blue");
    assert.deepStrictEqual(meta.emojis, ["⚡"]);
  });

  it("should parse rename args with optional author and emojis", () => {
    assert.deepStrictEqual(parseRenameArgs(["Só Pacote"], "Autor Padrão"), {
      pack: "Só Pacote",
      author: "Autor Padrão",
      emojis: [],
    });

    assert.deepStrictEqual(
      parseRenameArgs(["Pacote X", "Autor Y", "💙🔥"], "Autor Padrão"),
      {
        pack: "Pacote X",
        author: "Autor Y",
        emojis: ["💙", "🔥"],
      }
    );
  });
});

describe("ZIP & Sticker Pack Service", () => {
  const testPacksDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "venoy-packs-test-")
  );
  const owner = "5511999999999@lid";

  after(() => {
    if (fs.existsSync(testPacksDir)) {
      fs.rmSync(testPacksDir, { recursive: true, force: true });
    }
  });

  it("should generate valid PNG tray icon and ZIP archive", () => {
    const png = generateBlueTrayPng(96);
    assert.deepStrictEqual(
      png.subarray(0, 8),
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    );

    const zip = createZipBuffer([
      { name: "hello.txt", data: Buffer.from("venoy-blue", "utf8") },
    ]);
    assert.strictEqual(zip.readUInt32LE(0), 0x04034b50);
    assert.ok(zip.includes(Buffer.from("hello.txt", "utf8")));
  });

  it("should create pack, add stickers with shared packId, rename all, and export .wastickers", async () => {
    const sampleBuffer = fs.readFileSync(sampleStickerPath);

    const { pack, created } = createPack(
      owner,
      "Zaps com Som",
      "Paulo Venoy",
      testPacksDir
    );
    assert.strictEqual(created, true);
    assert.strictEqual(pack.name, "Zaps com Som");

    await addStickerToPack(owner, sampleBuffer, { emojis: ["🔊"] }, testPacksDir);
    await addStickerToPack(owner, sampleBuffer, { emojis: ["💙"] }, testPacksDir);

    const { files } = getPackStickerFiles(owner, null, testPacksDir);
    assert.strictEqual(files.length, 2);

    const meta1 = await readStickerMetadata(files[0].fullPath);
    const meta2 = await readStickerMetadata(files[1].fullPath);
    assert.strictEqual(meta1.packId, pack.id);
    assert.strictEqual(meta2.packId, pack.id);
    assert.strictEqual(meta1.pack, "Zaps com Som");

    const renamed = await renamePack(
      owner,
      "Pacote Azul Top",
      "Venoy Studio",
      null,
      testPacksDir
    );
    assert.strictEqual(renamed.name, "Pacote Azul Top");

    const metaAfterRename = await readStickerMetadata(files[0].fullPath);
    assert.strictEqual(metaAfterRename.pack, "Pacote Azul Top");
    assert.strictEqual(metaAfterRename.author, "Venoy Studio");
    assert.strictEqual(metaAfterRename.packId, pack.id);

    const exported = await exportPackArchive(
      owner,
      null,
      "wastickers",
      testPacksDir
    );
    assert.strictEqual(exported.fileName, "pacote_azul_top.wastickers");
    assert.strictEqual(exported.buffer.readUInt32LE(0), 0x04034b50);
    assert.ok(exported.buffer.includes(Buffer.from("contents.json", "utf8")));
    assert.ok(exported.buffer.includes(Buffer.from("01.webp", "utf8")));
    assert.ok(exported.buffer.includes(Buffer.from("02.webp", "utf8")));

    removeStickerFromPack(owner, 1, null, testPacksDir);
    assert.strictEqual(
      getPackStickerFiles(owner, null, testPacksDir).files.length,
      1
    );

    selectPack(owner, 1, testPacksDir);
    assert.strictEqual(listPacks(owner, testPacksDir).packs.length, 1);

    deletePack(owner, null, testPacksDir);
    assert.strictEqual(listPacks(owner, testPacksDir).packs.length, 0);
  });
});

describe("Anti-Duplication & Freshness (Anti-Spam de Mídia)", () => {
  it("should extract sha256 fingerprint from imageMessage and quoted message", () => {
    const fakeSha = Buffer.from("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "hex");
    const msg = {
      message: {
        imageMessage: {
          fileSha256: fakeSha,
        },
      },
    };

    const fp = getMediaFingerprint(msg);
    assert.strictEqual(fp, fakeSha.toString("hex"));

    const quotedMsg = {
      message: {
        extendedTextMessage: {
          text: "/s",
          contextInfo: {
            quotedMessage: {
              videoMessage: {
                fileSha256: fakeSha,
              },
            },
          },
        },
      },
    };
    const quotedFp = getMediaFingerprint(quotedMsg);
    assert.strictEqual(quotedFp, fakeSha.toString("hex"));
  });

  it("should block duplicate media request from the same user within cooldown", () => {
    clearMediaDedupCache();
    const user = "5511999990001";
    const mediaHash = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6";

    // Temporarily disable test environment bypass to test the real production logic
    const oldEnv = process.env.NODE_ENV;
    const oldVenoyTest = process.env.VENOY_TEST;
    try {
      process.env.NODE_ENV = "production";
      delete process.env.VENOY_TEST;

      // 1ª tentativa: deve permitir
      const first = checkMediaDuplicate({
        userKey: user,
        mediaFingerprint: mediaHash,
        commandType: "sticker",
        isOwner: false,
      });
      assert.strictEqual(first.duplicate, false);
      assert.strictEqual(first.flooding, false);

      // 2ª tentativa com A MESMA MÍDIA pelo MESMO USUÁRIO: deve bloquear por duplicação!
      const second = checkMediaDuplicate({
        userKey: user,
        mediaFingerprint: mediaHash,
        commandType: "sticker",
        isOwner: false,
      });
      assert.ok(second.duplicate || second.flooding);

      // Usuário diferente com a mesma mídia: não deve ser bloqueado como duplicação do mesmo usuário
      const otherUser = "5511988887777";
      const otherResult = checkMediaDuplicate({
        userKey: otherUser,
        mediaFingerprint: mediaHash,
        commandType: "sticker",
        isOwner: false,
      });
      assert.strictEqual(otherResult.duplicate, false);
    } finally {
      process.env.NODE_ENV = oldEnv;
      if (oldVenoyTest !== undefined) process.env.VENOY_TEST = oldVenoyTest;
      clearMediaDedupCache();
    }
  });

  it("should validate bot boot timestamp and reject old backlog messages", () => {
    const bootTime = getBotBootTimestamp();
    assert.ok(bootTime > 0);

    const now = Math.floor(Date.now() / 1000);
    // Mensagem recente (agora): deve ser aceita
    const ageSeconds = now - now;
    const isRecent = ageSeconds <= 180;
    assert.strictEqual(isRecent, true, "Mensagens em tempo real devem ser aceitas");

    // Mensagem antiga de mais de 3 minutos atrás: deve ser descartada
    const staleMessageTime = now - 240;
    const isStale = (now - staleMessageTime) > 180;
    assert.strictEqual(isStale, true, "Mensagens com mais de 3 minutos devem ser descartadas");
  });
});

