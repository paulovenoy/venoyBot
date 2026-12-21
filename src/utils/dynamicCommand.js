/**
 * Direcionador
 * de comandos.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { BOT_EMOJI, BOT_LID, ONLY_GROUP_ID } from "../config.js";
import {
  DangerError,
  InvalidParameterError,
  WarningError,
} from "../errors/index.js";
import {
  checkPermission,
  hasTypeAndCommand,
  isAdmin,
  isBlockedGroupLink,
  isBotOwner,
  isInviteLink,
  isSpamPromoLink,
  verifyPrefix,
} from "../middlewares/index.js";
import {
  buildHeavyCommandMessage,
  buildNightModeMessage,
  checkChatAccess,
  getEffectiveVipLevel,
  getPendingGroupSetupForUser,
  getRequiredVipLevelForCommand,
  getVipPlansCatalog,
  isFreeGroupCommand,
  isNightAllowedCommand,
  isPrivateBotChat,
  isNightRestrictionActive,
  isStickerOrMediaCommand,
  hasGroupAccess,
  isVipUser,
  resolveAndRegisterGroupInvite,
  sendPrivateVipOfferWithPix,
  shouldSendRestrictionNotice,
  shouldSendVipMessage,
  STICKER_RESTRICTED_MESSAGE,
  VIP_DONATION_MESSAGE,
} from "../services/access-control.js";
import { processAutoSticker } from "../services/sticker.js";
import { registerMediaBatch, getActiveMediaBatch } from "../services/media-batch.js";
import { recordCommandUsage } from "../services/economy.js";
import { askVenoyAI } from "../services/venoy-ai.js";
import { processGroupChatter } from "../services/group-chatter.js";
import { isHostileReply, removeModeratedMembers, trackReply } from "../services/discussions.js";
import { isSexualSticker } from "../services/sticker-moderation.js";
import { getActiveTargetGroupForUser } from "../services/group-admin-bridge.js";
import { menuMessage, quickWelcomeMenu } from "../menu.js";
import { sendInteractivePrivateOffer } from "./interactive-menu.js";
import { badMacHandler } from "./badMacHandler.js";
import {
  containsBadWordForGroup,
  getAutoResponderResponse,
  getOnlyChatId,
  getPrefix,
  isActiveAntiLinkGroup,
  isActiveAutoResponderGroup,
  isActiveAutoStickerGroup,
  isActiveGroup,
  isGroupExplicitlyDisabled,
  isActiveOnlyAdmins,
  isBlockStickersGroup,
  isBotChatActive,
  muteMember,
} from "./database.js";
import { addWarn, getWarnLimit } from "./warnSystem.js";
import { findCommandImport, formatSecondsToMinutesAndSeconds, getContent, matchesOnlyChat } from "./index.js";
import { errorLog, infoLog, successLog, warningLog } from "./logger.js";
import {
  applyHumanizedDelay,
  applyUserCooldown,
  checkUserCooldown,
  enqueueCommand,
  isTestEnvironment,
  isUserExempt,
} from "../services/command-queue.js";
import { handleGroupFundraiser, isGroupFundraiserCommand } from "../services/group-fundraiser.js";
import { getBotBootTimestamp } from "../middlewares/onMesssagesUpsert.js";

async function moderateGroupLanguage({ remoteJid, userLid, webMessage, fullMessage, socket, sendReply, isReply, replyLid, prefix }, msgTimestamp) {
  if (!fullMessage || !userLid || userLid === remoteJid || userLid === BOT_LID) return false;
  const badWordCheck = containsBadWordForGroup(remoteJid, fullMessage);
  const hostileReply = isReply && !prefix && isHostileReply(fullMessage, badWordCheck);
  const individualMatch = badWordCheck.matched && badWordCheck.config.active;
  if ((hostileReply || individualMatch) && !(await isAdmin({ remoteJid, userLid, socket }))) {
    if (hostileReply) {
      const authors = trackReply({
        group: remoteJid,
        sender: userLid,
        target: replyLid,
        timestamp: msgTimestamp > 1e11 ? msgTimestamp / 1000 : msgTimestamp,
        revision: badWordCheck.config.updatedAt,
      });
      if (authors) {
        let removed = 0;
        try {
          removed = await removeModeratedMembers(socket, remoteJid, authors, isBotOwner);
        } catch (error) {
          warningLog(`Falha ao moderar discussão: ${error.message}`);
        }
        await sendReply(removed
          ? `Discussão com ofensas recíprocas. Remoções confirmadas: ${removed}.`
          : "Discussão com ofensas recíprocas. Nenhuma remoção confirmada. Verifique as permissões do bot.");
        return true;
      }
    }
    if (individualMatch) {
      let deleteFailed = false;
      try {
        await socket.sendMessage(remoteJid, {
          delete: {
            remoteJid,
            fromMe: false,
            id: webMessage.key.id,
            participant: webMessage.key.participant,
          },
        });
      } catch (error) {
        deleteFailed = true;
        warningLog(`Falha ao apagar mensagem com palavrão: ${error.message}`);
      }

      const action = badWordCheck.config?.action || "delete";
      const customMsg = badWordCheck.config?.customMessage;

      if (action === "remove") {
        try {
          await socket.groupParticipantsUpdate(remoteJid, [userLid], "remove");
          await sendReply(customMsg || "🤬 *Palavrão proibido detectado!* O membro foi removido conforme as regras do grupo.");
        } catch {
          await sendReply(customMsg || "🤬 *Palavrão proibido detectado!* Mensagem apagada (preciso ser admin para remover).");
        }
      } else if (action === "mute") {
        try {
          muteMember(remoteJid, userLid.replace(/:[0-9][0-9]|:[0-9]/g, ""));
          await sendReply(customMsg || "🤬 *Palavrão proibido detectado!* Membro silenciado automaticamente no grupo.");
        } catch {
          await sendReply(customMsg || "🤬 *Palavrão proibido detectado!* Mensagem apagada.");
        }
      } else if (action === "warn") {
        const cleanLid = userLid.replace(/:[0-9][0-9]|:[0-9]/g, "");
        const count = addWarn(remoteJid, cleanLid, `Palavrão proibido (${badWordCheck.word})`);
        const limit = getWarnLimit(remoteJid);
        if (count >= limit) {
          try {
            await socket.groupParticipantsUpdate(remoteJid, [userLid], "remove");
            await sendReply(`🤬 *Palavrão proibido!* Advertência ${count}/${limit} — limite atingido, membro removido.`);
          } catch {
            await sendReply(`🤬 *Palavrão proibido!* Advertência ${count}/${limit} atingida (preciso ser admin para remover).`);
          }
        } else {
          await sendReply(customMsg || `🤬 *Palavrão proibido detectado!* Mensagem apagada. Advertência: *${count}/${limit}*.`);
        }
      } else {
        await sendReply(deleteFailed
          ? "🤬 *Palavrão proibido detectado!* Falha ao apagar a mensagem. Confira se o bot é administrador."
          : customMsg || "🤬 *Palavrão proibido detectado!* Sua mensagem foi removida pelas regras do grupo.");
      }

      return true;
    }
  }
  return false;
}

/**
 * @param {CommandHandleProps} paramsHandler
 * @param {number} startProcess
 */
