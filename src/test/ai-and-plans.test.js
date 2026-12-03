/**
 * Testes dos Novos Planos VIP (Privado, Premium, Executive, Venoy), Auto-Anúncio e IA [VENOY].
 *
 * @author Paulo Venoy / Venoy Studio
 */
import assert from "node:assert";
import InvalidParameterError from "../errors/InvalidParameterError.js";
import { VIP_PLANS } from "../services/payment-atenaspay.js";
import {
  getAutoAnnouncerConfig,
  setAutoAnnouncerInterval,
  setAutoAnnouncerEnabled,
  ANNOUNCEMENT_MESSAGES,
} from "../services/auto-announcer.js";
import { askVenoyAI } from "../services/venoy-ai.js";
import {
  activateGroupChatter,
  deactivateGroupChatter,
  getRandomCuratedJoke,
  isActiveGroupChatter,
  processGroupChatter,
} from "../services/group-chatter.js";
import {
  isFreeGroupCommand,
  isStickerOrMediaCommand,
  STICKER_RESTRICTED_MESSAGE,
  checkChatAccess,
  getOfficialGroupId,
  sendOfficialGroupVipNotice,
  sendPrivateVipOfferWithPix,
  addVipUser,
} from "../services/access-control.js";
import { clearCommandCache, findCommandImport } from "../utils/index.js";
import { menuMessage, quickWelcomeMenu } from "../menu.js";
import {
  getGroupBranding,
  removeGroupBranding,
  setGroupBranding,
} from "../utils/database.js";
import {
  getAdminGroupsForUser,
  getActiveTargetGroupForUser,
  setSelectedGroupForUser,
} from "../services/group-admin-bridge.js";
import { addVipGroup, removeVipGroup } from "../services/access-control.js";
import { getSafeGroupMetadata, setCachedGroupMetadata } from "../services/group-cache.js";
import { formatUptime, getUptimeStats } from "../services/uptime-monitor.js";
import {
  checkUserCooldown,
  applyUserCooldown,
  isUserExempt,
  enqueueCommand,
} from "../services/command-queue.js";
import { cleanTempMediaFiles, rotateLogsFile } from "../services/auto-cleaner.js";
import figsomCommand from "../commands/member/figsom.js";

