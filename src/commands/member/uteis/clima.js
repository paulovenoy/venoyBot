import { PREFIX } from "../../../config.js";

export default {
  name: "clima",
  description: "Consulta a previsão do tempo ao vivo para qualquer cidade.",
  commands: ["clima", "tempo", "previsao"],
  usage: `${PREFIX}clima <cidade> (Ex: ${PREFIX}clima Rio de Janeiro)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    const city = (fullArgs || "").trim();
    if (!city) {
      await sendWarningReply(`Informe o nome da cidade!\n\n👉 *Uso:* \`${PREFIX}clima Rio de Janeiro\``);
      return;
    }

    await sendReact("🌤️");

    try {
      const res = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1&lang=pt`, {
        headers: { "User-Agent": "curl/7.68.0" },
      });
      if (!res.ok) throw new Error("Cidade não encontrada");
      const data = await res.json();

      const current = data.current_condition?.[0];
      const area = data.nearest_area?.[0];
      const cityName = area?.areaName?.[0]?.value || city;
      const region = area?.region?.[0]?.value || "";
      const country = area?.country?.[0]?.value || "";

      const temp = current?.temp_C || "--";
      const feelsLike = current?.FeelsLikeC || "--";
      const desc = current?.lang_pt?.[0]?.value || current?.weatherDesc?.[0]?.value || "Tempo estável";
      const humidity = current?.humidity || "--";
      const wind = current?.windspeedKmph || "--";

      const forecast = (data.weather || []).slice(1, 3);
      let forecastText = "";
      if (forecast.length > 0) {
        forecastText = "\n\n📅 *Próximos Dias:*\n" + forecast.map((f) => {
          const [y, m, d] = (f.date || "").split("-");
          const dateStr = d && m ? `${d}/${m}` : f.date;
          return `• *${dateStr}:* Mín ${f.mintempC}°C / Máx ${f.maxtempC}°C`;
        }).join("\n");
      }

      const response =
        `🌤️ *CLIMA AO VIVO — ${cityName.toUpperCase()}* ${region ? `(${region} - ${country})` : ""}\n\n` +
        `🌡️ *Temperatura:* ${temp}°C (Sensação: ${feelsLike}°C)\n` +
        `☁️ *Condição:* ${desc}\n` +
        `💧 *Umidade:* ${humidity}%\n` +
        `💨 *Vento:* ${wind} km/h` +
        forecastText;

      await sendReply(response);
    } catch {
      await sendReply(`❌ Não foi possível obter o clima para "*${city}*". Verifique o nome da cidade e tente novamente.`);
    }
  },
};
