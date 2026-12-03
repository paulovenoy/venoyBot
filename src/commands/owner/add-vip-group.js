import { PREFIX } from "../../config.js";
import { WarningError, InvalidParameterError } from "../../errors/index.js";
import {
  addVipGroup,
  removeVipGroup,
  getVipGroups,
  normalizePlanName,
  resolveAndRegisterGroupInvite,
} from "../../services/access-control.js";
import { getSafeGroupMetadata } from "../../services/group-cache.js";

export default {
  name: "add-vip-group",
  description:
    "Adiciona, remove ou lista grupos VIPs por plano (Executive ou Venoy Supremo) via link, JID ou dentro do grupo.",
  commands: [
    "add-vip-group",
    "addvipgroup",
    "del-vip-group",
    "delvipgroup",
    "list-vip-groups",
    "gruposvip",
    "vipgrupos",
  ],
  usage: `${PREFIX}add-vip-group [link do grupo ou JID] [plano: executive ou supremo]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    commandName,
    args,
    remoteJid,
    sendSuccessReply,
    sendReply,
    sendWarningReply,
    isGroup,
    socket,
  }) => {
    // 1. Listagem de Grupos VIPs cadastrados
    if (
      commandName === "list-vip-groups" ||
      commandName === "gruposvip" ||
      commandName === "vipgrupos"
    ) {
      const groups = getVipGroups();
      if (!groups.length) {
        await sendReply("ℹ️ Nenhum grupo VIP cadastrado no momento.");
        return;
      }

      let responseText = `🏰 *GRUPOS VIP CADASTRADOS (${groups.length})*\n\n`;
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        if (typeof g === "object") {
          responseText += `${i + 1}. *${g.name || "Grupo VIP"}*\n` +
            `   ├─ 🆔 JID: \`${g.groupId}\`\n` +
            `   ╰─ 💎 Plano: \`${g.tier || "VIP Executive"}\`\n\n`;
        } else {
          // Registro legado em string
          responseText += `${i + 1}. *Grupo VIP*\n` +
            `   ├─ 🆔 JID: \`${g}\`\n` +
            `   ╰─ 💎 Plano: \`VIP Executive\`\n\n`;
        }
      }

      responseText += `💡 *Para adicionar:* \`${PREFIX}add-vip-group <link_ou_jid> <executive|supremo>\`\n` +
        `💡 *Para remover:* \`${PREFIX}del-vip-group <jid>\``;

      await sendReply(responseText);
      return;
    }

    // 2. Remoção de Grupo VIP
    if (commandName.startsWith("del")) {
      const targetGroupId = args[0] || (isGroup ? remoteJid : null);
      if (!targetGroupId || !targetGroupId.endsWith("@g.us")) {
        throw new InvalidParameterError(
          `Informe o JID do grupo a ser removido!\nExemplo: *${PREFIX}del-vip-group 120363...@g.us*`
        );
      }

      const removed = removeVipGroup(targetGroupId);
      if (removed) {
        await sendSuccessReply(`✅ Grupo \`${targetGroupId}\` removido com sucesso da lista VIP!`);
      } else {
        await sendReply(`⚠️ O grupo \`${targetGroupId}\` não estava na lista VIP.`);
      }
      return;
    }

    // 3. Adição de Grupo VIP (via Link de convite, via JID ou dentro do grupo)
    let targetGroupId = null;
    let targetGroupName = "Grupo VIP";
    let chosenTier = "executive";

    // Verifica se foi passado um link de convite do WhatsApp
    const rawFirstArg = args[0] || "";
    const inviteMatch = rawFirstArg.match(
      /(?:chat\.whatsapp\.com\/|https:\/\/chat\.whatsapp\.com\/)([0-9A-Za-z_-]{20,26})/i
    );

    if (inviteMatch) {
      const inviteCode = inviteMatch[1];
      if (args[1]) {
        chosenTier = args[1];
      }

      await sendReply("🏰 Validando link de convite do grupo no WhatsApp...");

      const joinResult = await resolveAndRegisterGroupInvite({
        socket,
        inviteCode,
      });

      if (!joinResult.success) {
        throw new WarningError(`Não foi possível validar o link do grupo: ${joinResult.error}`);
      }

      targetGroupId = joinResult.groupId;
      targetGroupName = joinResult.subject || "Grupo VIP";
    } else if (rawFirstArg.endsWith("@g.us")) {
      targetGroupId = rawFirstArg;
      if (args[1]) {
        chosenTier = args[1];
      }
    } else if (isGroup) {
      targetGroupId = remoteJid;
      if (args[0]) {
        chosenTier = args[0];
      }
    }

    if (!targetGroupId) {
      throw new InvalidParameterError(
        `Para adicionar um grupo VIP, use uma das opções abaixo:\n\n` +
          `📌 *1. Dentro do próprio grupo:*\n` +
          `• *${PREFIX}add-vip-group executive* (Plano Executive R$ 14,99)\n` +
          `• *${PREFIX}add-vip-group supremo* (Plano Venoy Supremo R$ 24,99)\n\n` +
          `📌 *2. No privado com o Link do Grupo:*\n` +
          `• *${PREFIX}add-vip-group https://chat.whatsapp.com/XXXXX supremo*\n\n` +
          `📌 *3. Com o JID do Grupo:*\n` +
          `• *${PREFIX}add-vip-group 120363...@g.us executive*\n\n` +
          `📋 Ou use *${PREFIX}list-vip-groups* para listar os grupos ativos.`
      );
    }

    // Tenta obter o nome atualizado do grupo
    try {
      const meta = await getSafeGroupMetadata(socket, targetGroupId);
      if (meta?.subject) {
        targetGroupName = meta.subject;
      }
    } catch {}

    const planTitle = normalizePlanName(chosenTier);
    addVipGroup(targetGroupId, chosenTier, targetGroupName);

    await sendSuccessReply(
      `🏰 *GRUPO VIP ATIVADO COM SUCESSO!* 🏰\n\n` +
        `📌 *Nome:* ${targetGroupName}\n` +
        `🆔 *JID:* \`${targetGroupId}\`\n` +
        `💎 *Plano:* \`${planTitle}\`\n` +
        `⚡ *Acesso:* 100% Liberado sem restrições de figurinhas ou mídia para todos os membros!`
    );
  },
};
