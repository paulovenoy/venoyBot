/**
 * Testes automatizados do sistema de pagamentos PIX AtenasPay e VIP.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import assert from "node:assert";
import {
  ATENASPAY_API_KEY,
  createPixCharge,
  checkPixStatus,
  VIP_PLANS,
  getPendingPayments,
} from "../services/payment-atenaspay.js";
import {
  addPendingGroupSetup,
  getPendingGroupSetupForUser,
  removePendingGroupSetup,
  addVipUser,
  isVipUser,
  removeVipUser,
  addVipGroup,
  isVipGroup,
  removeVipGroup,
  resolveAndRegisterGroupInvite,
} from "../services/access-control.js";
import { findCommandImport } from "../utils/index.js";

async function runTests() {
  console.log("🧪 Iniciando testes do Sistema de Pagamentos AtenasPay & VIP...");

  // 1. Validação dos Planos e Preços
  assert.strictEqual(VIP_PLANS[1].amount, 7.99, "Plano 1 deve custar R$ 7,99");
  assert.strictEqual(VIP_PLANS[2].amount, 13.99, "Plano 2 deve custar R$ 13,99");
  assert.strictEqual(VIP_PLANS[3].amount, 17.99, "Plano 3 deve custar R$ 17,99");
  assert.strictEqual(VIP_PLANS[4].amount, 24.99, "Plano 4 deve custar R$ 24,99");
  console.log("✅ 1. Tabela de planos e valores verificada com sucesso.");

  // 2. Validação do Comando VIP e aliases
  const vipCmd = await findCommandImport("vip");
  assert.ok(vipCmd && vipCmd.command, "Comando vip deve existir");
  assert.ok(vipCmd.command.commands.includes("pix"), "Comando vip deve ter alias pix");
  assert.ok(vipCmd.command.commands.includes("pagar"), "Comando vip deve ter alias pagar");
  console.log("✅ 2. Registro do comando vip e aliases validado.");

  // 3. Validação do Gerenciamento de Grupo Pendente (Plano R$ 11,99)
  const testLid = "5511988887777@lid";
  addPendingGroupSetup({
    userLid: testLid,
    remoteJid: testLid,
    transactionId: "tx-test-123",
    amount: 11.99,
  });

  let pending = getPendingGroupSetupForUser(testLid);
  assert.ok(pending, "Setup pendente de grupo deve ser encontrado");
  assert.strictEqual(pending.transactionId, "tx-test-123");

  removePendingGroupSetup(testLid);
  pending = getPendingGroupSetupForUser(testLid);
  assert.strictEqual(pending, null, "Setup pendente de grupo deve ter sido removido");
  console.log("✅ 3. Gerenciamento de grupo pendente validado.");

  // 4. Validação de resolução de convite de grupo com Mock de Socket
  let joinedGroup = false;
  const mockSocket = {
    groupGetInviteInfo: async (code) => {
      assert.strictEqual(code, "MOCK_VIP_INVITE_123");
      return {
        id: "120363049999999999@g.us",
        subject: "Grupo VIP de Testes",
        size: 42,
      };
    },
    groupAcceptInvite: async (code) => {
      joinedGroup = true;
      return "120363049999999999@g.us";
    },
  };

  const inviteResult = await resolveAndRegisterGroupInvite({
    socket: mockSocket,
    inviteCode: "MOCK_VIP_INVITE_123",
    userLid: testLid,
  });

  assert.strictEqual(inviteResult.success, true);
  assert.strictEqual(inviteResult.groupId, "120363049999999999@g.us");
  assert.strictEqual(isVipGroup("120363049999999999@g.us"), true);
  assert.strictEqual(joinedGroup, true);
  removeVipGroup("120363049999999999@g.us");
  console.log("✅ 4. Resolução de link de grupo e registro de JID validado.");

  // 5. Chamada Real à API AtenasPay para gerar cobrança PIX
  console.log("⚡ Testando integração real com a API AtenasPay...");
  const charge = await createPixCharge({
    plan: 1,
    userLid: "5511999999999",
    remoteJid: "5511999999999@s.whatsapp.net",
    userName: "Teste Automatizado",
  });

  assert.strictEqual(charge.success, true);
  assert.strictEqual(charge.amount, 7.99);
  assert.ok(charge.transactionId, "Transação deve conter ID gerado");
  assert.ok(charge.pixCopiaCola, "Transação deve conter código Pix Copia e Cola");
  assert.ok(charge.qrCodeBuffer instanceof Buffer, "Transação deve gerar Buffer do QR Code");
  assert.ok(charge.qrCodeBuffer.length > 50, "Buffer do QR Code deve conter dados de imagem");

  // Consulta de status da transação gerada
  const statusCheck = await checkPixStatus(charge.transactionId);
  assert.ok(statusCheck, "Status da transação deve ser retornado pela API");
  assert.strictEqual(statusCheck.amount, 7.99);
  assert.strictEqual(statusCheck.status, "pending");

  console.log(`✅ 5. Cobrança PIX real gerada com sucesso! ID: ${charge.transactionId}`);
  console.log(`   Pix Copia e Cola: ${charge.pixCopiaCola.slice(0, 40)}...`);
  console.log(`   QR Code Buffer gerado: ${charge.qrCodeBuffer.length} bytes`);

  console.log("\n🎉 TODOS OS TESTES PASSARAM COM 100% DE SUCESSO!");
}

export { runTests };

if (process.argv[1]?.includes("payment-and-vip.test.js")) {
  runTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
