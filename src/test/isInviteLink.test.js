import { strictEqual } from "node:assert";
import { describe, it } from "node:test";
import { isInviteLink, isSpamPromoLink } from "../middlewares/index.js";

describe("isInviteLink Middleware", () => {
  const testCases = [
    // Deve bloquear — convites
    { input: "https://chat.whatsapp.com/ABCDEF1234567890", expected: true, description: "Convite de grupo WhatsApp (https)" },
    { input: "chat.whatsapp.com/ABCDEF1234567890", expected: true, description: "Convite de grupo WhatsApp (sem protocolo)" },
    { input: "https://whatsapp.com/channel/0029VaAbCdEfGhIj", expected: true, description: "Convite de canal WhatsApp" },
    { input: "https://wa.me/5511999999999", expected: true, description: "Link de conversa WhatsApp" },
    { input: "https://discord.gg/abc123", expected: true, description: "Convite Discord (discord.gg)" },
    { input: "discord.com/invite/abc123", expected: true, description: "Convite Discord (invite)" },
    { input: "https://discordapp.com/invite/abc123", expected: true, description: "Convite Discord (discordapp)" },
    { input: "https://t.me/meucanal", expected: true, description: "Convite Telegram" },
    { input: "chat . whatsapp . com/ABCDEF1234567890", expected: true, description: "Convite WhatsApp ofuscado com espaços" },

    // NÃO deve bloquear — texto normal e sites comuns
    { input: "bom dia pessoal, tudo bem?", expected: false, description: "Conversa normal" },
    { input: "acesse google.com para buscar", expected: false, description: "Site comum" },
    { input: "https://github.com/user/repo", expected: false, description: "Link de repositório" },
    { input: "manda no youtube.com/watch?v=abc", expected: false, description: "Link de vídeo" },
    { input: "arquivo.pdf", expected: false, description: "Nome de arquivo" },
    { input: "versão 1.0.5", expected: false, description: "Número de versão" },
    { input: "", expected: false, description: "String vazia" },
    { input: "olha o valor: 10.50", expected: false, description: "Valor decimal" },
  ];

  testCases.forEach(({ input, expected, description }) => {
    it(description, () => {
      strictEqual(
        isInviteLink(input),
        expected,
        `Para entrada "${input}", esperado ${expected}`
      );
    });
  });

  const spamCases = [
    {
      input:
        "Convide amigos para entrar no TikTok usando seu código e ganhe recompensas! https://www.tiktok.com/d/1/ZS95m5F4WYgL4-K1Uq2/",
      expected: true,
      description: "Spam TikTok convide amigos / cofrinho",
    },
    {
      input: "Quebre o cofrinho com amigos e ganhe recompensas! https://tiktok.com/t/ZT123abc/",
      expected: true,
      description: "Spam TikTok /t/ cofrinho",
    },
    {
      input: "Ganhe dinheiro rápido clicando aqui https://exemplo-falso.com/pix",
      expected: true,
      description: "Link de ganhar dinheiro falso",
    },
    {
      input: "Plataforma nova pagando no pix https://bet-falsa.com",
      expected: true,
      description: "Link de plataforma pagando / aposta",
    },
    {
      input: "/tiktok https://www.tiktok.com/@usuario/video/7123456789012345678",
      expected: false,
      description: "Link normal de vídeo do TikTok não deve ser bloqueado",
    },
  ];

  spamCases.forEach(({ input, expected, description }) => {
    it(description, () => {
      strictEqual(
        isSpamPromoLink(input),
        expected,
        `Para spam "${input}", esperado ${expected}`
      );
    });
  });
});
