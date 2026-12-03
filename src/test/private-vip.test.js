import assert from "node:assert";
import { dynamicCommand } from "../utils/dynamicCommand.js";
import { addVipUser, removeVipUser } from "../services/access-control.js";

async function testPrivateVipGate() {
  console.log("🧪 Testando bloqueio de figurinhas no privado para Não-VIPs...");

  const nonVipUser = "5511999991234@s.whatsapp.net";
  const vipUser = "5511999995678@s.whatsapp.net";
  addVipUser(vipUser, "privado");

  const replies = [];
  const fakeSocket = {
    sendMessage: async (jid, content) => {
      replies.push({ jid, content });
      return { key: { id: "msg_fake" } };
    },
  };

  // 1. Mensagem avulsa de não-VIP no privado
  replies.length = 0;
  await dynamicCommand({
    commandName: "oi",
    fullMessage: "oi bot",
    prefix: "/",
    remoteJid: nonVipUser,
    userLid: nonVipUser,
    userPhone: "5511999991234",
    fromMe: false,
    socket: fakeSocket,
    sendReply: async (t) => replies.push({ reply: t }),
    webMessage: { key: { remoteJid: nonVipUser, id: "msg1" } },
  }, Date.now());

  assert.strictEqual(replies.length, 1, "Deve responder ao não-VIP no privado");
  const text1 = replies[0].reply || "";
  assert.ok(text1.includes("https://venoystickers.netlify.app/"), "Deve conter o site oficial");
  assert.ok(text1.includes("7,99"), "Deve conter o plano de R$ 7,99");
  assert.ok(text1.includes("13,99"), "Deve conter o plano de R$ 13,99");
  assert.ok(text1.includes("17,99"), "Deve conter o plano de R$ 17,99");
  console.log("✅ 1. Mensagem de não-VIP bloqueada e orientada para site e PIX.");

  // 2. Tentativa de /s por não-VIP no privado
  replies.length = 0;
  await dynamicCommand({
    commandName: "s",
    fullMessage: "/s",
    prefix: "/",
    remoteJid: nonVipUser,
    userLid: nonVipUser,
    userPhone: "5511999991234",
    isImage: true,
    fromMe: false,
    socket: fakeSocket,
    sendReply: async (t) => replies.push({ reply: t }),
    webMessage: { key: { remoteJid: nonVipUser, id: "msg2" } },
  }, Date.now());

  assert.strictEqual(replies.length, 1, "Deve bloquear criação de figurinha por não-VIP no PV");
  const text2 = replies[0].reply || "";
  assert.ok(text2.includes("https://venoystickers.netlify.app/"), "Deve direcionar para o site");
  console.log("✅ 2. Tentativa de figurinha (/s) por não-VIP bloqueada com sucesso.");

  // 3. Resposta rápida "1" para gerar PIX do VIP Privado
  replies.length = 0;
  await dynamicCommand({
    commandName: "",
    fullMessage: "1",
    prefix: "",
    remoteJid: nonVipUser,
    userLid: nonVipUser,
    userPhone: "5511999991234",
    fromMe: false,
    socket: fakeSocket,
    sendWaitReact: async () => {},
    sendReact: async () => {},
    sendReply: async (t) => replies.push({ reply: t }),
    webMessage: { key: { remoteJid: nonVipUser, id: "msg3" } },
  }, Date.now());

  assert.ok(replies.length >= 1, "Deve gerar cobrança PIX ao responder '1'");
  const pixCaption = replies[0]?.content?.caption || replies[0]?.reply || "";
  assert.ok(pixCaption.includes("7,99"), "Cobrança gerada deve ser de R$ 7,99");
  assert.ok(pixCaption.includes("https://venoystickers.netlify.app/"), "Deve dar opção do site");
  console.log("✅ 3. Resposta '1' gera PIX do plano de R$ 7,99 com opção do site.");

  removeVipUser(vipUser);
  console.log("\n🎉 TODOS OS TESTES DE CONTROLE DE ACESSO NO PRIVADO PASSARAM COM 100% DE SUCESSO!");
}

export { testPrivateVipGate as runPrivateVipTests };

if (process.argv[1]?.includes("private-vip.test.js")) {
  testPrivateVipGate().catch((err) => {
    console.error("❌ Erro no teste de privado:", err);
    process.exit(1);
  });
}
