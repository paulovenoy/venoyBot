import { PREFIX } from "../../../config.js";

export default {
  name: "dolar",
  description: "Consulta a cotação ao vivo do Dólar, Euro, Bitcoin e moedas em tempo real.",
  commands: ["dolar", "dólar", "euro", "btc", "bitcoin", "cambio", "cotacoes"],
  usage: `${PREFIX}dolar ou ${PREFIX}cotacao`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendWarningReply, sendReact }) => {
    await sendReact("💵");

    try {
      const url = "https://economia.awesomeapi.com.br/last/USD-BRL,EUR-BRL,BTC-BRL";
      const res = await fetch(url);
      if (!res.ok) throw new Error("API de economia indisponível");
      const data = await res.json();

      const usd = data.USDBRL;
      const eur = data.EURBRL;
      const btc = data.BTCBRL;

      const formatBrl = (val) =>
        parseFloat(val).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

      const formatVar = (pct) => {
        const num = parseFloat(pct);
        const sign = num >= 0 ? "+" : "";
        const icon = num >= 0 ? "📈" : "📉";
        return `${icon} ${sign}${num.toFixed(2)}%`;
      };

      const response =
        `💰 *COTAÇÃO DAS MOEDAS AO VIVO (BRL)* 💰\n\n` +
        `💵 *DÓLAR COMERCIAL (USD):*\n` +
        `├─ 🏷️ Compra: *R$ ${formatBrl(usd.bid)}*\n` +
        `├─ 🏷️ Venda: *R$ ${formatBrl(usd.ask)}*\n` +
        `├─ 📊 Máx/Mín: R$ ${formatBrl(usd.high)} / R$ ${formatBrl(usd.low)}\n` +
        `╰─ 🔄 Variação Hoje: *${formatVar(usd.pctChange)}*\n\n` +
        `💶 *EURO (EUR):*\n` +
        `├─ 🏷️ Compra: *R$ ${formatBrl(eur.bid)}*\n` +
        `├─ 🏷️ Venda: *R$ ${formatBrl(eur.ask)}*\n` +
        `├─ 📊 Máx/Mín: R$ ${formatBrl(eur.high)} / R$ ${formatBrl(eur.low)}\n` +
        `╰─ 🔄 Variação Hoje: *${formatVar(eur.pctChange)}*\n\n` +
        `🪙 *BITCOIN (BTC):*\n` +
        `├─ 🏷️ Compra: *R$ ${formatBrl(btc.bid)}*\n` +
        `├─ 📊 Máx/Mín: R$ ${formatBrl(btc.high)} / R$ ${formatBrl(btc.low)}\n` +
        `╰─ 🔄 Variação Hoje: *${formatVar(btc.pctChange)}*\n\n` +
        `⏰ _Atualizado em tempo real via AwesomeAPI_`;

      await sendReply(response);
    } catch (err) {
      await sendWarningReply(`Erro ao consultar cotações das moedas: ${err.message}`);
    }
  },
};
