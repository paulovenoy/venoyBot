import { PREFIX } from "../../../config.js";

const SIGNS = [
  { key: "aquario", name: "Aquário", emoji: "♒", start: [1, 20], end: [2, 18] },
  { key: "peixes", name: "Peixes", emoji: "♓", start: [2, 19], end: [3, 20] },
  { key: "aries", name: "Áries", emoji: "♈", start: [3, 21], end: [4, 19] },
  { key: "touro", name: "Touro", emoji: "♉", start: [4, 20], end: [5, 20] },
  { key: "gemeos", name: "Gêmeos", emoji: "♊", start: [5, 21], end: [6, 20] },
  { key: "cancer", name: "Câncer", emoji: "♋", start: [6, 21], end: [7, 22] },
  { key: "leao", name: "Leão", emoji: "♌", start: [7, 23], end: [8, 22] },
  { key: "virgem", name: "Virgem", emoji: "♍", start: [8, 23], end: [9, 22] },
  { key: "libra", name: "Libra", emoji: "♎", start: [9, 23], end: [10, 22] },
  { key: "escorpiao", name: "Escorpião", emoji: "♏", start: [10, 23], end: [11, 21] },
  { key: "sagitario", name: "Sagitário", emoji: "♐", start: [11, 22], end: [12, 21] },
  { key: "capricornio", name: "Capricórnio", emoji: "♑", start: [12, 22], end: [1, 19] },
];

const FRASES = [
  "O dia pede coragem para começar o que você vem adiando.",
  "Uma conversa inesperada pode abrir uma porta importante.",
  "Confie na sua intuição: ela está mais afiada que o normal.",
  "Bom momento para organizar planos e cortar excessos.",
  "Alguém próximo vai reconhecer o seu esforço hoje.",
  "Evite decisões por impulso; pense antes de responder.",
  "A sorte favorece quem age com calma e estratégia.",
  "Um pequeno gesto seu vai render muito mais do que imagina.",
  "Respire fundo: o que parecia travado começa a fluir.",
  "Foque no essencial e o resto se ajeita sozinho.",
];

const AREAS = [
  ["💼 Trabalho", "Reconhecimento à vista. Mostre suas ideias."],
  ["💰 Dinheiro", "Evite gastos por impulso; guarde uma reserva."],
  ["❤️ Amor", "Abra espaço para o diálogo sincero."],
  ["🌿 Saúde", "Hidrate-se e reserve um tempo para descansar."],
  ["🍀 Sorte", "Um número 7 pode aparecer no seu caminho."],
];

function slug(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function signFromDate(day, month) {
  for (const sign of SIGNS) {
    const [sM, sD] = sign.start;
    const [eM, eD] = sign.end;
    if (sM === eM) {
      if (month === sM && day >= sD && day <= eD) return sign;
    } else if (
      (month === sM && day >= sD) ||
      (month === eM && day <= eD) ||
      (sM < eM && month > sM && month < eM)
    ) {
      return sign;
    }
  }
  return null;
}

function seededPick(arr, seed) {
  return arr[Math.abs(seed) % arr.length];
}

export default {
  name: "horoscopo",
  description: "Mostra a previsão diária do seu signo.",
  commands: ["horoscopo", "signo", "zodiaco"],
  usage: `${PREFIX}horoscopo leão (ou ${PREFIX}horoscopo 15/08)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    const input = (fullArgs || "").trim();

    if (!input) {
      const list = SIGNS.map((s) => `${s.emoji} ${s.name}`).join(" · ");
      await sendWarningReply(
        `Informe seu signo ou data de nascimento.\n\n👉 \`${PREFIX}horoscopo leão\`\n👉 \`${PREFIX}horoscopo 15/08\`\n\n${list}`
      );
      return;
    }

    let sign = null;

    // Tenta data dd/mm ou dd/mm/aaaa
    const dateMatch = input.match(/(\d{1,2})\s*[\/.\-]\s*(\d{1,2})/);
    if (dateMatch) {
      const day = Number(dateMatch[1]);
      const month = Number(dateMatch[2]);
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
        sign = signFromDate(day, month);
      }
    }

    if (!sign) {
      const target = slug(input);
      sign = SIGNS.find((s) => slug(s.name) === target || s.key === target);
    }

    if (!sign) {
      await sendWarningReply(
        `Não reconheci "*${input}*". Use o nome do signo (ex: leão, virgem) ou a data (15/08).`
      );
      return;
    }

    await sendReact(sign.emoji);

    const today = new Date();
    const dateKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
    const seed =
      dateKey.split("").reduce((a, c) => a + c.charCodeAt(0), 0) +
      sign.key.charCodeAt(0) * 7;

    const frase = seededPick(FRASES, seed);
    const areas = AREAS.map((a, i) => `• ${a[0]}: ${seededPick([a[1]], seed + i * 3)}`).join("\n");

    const text =
      `${sign.emoji} *${sign.name.toUpperCase()}* — Previsão de Hoje\n` +
      `📅 ${today.toLocaleDateString("pt-BR")}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `✨ ${frase}\n\n` +
      `${areas}\n\n` +
      `🔮 *Energia do dia:* ${seededPick(["alta", "moderada", "em renovação"], seed)}`;

    await sendReply(text);
  },
};
