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
      `🛒 *VenoyStore - Loja Oficial*\n\n` +
      `Encontre os melhores serviços digitais com rapidez e confiança:\n\n` +
      `• 📺 Assinaturas e streaming\n` +
      `• ⚡ Serviços digitais e ativações\n` +
      `• 🤖 Soluções para bots e automação\n\n` +
      `✅ *Entrega automática*\n` +
      `🌟 *+1000 usuários satisfeitos*\n\n` +
      `Acesse agora e garanta seu serviço com rapidez e segurança!`;

    const sent = await sendInteractiveVenoyStore(socket, remoteJid, {
      text,
      storeUrl,
      prefix: PREFIX,
    });
    if (sent) return;

    await sendReply(`${text}\n\n🔗 ${storeUrl}`);
  },
};
