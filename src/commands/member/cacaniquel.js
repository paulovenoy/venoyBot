/**
 * Comando Caça-Níquel: Slot Machine clássico com carretéis visuais e multiplicadores.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { normalizeUserKey, playSlotMachine } from "../../services/economy.js";

export default {
  name: "cacaniquel",
  description: "Aposte no Caça-Níquel clássico com carretéis de frutas, diamantes e o 777 da sorte.",
  commands: ["cacaniquel", "slot", "slots", "caca", "roleta777"],
  usage: `${PREFIX}cacaniquel [quantidade de vCoins]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    userLid,
    userPhone,
    userAlt,
    pushName,
    sendReply,
    sendSuccessReact,
    sendWarningReply,
  }) => {
    const cleanId = normalizeUserKey(userPhone || userAlt || userLid);

    if (!args || !args[0] || isNaN(parseInt(args[0], 10))) {
      return await sendWarningReply(
        `🎰 *COMO JOGAR NO CAÇA-NÍQUEL:*\n\n` +
          `Use: \`${PREFIX}cacaniquel 100\` ou \`${PREFIX}slot 500\`\n\n` +
          `📜 *Tabela de Prêmios (Multiplicadores):*\n` +
          `• 7️⃣ 7️⃣ 7️⃣ ┈ JACKPOT MÁXIMO (15x)\n` +
          `• 💎 💎 💎 ┈ Trinca de Diamantes (8x)\n` +
          `• 🍇 🍇 🍇 ┈ Trinca de Uvas (5x)\n` +
          `• 🍋 🍋 🍋 ┈ Trinca de Limões (3.5x)\n` +
          `• 🍒 🍒 🍒 ┈ Trinca de Cerejas (2.5x)\n` +
          `• ✨ 2 Símbolos Iguais ┈ Par Premiado (1.5x)\n\n` +
          `_Aposta mínima: 🪙 50 vCoins._`
      );
    }

    const betAmount = parseInt(args[0], 10);
    const result = playSlotMachine(cleanId, betAmount, pushName || "");

    if (!result.success) {
      return await sendWarningReply(`❌ ${result.error}`);
    }

    await sendSuccessReact().catch(() => {});

    const [r1, r2, r3] = result.reels;
    let card =
      `🎰 *CASSINO VENOY: CAÇA-NÍQUEL* 🎰\n\n` +
      `╔━━━━━━━━━━━━━━━━━━━━━━━━╗\n` +
      `║   [ ${r1} | ${r2} | ${r3} ]   ║\n` +
      `╚━━━━━━━━━━━━━━━━━━━━━━━━╝\n\n`;

    if (result.won) {
      card +=
        `🎉 ${result.prizeName}!\n` +
        `💰 *Prêmio Faturado:* 🪙 ${result.payout.toLocaleString("pt-BR")} vCoins\n` +
        `📈 *Lucro Líquido:* +🪙 ${result.profit.toLocaleString("pt-BR")} vCoins\n` +
        `⭐ *Experiência:* +40 XP\n\n` +
        `👛 *Saldo na Carteira:* 🪙 ${result.newWallet.toLocaleString("pt-BR")} vCoins`;
    } else {
      card +=
        `💀 *NÃO FOI DESSA VEZ!*\n` +
        `Os carretéis não combinaram nenhum par ou trinca.\n` +
        `📉 *Prejuízo:* -🪙 ${result.loss.toLocaleString("pt-BR")} vCoins\n\n` +
        `👛 *Saldo Restante na Carteira:* 🪙 ${result.newWallet.toLocaleString("pt-BR")} vCoins`;
    }

    await sendReply(card);
  },
};
