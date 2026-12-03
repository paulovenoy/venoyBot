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
  getCustomExitMessage,
  getCustomWelcomeMessage,
  getOnlyChatId,
  isActiveExitGroup,
  isActiveGroup,
  isActiveWelcomeGroup,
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

    const onlyChat = getOnlyChatId();
    if (onlyChat && !matchesOnlyChat(remoteJid, onlyChat)) {
      return;
    }

    if (!isActiveGroup(remoteJid)) {
      return;
    }

    // data pode ser string direta ("5511...@s.whatsapp.net") ou objeto
    const userLid = extractUserLid(data);
    if (!userLid) {
      return;
    }

    // Não enviar boas-vindas para o próprio bot
    const botLid = socket?.user?.id?.replace(/:[0-9]+@/, "@");
    if (userLid === botLid || onlyNumbers(userLid) === onlyNumbers(socket?.user?.id)) {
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
