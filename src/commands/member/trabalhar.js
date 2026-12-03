/**
 * Comando Trabalhar: Realiza um serviço e recebe salário em vCoins e XP.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { doWork, normalizeUserKey } from "../../services/economy.js";

export default {
  name: "trabalhar",
  description: "Trabalha e ganha um salário honesto em vCoins e XP.",
  commands: ["trabalhar", "work", "trampar", "job", "servico"],
  usage: `${PREFIX}trabalhar`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ userLid, userPhone, userAlt, sendReply, sendSuccessReact, sendWarningReply }) => {
    const cleanId = normalizeUserKey(userPhone || userAlt || userLid);
    const result = doWork(cleanId);

    if (!result.success) {
      if (result.cooldown) {
        return await sendWarningReply(
          `⏱️ *VOCÊ ESTÁ CANSADO!*\n\n` +
            `Descanse um pouco antes de pegar outro turno. Volte em *${result.remainingTime}*.`
        );
      }
      return await sendWarningReply("Erro ao processar turno de trabalho.");
    }

    await sendSuccessReact().catch(() => {});

    await sendReply(
      `${result.emoji} *TURNO DE TRABALHO CONCLUÍDO!*\n\n` +
        `💼 *Profissão:* ${result.job}\n` +
        `💵 *Salário Recebido:* 🪙 +${result.salary.toLocaleString("pt-BR")} vCoins\n` +
        `✨ *Experiência:* +${result.xp} XP\n\n` +
        `👛 *Saldo na Carteira:* 🪙 ${result.newWallet.toLocaleString("pt-BR")} vCoins\n\n` +
        `_💡 Use \`${PREFIX}depositar tudo\` para guardar seu pagamento no banco e evitar roubos!_`
    );
  },
};
