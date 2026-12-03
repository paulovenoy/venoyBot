import { PREFIX } from "../../config.js";

export default {
  name: "codigo",
  description: "Enviar um snippet de código formatado (inspirado no alya-baileys).",
  commands: ["codigo", "code", "snippet"],
  usage: `${PREFIX}codigo <linguagem> | <código>`,
  handle: async ({ fullArgs, sendReply, sendSuccessReact }) => {
    try { if (typeof sendSuccessReact === "function") await sendSuccessReact(); } catch {}
    const raw = (fullArgs || "").trim();
    if (!raw) {
      await sendReply(`Uso: ${PREFIX}codigo <linguagem> | <código>\nEx: ${PREFIX}codigo js | console.log("oi")`);
      return;
    }
    const [lang, ...rest] = raw.split("|");
    const language = (lang || "text").trim();
    const code = rest.join("|").trim() || raw;
    await sendReply(`💻 *Snippet (${language})*\n\`\`\`${language}\n${code}\n\`\`\``);
  },
};