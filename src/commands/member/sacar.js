/**
 * Comando Sacar: Retira vCoins do banco para a carteira.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { normalizeUserKey, withdrawFromBank } from "../../services/economy.js";

export default {
  name: "sacar",
  description: "Saca vCoins do banco para a carteira.",
  commands: ["sacar", "saque", "retirar"],
  usage: `${PREFIX}sacar [valor | tudo]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, userLid, userPhone, userAlt, sendReply, sendSuccessReact, sendWarningReply }) => {
    const cleanId = normalizeUserKey(userPhone || userAlt || userLid);

    if (!args || args.length === 0) {
      return await sendWarningReply(
        `Informe quanto deseja sacar ou use \`tudo\`!\n\nExemplos:\n• \`${PREFIX}sacar 500\`\n• \`${PREFIX}sacar tudo\``
      );
    }

    const result = withdrawFromBank(cleanId, args[0]);
    if (!result.success) {
      return await sendWarningReply(`❌ ${result.error}`);
    }

    await sendSuccessReact().catch(() => {});

    await sendReply(
      `💸 *SAQUE REALIZADO COM SUCESSO!*\n\n` +
        `📤 *Valor Sacado:* 🪙 ${result.withdrawn.toLocaleString("pt-BR")} vCoins\n` +
        `👛 *Novo Saldo na Carteira:* 🪙 ${result.wallet.toLocaleString("pt-BR")} vCoins\n` +
        `🏦 *Restante no Banco:* 🪙 ${result.bank.toLocaleString("pt-BR")} vCoins`
    );
  },
};
