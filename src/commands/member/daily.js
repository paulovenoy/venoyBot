/**
 * Comando Daily: Recompensa diária de vCoins com bônus de sequência.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { claimDaily, normalizeUserKey } from "../../services/economy.js";

export default {
  name: "daily",
  description: "Coleta sua recompensa diária de vCoins. Dias seguidos dão bônus!",
  commands: ["daily", "diario", "diária", "recompensa"],
  usage: `${PREFIX}daily`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ userLid, userPhone, userAlt, sendReply, sendSuccessReact, sendWarningReply }) => {
    const cleanId = normalizeUserKey(userPhone || userAlt || userLid);
    const result = claimDaily(cleanId);

    if (!result.success) {
      if (result.cooldown) {
        return await sendWarningReply(
          `⏳ *VOCÊ JÁ COLETOU HOJE!*\n\n` +
            `Aguarde mais *${result.remainingTime}* para poder coletar sua próxima recompensa diária!`
        );
      }
      return await sendWarningReply("Erro ao processar sua recompensa diária.");
    }

    await sendSuccessReact().catch(() => {});

    await sendReply(
      `🎉 *RECOMPENSA DIÁRIA COLETADA COM SUCESSO!*\n\n` +
        `💰 *Valor Base:* 🪙 ${result.baseReward.toLocaleString("pt-BR")} vCoins\n` +
        `🔥 *Bônus de Sequência (${result.streak} dia(s)):* +🪙 ${result.streakBonus.toLocaleString("pt-BR")} vCoins\n` +
        `✨ *XP Ganho:* +${result.xp} XP\n\n` +
        `🎁 *Total Recebido:* 🪙 *${result.reward.toLocaleString("pt-BR")} vCoins*\n` +
        `💵 *Novo Saldo na Carteira:* 🪙 ${result.newWallet.toLocaleString("pt-BR")} vCoins\n\n` +
        `_Volte amanhã para manter sua sequência e ganhar ainda mais vCoins!_`
    );
  },
};
