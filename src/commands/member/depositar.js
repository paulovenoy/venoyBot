/**
 * Comando Depositar: Guarda vCoins da carteira no cofre do banco para protegê-las.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { depositToBank, normalizeUserKey } from "../../services/economy.js";

export default {
  name: "depositar",
  description: "Guarda vCoins da carteira no banco para proteger contra crimes.",
  commands: ["depositar", "dep", "guardar", "banco-dep"],
  usage: `${PREFIX}depositar [valor | tudo]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, userLid, userPhone, userAlt, sendReply, sendSuccessReact, sendWarningReply }) => {
    const cleanId = normalizeUserKey(userPhone || userAlt || userLid);

    if (!args || args.length === 0) {
      return await sendWarningReply(
        `Informe quanto deseja depositar ou use \`tudo\`!\n\nExemplos:\n• \`${PREFIX}depositar 1000\`\n• \`${PREFIX}depositar tudo\``
      );
    }

    const result = depositToBank(cleanId, args[0]);
    if (!result.success) {
      return await sendWarningReply(`❌ ${result.error}`);
    }

    await sendSuccessReact().catch(() => {});

    await sendReply(
      `🏦 *DEPÓSITO REALIZADO COM SUCESSO!*\n\n` +
        `📥 *Valor Guardado:* 🪙 ${result.deposited.toLocaleString("pt-BR")} vCoins\n` +
        `🏦 *Total no Banco:* 🪙 ${result.bank.toLocaleString("pt-BR")} vCoins\n` +
        `👛 *Restante na Carteira:* 🪙 ${result.wallet.toLocaleString("pt-BR")} vCoins\n\n` +
        `_💡 O dinheiro no banco está 100% protegido contra o comando ${PREFIX}crime!_`
    );
  },
};
