/**
 * Comando VenoyStore - Loja oficial Venoy.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { sendInteractiveVenoyStore } from "../../utils/interactive-menu.js";

export default {
  name: "venoystore",
  description: "Mostra a loja oficial VenoyStore com serviços, assinaturas e streaming.",
  commands: ["venoystore", "venoy-store", "loja-venoy", "store"],
  usage: `${PREFIX}venoystore`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ socket, remoteJid, sendReply }) => {
    const storeUrl = "https://venoystore.sharpify.online/";

    const text =
      `🛒 *VENOYSTORE — LOJA DIGITAL OFICIAL*\n\n` +
      `Assinaturas e serviços digitais com *entrega automática imediata*:\n\n` +
      `• *Streaming & Apps:* Netflix, Spotify, YouTube Premium, Disney+, Canva Pro e CapCut Pro\n` +
      `• *Recargas & Serviços:* entrega rápida com suporte direto no WhatsApp\n` +
      `• ⭐ *+1000 clientes satisfeitos*\n\n` +
      `Toque no botão abaixo para abrir a loja agora:`;

    const sent = await sendInteractiveVenoyStore(socket, remoteJid, {
      text,
      storeUrl,
      prefix: PREFIX,
    });
    if (sent) return;

    await sendReply(`${text}\n\n🔗 ${storeUrl}`);
  },
};
