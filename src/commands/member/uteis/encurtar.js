import { PREFIX } from "../../../config.js";

export default {
  name: "encurtar",
  description: "Encurtador de links e URLs via TinyURL.",
  commands: ["encurtar", "tinyurl", "shortlink"],
  usage: `${PREFIX}encurtar <link> (Ex: ${PREFIX}encurtar https://google.com)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact }) => {
    let url = (fullArgs || "").trim();
    if (!url) {
      await sendWarningReply(`Envie o link que deseja encurtar!\n\n👉 *Exemplo:* \`${PREFIX}encurtar https://github.com\``);
      return;
    }

    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      url = `https://${url}`;
    }

    await sendReact("🔗");

    try {
      const res = await fetch(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(url)}`);
      if (!res.ok) throw new Error("Falha ao encurtar");
      const shortUrl = await res.text();

      await sendReply(`🔗 *LINK ENCURTADO COM SUCESSO!*\n\n👉 *Original:* ${url}\n⚡ *Encurtado:* ${shortUrl.trim()}`);
    } catch {
      await sendReply("❌ Não foi possível encurtar o link informado. Verifique se a URL está correta.");
    }
  },
};
