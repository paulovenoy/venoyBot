import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import {
  addVipUser,
  removeVipUser,
  getVipUsers,
  normalizePlanName,
  sendVipWelcomeNotification,
  formatPhoneNumber,
} from "../../services/access-control.js";
import { onlyNumbers } from "../../utils/index.js";
import { generateVipListText } from "./list-vip.js";

const PLAN_KEYWORDS = [
  "privado",
  "vitalicio",
  "instantaneo",
  "pv",
  "premium",
  "executive",
  "executivo",
  "supremo",
  "venoy",
  "1",
  "2",
  "3",
  "4",
];

export default {
  name: "add-vip",
  description:
    "Adiciona, remove ou lista usuários VIPs por plano (Privado, Premium, Executive ou Supremo/Venoy).",
  commands: [
    "add-vip",
    "addvip",
    "del-vip",
    "delvip",
    "list-vip",
    "vips",
    "vip-list",
    "listavip",
    "listavips",
    "planos-vip",
  ],
  usage: `${PREFIX}add-vip <número ou marcar> [plano: privado, premium, executive, supremo] [nome: opcional]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    commandName,
    args,
    fullArgs,
    sendSuccessReply,
    sendReply,
    replyLid,
    remoteJid,
    webMessage,
    socket,
  }) => {
    // 1. Listagem detalhada de todos os VIPs com os planos correspondentes
    if (
      commandName === "list-vip" ||
      commandName === "vips" ||
      commandName === "vip-list" ||
      commandName === "listavip" ||
      commandName === "listavips" ||
      commandName === "planos-vip"
    ) {
      const responseText = await generateVipListText();
      await sendReply(responseText);
      return;
    }

    // 2. Extração inteligente do número, plano e nome opcional
    let targetNumber = "";
    let chosenTier = "privado";
    let userName = "";

    const quotedUser =
      webMessage?.message?.extendedTextMessage?.contextInfo?.participant ||
      webMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0] ||
      replyLid;

    if (quotedUser) {
      targetNumber = quotedUser;
      if (args[0] && PLAN_KEYWORDS.includes(args[0].toLowerCase())) {
        chosenTier = args[0].toLowerCase();
        userName = args.slice(1).join(" ").trim();
      } else if (args.length > 0) {
        userName = args.join(" ").trim();
      }
    } else {
      const tokens = (fullArgs || "").trim().split(/\s+/).filter(Boolean);
      const remainingDigits = [];
      const nameParts = [];

      for (const token of tokens) {
        const lower = token.toLowerCase();
        if (PLAN_KEYWORDS.includes(lower)) {
          chosenTier = lower;
        } else if (onlyNumbers(token).length >= 8) {
          remainingDigits.push(token);
        } else {
          nameParts.push(token);
        }
      }

      const combinedText = remainingDigits.join("");
      const digits = onlyNumbers(combinedText);

      if (digits) {
        targetNumber = digits;
      }
      userName = nameParts.join(" ").trim();
    }

    if (!targetNumber) {
      throw new InvalidParameterError(
        `Informe o número do usuário ou responda à mensagem dele!\n\n` +
          `📌 *Exemplos de Uso:*\n` +
          `• *${PREFIX}add-vip 5538988557539 privado Sophia*\n` +
          `• *${PREFIX}add-vip 67 9257-4353 privado*\n` +
          `• *${PREFIX}add-vip 5521999999999 premium*\n` +
          `• *${PREFIX}add-vip 5521999999999 executive*\n` +
          `• *${PREFIX}add-vip 5521999999999 supremo*\n\n` +
          `💡 _O bot padroniza os números automaticamente e envia uma mensagem de boas-vindas no privado da pessoa!_\n` +
          `📋 Ou use *${PREFIX}list-vip* para ver quem já é VIP.`
      );
    }

    if (commandName.startsWith("del")) {
      const removed = removeVipUser(targetNumber);
      if (removed) {
        await sendSuccessReply(
          `✅ Usuário *${formatPhoneNumber(targetNumber) || targetNumber}* removido com sucesso da lista VIP!`
        );
      } else {
        await sendReply(`⚠️ O usuário *${formatPhoneNumber(targetNumber) || targetNumber}* não estava cadastrado como VIP.`);
      }
    } else {
      const planTitle = normalizePlanName(chosenTier);

      // Cadastra o usuário com todas as variantes padronizadas no banco
      addVipUser(targetNumber, chosenTier, userName);

      // Envia a mensagem de boas-vindas no WhatsApp da pessoa automaticamente
      let notifStatusText = "";
      if (socket) {
        try {
          const notifRes = await sendVipWelcomeNotification(socket, targetNumber, {
            tier: chosenTier,
            name: userName,
          });
          if (notifRes?.success) {
            notifStatusText = `\n📩 *Notificação:* Mensagem de boas-vindas enviada no privado do usuário!`;
          } else {
            notifStatusText = `\n⚠️ *Notificação:* Não foi possível enviar no privado agora (${notifRes?.error || "socket indisponível"}).`;
          }
        } catch (err) {
          notifStatusText = `\n⚠️ *Notificação:* Erro ao enviar aviso: ${err.message}`;
        }
      }

      await sendSuccessReply(
        `👑 *USUÁRIO VIP ATIVADO COM SUCESSO!* 👑\n\n` +
          `👤 *Usuário:* ${formatPhoneNumber(targetNumber) || targetNumber}\n` +
          (userName ? `🏷️ *Nome:* ${userName}\n` : "") +
          `💎 *Plano:* \`${planTitle}\`\n` +
          `⚡ *Delay:* 0s (Instantâneo / Sem filas)\n` +
          `✅ *Status:* Acesso 100% liberado no privado e comandos especiais!${notifStatusText}`
      );
    }
  },
};
