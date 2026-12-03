/**
 * Comando de Dono: Privar / Modo Teste Exclusivo.
 * Restringe o bot para responder e funcionar APENAS no chat/grupo atual,
 * ignorando todos os demais.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { getOnlyChatId, setOnlyChatId } from "../../utils/database.js";

export default {
  name: "privar-chat",
  description: "Priva o bot para funcionar apenas nesta conversa ou grupo (modo teste).",
  commands: [
    "privar-chat",
    "privar",
    "privar-aqui",
    "chat-exclusivo",
    "modo-teste",
    "liberar-todos",
    "desprivar",
    "liberar-chats",
  ],
  usage: `${PREFIX}privar-aqui ou ${PREFIX}liberar-todos`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ commandName, remoteJid, sendSuccessReply, isGroup }) => {
    const isLiberar = [
      "liberar-todos",
      "desprivar",
      "liberar-chats",
      "desprivar-chat",
    ].includes((commandName || "").toLowerCase());

    if (isLiberar) {
      setOnlyChatId("");
      await sendSuccessReply(
        `🔓 *MODO EXCLUSIVO DESATIVADO!*\n\n` +
          `O bot voltou a responder normalmente em todos os grupos e conversas autorizados!`
      );
      return;
    }

    setOnlyChatId(remoteJid);
    const tipo = isGroup ? "deste grupo" : "desta conversa privada";

    await sendSuccessReply(
      `🔒 *MODO TESTE EXCLUSIVO ATIVADO!*\n\n` +
        `O bot agora responderá e funcionará *SOMENTE* dentro ${tipo}!\n\n` +
        `📌 *ID Exclusivo:* \`${remoteJid}\`\n\n` +
        `🚫 *Todos os outros grupos e conversas serão 100% ignorados.*\n` +
        `✨ Todos os comandos e figurinhas estão liberados aqui para seus testes.\n\n` +
        `💡 Para desativar e voltar a responder em tudo, envie: *${PREFIX}liberar-todos*`
    );
  },
};