export async function dynamicCommand(paramsHandler, startProcess) {
  let {
    commandName,
    fullMessage,
    prefix,
    remoteJid,
    sendErrorReply,
    sendReact,
    sendReply,
    sendWarningReply,
    sendSuccessReply,
    sendWaitReply,
    sendSuccessReact,
    sendWaitReact,
    sendErrorReact,
    sendWarningReact,
    socket,
    userLid,
    userAlt,
    userPhone,
    fromMe,
    webMessage,
  } = paramsHandler;

  // 🛡️ Ignora mensagens com mais de 15 minutos para impedir execução de histórico antigo offline
  const msgTimestamp = Number(
    webMessage?.messageTimestamp?.low || webMessage?.messageTimestamp || 0
  );
  if (msgTimestamp > 0 && !isTestEnvironment()) {
    let tsSec = msgTimestamp;
    if (tsSec > 1e11) tsSec = Math.floor(tsSec / 1000);
    const currentSeconds = Math.floor(Date.now() / 1000);
    const ageSeconds = currentSeconds - tsSec;
    if (ageSeconds > 900) {
      return;
    }
  }

  // 🔒 Se o modo restrito/privado (ONLY_CHAT_ID) estiver ativo, ignora qualquer outro chat
  const onlyChat = getOnlyChatId();
  if (onlyChat && !matchesOnlyChat(remoteJid, onlyChat)) {
    return;
  }

  const isGroupChat = remoteJid?.endsWith("@g.us");
  if (isGroupChat && isGroupFundraiserCommand(paramsHandler)) {
    await handleGroupFundraiser(paramsHandler);
    return;
  }
  const isOwner =
    fromMe ||
    isBotOwner({ userLid, userAlt, userPhone, fromMe }) ||
    isBotOwner({ userLid: remoteJid });

  const hasAccess = !isGroupChat || hasGroupAccess(remoteJid);
  const activeGroup = isGroupChat && isActiveGroup(remoteJid);
  if (isGroupChat && !isOwner && (!hasAccess || !activeGroup)
      && !isGroupExplicitlyDisabled(remoteJid) && await moderateGroupLanguage(paramsHandler, msgTimestamp)) return;
  if (!hasAccess) {
    if (commandName === "som" && verifyPrefix(prefix, remoteJid)) {
      await sendReply(STICKER_RESTRICTED_MESSAGE);
    }
    return;
  }
  if (!isGroupChat && !isPrivateBotChat(remoteJid)) return;

  const chatIsActive = () => isBotChatActive(remoteJid, webMessage?.key?.remoteJidAlt || userPhone);
  if (!chatIsActive()) {
    if (
      isGroupChat &&
      commandName === "on" &&
      verifyPrefix(prefix, remoteJid) &&
      isBotOwner({ userLid, userAlt, userPhone, fromMe })
    ) {
      const { command } = await findCommandImport("on");
      await command.handle(paramsHandler);
    }
    return;
  }
  // 🔒 Controle de Acesso no Privado (PV):
  // Comandos no privado exigem VIP ou acesso de dono.
  // Se quem não for VIP tentar usar um comando, demonstra a tabela de planos VIP.
  // Se for apenas conversa avulsa sem comando, não responde para manter o PV limpo e sem flood.
  if (!isGroupChat) {
    const isAllowedPrivate =
      isOwner || isVipUser(userLid, userAlt) || isVipUser(userPhone) || isVipUser(remoteJid);

    if (!isAllowedPrivate) {
      const trimmed = (fullMessage || "").trim().toLowerCase();
      const rawCmd = (commandName || "").toLowerCase();

      // Permite seguir APENAS se estiver no fluxo de compra VIP
      const isVipBuyingFlow =
        ["1", "2", "3"].includes(trimmed) ||
        /^(vip|pix|plano|planos|valores|precos|preco|tabela|comprar|quero-vip|assinar)\b/i.test(rawCmd) ||
        /^[/.!#=]*(vip|pix|plano|planos|comprar)\b/i.test(trimmed);

      if (!isVipBuyingFlow) {
        if (shouldSendVipMessage(remoteJid)) {
          await sendReply(getVipPlansCatalog(paramsHandler.pushName));
        }
        return;
      }
    }
  }

  // 📸 Detecção de comando de figurinha ou som na legenda ou resposta de mídia (ex: /s, /som ou 's', 'som')
  const isMedia = paramsHandler.isImage || paramsHandler.isVideo || paramsHandler.isSticker;
  const isMediaOrReply = isMedia || paramsHandler.isReply;
  const stickerAliases = ["s", "f", "fig", "figu", "sticker", "figurinha", "stk"];
  const somAliases = ["som", "figsom", "stickersom", "somfig", "fs", "figurasom", "fig-som"];
  const rawCaption = (fullMessage || "").trim().toLowerCase();
  const captionFirstWord = rawCaption.replace(/^[/.!#=]+/, "").split(/\s+/)[0];

  if (isMediaOrReply && stickerAliases.includes(captionFirstWord)) {
    commandName = "sticker";
    prefix = prefix || "/";
    paramsHandler.commandName = "sticker";
    paramsHandler.prefix = prefix;
    if (isMedia) {
      registerMediaBatch({
        remoteJid,
        userKey: userPhone || userLid || remoteJid,
        commandName: "sticker",
        prefix,
        args: paramsHandler.args,
        fullMessage,
      });
    }
  } else if (isMediaOrReply && somAliases.includes(captionFirstWord)) {
    commandName = "figsom";
    prefix = prefix || "/";
    paramsHandler.commandName = "figsom";
    paramsHandler.prefix = prefix;
    if (isMedia) {
      registerMediaBatch({
        remoteJid,
        userKey: userPhone || userLid || remoteJid,
        commandName: "figsom",
        prefix,
        args: paramsHandler.args,
        fullMessage,
      });
    }
  } else if ((!commandName || commandName === "") && isMedia) {
    // 📦 Pacote / Álbum de mídias: herda /som ou /s de mídia recente enviada pelo mesmo usuário neste chat
    const activeBatch = getActiveMediaBatch({
      remoteJid,
      userKey: userPhone || userLid || remoteJid,
    });
    if (activeBatch) {
      commandName = activeBatch.commandName;
      prefix = activeBatch.prefix || "/";
      paramsHandler.commandName = activeBatch.commandName;
      paramsHandler.prefix = prefix;
      if (!paramsHandler.args || paramsHandler.args.length === 0) {
        paramsHandler.args = activeBatch.args;
      }
      paramsHandler.fullMessage = activeBatch.fullMessage;
      paramsHandler.isMediaBatch = true;
    }
  }

  if (!isGroupChat && !fromMe && !prefix) {
    const media = webMessage?.message?.ephemeralMessage?.message || webMessage?.message;
    const video = getContent(webMessage, "video", { includeQuoted: false });
    const image = getContent(webMessage, "image", { includeQuoted: false });
    const viewOnce = media?.viewOnceMessage || media?.viewOnceMessageV2
      || media?.viewOnceMessageV2Extension || video?.viewOnce || image?.viewOnce;

    if (!viewOnce && (video || image)) {
      commandName = video ? "figsom" : "sticker";
      prefix = getPrefix(remoteJid);
      Object.assign(paramsHandler, {
        commandName,
        prefix,
        args: [],
        isVideo: !!video,
        isImage: !video && !!image,
        isSticker: false,
      });
    }
  }


  const sticker = getContent(webMessage, "sticker", { includeQuoted: false });
  if (sticker && isGroupChat && activeGroup && !isOwner && userLid && userLid !== BOT_LID
      && !(await isAdmin({ remoteJid, userLid, socket }))) {
    let sexual = false;
    try {
      sexual = await isSexualSticker(sticker);
    } catch (error) {
      warningLog(`Análise de figurinha indisponível: ${error.message}`);
    }
    if (sexual && chatIsActive()) {
      try {
        await socket.sendMessage(remoteJid, { delete: webMessage.key });
      } catch (error) {
        warningLog(`Falha ao apagar figurinha: ${error.message}`);
      }
      let removed = 0;
      try {
        removed = await removeModeratedMembers(socket, remoteJid, [userLid], isBotOwner);
      } catch (error) {
        warningLog(`Falha ao remover autor da figurinha: ${error.message}`);
      }
      await socket.sendMessage(remoteJid, { text: removed
        ? "Hahah, aqui não, tenta em outro grupo, palhaço <3"
        : "Figurinha sinalizada pelo filtro. A remoção do autor não foi confirmada." });
      return;
    }
  }

  // 🛡️ Anti-link e Anti-Spam/Golpes:
  // - Links de convite (grupo/canal WhatsApp, Discord, Telegram) quando anti-link está ativo
  // - Links de spam/"convide amigos"/"ganhe dinheiro falso" (ex: tiktok.com/d/..., cofrinho, tigrinho) em qualquer grupo ativo
  const matchedInvite = isActiveAntiLinkGroup(remoteJid) && isInviteLink(fullMessage);
  const matchedSpamPromo = isSpamPromoLink(fullMessage);

  if (
    isGroupChat &&
    activeGroup &&
    !fromMe &&
    !isOwner &&
    userLid &&
    userLid !== BOT_LID &&
    (matchedInvite || matchedSpamPromo)
  ) {
    if (!(await isAdmin({ remoteJid, userLid, socket }))) {
      // Apaga a mensagem primeiro (ainda dá tempo) e só então remove o membro.
      try {
        await socket.sendMessage(remoteJid, {
          delete: {
            remoteJid,
            fromMe: false,
            id: webMessage.key.id,
            participant: webMessage.key.participant,
          },
        });
      } catch (error) {
        warningLog(`Falha ao apagar mensagem bloqueada: ${error.message}`);
      }

      const reasonMsg = matchedSpamPromo
        ? "🚫 *Spam / Link promocional bloqueado!* Divulgação de links de convite, recompensas falsas ou apostas é proibida neste grupo."
        : "🚫 *Anti-link ativado!* Você foi removido por enviar um link de convite (grupo/canal/Discord).";

      try {
        await socket.groupParticipantsUpdate(remoteJid, [userLid], "remove");
        await sendReply(reasonMsg);
      } catch (error) {
        warningLog(`Falha ao remover membro por link/spam: ${error.message}`);
        await sendReply(
          matchedSpamPromo
            ? "🚫 *Spam / Link promocional apagado!* (Preciso ser administrador para remover o membro)."
            : "🚫 *Anti-link ativado!* Link de convite detectado, mas não consegui remover o membro (verifique se sou administrador)."
        );
      }

      return;
    }
  }

  if (activeGroup && !isOwner && await moderateGroupLanguage(paramsHandler, msgTimestamp)) return;

  // Verifica se o usuário possui configuração pendente de grupo VIP (Plano R$ 11,99) e enviou o link do grupo
  const pendingGroupSetup = getPendingGroupSetupForUser(userLid);
  const groupInviteMatch = (fullMessage || "").match(
    /(?:chat\.whatsapp\.com\/|https:\/\/chat\.whatsapp\.com\/)([0-9A-Za-z_-]{20,26})/i
  );

  if (pendingGroupSetup && groupInviteMatch) {
    const inviteCode = groupInviteMatch[1];
    await sendWaitReact();
    await sendReply("🏰 Identifiquei o link do seu grupo! Validando convite e registrando no sistema VIP...");

    const result = await resolveAndRegisterGroupInvite({
      socket,
      inviteCode,
      userLid,
    });

    if (result.success) {
      await sendSuccessReply(
        `GRUPO VIP CONFIGURADO COM SUCESSO! 🏰\n\n` +
          `📌 *Nome do Grupo:* ${result.subject}\n` +
          `🆔 *JID Registrado:* \`${result.groupId}\`\n\n` +
          `✅ O bot agora está 100% liberado no seu grupo! Você e todos os membros já podem usar todos os comandos sem restrição.`
      );
    } else {
      await sendErrorReply(
        `Não consegui registrar o grupo: ${result.error}\n` +
          `Certifique-se de que o link de convite é válido e envie novamente aqui no chat!`
      );
    }
    return;
  }

  const { type, command } = await findCommandImport(commandName);

  // Permite comandos de VIP/PIX ou resposta rápida "1" ou "2" mesmo para usuários não-VIP
  const isVipCommand = [
    "vip",
    "planos",
    "plano",
    "valores",
    "precos",
    "preco",
    "tabela",
    "pix",
    "pagar",
    "comprar",
    "comprar-vip",
    "comprarvip",
    "quero-vip",
    "doar",
    "adesao",
    "assinar",
  ].includes((commandName || "").toLowerCase());
  const isQuickPlanSelection =
    !remoteJid.endsWith("@g.us") &&
    ["1", "2", "3"].includes((fullMessage || "").trim());

  if (isGroupChat && isVipCommand) {
    await sendReply("Envie /vip no privado para comprar seu VIP ou /vakinha aqui para dividir o VIP do grupo.");
    return;
  }
  if (isVipCommand || isQuickPlanSelection) {
    const vipImport = await findCommandImport("vip");
    if (vipImport?.command?.handle) {
      if (isQuickPlanSelection) {
        paramsHandler.args = [(fullMessage || "").trim()];
      }
      await vipImport.command.handle(paramsHandler);
      return;
    }
  }

  // Validação de Acesso Exclusivo (Apenas Grupo Oficial ou Planos VIP)
  const access = await checkChatAccess({
    remoteJid,
    userLid,
    userAlt,
    userPhone,
    fromMe,
    socket,
  });

  // Se o acesso não estiver liberado (ex: não-VIP no PV tentando comando), exibe botão direto pro VIP 1 + planos
  if (!access.allowed) {
    if (!isGroupChat) {
      const sentOffer = await sendInteractivePrivateOffer(
        socket,
        remoteJid,
        prefix || "/",
        paramsHandler.pushName
      );
      if (!sentOffer) {
        await sendReply(getVipPlansCatalog(paramsHandler.pushName));
      }
    }
    return;
  }

  // 🌙 Modo Noturno (00:00–07:00): usuários não-VIP ficam bloqueados.
  // Libera apenas compra de VIP, menu e prefixo para não travar vendas.
  if (isNightRestrictionActive()) {
    const effectiveLevel = getEffectiveVipLevel({
      userLid,
      userAlt,
      userPhone,
      remoteJid,
    });
    const nightPrivileged =
      isOwner || access.isVip || effectiveLevel > 0 || hasGroupAccess(remoteJid);
    const nightAllowed = isNightAllowedCommand(commandName, fullMessage);

    if (!nightPrivileged && !nightAllowed) {
      if (shouldSendRestrictionNotice(`night:${remoteJid}`)) {
        await sendReply(buildNightModeMessage());
      }
      return;
    }
  }

  if (activeGroup) {
    if (
      !verifyPrefix(prefix, remoteJid) ||
      !hasTypeAndCommand({ type, command })
    ) {
      if (isActiveAutoResponderGroup(remoteJid)) {
        const response = getAutoResponderResponse(fullMessage);

        if (response) {
          await sendReply(response);
        }
      }

      if (fullMessage.toLocaleLowerCase().includes("prefixo")) {
        await sendReact(BOT_EMOJI);
        const groupPrefix = getPrefix(remoteJid);
        await sendReply(
          `O padrão é: ${groupPrefix}\nUse ${groupPrefix}menu para ver os comandos disponíveis!`
        );
      }

      if (/^(menu|comandos|ajuda|help)\b/i.test(fullMessage.trim())) {
        await sendReact(BOT_EMOJI);
        await sendReply(quickWelcomeMenu(remoteJid, paramsHandler.pushName, false));
        return;
      }

      // Resposta inteligente da IA VENOY quando citam o bot ou respondem mensagem do bot
      const botNumber = socket?.user?.id?.split(":")[0]?.split("@")[0];
      const botLid = socket?.user?.lid?.replace(/:[0-9]+@/g, "@") || BOT_LID;
      const isReplyingToBot =
        paramsHandler.isReply &&
        (paramsHandler.replyLid === botLid ||
          paramsHandler.replyLid === BOT_LID ||
          (botNumber && paramsHandler.replyLid?.includes(botNumber)));

      const isCallingVenoy =
        fullMessage.toLowerCase().startsWith("venoy") ||
        (botNumber && fullMessage.includes(`@${botNumber}`));

      if (isReplyingToBot || isCallingVenoy) {
        await sendWaitReact();
        await enqueueCommand(remoteJid, async () => {
          if (!chatIsActive()) return;
          const queryText = fullMessage
            .replace(/^venoy:?\s*/i, "")
            .replace(new RegExp(`@${botNumber}`, "g"), "")
            .trim();

          const aiResponse = await askVenoyAI(queryText || fullMessage, {
            userName: paramsHandler.pushName,
            isGroup: true,
          });

          await sendReact("🤖");
          await sendReply(aiResponse);
        });
        return;
      }

      // Interação inteligente espontânea (lê conversa, faz piadas ou comentários aleatórios)
      await processGroupChatter({
        socket,
        remoteJid,
        fullMessage,
        pushName: paramsHandler.pushName,
      });

      return;
    }

    if (!(await checkPermission({ type, ...paramsHandler }))) {
      await sendErrorReply(
        "Você não tem permissão para executar este comando!"
      );
      return;
    }

    if (
      isActiveOnlyAdmins(remoteJid) &&
      !(await isAdmin({ remoteJid, userLid, socket }))
    ) {
      await sendWarningReply(
        "Somente administradores podem executar comandos!"
      );
      return;
    }
  }

  if (!activeGroup) {
    if (type === "admin") {
      const targetGroup = await getActiveTargetGroupForUser({
        userLid,
        remoteJid,
        socket,
      });

      if (!targetGroup) {
        await sendWarningReply(
          "Comandos de administração no privado só estão disponíveis para Administradores de Grupos VIP!\n\n" +
            "Se você administra um grupo VIP, verifique se o bot foi adicionado e promovido a admin nele."
        );
        return;
      }

      // Redireciona a execução do comando administrativo para o grupo VIP selecionado
      const targetGroupId = targetGroup.groupId;
      if (!isActiveGroup(targetGroupId)) {
        await sendWarningReply("O bot está desativado no grupo selecionado.");
        return;
      }
      const targetSubject = targetGroup.subject;

      const proxyParams = {
        ...paramsHandler,
        remoteJid: targetGroupId,
        isGroup: true,
        sendReply: async (text) => sendReply(`🏰 *[${targetSubject}]*\n\n${text}`),
        sendSuccessReply: async (text) => sendSuccessReply(`🏰 *[${targetSubject}]*\n\n${text}`),
        sendWarningReply: async (text) => sendWarningReply(`🏰 *[${targetSubject}]*\n\n${text}`),
        sendErrorReply: async (text) => sendErrorReply(`🏰 *[${targetSubject}]*\n\n${text}`),
      };

      try {
        await command.handle(proxyParams);
      } catch (cmdErr) {
        if (cmdErr instanceof WarningError || cmdErr instanceof InvalidParameterError) {
          await sendWarningReply(`🏰 *[${targetSubject}]*\n\n${cmdErr.message}`);
        } else {
          await sendErrorReply(`🏰 *[${targetSubject}]*\n\n${cmdErr.message}`);
        }
      }
      return;
    }

    if (type === "owner") {
      if (
        !isBotOwner({ userLid, userAlt, userPhone, fromMe }) &&
        !isBotOwner({ userLid: remoteJid }) &&
        userLid !== OWNER_LID
      ) {
        await sendErrorReply(
          "Apenas o dono do bot tem permissão para executar este comando!"
        );
        return;
      }
    }
  }

  if (!verifyPrefix(prefix, remoteJid)) {
    // No privado, se o usuário mandar uma mensagem de texto sem prefixo
    if (
      !activeGroup &&
      fullMessage &&
      fullMessage.trim().length > 0 &&
      !paramsHandler.isImage &&
      !paramsHandler.isVideo &&
      !paramsHandler.isSticker &&
      !paramsHandler.isAudio
    ) {
      const cleanMsg = fullMessage.trim().toLowerCase();
      const isGreetingOrMenu =
        /^(menu|ajuda|help|comandos|planos|vip|pix|pagar|start|inicio|início|oi|olá|ola|bom dia|boa tarde|boa noite|bot)\b/i.test(
          cleanMsg
        ) || cleanMsg === prefix;

      if (!access.isVip && access.reason !== "owner") {
        if (
          cleanMsg.startsWith("vip") ||
          cleanMsg.startsWith("plano") ||
          cleanMsg.startsWith("pix") ||
          cleanMsg.startsWith("pagar") ||
          cleanMsg.startsWith("comprar") ||
          cleanMsg.startsWith("quero vip")
        ) {
          const vipImport = await findCommandImport("vip");
          if (vipImport?.command?.handle) {
            const words = cleanMsg.split(/\s+/).slice(1);
            if (words.length > 0) {
              paramsHandler.args = words;
            }
            await vipImport.command.handle(paramsHandler);
            return;
          }
        }

        await sendPrivateVipOfferWithPix({
          socket,
          remoteJid,
          userLid,
          pushName: paramsHandler.pushName,
          sendReply,
          sendReact,
          webMessage,
        });
        return;
      }

      if (isGreetingOrMenu) {
        await sendReact(BOT_EMOJI);
        await sendReply(quickWelcomeMenu(remoteJid, paramsHandler.pushName, true));
        return;
      }

      await sendWaitReact();
      await enqueueCommand(remoteJid, async () => {
        if (!chatIsActive()) return;
        const aiResponse = await askVenoyAI(fullMessage.trim(), {
          userName: paramsHandler.pushName,
          isGroup: false,
        });
        await sendReact("🤖");
        await sendReply(aiResponse);
      });
    }
    return;
  }

  const groupPrefix = getPrefix(remoteJid);

  if (fullMessage === groupPrefix) {
    await sendReact(BOT_EMOJI);
    await sendReply(
      `Este é meu prefixo! Use ${groupPrefix}menu para ver os comandos disponíveis!`
    );

    return;
  }

  if (!hasTypeAndCommand({ type, command })) {
    await sendWarningReply(
      `Comando não encontrado! Use ${groupPrefix}menu para ver os comandos disponíveis!`
    );

    return;
  }

  // 👑 Comandos pesados: exige o plano mínimo (voz, downloads, IA de figurinha).
  if (!isOwner) {
    const requiredLevel = Math.max(
      getRequiredVipLevelForCommand(commandName),
      getRequiredVipLevelForCommand(command?.name)
    );

    if (requiredLevel > 0) {
      const currentLevel = getEffectiveVipLevel({
        userLid,
        userAlt,
        userPhone,
        remoteJid,
      });

      if (currentLevel < requiredLevel) {
        await sendReply(
          buildHeavyCommandMessage(
            command?.name || commandName,
            requiredLevel,
            currentLevel
          )
        );
        return;
      }
    }
  }

  try {
    await enqueueCommand(remoteJid, async () => {
      if (!chatIsActive() || (isGroupChat && !hasGroupAccess(remoteJid))) return;
      if (commandName !== "som" && commandName !== "figsom") {
        infoLog(
          `[CMD] ${remoteJid?.endsWith("@g.us") ? "[GRUPO]" : "[PV]"} De: ${paramsHandler.pushName || userLid} | Comando: ${prefix}${commandName}`
        );
      }

      if (!access.isVip && !isUserExempt(userLid, userAlt) && !isTestEnvironment()) {
        await applyHumanizedDelay(socket, remoteJid);
      }

      await command.handle({
        ...paramsHandler,
        type,
        startProcess,
      });

      if (typeof paramsHandler.hasReacted === "function" && !paramsHandler.hasReacted()) {
        paramsHandler.sendSuccessReact?.().catch(() => {});
      }

      try {
        recordCommandUsage(userPhone || userAlt || userLid, paramsHandler.pushName || "");
      } catch {}
    });
  } catch (error) {
    try {
      if (badMacHandler.handleError(error, `command:${command?.name}`)) {
        await sendWarningReply(
          "Erro temporário de sincronização. Tente novamente em alguns segundos."
        ).catch(() => {});
        return;
      }

      if (badMacHandler.isSessionError(error)) {
        errorLog(
          `Erro de sessão durante execução de comando ${command?.name}: ${error.message}`
        );
        await sendWarningReply(
          "Erro de comunicação. Tente executar o comando novamente."
        ).catch(() => {});
        return;
      }

      if (error instanceof InvalidParameterError || error?.name === "InvalidParameterError") {
        await sendWarningReply(`Parâmetros inválidos! ${error.message}`).catch(() => {});
      } else if (error instanceof WarningError || error?.name === "WarningError") {
        await sendWarningReply(error.message).catch(() => {});
      } else if (error instanceof DangerError || error?.name === "DangerError") {
        await sendErrorReply(error.message).catch(() => {});
      } else if (error.isAxiosError) {
        const messageText = error.response?.data?.message || error.message;
        const url = error.config?.url || "URL não disponível";

        const isSpiderAPIError = url.includes("api.spiderx.com.br");

        await sendErrorReply(
          `Ocorreu um erro ao executar uma chamada remota para ${
            isSpiderAPIError ? "a Spider X API" : url
          } no comando ${command?.name || "solicitado"}!
        
📄 *Detalhes*: ${messageText}`
        ).catch(() => {});
      } else {
        errorLog(`Erro ao executar comando ${command?.name || ""}: ${error?.message || error}`);
        await sendErrorReply(
          `Ocorreu um erro ao executar o comando ${command?.name || ""}!
        
📄 *Detalhes*: ${error?.message || "Erro interno"}`
        ).catch(() => {});
      }
    } catch (innerErr) {
      errorLog(`Erro ao enviar mensagem de erro: ${innerErr.message}`);
    }
  }
}
