/**
 * Comando Minerar: Mineração de vCoins e cripto-ativos na blockchain da Venoy Studio.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { mineCoins, normalizeUserKey } from "../../services/economy.js";

export default {
  name: "minerar",
  description: "Minere vCoins e encontre blocos raros de criptoativos.",
  commands: ["minerar", "mine", "miner", "mineracao"],
  usage: `${PREFIX}minerar`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    userLid,
    userPhone,
    userAlt,
    pushName,
    sendReply,
    sendSuccessReact,
    sendWarningReply,
  }) => {
    const cleanId = normalizeUserKey(userPhone || userAlt || userLid);
    const result = mineCoins(cleanId, pushName || "");

    if (!result.success) {
      if (result.cooldown) {
        return await sendWarningReply(
          `⚡ *RIGS DE MINERAÇÃO EM RESFRIAMENTO!*\n\nSuas placas de vídeo da Venoy Rig precisam esfriar. Aguarde *${result.remainingTime}* para a próxima extração de blocos.`
        );
      }
      return await sendWarningReply(`❌ ${result.error}`);
    }

    await sendSuccessReact().catch(() => {});

    let message =
      `⛏️⚡ *MINERAÇÃO CRIPTO BEM-SUCEDIDA!*\n\n` +
      `╭━━━〔 🖥️ VENOY MINING RIG 〕━━━┈\n` +
      `┃ 📦 Bloco Processado: #0x${Math.floor(Math.random() * 900000 + 100000).toString(16).toUpperCase()}\n` +
      `┃ 🪙 Hashrate Rendimento: +🪙 ${result.reward.toLocaleString("pt-BR")} vCoins\n` +
      `┃ ⭐ XP Adquirido: +30 XP\n` +
      `┃ 📊 Minerações Totais: ${result.mineCount} extrações\n` +
      `╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┈\n`;

    if (result.rareFind) {
      message += `\n🌟 *DESCOBERTA RARA NO BLOCO!*\n${result.rareFind}\n`;
    }

    message += `\n👛 *Saldo Atual na Carteira:* 🪙 ${result.newWallet.toLocaleString("pt-BR")} vCoins`;

    await sendReply(message);
  },
};
