/**
 * Comando Apostar: Jogos de azar com vCoins (Cara ou Coroa, Dado da Sorte, Roleta VIP).
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { normalizeUserKey, playBet } from "../../services/economy.js";

export default {
  name: "apostar",
  description: "Aposte suas vCoins no cassino (cara/coroa, dado ou roleta).",
  commands: ["apostar", "bet", "cassino", "roleta", "dado", "coinflip"],
  usage: `${PREFIX}apostar [cara/coroa | dado 1-6 | roleta cor] [valor]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    userLid,
    userPhone,
    userAlt,
    sendReply,
    sendSuccessReact,
    sendWarningReact,
    sendWarningReply,
  }) => {
    const cleanId = normalizeUserKey(userPhone || userAlt || userLid);

    if (!args || args.length < 2) {
      return await sendWarningReply(
        `🎰 *CASSINO VENOY — COMO APOSTAR:*\n\n` +
          `🪙 *1. Cara ou Coroa (Multiplicador 2x):*\n` +
          `\`${PREFIX}apostar cara 500\`\n` +
          `\`${PREFIX}apostar coroa 500\`\n\n` +
          `🎲 *2. Dado da Sorte (Multiplicador 5x):*\n` +
          `\`${PREFIX}apostar dado [1 a 6] 500\`\n` +
          `Ex: \`${PREFIX}apostar dado 4 200\`\n\n` +
          `🎡 *3. Roleta VIP (Vermelho/Preto 2x, Verde 14x):*\n` +
          `\`${PREFIX}apostar roleta vermelho 500\`\n` +
          `\`${PREFIX}apostar roleta verde 100\`\n\n` +
          `_Aposta mínima: 🪙 50 vCoins._`
      );
    }

    let gameType = args[0].toLowerCase();
    let choice = args[1].toLowerCase();
    let amount = 0;

    if (["dado", "dice", "roleta"].includes(gameType)) {
      choice = args[1].toLowerCase();
      amount = parseInt(args[2], 10);
    } else {
      // Cara ou Coroa
      choice = args[0].toLowerCase();
      amount = parseInt(args[1], 10);
      gameType = "moeda";
    }

    if (isNaN(amount) || amount <= 0) {
      return await sendWarningReply(
        `Informe um valor numérico válido para a aposta! Ex: \`${PREFIX}apostar cara 300\``
      );
    }

    const result = playBet(cleanId, gameType, choice, amount);
    if (!result.success) {
      return await sendWarningReply(result.error);
    }

    if (result.won) {
      await sendSuccessReact().catch(() => {});
      await sendReply(
        `🎉 *VOCÊ GANHOU NO CASSINO! 🏆*\n\n` +
          `🎰 *Jogo:* ${result.game}\n` +
          `🎯 *Sua Escolha:* ${result.userChoice}\n` +
          `🎲 *Resultado:* ${result.result}\n` +
          `⚡ *Multiplicador:* ${result.multiplier}x\n\n` +
          `💰 *Lucro da Rodada:* 🪙 +${result.profit.toLocaleString("pt-BR")} vCoins\n` +
          `💵 *Saldo Atual:* 🪙 ${result.newWallet.toLocaleString("pt-BR")} vCoins`
      );
    } else {
      await sendWarningReact().catch(() => {});
      await sendReply(
        `💔 *NÃO FOI DESSA VEZ! VOCÊ PERDEU!*\n\n` +
          `🎰 *Jogo:* ${result.game}\n` +
          `🎯 *Sua Escolha:* ${result.userChoice}\n` +
          `🎲 *Resultado:* ${result.result}\n\n` +
          `💸 *Valor Perdido:* 🪙 -${result.loss.toLocaleString("pt-BR")} vCoins\n` +
          `💵 *Saldo Restante:* 🪙 ${result.newWallet.toLocaleString("pt-BR")} vCoins\n\n` +
          `_💡 Tente a sorte novamente com uma aposta menor!_`
      );
    }
  },
};
