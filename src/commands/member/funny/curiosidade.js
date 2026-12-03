import { PREFIX } from "../../../config.js";
import { getRandomNumber } from "../../../utils/index.js";

const CURIOSIDADES = [
  "O mel nunca estraga. Arqueólogos já encontraram potes de mel comestíveis de mais de 3.000 anos em tumbas egípcias!",
  "Os polvos têm 3 corações, 9 cérebros e o sangue deles é azul por causa do cobre!",
  "A Estátua da Liberdade já foi de cor avermelhada/cobre e ficou verde com o passar dos anos por causa da oxidação natural.",
  "Se você dobrar uma folha de papel comum 42 vezes, ela alcançará a distância entre a Terra e a Lua!",
  "Os golfinhos têm nomes individuais para cada membro do grupo e se chamam por assobios específicos.",
  "Existe um tubarão da Groenlândia vivo hoje no oceano que já nadava antes de o Brasil ser descoberto (eles vivem até 500 anos)!",
  "O coração de uma baleia-azul tem o tamanho de um carro popular pequeno e suas batidas podem ser ouvidas a 3 km de distância.",
  "A primeira webcam do mundo foi inventada em Cambridge para os cientistas vigiarem uma cafeteira e não irem até lá se o café estivesse vazio.",
  "O cérebro humano consome cerca de 20% de toda a energia do corpo, mesmo representando apenas 2% da nossa massa corporal.",
  "As formigas não dormem no sentido tradicional e não têm pulmões — elas respiram através de pequenos buracos espalhados pelo corpo.",
  "Saturno é tão pouco denso que, se existisse uma banheira de água gigante o bastante, ele flutuaria!",
  "As abelhas conseguem reconhecer rostos humanos da mesma forma que nós reconhecemos uns aos outros.",
  "O primeiro videogame com som da história foi 'Gun Fight' em 1975.",
  "No planeta Vênus, um dia é mais longo que um ano inteiro (ele demora mais para girar em torno de si do que ao redor do Sol).",
  "O Monte Everest cresce cerca de 4 milímetros todo ano por causa da colisão contínua das placas tectônicas.",
  "Cães têm olfato até 100.000 vezes mais apurado que o nosso. Eles conseguem farejar uma colher de açúcar num volume equivalente a 2 piscinas olímpicas!",
  "As vacas têm melhores amigas e ficam estressadas quando são separadas delas no pasto.",
  "O som de um estalar de dedos é produzido pelo dedo médio batendo na palma da mão, e não pelo atrito entre o polegar e o dedo!",
  "A batata foi o primeiro alimento a ser cultivado com sucesso no espaço pela NASA em 1995.",
  "A língua de um tamanduá-bandeira pode chegar a 60 centímetros de comprimento!",
];

export default {
  name: "curiosidade",
  description: "Apresenta fatos e curiosidades fascinantes sobre o mundo, ciência e tecnologia.",
  commands: ["curiosidade", "fato", "curiosidades", "fatos", "vocesabia"],
  usage: `${PREFIX}curiosidade`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendReact }) => {
    await sendReact("💡");
    const idx = getRandomNumber(0, CURIOSIDADES.length - 1);
    const item = CURIOSIDADES[idx];

    const response =
      `🧠 *VOCÊ SABIA? — CURIOSIDADE DO DIA* 🧠\n\n` +
      `✨ _"${item}"_\n\n` +
      `💡 _Envie ${PREFIX}curiosidade novamente para descobrir outro fato incrível!_`;

    await sendReply(response);
  },
};
