/**
 * Testes do modo noturno e do bloqueio de comandos pesados por plano.
 * Executar: node --test src/test/access-tiers.test.js
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  buildHeavyCommandMessage,
  buildNightModeMessage,
  getRequiredVipLevelForCommand,
  isNightAllowedCommand,
  isNightRestrictionActive,
  tierLevelFromText,
} from "../services/access-control.js";

const atHour = (h) => {
  const d = new Date();
  d.setHours(h, 0, 0, 0);
  return d;
};

test("modo noturno ativo entre 00:00 e 08:59", () => {
  assert.equal(isNightRestrictionActive(atHour(0)), true);
  assert.equal(isNightRestrictionActive(atHour(3)), true);
  assert.equal(isNightRestrictionActive(atHour(8)), true);
});

test("modo noturno inativo a partir das 09:00", () => {
  assert.equal(isNightRestrictionActive(atHour(9)), false);
  assert.equal(isNightRestrictionActive(atHour(12)), false);
  assert.equal(isNightRestrictionActive(atHour(23)), false);
});

test("comandos liberados no modo noturno (venda/menu)", () => {
  assert.equal(isNightAllowedCommand("menu"), true);
  assert.equal(isNightAllowedCommand("/vip"), true);
  assert.equal(isNightAllowedCommand("pix"), true);
  assert.equal(isNightAllowedCommand("sticker"), false);
  assert.equal(isNightAllowedCommand("voz"), false);
  assert.equal(isNightAllowedCommand("", "menu"), true);
});

test("voz exige plano 1", () => {
  assert.equal(getRequiredVipLevelForCommand("voz"), 1);
  assert.equal(getRequiredVipLevelForCommand("/tts"), 1);
  assert.equal(getRequiredVipLevelForCommand("fala"), 1);
});

test("downloads exigem plano 2", () => {
  for (const cmd of ["download", "play-video", "yt-mp4", "tiktok", "instagram"]) {
    assert.equal(getRequiredVipLevelForCommand(cmd), 2, cmd);
  }
});

test("figurinhas por IA e conversão para vídeo exigem plano 1", () => {
  assert.equal(getRequiredVipLevelForCommand("ia-sticker"), 1);
  assert.equal(getRequiredVipLevelForCommand("/ia-fig"), 1);
  assert.equal(getRequiredVipLevelForCommand("to-video"), 1);
});

test("comandos comuns não têm exigência", () => {
  for (const cmd of ["menu", "sticker", "fig", "prefixo", "perfil"]) {
    assert.equal(getRequiredVipLevelForCommand(cmd), 0, cmd);
  }
});

test("nível de plano a partir do texto", () => {
  assert.equal(tierLevelFromText("VIP Instantâneo Vitalício"), 1);
  assert.equal(tierLevelFromText("VIP Privado (R$ 7,99)"), 1);
  assert.equal(tierLevelFromText("VIP Premium (R$ 13,99)"), 2);
  assert.equal(tierLevelFromText("VIP Executive (R$ 17,99)"), 3);
  assert.equal(tierLevelFromText("VIP Executive (R$ 29,90)"), 3);
  assert.equal(tierLevelFromText("VIP Venoy Supremo (R$ 24,99)"), 4);
  assert.equal(tierLevelFromText(""), 0);
});

test("mensagens montadas sem erro", () => {
  const night = buildNightModeMessage();
  assert.match(night, /MODO NOTURNO/);
  assert.match(night, /09:00/);

  const heavy = buildHeavyCommandMessage("ia-sticker", 3, 1);
  assert.match(heavy, /ia-sticker/);
  assert.match(heavy, /VIP Executive/);
});
