/**
 * Comando de Piadas e Frases Aleatórias.
 * Dispara uma piada ou tirada engraçada da IA [VENOY].
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../../config.js";
import { getRandomCuratedJoke } from "../../../services/group-chatter.js";

export default {
  name: "piada",
  description: "Peça uma piada ou frase aleatória para o bot!",
  commands: ["piada", "piadas", "aleatorio", "frase"],
  usage: `${PREFIX}piada`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReact, sendReply }) => {
    await sendReact("😂");
    const joke = getRandomCuratedJoke();
    await sendReply(joke);
  },
};
