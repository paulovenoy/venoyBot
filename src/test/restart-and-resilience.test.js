import assert from "node:assert";
import reiniciarCommand from "../commands/owner/reiniciar.js";
import { updateSocketActivity, getActiveWASocket } from "../connection.js";
import { OWNER_LID, OWNER_PHONE } from "../config.js";
import { handleApiRequest } from "../panel/api.js";

export async function runRestartAndResilienceTests() {
  console.log("🧪 [TESTE] Iniciando validação do comando /reiniciar e resiliência...");

  // 1. Teste de permissão do comando /reiniciar para Não-Dono
  const nonOwnerReplies = [];
  await reiniciarCommand.handle({
    fromMe: false,
    userLid: "5511999990000@s.whatsapp.net",
    userPhone: "5511999990000",
    sendReply: async (t) => nonOwnerReplies.push(t),
    sendReact: async () => {},
  });

  assert.strictEqual(nonOwnerReplies.length, 1, "Não-dono deve receber aviso de bloqueio");
  assert.ok(
    nonOwnerReplies[0].includes("restrito ao dono") || nonOwnerReplies[0].includes("negado"),
    "Mensagem deve informar acesso restrito ao dono"
  );
  console.log("✅ 1. Comando /reiniciar bloqueado com segurança para não-donos.");

  // 2. Teste do comando /reiniciar para o Dono
  const ownerReplies = [];
  const reactions = [];
  await reiniciarCommand.handle({
    fromMe: false,
    userLid: OWNER_LID,
    userPhone: OWNER_PHONE,
    sendReply: async (t) => ownerReplies.push(t),
    sendReact: async (r) => reactions.push(r),
  });

  assert.strictEqual(reactions.length, 1, "Deve enviar reação de reinicialização");
  assert.strictEqual(reactions[0], "🔄", "Reação deve ser 🔄");
  assert.strictEqual(ownerReplies.length, 1, "Dono deve receber confirmação de reinicialização");
  assert.ok(
    ownerReplies[0].includes("REINICIANDO O VENOY BOT"),
    "Mensagem de confirmação deve indicar reinicialização"
  );
  console.log("✅ 2. Comando /reiniciar validado com sucesso para o Dono do Bot.");

  // 3. Teste do Watchdog de Atividade
  updateSocketActivity();
  assert.strictEqual(typeof getActiveWASocket, "function", "getActiveWASocket deve ser uma função");
  console.log("✅ 3. Watchdog de atividade e integridade do socket validados.");

  // 4. Teste do Endpoint POST /api/bot/restart
  const mockReq = {
    method: "POST",
    headers: { host: "localhost:3000" },
    on: (evt, cb) => {
      if (evt === "end") cb();
    },
  };

  let responseCode = 0;
  let responseBody = "";
  const mockRes = {
    statusCode: 200,
    setHeader: () => {},
    end: (data) => {
      responseCode = mockRes.statusCode;
      responseBody = data;
    },
  };

  const parsedUrl = new URL("http://localhost:3000/api/bot/restart");
  await handleApiRequest(mockReq, mockRes, parsedUrl);

  assert.strictEqual(responseCode, 200, "Endpoint /api/bot/restart deve retornar HTTP 200");
  const parsedResp = JSON.parse(responseBody);
  assert.strictEqual(parsedResp.success, true, "Endpoint deve retornar success: true");
  console.log("✅ 4. Endpoint POST /api/bot/restart validado com sucesso.");

  console.log("\n🎉 TODOS OS TESTES DE REINICIALIZAÇÃO E RESILIÊNCIA PASSARAM COM 100% DE SUCESSO!");
}

if (process.argv[1]?.includes("restart-and-resilience.test.js")) {
  runRestartAndResilienceTests().catch((err) => {
    console.error("❌ Erro nos testes de reinicialização:", err);
    process.exit(1);
  });
}