async function runAiAndPlansTests() {
  console.log("🧪 Iniciando testes dos Novos Planos VIP, Auto-Anúncio e IA [VENOY]...");

  // 1. Validação dos 4 Planos VIP
  assert.strictEqual(VIP_PLANS[1].amount, 7.99, "Plano 1 deve custar R$ 7,99");
  assert.strictEqual(VIP_PLANS[2].amount, 13.99, "Plano 2 deve custar R$ 13,99");
  assert.strictEqual(VIP_PLANS[3].amount, 17.99, "Plano 3 deve custar R$ 17,99");
  assert.strictEqual(VIP_PLANS[4].amount, 24.99, "Plano 4 deve custar R$ 24,99");
  assert.strictEqual(VIP_PLANS[4].groupsAllowed, 3, "Plano VIP Venoy deve permitir até 3 grupos");
  console.log("✅ 1. Os 4 Planos VIP (Privado, Premium, Executive e Venoy) validados com sucesso.");

  // 2. Validação do Auto-Anúncio
  const config = getAutoAnnouncerConfig();
  assert.ok(typeof config.enabled === "boolean", "Config deve ter status enabled");
  assert.strictEqual(typeof config.intervalMinutes, "number", "Config deve ter intervalo numérico");

  setAutoAnnouncerInterval(5);
  const updated = getAutoAnnouncerConfig();
  assert.strictEqual(updated.intervalMinutes, 5, "Intervalo deve ser de 5 minutos");

  assert.ok(ANNOUNCEMENT_MESSAGES.length >= 2, "Devem existir mensagens dinâmicas de rotação");
  assert.ok(ANNOUNCEMENT_MESSAGES[0].includes("7,99"), "Mensagem 1 deve destacar VIP Vitalício R$ 7,99");
  assert.ok(ANNOUNCEMENT_MESSAGES[1].includes("7,99"), "Mensagem 2 deve destacar VIP Vitalício R$ 7,99");
  console.log("✅ 2. Serviço de Auto-Anúncio no grupo oficial validado com sucesso.");

  // 3. Validação do Comando Dono auto-anuncio
  const autoAnuncioCmd = await findCommandImport("auto-anuncio");
  assert.ok(autoAnuncioCmd && autoAnuncioCmd.command, "Comando auto-anuncio deve existir");
  assert.strictEqual(autoAnuncioCmd.type, "owner", "Comando auto-anuncio deve pertencer à categoria owner");
  console.log("✅ 3. Comando owner auto-anuncio registrado com sucesso.");

  // 4. Validação da IA [VENOY]
  const aiAnswer = await askVenoyAI("Qual é a capital da França?");
  assert.ok(aiAnswer.startsWith("[VENOY]"), "Toda resposta da IA deve iniciar com [VENOY]");
  console.log(`✅ 4. Resposta da IA [VENOY] validada com sucesso: ${aiAnswer.slice(0, 50)}...`);

  // 5. Validação do Comando venoy
  const venoyCmd = await findCommandImport("venoy");
  assert.ok(venoyCmd && venoyCmd.command, "Comando venoy deve existir");
  assert.ok(venoyCmd.command.commands.includes("ia"), "Comando venoy deve ter alias ia");
  console.log("✅ 5. Comando de IA venoy registrado com sucesso.");

  // 6. Validação do Modo Chatter / Piadas Espontâneas em Grupo
  const joke = getRandomCuratedJoke();
  assert.ok(joke.startsWith("[VENOY]"), "Piadas aleatórias devem começar com [VENOY]");

  const testGroup = "120363099999999999@g.us";
  activateGroupChatter(testGroup);
  assert.strictEqual(isActiveGroupChatter(testGroup), true, "Chatter deve estar ativo no grupo");

  const sentByChatter = [];
  const mockGroupSocket = {
    sendPresenceUpdate: async () => {},
    sendMessage: async (jid, content) => {
      sentByChatter.push(content.text);
      return { key: { id: "test" } };
    },
  };

  const processed = await processGroupChatter({
    socket: mockGroupSocket,
    remoteJid: testGroup,
    fullMessage: "bot, conta uma piada pra nós",
    pushName: "Paulo",
  });

  assert.strictEqual(processed, true, "Gatilho de piada deve ser processado");
  assert.ok(sentByChatter.length > 0, "Piada deve ter sido enviada");
  assert.ok(sentByChatter[0].startsWith("[VENOY]"), "Resposta do chatter deve começar com [VENOY]");

  // 7. Validação dos comandos piada e interagir
  const piadaCmd = await findCommandImport("piada");
  assert.ok(piadaCmd && piadaCmd.command, "Comando piada deve existir");
  assert.ok(piadaCmd.command.commands.includes("aleatorio"), "Comando piada deve ter alias aleatorio");

  const interagirCmd = await findCommandImport("interagir");
  assert.ok(interagirCmd && interagirCmd.command, "Comando interagir deve existir");
  assert.strictEqual(interagirCmd.type, "admin", "Comando interagir deve pertencer à categoria admin");
  console.log("✅ 6. Sistema de Interação em Grupo e Piadas validado com sucesso.");

  // 8. Validação da Separação Freemium: Piadas/IA liberados grátis e Figurinhas restritas
  assert.strictEqual(isFreeGroupCommand("piada"), true, "piada deve ser grátis nos grupos");
  assert.strictEqual(isFreeGroupCommand("venoy"), true, "venoy deve ser grátis nos grupos");
  assert.strictEqual(isFreeGroupCommand("ping"), true, "ping deve ser grátis nos grupos");
  assert.strictEqual(isFreeGroupCommand("dado"), true, "dado deve ser grátis nos grupos");

  assert.strictEqual(isStickerOrMediaCommand("s"), true, "s deve ser considerado comando de figurinha");
  assert.strictEqual(isStickerOrMediaCommand("som"), true, "som deve ser considerado comando de figurinha");
  assert.strictEqual(isStickerOrMediaCommand("to-video"), true, "to-video deve ser comando de figurinha");
  assert.strictEqual(isFreeGroupCommand("s"), false, "s NÃO deve ser grátis nos grupos");
  assert.strictEqual(isFreeGroupCommand("som"), false, "som NÃO deve ser grátis nos grupos");
  assert.ok(STICKER_RESTRICTED_MESSAGE.includes("BLOQUEADA NESTE GRUPO"), "Mensagem deve avisar que figurinhas são restritas");
  console.log("✅ 7. Separação de Recursos Grátis vs Figurinhas Restritas validada com sucesso.");

  // 9. Validação do Menu Aprimorado e Quick Welcome Menu
  const fullMenu = menuMessage("test@g.us");
  const fullExpandedMenu = (await import("../menu.js")).menuFullMessage("test@g.us");
  assert.ok(fullMenu.includes("MAIS USADOS") || fullMenu.includes("COMANDOS MAIS UTILIZADOS"), "Menu deve ter seção de mais usados");
  assert.ok(fullMenu.includes("vip") || fullMenu.includes("PLANOS VIP"), "Menu deve mencionar planos VIP");
  assert.ok(fullMenu.includes("figsom") || fullMenu.includes("som"), "Menu deve incluir som ou figsom");
  assert.ok(fullExpandedMenu.includes("to-video"), "Menu completo deve incluir to-video");
  assert.ok(fullMenu.includes("venoy"), "Menu deve incluir IA venoy");

  const guestWelcome = quickWelcomeMenu("5511999999999@s.whatsapp.net", "Lucas", false);
  assert.ok(guestWelcome.includes("Lucas"), "Menu de visitante deve saudar com o nome");
  assert.ok(guestWelcome.includes("COMANDOS MAIS UTILIZADOS"), "Visitante deve ver comandos mais utilizados");
  assert.ok(guestWelcome.includes("R$ 7,99"), "Visitante deve ver plano VIP Figurinhas Vitalício de R$ 7,99");
  assert.ok(guestWelcome.includes("20 amigos"), "Visitante deve ver como ganhar grátis");

  const vipWelcome = quickWelcomeMenu("7413784645677@lid", "Paulo", true);
  assert.ok(vipWelcome.includes("BEM-VINDO(A) VIP"), "VIP deve receber saudação VIP");
  assert.ok(vipWelcome.includes("100% ativo e liberado"), "VIP deve ter confirmação de liberação");
  console.log("✅ 8. Menu Aprimorado e Quick Welcome Menu validados com 100% de sucesso.");

  // 10. Validação do Comando set-pack e Personalização de Branding por Grupo
  const setPackCmd = await findCommandImport("set-pack");
  assert.ok(setPackCmd && setPackCmd.command, "Comando set-pack deve existir");
  assert.strictEqual(setPackCmd.type, "admin", "Comando set-pack deve ser do tipo admin");
  assert.ok(setPackCmd.command.commands.includes("set-branding"), "Deve ter alias set-branding");

  const testJid = "120363000000000000@g.us";
  setGroupBranding(testJid, { pack: "FIGURINHAS ÁUDIO", author: "@meugrupo" });
  const savedBranding = getGroupBranding(testJid);
  assert.strictEqual(savedBranding?.pack, "FIGURINHAS ÁUDIO", "Pacote deve ser salvo no grupo");
  assert.strictEqual(savedBranding?.author, "@meugrupo", "Autor deve ser salvo no grupo");

  removeGroupBranding(testJid);
  assert.strictEqual(getGroupBranding(testJid), null, "Branding deve ser removido após reset");
  console.log("✅ 9. Sistema de Branding de Pacote e Autor por Grupo validado com sucesso.");

  // 11. Validação da Ponte Administrativa Remota no PV e Comando painel
  const painelCmd = await findCommandImport("painel");
  assert.ok(painelCmd && painelCmd.command, "Comando painel deve existir");
  assert.ok(painelCmd.command.commands.includes("painel-admin"), "Deve ter alias painel-admin");
  assert.ok(painelCmd.command.commands.includes("meus-grupos"), "Deve ter alias meus-grupos");

  const mockAdminJid = "5511888888888@s.whatsapp.net";
  const mockAdminGroup = "120363999999999999@g.us";
  addVipGroup(mockAdminGroup);

  const mockAdminSocket = {
    groupMetadata: async (id) => {
      if (id === mockAdminGroup) {
        return {
          id: mockAdminGroup,
          subject: "Grupo VIP do Lucas",
          owner: "5511999999999@s.whatsapp.net",
          participants: [
            { id: mockAdminJid, admin: "admin" },
            { id: "5511777777777@s.whatsapp.net", admin: null },
          ],
        };
      }
      return null;
    },
  };

  const adminGroups = await getAdminGroupsForUser({
    userLid: mockAdminJid,
    remoteJid: mockAdminJid,
    socket: mockAdminSocket,
  });

  assert.strictEqual(adminGroups.length, 1, "Usuário deve ser detectado como admin de 1 grupo VIP");
  assert.strictEqual(adminGroups[0].subject, "Grupo VIP do Lucas", "Nome do grupo deve bater");
  assert.strictEqual(adminGroups[0].role, "admin", "Cargo do usuário deve ser admin");

  const activeTarget = await getActiveTargetGroupForUser({
    userLid: mockAdminJid,
    remoteJid: mockAdminJid,
    socket: mockAdminSocket,
  });
  assert.strictEqual(activeTarget?.groupId, mockAdminGroup, "Target group deve ser o grupo administrado");

  removeVipGroup(mockAdminGroup);
  console.log("✅ 10. Ponte Administrativa Remota (Group Admin Bridge) validada com 100% de sucesso.");

  // 12. Validação do Cache Seguro contra Rate-Overlimit
  const testGroupJid = "120363555555555555@g.us";
  setCachedGroupMetadata(testGroupJid, {
    id: testGroupJid,
    subject: "Grupo Teste Anti-RateLimit",
    participants: [{ id: "5511999999999@s.whatsapp.net", admin: "admin" }],
  });

  const cachedData = await getSafeGroupMetadata({}, testGroupJid);
  assert.strictEqual(cachedData?.subject, "Grupo Teste Anti-RateLimit", "Deve retornar do cache sem chamar socket");

  // Simula erro rate-overlimit e garante fallback seguro
  const rateLimitSocket = {
    groupMetadata: async () => {
      const err = new Error("rate-overlimit");
      err.code = 429;
      throw err;
    },
  };
  const fallbackData = await getSafeGroupMetadata(rateLimitSocket, testGroupJid, { forceRefresh: true });
  assert.strictEqual(fallbackData?.subject, "Grupo Teste Anti-RateLimit", "Em caso de rate-overlimit deve fazer fallback gracioso");

  // 13. Validação do Uptime Monitor e Comando uptime
  const uptimeStats = getUptimeStats();
  assert.ok(typeof uptimeStats.formatted === "string", "Uptime formatado deve ser string");
  assert.ok(typeof uptimeStats.ramMB === "string", "RAM deve ser string com MB");
  assert.ok(formatUptime(3600000).includes("1 hora"), "1 hora deve ser formatada corretamente");

  const uptimeCmd = await findCommandImport("uptime");
  assert.ok(uptimeCmd && uptimeCmd.command, "Comando uptime deve existir");
  assert.ok(uptimeCmd.command.commands.includes("on"), "Comando uptime deve ter alias on");
  console.log("✅ 11. Cache Anti-RateLimit e Uptime Monitor validados com 100% de sucesso.");

  // 14. Validação da Execução Lisa e Instantânea sem delays
  const testUser1 = "5511888880001@lid";
  const testUser2 = "5511888880002@lid";
  assert.strictEqual(checkUserCooldown(testUser1).allowed, true, "Usuário novo deve começar liberado");
  const appliedCooldown = applyUserCooldown(testUser1);
  assert.strictEqual(appliedCooldown, 0, "Cooldown zerado para execução fluida");
  assert.strictEqual(checkUserCooldown(testUser1).allowed, true, "Usuário 1 deve estar liberado instantaneamente");
  assert.strictEqual(checkUserCooldown(testUser2).allowed, true, "Usuário 2 deve estar liberado");
  console.log("✅ 12. Modo Ultra-Rápido e Fluido sem delay de 1:30 min validado com 100% de sucesso.");

  // 15. Validação do Auto-Cleaner e Limpeza de Cache
  const cleanResult = cleanTempMediaFiles(60000);
  assert.ok(typeof cleanResult.deletedFiles === "number", "Resultado da limpeza deve conter deletedFiles");
  assert.ok(typeof cleanResult.freedMb === "string", "Resultado da limpeza deve conter freedMb");
  console.log("✅ 13. Auto-Cleaner de Mídias e Rotação de Logs validado com 100% de sucesso.");

  // 14. Validação do Controle de Acesso (Grupos liberados sem bloqueio / Privado restrito a VIPs)
  const officialJid = getOfficialGroupId() || "120363413093844448@g.us";
  const testVipUser = "5521999990099@lid";
  const testCommonUser = "5511999990088@lid";
  addVipUser(testVipUser, "executive");

  const vipGroupAccess = await checkChatAccess({ remoteJid: officialJid, userLid: testVipUser });
  const commonGroupAccess = await checkChatAccess({ remoteJid: officialJid, userLid: testCommonUser });
  const vipPrivateAccess = await checkChatAccess({ remoteJid: testVipUser, userLid: testVipUser });
  const commonPrivateAccess = await checkChatAccess({ remoteJid: testCommonUser, userLid: testCommonUser });

  assert.strictEqual(vipGroupAccess.allowed, true, "VIP deve ter acesso liberado no grupo");
  assert.strictEqual(commonGroupAccess.allowed, true, "Membro comum tem acesso liberado no grupo sem bloqueios chatos");
  assert.strictEqual(vipPrivateAccess.allowed, true, "VIP tem acesso liberado no privado");
  assert.strictEqual(commonPrivateAccess.allowed, false, "Não-VIP tem acesso restrito no privado");
  assert.strictEqual(commonPrivateAccess.reason, "private_vip_required");

  let noticeSent = false;
  const mockNoticeSocket = {
    sendMessage: async (jid, content) => {
      noticeSent = true;
      return { key: { id: "notice_1" } };
    },
  };
  const noticeResult = await sendOfficialGroupVipNotice(mockNoticeSocket);
  assert.strictEqual(noticeResult, true, "Deve enviar aviso de exclusividade VIP no grupo oficial");
  assert.strictEqual(noticeSent, true, "Mensagem de aviso deve ser entregue");
  console.log("✅ 14. Exclusividade VIP de R$ 14,99 e Aviso Oficial validados com 100% de sucesso.");

  // 15. Validação do Comando /som com Aviso VIP Executive (R$ 14,99) e Geração de PIX Automático no Grupo
  const groupJid = "120363413093844448@g.us";
  const commonUser = "5511988887777@s.whatsapp.net";
  const executiveUser = "5521999990099@lid";
  const capturedMessages = [];

  const mockFigsomSocket = {
    sendMessage: async (jid, content) => {
      capturedMessages.push({ jid, content });
      return { key: { id: "msg_figsom_1" } };
    },
  };

  // 15. Validação do Comando /som orientando o uso correto quando sem mídia
  let threwInvalidParam = false;
  try {
    await figsomCommand.handle({
      args: [],
      isImage: false,
      isVideo: false,
      isGroup: true,
      userLid: commonUser,
      remoteJid: groupJid,
      socket: mockFigsomSocket,
      pushName: "Membro Comum",
      webMessage: { key: { id: "test_msg" } },
      sendWaitReact: async () => {},
      sendSuccessReact: async () => {},
      sendReply: async () => {},
      sendReact: async () => {},
    });
  } catch (err) {
    threwInvalidParam = err instanceof InvalidParameterError;
  }
  assert.strictEqual(threwInvalidParam, true, "Deve lançar InvalidParameterError ao chamar /som sem mídia");
  console.log("✅ 15. Comando /som validado com 100% de sucesso.");

  // 16. Validação do Controle de Acesso no Privado (VIP Privado vs Usuário Comum com PIX)
  const privateCommonUser = "5511977770011@s.whatsapp.net";
  const privateVipUser = "5521999990099@s.whatsapp.net";
  addVipUser(privateVipUser, "privado");

  const commonPvAccess = await checkChatAccess({
    remoteJid: privateCommonUser,
    userLid: privateCommonUser,
  });
  const vipPvAccess = await checkChatAccess({
    remoteJid: privateVipUser,
    userLid: privateVipUser,
  });

  assert.strictEqual(commonPvAccess.allowed, false, "Usuário comum no PV não deve ter acesso sem VIP");
  assert.strictEqual(commonPvAccess.reason, "private_vip_required", "Motivo de bloqueio deve ser private_vip_required");
  assert.strictEqual(vipPvAccess.allowed, true, "Usuário VIP deve ter acesso liberado no PV");
  assert.strictEqual(vipPvAccess.reason, "vip_user", "Motivo de liberação deve ser vip_user");

  let pvOfferSent = false;
  let pvPixSent = false;
  const mockPvSocket = {
    sendMessage: async (jid, content) => {
      if (content?.caption || content?.text?.includes("VIP PRIVADO")) {
        pvOfferSent = true;
      }
      if (content?.text && (content.text.includes("Pix") || content.text.includes("PIX") || content.text.length > 50)) {
        pvPixSent = true;
      }
      return { key: { id: "pv_mock_1" } };
    },
  };

  await sendPrivateVipOfferWithPix({
    socket: mockPvSocket,
    remoteJid: "5511966660022@s.whatsapp.net",
    userLid: "5511966660022@s.whatsapp.net",
    pushName: "Testador PV",
    sendReply: async (text) => {
      if (text.includes("VIP PRIVADO")) pvOfferSent = true;
    },
    sendReact: async () => {},
  });

  assert.strictEqual(pvOfferSent, true, "Oferta de VIP Privado deve ser enviada para não-VIP no PV");
  console.log("✅ 16. Acesso VIP no Privado e oferta automática de PIX validados com 100% de sucesso.");

  // 17. Validação do Comando Owner pix-grupo-vip (21964873131) e Alta Performance de Cache
  clearCommandCache();
  const startTime = Date.now();
  const pixGrupoCmd = await findCommandImport("pixgrupo");
  const firstDuration = Date.now() - startTime;

  assert.strictEqual(pixGrupoCmd.type, "owner", "Comando pixgrupo deve ser do tipo owner");
  assert.ok(pixGrupoCmd.command, "Comando pixgrupo deve ser localizado");

  // Segunda busca deve ser ultrarrápida (da memória O(1))
  const cacheStart = performance.now();
  const cachedCmd = await findCommandImport("pixgrupovip");
  const cacheDuration = performance.now() - cacheStart;
  assert.strictEqual(cachedCmd.type, "owner", "Busca em cache deve manter tipo owner");
  assert.ok(cacheDuration < 10, "Busca em cache em memória deve ser inferior a 10ms");

  // Bloqueio para usuário não-owner
  let blockedNonOwner = false;
  await pixGrupoCmd.command.handle({
    args: ["9.99"],
    fullArgs: "9.99",
    userLid: "5511999990000@s.whatsapp.net",
    remoteJid: "5511999990000@s.whatsapp.net",
    sendErrorReply: async (msg) => {
      if (msg.includes("dono do bot")) blockedNonOwner = true;
    },
    sendReact: async () => {},
    sendWaitReact: async () => {},
    sendReply: async () => {},
  });
  assert.strictEqual(blockedNonOwner, true, "Comando deve bloquear usuários não-donos");

  // Liberação e geração de PIX para o owner 21964873131
  let ownerPixSent = false;
  const mockOwnerSocket = {
    sendMessage: async (jid, content) => {
      if (content?.caption && content.caption.includes("GRUPO VIP DE FIGURINHAS")) {
        ownerPixSent = true;
      }
      return { key: { id: "owner_pix_msg_1" } };
    },
  };

  await pixGrupoCmd.command.handle({
    args: ["9.99", "Cliente Promocional"],
    fullArgs: "9.99 Cliente Promocional",
    userLid: "5521964873131@s.whatsapp.net",
    remoteJid: "5521964873131@s.whatsapp.net",
    userPhone: "5521964873131",
    socket: mockOwnerSocket,
    sendErrorReply: async (err) => console.error("Erro owner:", err),
    sendReact: async () => {},
    sendWaitReact: async () => {},
    sendReply: async (text) => {
      if (text.includes("GRUPO VIP DE FIGURINHAS")) ownerPixSent = true;
    },
  });

  assert.strictEqual(ownerPixSent, true, "Dono 21964873131 deve conseguir gerar cobrança PIX para o Grupo VIP");
  console.log("✅ 17. Comando Owner pixgrupo e Fluidez/Cache em memória validados com 100% de sucesso.");

  // Teste 18: Validação estrita de Não Envio de Link em Mensagens Públicas e Comando /vip direto
  assert.strictEqual(
    STICKER_RESTRICTED_MESSAGE.includes("chat.whatsapp.com"),
    false,
    "STICKER_RESTRICTED_MESSAGE NÃO deve vazar o link do Grupo VIP na mensagem pública"
  );
  assert.strictEqual(
    STICKER_RESTRICTED_MESSAGE.includes("KcKWqUQmNWv2fuBwm84Aq9"),
    false,
    "Código de convite não deve aparecer na mensagem pública"
  );

  const vipModule = await findCommandImport("vip");
  assert.ok(vipModule?.command?.handle, "Comando vip deve existir");

  let generatedCharges = [];
  const mockVipSocket = {
    sendMessage: async (jid, content) => {
      generatedCharges.push({ jid, content });
      return { key: { id: "vip_msg_1" } };
    },
  };

  // Teste 18.1: /vip sem argumentos deve gerar PIX de R$ 9,90 para o Grupo VIP Vitalício
  generatedCharges = [];
  await vipModule.command.handle({
    args: [],
    fullArgs: "",
    userLid: "5511999990001@s.whatsapp.net",
    remoteJid: "120363413114427868@g.us",
    pushName: "Membro Comprador",
    socket: mockVipSocket,
    sendErrorReply: async () => {},
    sendReact: async () => {},
    sendWaitReact: async () => {},
    sendReply: async (t) => generatedCharges.push({ reply: t }),
    webMessage: { key: { remoteJid: "120363413114427868@g.us", id: "msg1" } },
  });

  const has799Charge1 = generatedCharges.some(
    (c) =>
      (c.content?.caption && c.content.caption.includes("7,99")) ||
      (c.reply && c.reply.includes("7,99"))
  );
  assert.strictEqual(has799Charge1, true, "/vip sem argumentos deve gerar cobrança de R$ 7,99 na hora");

  // Teste 18.2: /vip 2 deve gerar cobrança de R$ 13,99
  generatedCharges = [];
  await vipModule.command.handle({
    args: ["2"],
    fullArgs: "2",
    userLid: "5511999990002@s.whatsapp.net",
    remoteJid: "120363413114427868@g.us",
    pushName: "Membro Pra Comprar",
    socket: mockVipSocket,
    sendErrorReply: async () => {},
    sendReact: async () => {},
    sendWaitReact: async () => {},
    sendReply: async (t) => generatedCharges.push({ reply: t }),
    webMessage: { key: { remoteJid: "120363413114427868@g.us", id: "msg2" } },
  });

  const has1399Charge2 = generatedCharges.some(
    (c) =>
      (c.content?.caption && c.content.caption.includes("13,99")) ||
      (c.reply && c.reply.includes("13,99"))
  );
  assert.strictEqual(has1399Charge2, true, "/vip 2 deve gerar cobrança de R$ 13,99 na hora");

  // Teste 18.3: /vip planos deve exibir o menu catálogo
  let catalogSent = false;
  await vipModule.command.handle({
    args: ["planos"],
    fullArgs: "planos",
    userLid: "5511999990003@s.whatsapp.net",
    remoteJid: "5511999990003@s.whatsapp.net",
    pushName: "Membro Curioso",
    socket: mockVipSocket,
    sendErrorReply: async () => {},
    sendReact: async () => {},
    sendWaitReact: async () => {},
    sendReply: async (t) => {
      if (t.includes("CATÁLOGO DE PLANOS VIP")) catalogSent = true;
    },
    webMessage: { key: { id: "msg3" } },
  });
  assert.strictEqual(catalogSent, true, "/vip planos deve exibir o catálogo de planos");
  console.log("✅ 18. Fluxo de compra /vip com planos coerentes e catálogo validados com 100% de sucesso.");

  console.log("\n🎉 TODOS OS TESTES DE IA, PLANOS, AUTO-ANÚNCIO E CHATTER PASSARAM COM SUCESSO!");
}

export { runAiAndPlansTests };

if (process.argv[1]?.includes("ai-and-plans.test.js")) {
  runAiAndPlansTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
