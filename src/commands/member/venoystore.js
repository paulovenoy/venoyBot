/**
 * Comando VenoyStore - Loja oficial Venoy.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";

export default {
  name: "venoystore",
  description: "Mostra a loja oficial VenoyStore e os serviços web da Venoy Studio.",
  commands: ["venoystore", "venoy-store", "loja-venoy", "store", "venoystudio"],
  usage: `${PREFIX}venoystore`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply }) => {
    const storeUrl = "https://venoystore.sharpify.online/";
    const studioUrl = "https://venoystudio.online/";

    const text =
      `🛒 *VENOYSTORE — LOJA DIGITAL AUTOMÁTICA*\n\n` +
      `Assinaturas, contas e ferramentas digitais com *entrega automática imediata* e suporte no WhatsApp:\n` +
      `• *Streaming & Música:* Netflix, Spotify, YouTube Premium e Disney+\n` +
      `• *Edição & Design:* Canva Pro, CapCut Pro e serviços digitais\n` +
      `• ⭐ *+1.000 clientes satisfeitos* · Pagamento rápido via PIX\n` +
      `🔗 *Acessar loja:* ${storeUrl}\n\n` +
      `🎨 *VENOY STUDIO — SITES, DESIGN & SERVIÇOS WEB*\n` +
      `Criação de sites profissionais, landing pages de alta conversão, design, identidade visual, sistemas web e automações sob medida:\n` +
      `🌐 *Conhecer serviços:* ${studioUrl}`;

    await sendReply(text);
  },
};
