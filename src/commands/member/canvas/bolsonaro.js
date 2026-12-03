import fs from "node:fs";
import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";

export default {
  name: "bolsonaro",
  description: "Comando indisponível (API paga removida).",
  commands: ["bolsonaro"],
  usage: `${PREFIX}bolsonaro (marque/responda uma imagem)`,
  handle: async ({ sendErrorReply }) => {
    await sendErrorReply(
      "Este comando foi desativado porque dependia de API paga. Use alternativas gratuitas locais."
    );
  },
};
