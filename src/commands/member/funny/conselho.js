import { PREFIX } from "../../../config.js";
import { getRandomNumber } from "../../../utils/index.js";

const CONSELHOS = [
  "Não gaste energia discutindo com quem já decidiu ter razão. O silêncio economiza neurônios.",
  "Antes de mandar mensagem para o(a) ex, beba um copo d'água, tome um banho e coloque o celular para carregar longe.",
  "Se custa a sua paz de espírito, é caro demais. Não compre.",
  "Nunca tome decisões permanentes baseado em emoções temporárias.",
  "Faça backup das suas coisas hoje. Quem não faz backup, chora amanhã.",
  "Dormir 8 horas por dia resolve 70% dos problemas que você achava que tinha às 2h da madrugada.",
  "Não conte seus planos para todo mundo antes de darem certo. A inveja tem sono leve.",
  "Aprenda a dizer 'não' sem dar desculpas compridas. 'Não posso' é uma frase completa.",
  "Não compare o seu capítulo 1 com o capítulo 20 de outra pessoa no Instagram.",
  "Se você está cansado, aprenda a descansar, não a desistir.",
  "Dinheiro não compra felicidade, mas compra pizza e sorvete, o que é praticamente a mesma coisa.",
  "Trate todo mundo bem, mas não confie a sua chave de casa a qualquer um.",
  "Se um problema tem solução, não precisa se preocupar. Se não tem solução, se preocupar não vai adiantar.",
  "Coma fruta, beba água e não responda grosseria com grosseria — o desprezo é muito mais elegante.",
  "O segredo para um bom dia é não criar expectativas sobre a maturidade dos outros.",
];

export default {
  name: "conselho",
  description: "Entrega um conselho sábio, afiado ou bem-humorado para iluminar seu dia.",
  commands: ["conselho", "sabedoria", "dica", "conselhos"],
  usage: `${PREFIX}conselho`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendReact, pushName }) => {
    await sendReact("📜");
    const idx = getRandomNumber(0, CONSELHOS.length - 1);
    const item = CONSELHOS[idx];

    const response =
      `🔮 *CONSELHO DO VENOY BOT* 🔮\n\n` +
      `Olá, *${pushName || "amigo(a)"}*! Aqui está a reflexão para você hoje:\n\n` +
      `💬 _"${item}"_\n\n` +
      `✨ _Siga com sabedoria e tenha um dia incrível!_`;

    await sendReply(response);
  },
};
