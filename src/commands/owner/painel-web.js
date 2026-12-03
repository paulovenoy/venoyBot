/**
 * Comando de Dono: Painel Web do Venoy Bot.
 * Envia o link e as informações do painel administrativo no navegador.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";

export default {
  name: "painel-web",
  description: "Exibe o link e instruções do Painel Web Administrativo do Bot.",
  commands: ["painel-web", "painelweb", "webpanel", "dashboard"],
  usage: `${PREFIX}painel-web`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendWaitReact, sendSuccessReact, sendReply }) => {
    await sendWaitReact();

    const panelUrl = "http://localhost:3000";

    await sendReply(
      `🖥️ *PAINEL DE CONTROLE WEB — VENOY BOT*\n\n` +
        `O painel administrativo completo está ativo no seu computador/servidor!\n\n` +
        `🔗 *Acesse no navegador:*\n` +
        `${panelUrl}\n\n` +
        `🛠️ *Funcionalidades disponíveis no painel:*\n` +
        `• 📊 *Dashboard em Tempo Real:* Métricas de RAM, uptime, chats e status do WhatsApp.\n` +
        `• 🏰 *Gerenciador de Grupos:* Ative/desative Welcome, Anti-Link, Auto-Sticker, IA e altere Pack/Autor em 1 clique.\n` +
        `• 👑 *Gestor de VIPs:* Adicione e remova usuários e grupos VIP com notificação direta no WhatsApp.\n` +
        `• 📢 *Transmissão (Broadcast):* Envio seguro em massa para grupos ou privados com proteção anti-ban.\n` +
        `• 💬 *Envio Direto:* Mande mensagens avulsas para qualquer contato sem salvar na agenda.\n` +
        `• 📜 *Terminal ao Vivo:* Streaming em tempo real dos logs com filtro e auto-scroll.\n` +
        `• 📚 *Catálogo de Comandos:* Todos os 167+ comandos com syntax e cópia rápida.\n` +
        `• ⚙️ *Configurações Gerais:* Prefixos, Modo Teste e QR Code ao vivo para conexão.\n\n` +
        `_💡 O painel funciona sincronizado 100% em tempo real com o bot!_`
    );

    await sendSuccessReact();
  },
};
