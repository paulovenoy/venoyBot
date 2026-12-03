/**
 * Comando de Saldo / Carteira / Banco de vCoins.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { getUserEconomy, getUserRankPosition, normalizeUserKey } from "../../services/economy.js";

export default {
  name: "saldo",
  description: "Consulta o saldo de vCoins na carteira e no banco.",
  commands: ["saldo", "carteira", "banco", "vcoins", "atm", "coins", "wallet"],
  usage: `${PREFIX}saldo`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ userLid, userPhone, userAlt, pushName, sendReply, sendSuccessReact }) => {
    const cleanId = normalizeUserKey(userPhone || userAlt || userLid);
    const eco = getUserEconomy(cleanId, pushName);
    const rank = getUserRankPosition(cleanId);
    const netWorth = (eco.wallet || 0) + (eco.bank || 0);

    await sendSuccessReact().catch(() => {});

    await sendReply(
      `🏦 *BANCO CENTRAL VENOY — EXTRATO*\n\n` +
        `👤 *Titular:* ${eco.name}\n` +
        `🏆 *Ranking Global:* #${rank}\n\n` +
        `💵 *Na Carteira:* 🪙 ${(eco.wallet || 0).toLocaleString("pt-BR")} vCoins\n` +
        `🏦 *No Banco:* 🪙 ${(eco.bank || 0).toLocaleString("pt-BR")} / ${eco.bankLimit.toLocaleString("pt-BR")} vCoins\n` +
        `💎 *Patrimônio Total:* 🪙 ${netWorth.toLocaleString("pt-BR")} vCoins\n\n` +
        `💡 *Dicas Rápidas:*\n` +
        `• Guarde no banco com \`${PREFIX}depositar tudo\` para se proteger de assaltos!\n` +
        `• Colete recompensas todo dia com \`${PREFIX}daily\`\n` +
        `• Ganhe dinheiro com \`${PREFIX}trabalhar\``
    );
  },
};
