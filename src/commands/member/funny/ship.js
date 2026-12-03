import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";

export default {
  name: "ship",
  description: "Calcula a porcentagem de ship e compatibilidade entre duas pessoas.",
  commands: ["ship", "shipar", "amor"],
  usage: `${PREFIX}ship @pessoa1 @pessoa2`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, isReply, replyLid, userLid, sendReact, sendReply }) => {
    const mentions = args.filter((a) => a.includes("@"));
    let p1 = mentions[0] || (userLid ? `@${userLid.split("@")[0]}` : "Você");
    let p2 = mentions[1] || (isReply && replyLid ? `@${replyLid.split("@")[0]}` : args.find((a) => !a.includes("@")) || "");

    if (!p2) {
      throw new InvalidParameterError(`Marque duas pessoas ou responda alguém! Ex: \`${PREFIX}ship @ana @lucas\``);
    }

    await sendReact("💘");

    const seed = `${p1.toLowerCase()}|${p2.toLowerCase()}`;
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) % 101;
    }
    const percent = Math.abs(hash);
    const filled = Math.round(percent / 10);
    const bar = "❤️".repeat(filled) + "🤍".repeat(Math.max(0, 10 - filled));

    let verdict = "😬 Só na amizade mesmo...";
    if (percent >= 85) verdict = "💍 Casamento marcado! Almas gêmeas!";
    else if (percent >= 65) verdict = "🔥 Química absurda, já pode assumir!";
    else if (percent >= 40) verdict = "😉 Tem futuro se os dois colaborarem!";

    await sendReply(
      `💘 *MEDIDOR DE SHIP — VENOY BOT*\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `💑 *Casal:* ${p1} + ${p2}\n` +
        `📊 *Compatibilidade:* *${percent}%*\n` +
        `${bar}\n\n` +
        `💬 ${verdict}`
    );
  },
};
