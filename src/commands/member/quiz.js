import { PREFIX } from "../../config.js";
import { adjustUserBalance } from "../../services/economy.js";

const QUESTIONS = [
  {
    q: "Qual biblioteca Node.js é usada para conectar este bot ao WhatsApp?",
    options: ["A) Puppeteer", "B) Baileys", "C) Express", "D) Socket.IO"],
    answer: "b",
  },
  {
    q: "Qual planeta é conhecido como o Planeta Vermelho?",
    options: ["A) Vênus", "B) Júpiter", "C) Marte", "D) Saturno"],
    answer: "c",
  },
  {
    q: "Em que ano o WhatsApp foi lançado originalmente?",
    options: ["A) 2007", "B) 2009", "C) 2011", "D) 2013"],
    answer: "b",
  },
  {
    q: "Qual protocolo de internet é usado para páginas web seguras (cadeado)?",
    options: ["A) FTP", "B) HTTP", "C) HTTPS", "D) SMTP"],
    answer: "c",
  },
  {
    q: "Qual é o maior oceano da Terra?",
    options: ["A) Atlântico", "B) Índico", "C) Ártico", "D) Pacífico"],
    answer: "d",
  },
  {
    q: "Qual linguagem roda nativamente nos navegadores web?",
    options: ["A) Python", "B) JavaScript", "C) C#", "D) Ruby"],
    answer: "b",
  },
];

const activeQuizzes = new Map();

export default {
  name: "quiz",
  description: "Responda perguntas de conhecimentos gerais e ganhe vCoins!",
  commands: ["quiz", "trivia", "pergunta"],
  usage: `${PREFIX}quiz [A|B|C|D]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ args, remoteJid, userLid, pushName, sendReact, sendReply }) => {
    const guess = (args[0] || "").trim().toLowerCase();
    const current = activeQuizzes.get(remoteJid);

    if (guess && ["a", "b", "c", "d"].includes(guess)) {
      if (!current) {
        await sendReply(`Nenhum quiz ativo agora. Envie \`${PREFIX}quiz\` para começar!`);
        return;
      }
      if (guess === current.answer) {
        activeQuizzes.delete(remoteJid);
        await sendReact("🏆");
        try {
          adjustUserBalance(userLid || remoteJid, 150, "Prêmio do Quiz");
        } catch {}
        await sendReply(
          `🏆 *RESPOSTA CORRETA!*\n` +
            `Parabéns *${pushName || "Jogador"}*! Você acertou (${current.answer.toUpperCase()}) e ganhou *+150 vCoins*! 💰`
        );
      } else {
        await sendReact("❌");
        await sendReply(`❌ Resposta errada! Tente outra letra ou envie \`${PREFIX}quiz novo\`.`);
      }
      return;
    }

    const picked = QUESTIONS[Math.floor(Math.random() * QUESTIONS.length)];
    activeQuizzes.set(remoteJid, picked);
    await sendReact("🧠");

    await sendReply(
      `🧠 *QUIZ DO VENOY BOT* (+150 vCoins)\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `❓ *${picked.q}*\n\n` +
        `${picked.options.join("\n")}\n\n` +
        `👉 Responda com \`${PREFIX}quiz A\`, \`B\`, \`C\` ou \`D\``
    );
  },
};
