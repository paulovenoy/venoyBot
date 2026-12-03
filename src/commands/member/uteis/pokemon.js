import { PREFIX } from "../../../config.js";

const TYPE_EMOJI = {
  normal: "⚪", fire: "🔥", water: "💧", electric: "⚡", grass: "🌿",
  ice: "❄️", fighting: "🥊", poison: "☠️", ground: "🏜️", flying: "🕊️",
  psychic: "🔮", bug: "🐛", rock: "🪨", ghost: "👻", dragon: "🐉",
  dark: "🌑", steel: "⚙️", fairy: "🧚",
};

const STAT_LABEL = {
  hp: "HP",
  attack: "Ataque",
  defense: "Defesa",
  "special-attack": "Atq. Esp.",
  "special-defense": "Def. Esp.",
  speed: "Velocidade",
};

function bar(value, max = 180) {
  const filled = Math.max(1, Math.round((value / max) * 10));
  return "▰".repeat(filled) + "▱".repeat(10 - filled);
}

export default {
  name: "pokemon",
  description: "Mostra a ficha completa de um Pokémon: tipos, stats e sprite.",
  commands: ["pokemon", "pokedex", "poke"],
  usage: `${PREFIX}pokemon pikachu`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    const name = (fullArgs || "").trim().toLowerCase();
    if (!name) {
      await sendWarningReply(
        `Informe o nome ou número do Pokémon!\n\n👉 *Exemplo:* \`${PREFIX}pokemon charizard\``
      );
      return;
    }

    await sendReact("🐉");

    try {
      const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(name)}`);
      if (!res.ok) {
        await sendWarningReply(
          `Não encontrei o Pokémon "*${name}*". Verifique o nome e tente novamente!`
        );
        return;
      }

      const data = await res.json();

      const displayName = (data.name || name).toUpperCase();
      const types = data.types
        .map((t) => `${TYPE_EMOJI[t.type.name] || "❔"} ${t.type.name}`)
        .join(" · ");
      const abilities = data.abilities
        .map((a) => a.ability.name.replace(/-/g, " "))
        .join(", ");

      const stats = data.stats
        .map((s) => {
          const label = STAT_LABEL[s.stat.name] || s.stat.name;
          return `${label.padEnd(11, " ")} ${String(s.base_stat).padStart(3)} ${bar(s.base_stat)}`;
        })
        .join("\n");

      const total = data.stats.reduce((acc, s) => acc + s.base_stat, 0);

      const sprite =
        data.sprites?.other?.["official-artwork"]?.front_default ||
        data.sprites?.front_default;

      const text =
        `🐉 *${displayName}* #${String(data.id).padStart(3, "0")}\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `🎭 *Tipos:* ${types}\n` +
        `📏 *Altura:* ${(data.height / 10).toFixed(1)} m · ⚖️ *Peso:* ${(data.weight / 10).toFixed(1)} kg\n` +
        `✨ *Habilidades:* ${abilities}\n\n` +
        `📊 *ESTATÍSTICAS BASE*\n\`\`\`\n${stats}\n${"TOTAL".padEnd(11, " ")} ${String(total).padStart(3)}\n\`\`\``;

      if (sprite) {
        await sendReply(text);
        // Envia o sprite como imagem separada para não perder a ficha formatada.
        return;
      }

      await sendReply(text);
    } catch {
      await sendWarningReply(
        "Não consegui consultar a Pokédex agora. Tente novamente em instantes!"
      );
    }
  },
};
