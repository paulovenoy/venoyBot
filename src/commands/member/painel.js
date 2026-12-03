/**
 * Comando Painel de Administração Remota do Grupo.
 * Permite aos administradores de grupos VIP visualizar e gerenciar seus grupos direto pelo privado.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import {
  getAdminGroupsForUser,
  getActiveTargetGroupForUser,
  setSelectedGroupForUser,
} from "../../services/group-admin-bridge.js";
import {
  getGroupBadWords,
  getGroupBranding,
  getPrefix,
  isActiveAntiLinkGroup,
  isActiveAutoStickerGroup,
  isActiveBadWordsGroup,
  isActiveWelcomeGroup,
} from "../../utils/database.js";
import { isActiveGroupChatter } from "../../services/group-chatter.js";
import { sendInteractiveCategory } from "../../utils/interactive-menu.js";

export default {
  name: "painel",
  description: "Painel de controle remoto para administradores de grupos VIP gerenciarem no PV.",
  commands: [
    "painel",
    "painel-admin",
    "meus-grupos",
    "status-grupo",
    "gerenciar-grupo",
    "paineladmin",
  ],
  usage: `${PREFIX}painel [número do grupo para selecionar]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    remoteJid,
    userLid,
    socket,
    sendReply,
    sendSuccessReact,
    sendSuccessReply,
  }) => {
    try { if (typeof sendSuccessReact === "function") await sendSuccessReact(); } catch {}
    const adminGroups = await getAdminGroupsForUser({ userLid, remoteJid, socket });

    if (!adminGroups.length) {
      await sendReply(
        `ℹ️ *PAINEL DE GRUPOS VIP*\n\n` +
          `Você não foi identificado como Administrador de nenhum grupo VIP registrado no momento.\n\n` +
          `💡 *Como ativar:* Adicione o bot no seu grupo e promova-o a administrador. Caso seu grupo seja VIP, os comandos serão liberados automaticamente aqui no seu privado!`
      );
      return;
    }

    // Se o usuário passou um número para alternar o grupo selecionado
    const choiceNum = parseInt(args[0], 10);
    if (!Number.isNaN(choiceNum) && choiceNum >= 1 && choiceNum <= adminGroups.length) {
      const selected = adminGroups[choiceNum - 1];
      const userKey = userLid || remoteJid;
      setSelectedGroupForUser(userKey, selected.groupId);

      await sendSuccessReply(
        `✅ *GRUPO ATIVO SELECIONADO:*\n\n` +
          `🏰 *Nome:* ${selected.subject}\n` +
          `🆔 *JID:* \`${selected.groupId}\`\n\n` +
          `A partir de agora, todos os comandos de administração enviados aqui no PV serão aplicados a este grupo!`
      );
      return;
    }

    const currentTarget =
      (await getActiveTargetGroupForUser({ userLid, remoteJid, socket })) ||
      adminGroups[0];
    const targetGroupId = currentTarget.groupId;

    const branding = getGroupBranding(targetGroupId);
    const packName = branding?.pack || "Padrão do Bot";
    const authorName = branding?.author || "Padrão do Bot";
    const currentPrefix = getPrefix(targetGroupId);
    const antiLink = isActiveAntiLinkGroup(targetGroupId) ? "🟢 Ativado" : "🔴 Desativado";
    const badWordsCfg = getGroupBadWords(targetGroupId);
    const badWordsStatus = isActiveBadWordsGroup(targetGroupId)
      ? `🟢 Ativado (${badWordsCfg.words.length} palavras • ${badWordsCfg.action})`
      : "🔴 Desativado";
    const autoSticker = isActiveAutoStickerGroup(targetGroupId) ? "🟢 Ativado" : "🔴 Desativado";
    const welcome = isActiveWelcomeGroup(targetGroupId) ? "🟢 Ativado" : "🔴 Desativado";
    const chatter = isActiveGroupChatter(targetGroupId) ? "🟢 Ativado" : "🔴 Desativado";

    let groupsListText = "";
    if (adminGroups.length > 1) {
      groupsListText =
        `\n\n📋 *SEUS GRUPOS GERENCIADOS (${adminGroups.length}):*\n` +
        adminGroups
          .map((g, i) => {
            const isCurrent = g.groupId === targetGroupId ? "👉 " : "   ";
            return `${isCurrent}${i + 1}. *${g.subject}* (${g.role})`;
          })
          .join("\n") +
        `\n_Digite ${PREFIX}painel <número> para trocar de grupo._\n`;
    }

    const message =
      `🏰 *PAINEL DE ADMINISTRAÇÃO REMOTA — VENOY BOT* 🏰\n\n` +
      `📌 *Grupo Ativo:* *${currentTarget.subject}*\n` +
      `🆔 *ID:* \`${targetGroupId}\`\n` +
      `👑 *Seu Cargo:* ${currentTarget.role.toUpperCase()}` +
      groupsListText +
      `\n━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `⚙️ *STATUS ATUAL DAS CONFIGURAÇÕES:*\n` +
      `├─ 📦 *Pacote de Figurinhas:* ${packName}\n` +
      `├─ 👤 *Autor das Figurinhas:* ${authorName}\n` +
      `├─ ⚡ *Prefixo do Grupo:* \`${currentPrefix}\`\n` +
      `├─ 🚫 *Anti-Link:* ${antiLink}\n` +
      `├─ 🤬 *Antipalavrão:* ${badWordsStatus}\n` +
      `├─ 🖼️ *Auto-Sticker:* ${autoSticker}\n` +
      `├─ 👋 *Boas-Vindas:* ${welcome}\n` +
      `╰─ 🤖 *IA Interação / Piadas:* ${chatter}\n` +
      `\n━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `🎮 *COMANDOS DISPONÍVEIS DIRETO AQUI NO PRIVADO:*\n\n` +
      `🔒 *Trancar/Destrancar:*\n` +
      `├─ *${PREFIX}lock* ou *${PREFIX}fechar* — Apenas admins falam no grupo\n` +
      `╰─ *${PREFIX}unlock* ou *${PREFIX}abrir* — Abre o grupo para todos\n\n` +
      `🏷️ *Marca e Figurinhas:*\n` +
      `├─ *${PREFIX}set-pack Novo Pacote / Novo Autor* — Altera a marca do grupo\n` +
      `╰─ *${PREFIX}set-pack reset* — Volta para o padrão\n\n` +
      `🛡️ *Moderação:*\n` +
      `├─ *${PREFIX}anti-link 1* ou *0* — Liga/Desliga anti-link\n` +
      `├─ *${PREFIX}antipalavrao on/off* — Liga/Desliga filtro de palavrões\n` +
      `├─ *${PREFIX}welcome 1* ou *0* — Liga/Desliga boas-vindas\n` +
      `├─ *${PREFIX}auto-sticker 1* ou *0* — Liga/Desliga figurinha automática\n` +
      `├─ *${PREFIX}interagir 1* ou *0* — Liga/Desliga piadas e conversa da IA\n` +
      `╰─ *${PREFIX}hidetag <texto>* — Envia mensagem marcando todos no grupo\n\n` +
      `💡 _Qualquer comando de admin digitado aqui no PV afeta o grupo selecionado instantaneamente!_`;

    const sentButtons = await sendInteractiveCategory(
      socket,
      remoteJid,
      currentPrefix || PREFIX,
      "🏰 Painel Administrativo VIP",
      message
    );
    if (!sentButtons) {
      await sendReply(message);
    }
  },
};
