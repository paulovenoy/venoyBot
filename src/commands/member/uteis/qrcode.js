import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";

export default {
  name: "qrcode",
  description: "Gera um QR Code a partir de qualquer texto, link ou chave Pix.",
  commands: ["qrcode", "qr", "gerarqr", "criarqr"],
  usage: `${PREFIX}qrcode <texto ou link> (Ex: ${PREFIX}qrcode https://venoystudio.online)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ fullArgs, sendReply, sendWarningReply, sendReact, socket, remoteJid, webMessage }) => {
    const text = (fullArgs || "").trim();
    if (!text) {
      throw new InvalidParameterError(
        `Informe o texto ou link para gerar o QR Code!\n\n` +
          `👉 *Exemplo:* \`${PREFIX}qrcode https://chat.whatsapp.com/seu-link\`\n` +
          `👉 *Chave Pix:* \`${PREFIX}qrcode seuemail@pix.com\``
      );
    }

    await sendReact("📸");

    const encoded = encodeURIComponent(text);
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=600x600&data=${encoded}&margin=15&format=png`;

    try {
      const response = await fetch(qrUrl);
      if (!response.ok) throw new Error("Falha ao gerar imagem do QR Code.");

      const arrayBuffer = await response.arrayBuffer();
      const imageBuffer = Buffer.from(arrayBuffer);

      const caption =
        `📱 *QR CODE GERADO COM SUCESSO!* 📱\n\n` +
        `📝 *Conteúdo:* \`${text.length > 80 ? text.slice(0, 80) + "..." : text}\`\n\n` +
        `💡 _Aponte a câmera do seu celular para escanear!_`;

      if (socket && typeof socket.sendMessage === "function") {
        await socket.sendMessage(
          remoteJid,
          {
            image: imageBuffer,
            caption,
          },
          { quoted: webMessage }
        );
      } else {
        await sendReply(caption);
      }
    } catch (err) {
      await sendWarningReply(
        `Não consegui gerar o QR Code agora: ${err.message}\n` +
          `Link direto para visualização: ${qrUrl}`
      );
    }
  },
};
