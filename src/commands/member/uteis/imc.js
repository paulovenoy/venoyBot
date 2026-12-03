import { PREFIX } from "../../../config.js";

function parseNumber(value) {
  return Number(String(value).replace(",", "."));
}

export default {
  name: "imc",
  description: "Calcula o IMC e a faixa de peso ideal.",
  commands: ["imc", "peso", "calculaimc"],
  usage: `${PREFIX}imc 80 1.80  (peso em kg e altura em metros)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, args, sendReply, sendWarningReply, sendReact }) => {
    const raw = (fullArgs || "").trim();
    const parts = raw.split(/\s+/).filter(Boolean);

    if (parts.length < 2) {
      await sendWarningReply(
        "*CALCULADORA DE IMC* ⚖️\n\n" +
          `👉 \`${PREFIX}imc 80 1.80\`\n` +
          "(peso em kg e altura em metros)"
      );
      return;
    }

    const weight = parseNumber(parts[0]);
    let height = parseNumber(parts[1]);

    // Aceita altura em cm (ex: 180) e converte para metros.
    if (height > 3) height = height / 100;

    if (!weight || !height || weight <= 0 || height <= 0) {
      await sendWarningReply(
        "Valores inválidos. Envie o peso (kg) e a altura (m).\n" +
          `👉 Exemplo: \`${PREFIX}imc 80 1.80\``
      );
      return;
    }

    await sendReact("⚖️");

    const imc = weight / (height * height);
    const imcFixed = imc.toFixed(1);

    let faixa;
    let emoji;
    if (imc < 18.5) {
      faixa = "Abaixo do peso";
      emoji = "🔵";
    } else if (imc < 25) {
      faixa = "Peso normal / saudável";
      emoji = "🟢";
    } else if (imc < 30) {
      faixa = "Sobrepeso";
      emoji = "🟡";
    } else if (imc < 35) {
      faixa = "Obesidade grau I";
      emoji = "🟠";
    } else if (imc < 40) {
      faixa = "Obesidade grau II";
      emoji = "🔴";
    } else {
      faixa = "Obesidade grau III";
      emoji = "🟣";
    }

    const idealMin = (18.5 * height * height).toFixed(1);
    const idealMax = (24.9 * height * height).toFixed(1);

    const barFilled = Math.min(10, Math.max(1, Math.round(imc / 5)));
    const bar = "▰".repeat(barFilled) + "▱".repeat(10 - barFilled);

    const text =
      `⚖️ *CALCULADORA DE IMC*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `📏 Peso: *${weight} kg* · Altura: *${height.toFixed(2)} m*\n\n` +
      `📊 *Seu IMC:* *${imcFixed}* ${emoji}\n` +
      `\`${bar}\`\n` +
      `🏷️ Classificação: *${faixa}*\n\n` +
      `🎯 *Faixa de peso ideal:* ${idealMin} kg a ${idealMax} kg`;

    await sendReply(text);
  },
};
