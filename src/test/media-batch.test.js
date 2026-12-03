import assert from "node:assert";
import {
  registerMediaBatch,
  getActiveMediaBatch,
  scanUpsertMessagesForBatch,
  resolveMediaCommandName,
  clearMediaBatches,
} from "../services/media-batch.js";
import { dynamicCommand } from "../utils/dynamicCommand.js";
import { addVipUser, removeVipUser } from "../services/access-control.js";

export async function runMediaBatchTests() {
  console.log("🧪 [TESTE] Iniciando validação de pacotes e álbuns de mídia (/som e /s)...");

  clearMediaBatches();

  // 1. Resolução de aliases
  assert.strictEqual(resolveMediaCommandName("/som"), "som");
  assert.strictEqual(resolveMediaCommandName("som"), "som");
  assert.strictEqual(resolveMediaCommandName("!figsom"), "som");
  assert.strictEqual(resolveMediaCommandName("/s"), "sticker");
  assert.strictEqual(resolveMediaCommandName("sticker"), "sticker");
  assert.strictEqual(resolveMediaCommandName("/fig"), "sticker");
  assert.strictEqual(resolveMediaCommandName("texto aleatorio"), null);
  console.log("✅ 1. Resolução de aliases de comando validada com sucesso.");

  // 2. Registro e recuperação de lote ativo em memória
  clearMediaBatches();
  const testChat = "120363028384910283@g.us";
  const testUser = "5521999990001";

  const session = registerMediaBatch({
    remoteJid: testChat,
    userKey: testUser,
    commandName: "som",
    prefix: "/",
    args: ["PackVip", "Venoy"],
    fullMessage: "/som PackVip / Venoy",
  });

  assert.ok(session, "Deve criar uma sessão de lote");
  assert.strictEqual(session.commandName, "som");
  assert.strictEqual(session.count, 1);

  // Recupera lote para o segundo item (sem legenda)
  const item2 = getActiveMediaBatch({ remoteJid: testChat, userKey: testUser });
  assert.ok(item2, "Deve encontrar a sessão do lote ativo");
  assert.strictEqual(item2.commandName, "som");
  assert.strictEqual(item2.prefix, "/");
  assert.deepStrictEqual(item2.args, ["PackVip", "Venoy"]);
  assert.strictEqual(item2.count, 2);

  // Recupera lote para o terceiro item
  const item3 = getActiveMediaBatch({ remoteJid: testChat, userKey: testUser });
  assert.ok(item3, "Deve encontrar a sessão no item 3");
  assert.strictEqual(item3.count, 3);
  console.log("✅ 2. Registro e herança de lote em memória funcionando com contador e args.");

  // 3. Pré-escaneamento de mensagens em um mesmo upsert do WhatsApp
  clearMediaBatches();
  const fakeUpsertMessages = [
    {
      key: { remoteJid: testChat, participant: "5521999990002@s.whatsapp.net" },
      message: {
        videoMessage: {
          caption: "/som Galera / Venoy",
          seconds: 12,
        },
      },
    },
    {
      key: { remoteJid: testChat, participant: "5521999990002@s.whatsapp.net" },
      message: {
        videoMessage: {
          caption: "",
          seconds: 10,
        },
      },
    },
    {
      key: { remoteJid: testChat, participant: "5521999990002@s.whatsapp.net" },
      message: {
        videoMessage: {
          caption: "",
          seconds: 8,
        },
      },
    },
  ];

  scanUpsertMessagesForBatch(fakeUpsertMessages);
  const detectedBatch = getActiveMediaBatch({
    remoteJid: testChat,
    userKey: "5521999990002",
  });
  assert.ok(detectedBatch, "scanUpsertMessagesForBatch deve registrar o lote a partir do array");
  assert.ok(detectedBatch.commandName === "som" || detectedBatch.commandName === "figsom");
  console.log("✅ 3. Escaneamento automático de array do Baileys upsert validado com sucesso.");

  // 4. Integração no dynamicCommand (fluxo real de mensagens sequenciais de um pacote)
  clearMediaBatches();
  const vipUserPhone = "5521999998888";
  const vipUserJid = `${vipUserPhone}@s.whatsapp.net`;
  addVipUser(vipUserJid, "privado");

  const executedCommands = [];
  const fakeSocket = {
    sendMessage: async (jid, content) => ({ key: { id: "msg_fake" } }),
  };

  // Simula o Item 1: Vídeo com legenda "/som MeuPacote / MeuAutor"
  const paramsItem1 = {
    commandName: "som",
    fullMessage: "/som MeuPacote / MeuAutor",
    prefix: "/",
    args: ["MeuPacote", "MeuAutor"],
    remoteJid: vipUserJid,
    userLid: vipUserJid,
    userPhone: vipUserPhone,
    isVideo: true,
    downloadVideo: async () => null,
    fromMe: false,
    socket: fakeSocket,
    sendWaitReact: async () => {},
    sendSuccessReact: async () => {},
    sendReply: async (t) => {},
    webMessage: {
      key: { remoteJid: vipUserJid, id: "msg_pkg_1" },
      message: { videoMessage: { seconds: 15 } },
    },
  };

  await dynamicCommand(paramsItem1, Date.now());
  assert.ok(paramsItem1.commandName === "som" || paramsItem1.commandName === "figsom", "Item 1 deve resolver para comando som");

  // Simula o Item 2 do pacote: Outro vídeo sem legenda nenhuma (como o WhatsApp envia)
  const paramsItem2 = {
    commandName: "",
    fullMessage: "",
    prefix: "",
    args: [],
    remoteJid: vipUserJid,
    userLid: vipUserJid,
    userPhone: vipUserPhone,
    isVideo: true,
    downloadVideo: async () => null,
    fromMe: false,
    socket: fakeSocket,
    sendWaitReact: async () => {},
    sendSuccessReact: async () => {},
    sendReply: async (t) => {},
    webMessage: {
      key: { remoteJid: vipUserJid, id: "msg_pkg_2" },
      message: { videoMessage: { seconds: 20 } },
    },
  };

  await dynamicCommand(paramsItem2, Date.now());
  assert.ok(paramsItem2.commandName === "som" || paramsItem2.commandName === "figsom", "Item 2 deve herdar som automaticamente!");
  assert.strictEqual(paramsItem2.isMediaBatch, true, "Item 2 deve ser marcado como item de lote");
  assert.deepStrictEqual(paramsItem2.args, ["MeuPacote", "MeuAutor"], "Item 2 deve herdar os argumentos do pacote");

  // Simula o Item 3 do pacote: Terceiro vídeo sem legenda
  const paramsItem3 = {
    commandName: "",
    fullMessage: "",
    prefix: "",
    args: [],
    remoteJid: vipUserJid,
    userLid: vipUserJid,
    userPhone: vipUserPhone,
    isVideo: true,
    downloadVideo: async () => null,
    fromMe: false,
    socket: fakeSocket,
    sendWaitReact: async () => {},
    sendSuccessReact: async () => {},
    sendReply: async (t) => {},
    webMessage: {
      key: { remoteJid: vipUserJid, id: "msg_pkg_3" },
      message: { videoMessage: { seconds: 10 } },
    },
  };

  await dynamicCommand(paramsItem3, Date.now());
  assert.ok(paramsItem3.commandName === "som" || paramsItem3.commandName === "figsom", "Item 3 deve herdar som automaticamente!");
  assert.strictEqual(paramsItem3.isMediaBatch, true, "Item 3 deve ser marcado como item de lote");

  // Limpa o VIP de teste
  removeVipUser(vipUserJid);
  clearMediaBatches();

  console.log("✅ 4. Fluxo completo no dynamicCommand validado: múltiplos vídeos herdam /som perfeitamente.");
  console.log("\n🎉 TODOS OS TESTES DE PACOTE DE MÍDIA PASSARAM COM 100% DE SUCESSO!");
}

if (process.argv[1]?.includes("media-batch.test.js")) {
  runMediaBatchTests().catch((err) => {
    console.error("❌ Erro no teste de pacote de mídia:", err);
    process.exit(1);
  });
}
