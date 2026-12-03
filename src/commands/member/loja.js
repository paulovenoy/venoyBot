/**
 * Comando Loja: Catálogo de títulos, expansões de banco e itens especiais com vCoins.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { buyShopItem, normalizeUserKey, SHOP_CATALOG } from "../../services/economy.js";

export default {
  name: "loja",
  description: "Loja oficial de títulos, expansões e itens com vCoins.",
  commands: ["loja", "shop", "mercado", "compraritem", "itens"],
  usage: `${PREFIX}loja ou ${PREFIX}loja comprar [id_do_item]`,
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
    sendWarningReply,
  }) => {
    const cleanId = normalizeUserKey(userPhone || userAlt || userLid);

    // Se o usuário passou "comprar [id]"
    if (args && (args[0] === "comprar" || args[0] === "buy") && args[1]) {
      const itemId = args[1].toLowerCase().trim();
      const result = buyShopItem(cleanId, itemId);

      if (!result.success) {
        return await sendWarningReply(`❌ ${result.error}`);
      }

      await sendSuccessReact().catch(() => {});
      return await sendReply(
        `🛍️ *COMPRA REALIZADA COM SUCESSO!*\n\n` +
          `🎁 *Item Adquirido:* ${result.item.name}\n` +
          `💰 *Valor Pago:* 🪙 ${result.item.price.toLocaleString("pt-BR")} vCoins\n` +
          `👛 *Saldo Restante na Carteira:* 🪙 ${result.newWallet.toLocaleString("pt-BR")} vCoins\n\n` +
          `_💡 Veja as novidades aplicadas no seu ${PREFIX}perfil!_`
      );
    }

    // Exibe o catálogo completo
    let text =
      `╔━━━━━━━━━━━━━━━━━━━━━━━━╗\n` +
      `║       🛍️ *LOJA OFICIAL VENOY*        ║\n` +
      `╚━━━━━━━━━━━━━━━━━━━━━━━━╝\n\n` +
      `Compre títulos para seu perfil, expansões de cofre e distintivos com suas vCoins acumuladas!\n\n`;

    SHOP_CATALOG.forEach((item, index) => {
      text +=
        `*${index + 1}. ${item.name}*\n` +
        `├ 💰 *Preço:* 🪙 ${item.price.toLocaleString("pt-BR")} vCoins\n` +
        `├ 🏷️ *ID:* \`${item.id}\`\n` +
        `└ 📖 _${item.description}_\n\n`;
    });

    text +=
      `🛒 *Como comprar:*\n` +
      `Digite: \`${PREFIX}loja comprar [id_do_item]\`\n` +
      `Exemplo: \`${PREFIX}loja comprar titulo_magnata\``;

    await sendSuccessReact().catch(() => {});
    await sendReply(text);
  },
};
