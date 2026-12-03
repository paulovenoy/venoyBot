/**
 * Comando Pagar: Transfere vCoins da carteira para outro usuário.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { normalizeUserKey, transferCoins } from "../../services/economy.js";
import { onlyNumbers } from "../../utils/index.js";

export default {
  name: "pagar",
  description: "Transfere vCoins para outro membro respondendo a mensagem dele ou marcando.",
  commands: ["pagar", "transferir", "pixcoin", "doarcoins", "pay"],
  usage: `${PREFIX}pagar [@usuario ou respondendo] [valor]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    userLid,
    userPhone,
    userAlt,
    replyLid,
    webMessage,
    sendReply,
    sendSuccessReact,
    sendWarningReply,
  }) => {
    const senderId = normalizeUserKey(userPhone || userAlt || userLid);

    // Identifica destinatário
    let targetId = replyLid;
    let amount = 0;

    const mentionedJid =
      webMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

    if (mentionedJid) {
      targetId = mentionedJid;
      amount = parseInt(args[1], 10);
    } else if (replyLid) {
      targetId = replyLid;
      amount = parseInt(args[0], 10);
    } else if (args && args[0] && onlyNumbers(args[0]).length >= 8) {
      targetId = onlyNumbers(args[0]);
      amount = parseInt(args[1], 10);
    }

    if (!targetId || isNaN(amount) || amount <= 0) {
      return await sendWarningReply(
        `💳 *COMO TRANSFERIR vCoins:*\n\n` +
          `• *Respondendo:* Responda à mensagem da pessoa com: \`${PREFIX}pagar 500\`\n` +
          `• *Marcando:* \`${PREFIX}pagar @usuario 500\`\n` +
          `• *Por número:* \`${PREFIX}pagar 5511999999999 500\``
      );
    }

    const receiverId = normalizeUserKey(targetId);
    const result = transferCoins(senderId, receiverId, amount);

    if (!result.success) {
      return await sendWarningReply(`❌ ${result.error}`);
    }

    await sendSuccessReact().catch(() => {});

    await sendReply(
      `💸 *TRANSFERÊNCIA PIX-COIN REALIZADA COM SUCESSO!*\n\n` +
        `📤 *De:* @${senderId}\n` +
        `📥 *Para:* @${receiverId} (${result.receiverName})\n` +
        `💰 *Valor:* 🪙 ${result.amount.toLocaleString("pt-BR")} vCoins\n\n` +
        `👛 *Seu Novo Saldo na Carteira:* 🪙 ${result.senderWallet.toLocaleString("pt-BR")} vCoins`
    );
  },
};
