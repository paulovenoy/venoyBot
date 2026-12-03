/**
 * Comando Ranking: Exibe o Top 10 membros mais ricos em vCoins.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { getLeaderboard } from "../../services/economy.js";

export default {
  name: "rank",
  description: "Exibe o Ranking dos membros mais ricos em vCoins do bot.",
  commands: ["rank", "ranking", "topcoins", "ricos", "placar", "leaderboard"],
  usage: `${PREFIX}rank`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendSuccessReact }) => {
    const top = getLeaderboard(10);

    if (!top || top.length === 0) {
      return await sendReply("Ainda não há registros na economia do bot. Seja o primeiro a usar /daily!");
    }

    const medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"];

    let text =
      `╔━━━━━━━━━━━━━━━━━━━━━━━━╗\n` +
      `║     🏆 *TOP 10 MAIS RICOS — vCoins*    ║\n` +
      `╚━━━━━━━━━━━━━━━━━━━━━━━━╝\n\n`;

    top.forEach((user, index) => {
      const medal = medals[index] || `#${index + 1}`;
      const titleBadge = user.title && user.title !== "Iniciante" ? ` [${user.title}]` : "";
      text +=
        `${medal} *${user.name}*${titleBadge}\n` +
        `   ├ 💎 Patrimônio: 🪙 *${user.netWorth.toLocaleString("pt-BR")}* vCoins\n` +
        `   └ 🆙 Nível: ${user.level} | 💵 Carteira: ${user.wallet.toLocaleString("pt-BR")}\n\n`;
    });

    text += `_💡 Quer subir no placar? Colete o ${PREFIX}daily, jogue no ${PREFIX}cassino ou vá ${PREFIX}trabalhar!_`;

    await sendSuccessReact().catch(() => {});
    await sendReply(text);
  },
};
