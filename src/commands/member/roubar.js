/**
 * Comando Roubar: Assalto PvP entre membros com risco de flagrante.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { normalizeUserKey, robUser } from "../../services/economy.js";
import { onlyNumbers } from "../../utils/index.js";

export default {
  name: "roubar",
  description: "Tenta assaltar a carteira de outro membro respondendo a mensagem dele ou marcando.",
  commands: ["roubar", "assaltar", "steal", "rob"],
  usage: `${PREFIX}roubar [@usuario ou respondendo]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    userLid,
    userPhone,
    userAlt,
    replyLid,
    pushName,
    webMessage,
    sendReply,
    sendSuccessReact,
    sendWarningReply,
  }) => {
    const robberId = normalizeUserKey(userPhone || userAlt || userLid);

    // Identifica o alvo
    let targetId = replyLid;
    const mentionedJid =
      webMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

    if (mentionedJid) {
      targetId = mentionedJid;
    } else if (replyLid) {
      targetId = replyLid;
    } else if (args && args[0] && onlyNumbers(args[0]).length >= 8) {
      targetId = onlyNumbers(args[0]);
    }

    if (!targetId) {
      return await sendWarningReply(
        `🥷 *COMO ASSALTAR OUTRO MEMBRO:*\n\n` +
          `• *Respondendo:* Responda à mensagem da pessoa com \`${PREFIX}roubar\`\n` +
          `• *Marcando:* \`${PREFIX}roubar @usuario\`\n` +
          `• *Por número:* \`${PREFIX}roubar 5511999999999\`\n\n` +
          `⚠️ *Regras do Submundo:*\n` +
          `• Você só pode roubar vCoins da *carteira* (o cofre bancário é protegido).\n` +
          `• A vítima precisa ter pelo menos 🪙 200 vCoins na carteira.\n` +
          `• Você precisa de 🪙 100 vCoins para arcar com o risco caso seja pego em flagrante!\n` +
          `• Cooldown de 40 minutos entre tentativas.`
      );
    }

    const victimId = normalizeUserKey(targetId);
    const result = robUser(robberId, victimId, pushName || "", "");

    if (!result.success) {
      if (result.cooldown) {
        return await sendWarningReply(
          `⏳ *RADAR POLICIAL EM ALERTA!*\n\nA polícia ainda está patrulhando o local da sua última tentativa. Aguarde *${result.remainingTime}* para planejar outro golpe.`
        );
      }
      return await sendWarningReply(`❌ ${result.error}`);
    }

    await sendSuccessReact().catch(() => {});

    if (result.outcome === "SUCCESS") {
      await sendReply(
        `🥷💰 *GOLPE PERFEITO! ASSALTO BEM-SUCEDIDO!*\n\n` +
          `👤 *Assaltante:* @${robberId} (${result.robberName})\n` +
          `🎯 *Vítima:* @${victimId} (${result.victimName})\n` +
          `💵 *Valor Levado:* 🪙 ${result.stolenAmount.toLocaleString("pt-BR")} vCoins\n` +
          `⭐ *Recompensa:* +60 XP\n\n` +
          `👛 *Sua Carteira Atual:* 🪙 ${result.newRobberWallet.toLocaleString("pt-BR")} vCoins\n\n` +
          `💡 _Dica da Vítima: Use ${PREFIX}depositar all para guardar suas moedas no banco e não ser roubado!_`
      );
    } else {
      await sendReply(
        `🚨🚔 *FLAGRANTE! O ASSALTO DEU RUIM!*\n\n` +
          `A vítima @${victimId} reagiu e a polícia te interceptou no local!\n\n` +
          `⚖️ *Prejuízo da Fiança:* -🪙 ${result.penalty.toLocaleString("pt-BR")} vCoins (pagos à vítima como indenização!)\n\n` +
          `👛 *Saldo Restante na Carteira:* 🪙 ${result.newRobberWallet.toLocaleString("pt-BR")} vCoins\n` +
          `🛡️ _A vítima @${victimId} recebeu 🪙 ${result.penalty.toLocaleString("pt-BR")} vCoins de reparação!_`
      );
    }
  },
};
