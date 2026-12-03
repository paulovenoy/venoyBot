import { PREFIX } from "../../../config.js";
import { getSubBotStatus } from "../../../services/sub-bots.js";
import { onlyNumbers } from "../../../utils/index.js";
import { extractTargetPhone } from "./conectar.js";

export default {
  name: "meu-bot",
  description:
    "Verifica o status da conexão do seu sub-bot (online/offline, tempo conectado e comandos ativos).",
  commands: ["meu-bot", "status-bot", "statusbot", "meubot", "subbot-status", "bot-status"],
  usage: `${PREFIX}meu-bot [ou responda a uma mensagem com ${PREFIX}meu-bot]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    replyLid,
    userPhone,
    remoteJid,
    webMessage,
    sendReply,
    sendReact,
  }) => {
    // Identifica o número do telefone com busca inteligente (argumentos, citação ou remetente)
    let rawNumber = extractTargetPhone({
      fullArgs,
      replyLid,
      userPhone,
      remoteJid,
      webMessage,
    });

    let clean = onlyNumbers(rawNumber);
    if (clean.length === 10 || clean.length === 11) {
      clean = `55${clean}`;
    }

    if (!clean || clean.length < 12) {
      await sendReply(
        `🤖 *STATUS DO SUB-BOT*\n\n` +
          `Para consultar o status do bot no seu número:\n` +
          `👉 Envie \`${PREFIX}meu-bot\` no privado ou responda a uma mensagem sua com \`${PREFIX}meu-bot\`\n` +
          `👉 Ou digite com o número: \`${PREFIX}meu-bot 11988887777\``
      );
      return;
    }

    const status = getSubBotStatus(clean);
    sendReact("🤖").catch(() => {});

    if (status.connected) {
      const connectedDate = status.connectedAt
        ? new Date(status.connectedAt).toLocaleString("pt-BR")
        : "Recentemente";

      await sendReply(
        `🟢 *PAINEL DO SUB-BOT: ATIVO & ONLINE*\n\n` +
          `📱 *Número:* +${clean}\n` +
          `⚡ *Status:* Conectado e respondendo comandos\n` +
          `🕒 *Conectado desde:* ${connectedDate}\n` +
          `🔥 *Comandos Liberados:* Todos os 172 comandos ativos (Figurinhas, Som, Voz, IA e Utilitários)\n\n` +
          `💡 *Ações Rápidas:*\n` +
          `• Para desconectar, digite: \`${PREFIX}desconectar\`\n` +
          `• Para ver os comandos disponíveis no seu bot, digite: \`${PREFIX}menu\``
      );
    } else {
      await sendReply(
        `🔴 *PAINEL DO SUB-BOT: DESCONECTADO*\n\n` +
          `📱 *Número:* +${clean}\n` +
          `⚡ *Status:* Nenhum bot conectado neste número no momento.\n\n` +
          `🚀 *QUER ATIVAR O VENOY BOT NO SEU NÚMERO AGORA?*\n` +
          `É rápido e você conecta em 10 segundos pelo próprio WhatsApp!\n\n` +
          `👉 Envie: *\`${PREFIX}conectar ${clean}\`* para receber seu código de pareamento!`
      );
    }
  },
};
