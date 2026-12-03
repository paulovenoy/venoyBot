import { PREFIX } from "../../../config.js";

export default {
  name: "moeda",
  description: "Cotação de moedas em tempo real (Dólar, Euro, Bitcoin e conversão).",
  commands: ["moeda", "cotacao", "cambio"],
  usage: `${PREFIX}moeda ou ${PREFIX}moeda dolar 50`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, sendReply, sendReact }) => {
    await sendReact("💱");

    try {
      const res = await fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,BTC-BRL");
      if (!res.ok) throw new Error("Erro na API de moedas");
      const data = await res.json();

      const usdBid = Number(data.USDBRL?.bid || 0);
      const eurBid = Number(data.EURBRL?.bid || 0);
      const btcBid = Number(data.BTCBRL?.bid || 0);

      const target = (args[0] || "").toLowerCase().trim();
      const rawAmount = args[1] ? Number(args[1].replace(",", ".")) : 1;
      const amount = isNaN(rawAmount) || rawAmount <= 0 ? 1 : rawAmount;

      if (target === "dolar" || target === "usd" || target === "$") {
        const total = (usdBid * amount).toFixed(2).replace(".", ",");
        await sendReply(`💵 *DÓLAR COMERCIAL (USD)*\n\n• Quantia: $ ${amount}\n• Cotação: R$ ${usdBid.toFixed(2).replace(".", ",")}\n👉 *Total em Reais:* R$ ${total}`);
        return;
      }

      if (target === "euro" || target === "eur" || target === "€") {
        const total = (eurBid * amount).toFixed(2).replace(".", ",");
        await sendReply(`💶 *EURO COMERCIAL (EUR)*\n\n• Quantia: € ${amount}\n• Cotação: R$ ${eurBid.toFixed(2).replace(".", ",")}\n👉 *Total em Reais:* R$ ${total}`);
        return;
      }

      if (target === "btc" || target === "bitcoin") {
        const total = (btcBid * amount).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
        await sendReply(`🪙 *BITCOIN (BTC)*\n\n• Quantia: ${amount} BTC\n👉 *Total em Reais:* R$ ${total}`);
        return;
      }

      const msg =
        `💱 *COTAÇÃO DE MOEDAS EM TEMPO REAL*\n\n` +
        `💵 *Dólar (USD):* R$ ${usdBid.toFixed(2).replace(".", ",")}\n` +
        `💶 *Euro (EUR):* R$ ${eurBid.toFixed(2).replace(".", ",")}\n` +
        `🪙 *Bitcoin (BTC):* R$ ${btcBid.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}\n\n` +
        `💡 *Dica:* Para converter valores, envie:\n\`${PREFIX}moeda dolar 50\` ou \`${PREFIX}moeda euro 100\``;

      await sendReply(msg);
    } catch {
      await sendReply("❌ Não foi possível carregar a cotação no momento. Tente novamente em instantes.");
    }
  },
};
