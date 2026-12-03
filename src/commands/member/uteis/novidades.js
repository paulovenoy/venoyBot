import { PREFIX } from "../../../config.js";
import { newsMessage } from "../../../news.js";

export default {
  name: "novidades",
  description: "Mostra tudo que chegou de novo no bot (changelog vivo).",
  commands: ["novidades", "news", "changelog", "atualizacoes", "update"],
  usage: `${PREFIX}novidades`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendReact }) => {
    await sendReact("🆕");
    await sendReply(newsMessage(PREFIX));
  },
};
