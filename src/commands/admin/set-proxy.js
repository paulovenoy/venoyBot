import { PREFIX } from "../../config.js";

export default {
  name: "set-proxy",
  description: "Comando indisponível (Spider X/API paga removida).",
  commands: ["set-proxy"],
  usage: `${PREFIX}set-proxy`,
  handle: async ({ sendErrorReply }) => {
    await sendErrorReply(
      "Comando desativado: integração Spider X/API paga foi removida. Projeto em modo gratuito/local."
    );
  },
};
