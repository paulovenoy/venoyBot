import { PREFIX } from "../../../config.js";

export default {
  name: "roletarussa",
  description: "Jogo de sorte e adrenalina: 1 câmara carregada em 6 do revólver.",
  commands: ["roletarussa", "roleta"],
  usage: `${PREFIX}roletarussa`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ pushName, sendReply, sendReact }) => {
    await sendReact("🔫");

    const bullet = Math.floor(Math.random() * 6) + 1;
    const trigger = Math.floor(Math.random() * 6) + 1;

    if (bullet === trigger) {
      await sendReply(`🔫 *ROLETA RUSSA* 💀\n\n*GIRANDO O TAMBOR... Puxou o gatilho!*\n💥 *POW!* A arma disparou!\n💀 Adeus, *${pushName || "guerreiro(a)"}*, você não resistiu.`);
    } else {
      await sendReply(`🔫 *ROLETA RUSSA* 🍀\n\n*GIRANDO O TAMBOR... Puxou o gatilho!*\n*CLICK!* Nada aconteceu!\n😎 Ufa! *${pushName || "Membro"}*, você sobreviveu à roleta russa desta vez!`);
    }
  },
};
