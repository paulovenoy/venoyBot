/**
 * Evento chamado quando um usuário entra ou sai de um grupo de WhatsApp.
 * Envia uma mensagem estilizada de boas-vindas com o banner do bot e guia rápido de comandos.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { ASSETS_DIR } from "../config.js";
import { exitMessage, welcomeMessage } from "../messages.js";
import { getProfileImageData } from "../services/baileys.js";
import {
  deactivateGroup,
  getCustomExitMessage,
  getCustomWelcomeMessage,
  getOnlyChatId,
  isActiveExitGroup,
  isActiveGroup,
  isActiveWelcomeGroup,
  normalizeBotChatId,
} from "../utils/database.js";
import { extractUserLid, matchesOnlyChat, onlyNumbers } from "../utils/index.js";
import { errorLog } from "../utils/logger.js";

// Cache para evitar envio duplicado de mensagem de boas-vindas/saída no mesmo grupo
const recentEventsCache = new Set();

export async function onGroupParticipantsUpdate({
  data,
  remoteJid,
  socket,
  action,
}) {
  try {
    if (!remoteJid || !remoteJid.endsWith("@g.us")) {
      return;
    }

    const userLid = extractUserLid(data);
    if (!userLid) return;

    const participantIds = [userLid, data?.lid, data?.phoneNumber].map(normalizeBotChatId);
    const botIds = [socket?.user?.id, socket?.user?.lid].map(normalizeBotChatId).filter(Boolean);
    if (botIds.some((id) => participantIds.includes(id))) {
      if (action === "add" || action === "remove") deactivateGroup(remoteJid);
      return;
    }

    const onlyChat = getOnlyChatId();
    if (onlyChat && !matchesOnlyChat(remoteJid, onlyChat)) {
      return;
    }

    if (!isActiveGroup(remoteJid)) {
      return;
    }

    const cacheKey = `${action}:${remoteJid}:${userLid}`;
    if (recentEventsCache.has(cacheKey)) {
      return;
    }
    recentEventsCache.add(cacheKey);
    setTimeout(() => recentEventsCache.delete(cacheKey), 30_000);

    const userNumber = onlyNumbers(userLid);
    const mentions = [userLid];
    if (userNumber) {
      mentions.push(`${userNumber}@s.whatsapp.net`);
    }

    if (isActiveWelcomeGroup(remoteJid) && action === "add") {
      const customWelcome = getCustomWelcomeMessage(remoteJid);
      let finalWelcomeMessage = (customWelcome || welcomeMessage).replace(
        /@member/g,
        `@${userNumber || "novo membro"}`
      );

      // Envia diretamente como mensagem de texto elegante com menção (sem foto de perfil)
      try {
        await socket.sendMessage(remoteJid, {
          text: finalWelcomeMessage,
          mentions,
        });
      } catch (firstErr) {
        try {
          // Fallback sem array de menções diretas para contornar qualquer restrição de chaves
          await socket.sendMessage(remoteJid, {
            text: finalWelcomeMessage,
          });
        } catch (finalErr) {
          errorLog(`Não foi possível enviar mensagem de boas-vindas: ${finalErr.message}`);
        }
      }
    } else if (isActiveExitGroup(remoteJid) && action === "remove") {
      const customExit = getCustomExitMessage(remoteJid);
      let finalExitMessage = (customExit || exitMessage).replace(
        /@member/g,
        `@${userNumber || "membro"}`
      );

      const { buffer, profileImage } = await getProfileImageData(
        socket,
        userLid
      );

      async function sendExitNotification(payloadWithMentions, plainTextMessage) {
        try {
          await socket.sendMessage(remoteJid, payloadWithMentions);
        } catch (firstErr) {
          try {
            await socket.sendMessage(remoteJid, {
              text: plainTextMessage,
              mentions,
            });
          } catch (secondErr) {
            try {
              await socket.sendMessage(remoteJid, {
                text: plainTextMessage,
              });
            } catch (finalErr) {
              errorLog(`Não foi possível enviar mensagem de saída ao grupo: ${finalErr.message}`);
            }
          }
        }
      }

      if (buffer) {
        await sendExitNotification(
          {
            image: buffer,
            caption: finalExitMessage,
            mentions,
          },
          finalExitMessage
        );
      } else {
        await sendExitNotification(
          {
            text: finalExitMessage,
            mentions,
          },
          finalExitMessage
        );
      }

      if (
        profileImage &&
        !profileImage.includes("default-user") &&
        fs.existsSync(profileImage)
      ) {
        try {
          fs.unlinkSync(profileImage);
        } catch {}
      }
    }
  } catch (error) {
    errorLog(`Erro em onGroupParticipantsUpdate: ${error.message}`);
  }
}
