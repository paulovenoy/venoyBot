/**
 * Testes dos comandos de Natal (/natal e /natal-mensagem), anúncio da versão
 * e comando /atualizar para VPS.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { TEMP_DIR } from "../config.js";
import { applyChristmasEffect, applyChristmasProfileFrame } from "../services/natal.js";
import { buildChristmasAnnouncementMessage, newsMessage } from "../news.js";
import {
  buildFlashPromoMessage,
  getEffectivePlan1Amount,
  isFlashPromoActive,
} from "../services/flash-promo.js";
import { findCommandImport } from "../utils/index.js";
import { getCommandCategory } from "../utils/command-categories.js";

async function runNatalTests() {
  console.log("🎄 Testando comandos de Natal (/natal e /natal-mensagem)...");

  // 1. Registro dos comandos e categorias
  const natalCmd = await findCommandImport("natal");
  assert.ok(natalCmd && natalCmd.command, "Comando /natal deve existir");
  assert.strictEqual(natalCmd.type, "member");
  assert.strictEqual(getCommandCategory("natal"), "canvas");

  const natalMsgCmd = await findCommandImport("natal-mensagem");
  assert.ok(natalMsgCmd && natalMsgCmd.command, "Comando /natal-mensagem deve existir");
  assert.strictEqual(natalMsgCmd.type, "member");
  assert.strictEqual(getCommandCategory("natal-mensagem"), "canvas");

  const natalPerfilCmd = await findCommandImport("natal-perfil");
  assert.ok(natalPerfilCmd && natalPerfilCmd.command, "Comando /natal-perfil deve existir");
  assert.strictEqual(natalPerfilCmd.type, "member");
  assert.strictEqual(getCommandCategory("natal-perfil"), "canvas");

  const atualizarCmd = await findCommandImport("atualizar");
  assert.ok(atualizarCmd && atualizarCmd.command, "Comando /atualizar deve existir");
  assert.strictEqual(atualizarCmd.type, "owner");
  assert.strictEqual(getCommandCategory("atualizar"), "owner");
  console.log("✅ 1. Comandos /natal, /natal-mensagem e /atualizar registrados corretamente.");

  // 2. Cria foto de teste local e executa /natal e /natal-mensagem
  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }

  const sampleInput = path.join(TEMP_DIR, `test_natal_in_${Date.now()}.png`);
  let outHatOnly = null;
  let outWithMsg = null;
  let outCustomMsg = null;

  try {
    // Retrato estilizado em SVG convertido para PNG para testar composição e texto
    const sampleSvg = Buffer.from(`
      <svg xmlns="http://www.w3.org/2000/svg" width="800" height="800">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#2c3e50"/>
            <stop offset="100%" stop-color="#3498db"/>
          </linearGradient>
        </defs>
        <rect width="800" height="800" fill="url(#bg)"/>
        <circle cx="400" cy="430" r="150" fill="#f1c27d"/>
        <circle cx="345" cy="400" r="16" fill="#222"/>
        <circle cx="455" cy="400" r="16" fill="#222"/>
        <path d="M 350 475 Q 400 520 450 475" stroke="#8d5524" stroke-width="10" fill="none" stroke-linecap="round"/>
      </svg>
    `);

    await sharp(sampleSvg).png().toFile(sampleInput);

    const resHat = await applyChristmasEffect(sampleInput, { withMessage: false });
    outHatOnly = resHat.outputPath;
    assert.ok(fs.existsSync(outHatOnly), "Arquivo de saída do /natal deve existir");
    const metaHat = await sharp(outHatOnly).metadata();
    assert.strictEqual(metaHat.width, 800);
    assert.strictEqual(metaHat.height, 800);

    const resMsg = await applyChristmasEffect(sampleInput, { withMessage: true });
    outWithMsg = resMsg.outputPath;
    assert.ok(fs.existsSync(outWithMsg), "Arquivo de saída do /natal-mensagem deve existir");

    const resCustom = await applyChristmasEffect(sampleInput, {
      withMessage: true,
      messageText: "Feliz Natal Família Venoy!",
    });
    outCustomMsg = resCustom.outputPath;
    assert.ok(fs.existsSync(outCustomMsg), "Arquivo com texto customizado deve existir");

    const resPerfil = await applyChristmasProfileFrame(sampleInput, { label: "FELIZ NATAL" });
    assert.ok(fs.existsSync(resPerfil.outputPath), "Arquivo do /natal-perfil deve existir");
    const metaPerfil = await sharp(resPerfil.outputPath).metadata();
    assert.strictEqual(metaPerfil.width, 1024);
    assert.strictEqual(metaPerfil.height, 1024);
    try { fs.unlinkSync(resPerfil.outputPath); } catch {}

    // Garante que /natal-mensagem gerou uma imagem diferente do /natal simples
    const bufHat = fs.readFileSync(outHatOnly);
    const bufMsg = fs.readFileSync(outWithMsg);
    assert.ok(!bufHat.equals(bufMsg), "Saída com mensagem deve incluir o overlay festivo");

    console.log("✅ 2. Efeitos de /natal e /natal-mensagem gerados e validados com Sharp.");
  } finally {
    for (const f of [sampleInput, outHatOnly, outWithMsg, outCustomMsg]) {
      if (f && fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch {}
      }
    }
  }

  // 3. Valida textos de anúncio e novidades
  const news = newsMessage("/");
  assert.ok(news.includes("/natal") && news.includes("/natal-mensagem"), "Novidades deve listar comandos de Natal");
  const announcement = buildChristmasAnnouncementMessage("/");
  assert.ok(
    announcement.includes("/natal") && announcement.includes("/natal-mensagem"),
    "Anúncio deve divulgar os comandos de Natal"
  );
  console.log("✅ 3. Textos de novidades e comunicado de Natal validados.");

  // 4. Valida janela da promoção relâmpago (12:00 às 20:00)
  const beforePromo = new Date("2026-12-06T11:59:00-03:00");
  const insidePromo = new Date("2026-12-06T14:30:00-03:00");
  const afterPromo = new Date("2026-12-06T20:00:00-03:00");
  assert.strictEqual(isFlashPromoActive(beforePromo), false);
  assert.strictEqual(isFlashPromoActive(insidePromo), true);
  assert.strictEqual(isFlashPromoActive(afterPromo), false);
  assert.strictEqual(getEffectivePlan1Amount(beforePromo), 7.99);
  assert.strictEqual(getEffectivePlan1Amount(insidePromo), 4.99);
  assert.strictEqual(getEffectivePlan1Amount(afterPromo), 7.99);

  const promoText = buildFlashPromoMessage("/");
  assert.ok(promoText.includes("VITALÍCIO") && promoText.includes("4,99"));
  console.log("✅ 4. Promoção relâmpago (12h-20h, R$ 4,99 VITALÍCIO) validada.");

  console.log("🎉 TESTES DE NATAL CONCLUÍDOS COM SUCESSO!");
}

export { runNatalTests };

if (process.argv[1]?.includes("natal.test.js")) {
  runNatalTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Falha nos testes de Natal:", err);
      process.exit(1);
    });
}
