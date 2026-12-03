/**
 * Testes do Sistema de Transmissão (Broadcast) e Avisos Oficiais.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import assert from "node:assert";
import {
  cancelBroadcast,
  getDefaultAnnouncementMessage,
  getKnownChats,
  isBroadcasting,
  runBroadcast,
  trackKnownChat,
} from "../services/broadcast.js";
import { findCommandImport } from "../utils/index.js";

async function runBroadcastTests() {
  console.log("🧪 Testando Sistema de Transmissão e Avisos (Broadcast)...");

  // 1. Mensagem oficial padrão
  const msg = getDefaultAnnouncementMessage();
  assert.ok(msg.includes("limitar a sobrecarga dos servidores"), "Deve explicar limite de servidores");
  assert.ok(msg.includes("valor simbólico"), "Deve mencionar valor simbólico");
  assert.ok(msg.includes("R$ 7,99") && msg.includes("R$ 17,99"), "Deve listar os valores dos planos");
  assert.ok(msg.includes("até 20 amigos"), "Deve conter a campanha de indicação de 20 amigos");
  assert.ok(msg.includes("vitalício de graça"), "Deve mencionar plano vitalício gratuito");
  assert.ok(msg.includes("chat.whatsapp.com/L9dzJSUeNW51DaNGFoFC5I"), "Deve conter o link do grupo oficial");
  console.log("✅ 1. Mensagem padrão do comunicado validada com todos os requisitos.");

  // 2. Registro do comando owner 'aviso'
  const avisoCmd = await findCommandImport("aviso");
  assert.ok(avisoCmd && avisoCmd.command, "Comando aviso deve existir");
  assert.strictEqual(avisoCmd.type, "owner", "Comando aviso deve pertencer à categoria owner");
  assert.ok(avisoCmd.command.commands.includes("broadcast"), "Deve conter alias broadcast");
  assert.ok(avisoCmd.command.commands.includes("transmissao"), "Deve conter alias transmissao");
  console.log("✅ 2. Registro e tipo do comando aviso validados.");

  // 3. Obtenção de chats conhecidos
  const chats = getKnownChats();
  assert.ok(Array.isArray(chats.groups), "Grupos deve ser um array");
  assert.ok(Array.isArray(chats.users), "Usuários deve ser um array");
  console.log(`✅ 3. Chats identificados: ${chats.groups.length} grupos e ${chats.users.length} usuários.`);

  // 4. Teste de transmissão simulada com Mock Socket
  const sentMessages = [];
  const mockSocket = {
    sendPresenceUpdate: async (presence, jid) => {},
    sendMessage: async (jid, content) => {
      sentMessages.push({ jid, text: content.text });
      return { key: { id: "mock-id" } };
    },
    groupFetchAllParticipating: async () => {
      return {
        "120363000000000001@g.us": {},
        "120363000000000002@g.us": {},
      };
    },
  };

  // Testa simulação com targetType "grupos"
  const result = await runBroadcast({
    socket: mockSocket,
    targetType: "grupos",
    customText: "Teste unitário de comunicado",
    minDelayMs: 2,
    maxDelayMs: 5,
    composingDelayMs: 2,
    cooldownPauseMs: 5,
  });

  assert.strictEqual(result.success, result.total);
  assert.strictEqual(result.failed, 0);
  assert.ok(sentMessages.length >= 2, "Mensagens devem ter sido enviadas aos grupos");
  console.log(`✅ 4. Simulação de transmissão concluída: ${result.total} mensagens entregues com sucesso.`);

  console.log("\n🎉 TESTES DE TRANSMISSÃO CONCLUÍDOS COM SUCESSO!");
}

export { runBroadcastTests };

if (process.argv[1]?.includes("broadcast.test.js")) {
  runBroadcastTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Falha nos testes de transmissão:", err);
      process.exit(1);
    });
}
