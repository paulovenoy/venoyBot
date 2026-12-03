/**
 * Testes Unitários do Painel Web Administrativo do Venoy Bot.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import assert from "node:assert";
import http from "node:http";
import { startPanelServer, stopPanelServer } from "../panel/server.js";
import {
  getCustomExitMessage,
  getCustomWelcomeMessage,
  isActiveAntiLinkGroup,
  isActiveWelcomeGroup,
  getPrefix,
  getGroupBranding,
  isBlockStickersGroup,
} from "../utils/database.js";

function makeRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: data, json: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, body: data, json: null });
        }
      });
    });
    req.on("error", reject);
    if (options.body) {
      req.write(typeof options.body === "object" ? JSON.stringify(options.body) : options.body);
    }
    req.end();
  });
}

async function runPanelTests() {
  console.log("🧪 Iniciando testes do Painel Web do Venoy Bot...");

  const TEST_PORT = 3099;
  const { url, port } = await startPanelServer({ port: TEST_PORT });
  assert.strictEqual(port, TEST_PORT, "Porta deve ser 3099");
  console.log(`✅ 1. Servidor HTTP do painel ativo em ${url}`);

  // Teste 2: Frontend HTML
  const homeRes = await makeRequest(`${url}/`);
  assert.strictEqual(homeRes.status, 200, "Home deve responder 200");
  assert.strictEqual(homeRes.headers["content-type"].includes("text/html"), true, "Deve ser HTML");
  assert.strictEqual(homeRes.body.includes("Venoy Bot — Painel de Controle"), true, "Título deve estar correto");
  console.log("✅ 2. Interface SPA HTML servida com 100% de sucesso.");

  // Teste 3: GET /api/status
  const statusRes = await makeRequest(`${url}/api/status`);
  assert.strictEqual(statusRes.status, 200, "Status deve responder 200");
  assert.strictEqual(statusRes.json.success, true);
  assert.strictEqual(statusRes.json.bot.name, "Venoy Bot");
  assert.strictEqual(typeof statusRes.json.uptime.seconds, "number");
  assert.strictEqual(typeof statusRes.json.memory.usedMB, "number");
  console.log("✅ 3. Endpoint /api/status validado com 100% de sucesso.");

  // Teste 4: GET /api/groups
  const groupsRes = await makeRequest(`${url}/api/groups`);
  assert.strictEqual(groupsRes.status, 200, "Grupos deve responder 200");
  assert.strictEqual(groupsRes.json.success, true);
  assert.strictEqual(Array.isArray(groupsRes.json.groups), true);
  console.log(`✅ 4. Endpoint /api/groups validado com ${groupsRes.json.groups.length} grupos.`);

  // Teste 5: Configurações de Grupo (POST /api/groups/:id/settings)
  const testGroup = "120363413114427868@g.us";
  const customWelcomeText = "💙 Bem-vindo à nossa elite, @member! Crie figurinhas com /som e divirta-se!";
  const customExitText = "Até mais, @member! 🚀";

  const saveRes = await makeRequest(`${url}/api/groups/${encodeURIComponent(testGroup)}/settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: {
      welcome: true,
      customWelcome: customWelcomeText,
      exit: true,
      customExit: customExitText,
      antiLink: true,
      autoSticker: true,
      blockStickers: true,
      onlyAdmins: false,
      chatter: true,
      prefix: "/",
      branding: {
        pack: "Painel Pack Teste",
        author: "@paulovenoy",
      },
    },
  });

  assert.strictEqual(saveRes.status, 200);
  assert.strictEqual(saveRes.json.success, true);

  // Valida se foi salvo no banco real
  assert.strictEqual(isActiveWelcomeGroup(testGroup), true);
  assert.strictEqual(getCustomWelcomeMessage(testGroup), customWelcomeText);
  assert.strictEqual(getCustomExitMessage(testGroup), customExitText);
  assert.strictEqual(isActiveAntiLinkGroup(testGroup), true);
  assert.strictEqual(isBlockStickersGroup(testGroup), true, "Figurinhas devem estar bloqueadas no banco");
  assert.strictEqual(getGroupBranding(testGroup)?.pack, "Painel Pack Teste");
  console.log("✅ 5. Salvamento de configurações de Welcome, Exit e Moderação validado com sucesso.");

  // Teste 6: GET /api/groups/:id
  const getGroupRes = await makeRequest(`${url}/api/groups/${encodeURIComponent(testGroup)}`);
  assert.strictEqual(getGroupRes.status, 200);
  assert.strictEqual(getGroupRes.json.group.settings.customWelcome, customWelcomeText);
  assert.strictEqual(getGroupRes.json.group.settings.branding.pack, "Painel Pack Teste");
  assert.strictEqual(getGroupRes.json.group.settings.blockStickers, true, "blockStickers deve retornar true na API");
  console.log("✅ 6. Consulta de grupo individual /api/groups/:id validada com sucesso.");

  // Teardown: Restaura configurações originais do grupo para não poluir produção
  await makeRequest(`${url}/api/groups/${encodeURIComponent(testGroup)}/settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: {
      welcome: true,
      customWelcome: "",
      exit: false,
      customExit: "",
      blockStickers: false,
      branding: {
        pack: "@paulovenoy",
        author: "VENOY ®",
      },
    },
  });

  // Teste 7: VIPs (GET, POST, DELETE)
  const testVipPhone = "5511999997777";
  const addVipRes = await makeRequest(`${url}/api/vips/user`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: { id: testVipPhone, tier: "vitalicio" },
  });
  assert.strictEqual(addVipRes.status, 200);

  const getVipsRes = await makeRequest(`${url}/api/vips`);
  assert.strictEqual(getVipsRes.status, 200);
  const foundVip = getVipsRes.json.users.some((u) => (typeof u === "string" ? u.includes(testVipPhone) : u.id?.includes(testVipPhone)));
  assert.strictEqual(foundVip, true, "VIP adicionado deve constar na listagem");

  const delVipRes = await makeRequest(`${url}/api/vips/user/${encodeURIComponent(testVipPhone)}`, {
    method: "DELETE",
  });
  assert.strictEqual(delVipRes.status, 200);
  console.log("✅ 7. Gerenciador de VIPs (GET, POST, DELETE) validado com sucesso.");

  // Teste 8: Auto-Anúncio (GET e POST)
  const setAnnounceRes = await makeRequest(`${url}/api/announcer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: { enabled: true, intervalMinutes: 20 },
  });
  assert.strictEqual(setAnnounceRes.status, 200);
  assert.strictEqual(setAnnounceRes.json.config.intervalMinutes, 20);
  console.log("✅ 8. Gestão de Auto-Anúncio via API validada com sucesso.");

  // Teste 9: Endpoint /api/commands
  const commandsRes = await makeRequest(`${url}/api/commands`);
  assert.strictEqual(commandsRes.status, 200);
  assert.ok(commandsRes.json.success);
  assert.ok(commandsRes.json.catalog);
  assert.ok(commandsRes.json.catalog.total > 0);
  assert.ok(Array.isArray(commandsRes.json.catalog.member));
  console.log(`✅ 9. Catálogo de comandos via API validado com ${commandsRes.json.catalog.total} comandos.`);

  // Teste 10: Endpoint /api/logs
  const logsRes = await makeRequest(`${url}/api/logs`);
  assert.strictEqual(logsRes.status, 200);
  assert.ok(logsRes.json.success);
  assert.ok(Array.isArray(logsRes.json.logs));
  console.log("✅ 10. Streaming em memória de logs validado com sucesso.");

  // Teste 11: Endpoint /api/config
  const configRes = await makeRequest(`${url}/api/config`);
  assert.strictEqual(configRes.status, 200);
  assert.ok(configRes.json.success);
  assert.ok(configRes.json.config.prefix);
  console.log("✅ 11. Leitura de configurações do sistema validada com sucesso.");

  // Teste 12: Endpoint GET /api/economy
  const economyRes = await makeRequest(`${url}/api/economy`);
  assert.strictEqual(economyRes.status, 200);
  assert.ok(economyRes.json.success);
  assert.ok(typeof economyRes.json.stats.totalAccounts === "number");
  assert.ok(Array.isArray(economyRes.json.ranking));
  console.log("✅ 12. Endpoint GET /api/economy validado com sucesso.");

  // Teste 13: Endpoint POST /api/economy/adjust
  const adjustRes = await makeRequest(`${url}/api/economy/adjust`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: {
      userId: "5511999990001",
      amount: 1500,
      reason: "Bônus de Teste Painel",
      admin: "Tester",
    },
  });
  assert.strictEqual(adjustRes.status, 200);
  assert.ok(adjustRes.json.success);
  assert.strictEqual(adjustRes.json.adjustedAmount, 1500);
  console.log("✅ 13. Endpoint POST /api/economy/adjust validado com sucesso.");

  // Teste 14: Endpoint GET /api/economy/user/:id
  const ecoUserRes = await makeRequest(`${url}/api/economy/user/5511999990001`);
  assert.strictEqual(ecoUserRes.status, 200);
  assert.ok(ecoUserRes.json.success);
  assert.ok(ecoUserRes.json.user.wallet >= 1500);
  console.log("✅ 14. Endpoint GET /api/economy/user/:id validado com sucesso.");

  // Teste 15: Endpoint POST /api/economy/badge (Conceder e Revogar)
  const grantBadgeRes = await makeRequest(`${url}/api/economy/badge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: {
      userId: "5511999990001",
      badgeName: "👑 VIP de Honra",
      action: "grant",
    },
  });
  assert.strictEqual(grantBadgeRes.status, 200);
  assert.ok(grantBadgeRes.json.success);
  assert.ok(grantBadgeRes.json.user.badges.includes("👑 VIP de Honra"));

  const revokeBadgeRes = await makeRequest(`${url}/api/economy/badge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: {
      userId: "5511999990001",
      badgeName: "👑 VIP de Honra",
      action: "revoke",
    },
  });
  assert.strictEqual(revokeBadgeRes.status, 200);
  assert.ok(revokeBadgeRes.json.success);
  assert.ok(!revokeBadgeRes.json.user.badges.includes("👑 VIP de Honra"));
  console.log("✅ 15. Endpoint POST /api/economy/badge (Conceder/Revogar) validado com sucesso.");

  // Teste 16: Rota GET /vip (Landing Page & Checkout)
  const vipPageRes = await makeRequest(`${url}/vip`);
  assert.strictEqual(vipPageRes.status, 200);
  assert.ok(vipPageRes.body.includes("Venoy Bot VIP") || vipPageRes.body.includes("/som"));
  console.log("✅ 16. Rota GET /vip com Landing Page e Checkout validada com sucesso.");

  // Teste 17: Endpoint GET /api/checkout/plans
  const plansRes = await makeRequest(`${url}/api/checkout/plans`);
  assert.strictEqual(plansRes.status, 200);
  assert.ok(plansRes.json.success);
  assert.ok(plansRes.json.plans["1"]?.amount === 7.99);
  console.log("✅ 17. Endpoint GET /api/checkout/plans validado com sucesso.");

  // Teste 18: Endpoint POST /api/checkout/create (Geração de PIX AtenasPay)
  const checkoutCreateRes = await makeRequest(`${url}/api/checkout/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: {
      phone: "5511999998888",
      planId: 1,
      name: "Comprador VIP Site",
    },
  });
  assert.strictEqual(checkoutCreateRes.status, 200);
  assert.ok(checkoutCreateRes.json.success);
  assert.ok(checkoutCreateRes.json.transactionId);
  assert.strictEqual(checkoutCreateRes.json.amount, 7.99);
  assert.ok(checkoutCreateRes.json.pixCopiaCola);
  assert.ok(checkoutCreateRes.json.qrCodeBase64);
  console.log(`✅ 18. Endpoint POST /api/checkout/create validado com sucesso (ID: ${checkoutCreateRes.json.transactionId}).`);

  // Teste 19: Endpoint GET /api/checkout/status/:id
  const checkoutStatusRes = await makeRequest(`${url}/api/checkout/status/${checkoutCreateRes.json.transactionId}`);
  assert.strictEqual(checkoutStatusRes.status, 200);
  assert.ok(checkoutStatusRes.json.success);
  assert.ok(typeof checkoutStatusRes.json.status === "string");
  console.log(`✅ 19. Endpoint GET /api/checkout/status/:id validado com sucesso (Status: ${checkoutStatusRes.json.status}).`);

  // Teste 20: Endpoint GET /api/session/status (WhatsApp Web Live)
  const sessionStatusRes = await makeRequest(`${url}/api/session/status`);
  assert.strictEqual(sessionStatusRes.status, 200);
  assert.ok(sessionStatusRes.json.success);
  assert.ok(typeof sessionStatusRes.json.session.connected === "boolean");
  assert.strictEqual(sessionStatusRes.json.session.botName, "Venoy Bot");
  console.log("✅ 20. Endpoint GET /api/session/status validado com sucesso.");

  // Teste 21: Endpoint GET /api/session/chats (WhatsApp Web Live Chats)
  const sessionChatsRes = await makeRequest(`${url}/api/session/chats`);
  assert.strictEqual(sessionChatsRes.status, 200);
  assert.ok(sessionChatsRes.json.success);
  assert.ok(Array.isArray(sessionChatsRes.json.chats));
  console.log(`✅ 21. Endpoint GET /api/session/chats validado com ${sessionChatsRes.json.chats.length} chats carregados.`);

  // Teste 22: Envio e Leitura de Mensagens na Sessão Web (/api/session/send & /api/session/messages)
  const testWppChat = "120363413114427868@g.us";
  const sendWppRes = await makeRequest(`${url}/api/session/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: {
      chatId: testWppChat,
      text: "Teste de mensagem direta do WhatsApp Web Live do Painel!",
    },
  });
  assert.strictEqual(sendWppRes.status, 200);
  assert.ok(sendWppRes.json.success);
  assert.strictEqual(sendWppRes.json.message.text, "Teste de mensagem direta do WhatsApp Web Live do Painel!");

  const wppMessagesRes = await makeRequest(`${url}/api/session/messages?chatId=${encodeURIComponent(testWppChat)}`);
  assert.strictEqual(wppMessagesRes.status, 200);
  assert.ok(wppMessagesRes.json.success);
  assert.ok(Array.isArray(wppMessagesRes.json.messages));
  const foundSentMsg = wppMessagesRes.json.messages.some((m) => m.text?.includes("WhatsApp Web Live"));
  assert.ok(foundSentMsg, "Mensagem enviada deve constar no stream de mensagens da sessão");
  console.log("✅ 22. Endpoints /api/session/send e /api/session/messages validados com sucesso.");

  // Teste 23: Sincronização de Grupos e Limpeza de Fantasmas (POST /api/groups/sync)
  const syncRes = await makeRequest(`${url}/api/groups/sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: { cleanGhosts: false },
  });
  assert.strictEqual(syncRes.status, 200);
  assert.ok(syncRes.json.success);
  assert.ok(typeof syncRes.json.syncedGroups === "number");
  console.log(`✅ 23. Endpoint POST /api/groups/sync validado com ${syncRes.json.syncedGroups} grupos sincronizados.`);

  // Teste 24: Remoção de Grupo Fantasma Individual (DELETE /api/groups/:id/ghost)
  const ghostTestJid = "999999999999999999@g.us";
  const delGhostRes = await makeRequest(`${url}/api/groups/${encodeURIComponent(ghostTestJid)}/ghost`, {
    method: "DELETE",
  });
  assert.strictEqual(delGhostRes.status, 200);
  assert.ok(delGhostRes.json.success);
  assert.strictEqual(delGhostRes.json.groupId, ghostTestJid);
  console.log("✅ 24. Endpoint DELETE /api/groups/:id/ghost validado com sucesso.");

  // Teste 25: Edição Completa de Usuário da Economia (POST /api/economy/update)
  const updateEcoRes = await makeRequest(`${url}/api/economy/update`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: {
      userId: "5511999990001",
      name: "Paulo Venoy Editado",
      wallet: 25000,
      bank: 50000,
      level: 10,
      xp: 9900,
    },
  });
  assert.strictEqual(updateEcoRes.status, 200);
  assert.ok(updateEcoRes.json.success);
  assert.strictEqual(updateEcoRes.json.user.name, "Paulo Venoy Editado");
  assert.strictEqual(updateEcoRes.json.user.wallet, 25000);
  assert.strictEqual(updateEcoRes.json.user.bank, 50000);
  assert.strictEqual(updateEcoRes.json.user.level, 10);
  console.log("✅ 25. Endpoint POST /api/economy/update (Edição de Economia) validado com sucesso.");

  // Teste 26: Remoção de Usuário da Economia (DELETE /api/economy/user/:id)
  const tempEcoPhone = "5511888880009";
  await makeRequest(`${url}/api/economy/adjust`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: { userId: tempEcoPhone, amount: 500 },
  });
  const deleteEcoRes = await makeRequest(`${url}/api/economy/user/${encodeURIComponent(tempEcoPhone)}`, {
    method: "DELETE",
  });
  assert.strictEqual(deleteEcoRes.status, 200);
  assert.ok(deleteEcoRes.json.success);
  assert.strictEqual(deleteEcoRes.json.userId, tempEcoPhone);
  console.log("✅ 26. Endpoint DELETE /api/economy/user/:id (Exclusão de Conta) validado com sucesso.");

  // Teste 27: Gerenciamento de Palavrões Proibidos por Grupo (/api/groups/:id/badwords)
  const bwResPost = await makeRequest(`${url}/api/groups/${encodeURIComponent(testGroup)}/badwords`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: {
      active: true,
      words: ["palavraoTeste", "xingamentoX"],
      action: "warn",
      useGlobal: false,
      customMessage: "Sem xingamentos!",
    },
  });
  assert.strictEqual(bwResPost.status, 200);
  assert.ok(bwResPost.json.success);
  assert.strictEqual(bwResPost.json.active, true);
  assert.strictEqual(bwResPost.json.action, "warn");
  assert.ok(bwResPost.json.words.includes("palavraoteste"));

  const bwResGet = await makeRequest(`${url}/api/groups/${encodeURIComponent(testGroup)}/badwords`);
  assert.strictEqual(bwResGet.status, 200);
  assert.ok(bwResGet.json.success);
  assert.strictEqual(bwResGet.json.useGlobal, false);
  assert.strictEqual(bwResGet.json.customMessage, "Sem xingamentos!");
  console.log("✅ 27. Gerenciamento de Palavrões por Grupo via API validado com sucesso.");

  // Teste 28: Perfil Unificado de Usuário (/api/users/:id) e Backup (/api/system/backup) + Grupos Oficiais VENOY/PATH
  const { isOfficialGroup } = await import("../services/access-control.js");
  assert.strictEqual(isOfficialGroup("120363000000000099@g.us", "PATH Semijoias"), true);
  assert.strictEqual(isOfficialGroup("120363000000000098@g.us", "VENOY Comunidade"), true);

  const userGetRes = await makeRequest(`${url}/api/users/5511999990001`);
  assert.strictEqual(userGetRes.status, 200);
  assert.ok(userGetRes.json.success && userGetRes.json.user);

  const backupRes = await makeRequest(`${url}/api/system/backup`);
  assert.strictEqual(backupRes.status, 200);
  assert.ok(backupRes.json.exportedAt && backupRes.json.data);

  const avatarRes = await makeRequest(`${url}/api/avatar?jid=${encodeURIComponent(testGroup)}`);
  assert.ok(avatarRes.status === 404 || avatarRes.status === 302 || avatarRes.status === 200);
  console.log("✅ 28. Regra Oficial VENOY/PATH, /api/users, /api/avatar e /api/system/backup validados com sucesso.");

  stopPanelServer();
  console.log("✅ 29. Servidor do painel finalizado com segurança.");
  console.log("\n🎉 TODOS OS TESTES DO PAINEL WEB PASSARAM COM 100% DE SUCESSO!");
}

export { runPanelTests };

if (process.argv[1]?.includes("panel.test.js")) {
  runPanelTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
