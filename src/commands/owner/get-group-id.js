import { PREFIX } from "../../config.js";

export default {
  name: "get-group-id",
  description: "Retorna o ID completo do grupo ou conversa privada (JID).",
  commands: ["get-group-id", "id", "chat-id", "id-get", "id-group", "meu-id"],
  usage: `${PREFIX}id`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ remoteJid, sendSuccessReply, isGroup }) => {
    const tipo = isGroup ? "Grupo" : "Conversa Privada";
    await sendSuccessReply(
      `📌 *ID DESTE ${tipo.toUpperCase()}*\n\n` +
        `🆔 *JID:* \`${remoteJid}\`\n\n` +
        `🔒 *Para privar o bot apenas aqui (modo teste):*\n` +
        `• Use o comando: *${PREFIX}privar-aqui*\n` +
        `• Ou coloque este ID na variável *ONLY_CHAT_ID* em \`src/config.js\`!`
    );
  },
};
