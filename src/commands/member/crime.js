/**
 * Comando Crime: Comete um crime arriscado em busca de altas quantias de vCoins.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { commitCrime, normalizeUserKey } from "../../services/economy.js";

export default {
  name: "crime",
  description: "Arrisque cometer um crime para lucrar alto ou ser multado pela polícia.",
  commands: ["crime", "roubar", "assalto", "roubo", "ladrao"],
  usage: `${PREFIX}crime`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ userLid, userPhone, userAlt, sendReply, sendSuccessReact, sendWarningReact, sendWarningReply }) => {
    const cleanId = normalizeUserKey(userPhone || userAlt || userLid);
    const result = commitCrime(cleanId);

    if (!result.success) {
      if (result.cooldown) {
        return await sendWarningReply(
          `🚨 *A POLÍCIA ESTÁ NA SUA COLA!*\n\n` +
            `Abaixe a cabeça e espere a poeira baixar! Tente novamente em *${result.remainingTime}*.`
        );
      }
      return await sendWarningReply("Erro ao processar tentativa de crime.");
    }

    if (result.outcome === "SUCCESS") {
      await sendSuccessReact().catch(() => {});
      await sendReply(
        `🎭 *CRIME PERFEITO! SUCESSO TOTAL!*\n\n` +
          `📝 *Missão:* ${result.story}\n` +
          `💰 *Lucro do Golpe:* 🪙 +${result.loot.toLocaleString("pt-BR")} vCoins\n` +
          `✨ *Experiência:* +50 XP\n\n` +
          `💵 *Saldo na Carteira:* 🪙 ${result.newWallet.toLocaleString("pt-BR")} vCoins\n\n` +
          `_Corra para o banco guardar com \`${PREFIX}depositar tudo\` antes que te peguem!_`
      );
    } else {
      await sendWarningReact().catch(() => {});
      await sendReply(
        `🚔 *DEU RUIM! A POLÍCIA TE PRENDEU!*\n\n` +
          `🚨 *Ocorrência:* ${result.story}\n` +
          `💸 *Fiança/Multa Paga:* 🪙 -${result.fine.toLocaleString("pt-BR")} vCoins da sua carteira\n\n` +
          `💵 *Saldo Restante na Carteira:* 🪙 ${result.newWallet.toLocaleString("pt-BR")} vCoins\n\n` +
          `_💡 Lembre-se: o dinheiro guardado no banco com \`${PREFIX}depositar\` NUNCA é levado pela polícia!_`
      );
    }
  },
};
