/**
 * Evento chamado quando uma mensagem
 * é enviada para o grupo do WhatsApp
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { DEVELOPER_MODE } from "../config.js";
import { badMacHandler } from "../utils/badMacHandler.js";
import { checkIfMemberIsMuted, isBotChatActive } from "../utils/database.js";
import { dynamicCommand } from "../utils/dynamicCommand.js";
import {
  GROUP_PARTICIPANT_ADD,
  GROUP_PARTICIPANT_LEAVE,
  isAddOrLeave,
  isAtLeastMinutesInPast,
} from "../utils/index.js";
import { loadCommonFunctions } from "../utils/loadCommonFunctions.js";
import { errorLog, infoLog } from "../utils/logger.js";
import { isVipGroup } from "../services/access-control.js";
import { isGroupFundraiserCommand } from "../services/group-fundraiser.js";
import { trackKnownChat } from "../services/broadcast.js";
import { recordChatActivity } from "../services/auto-cleaner.js";
import { isSocietySender } from "../services/society-contacts.js";
import { isTestEnvironment } from "../services/command-queue.js";
import { customMiddleware } from "./customMiddleware.js";
import { messageHandler } from "./messageHandler.js";
import { onGroupParticipantsUpdate } from "./onGroupParticipantsUpdate.js";
import { recordLiveMessage } from "../panel/api.js";
import { scanUpsertMessagesForBatch } from "../services/media-batch.js";
import { updateSocketActivity } from "../connection.js";

// Marca o timestamp de inicialização do bot para ignorar histórico antigo acumulado
let botBootTimestamp = Math.floor(Date.now() / 1000);

export function resetBotBootTimestamp() {
  botBootTimestamp = Math.floor(Date.now() / 1000);
}

export function getBotBootTimestamp() {
  return botBootTimestamp;
}

export async function onMessagesUpsert({ socket, messages, startProcess }) {
  if (!messages.length) {
    return;
  }

  updateSocketActivity();

  // Processa atualizações de contato emitidas no mesmo lote do Baileys.
  await Promise.resolve();
  const blockedSenders = await Promise.all(messages.map((message) => isSocietySender(socket, message)));
  messages = messages.filter((_, index) => !blockedSenders[index]);

  // 📦 Pré-escaneia mensagens em lote (álbuns do WhatsApp) para registrar comando caso apenas um item contenha /som ou /s
  scanUpsertMessagesForBatch(messages.filter(({ key }) =>
    isBotChatActive(key?.remoteJid, key?.remoteJidAlt) &&
    (!key?.remoteJid?.endsWith("@g.us") || isVipGroup(key.remoteJid))
  ));

  for (const webMessage of messages) {
    if (DEVELOPER_MODE) {
      infoLog(
        `\n\n⪨========== [ MENSAGEM RECEBIDA ] ==========⪩ \n\n${JSON.stringify(
          messages,
          null,
          2
        )}`
      );
    }

    try {
      const rawTimestamp = Number(
        webMessage.messageTimestamp?.low || webMessage.messageTimestamp || 0
      );

      // 🛡️ DESCARTA APENAS MENSAGENS ANTIGAS DO HISTÓRICO OFFLINE SYNC (mais de 15 minutos de atraso)
      // Tolerância ampla para absorver qualquer clock drift entre celulares e o computador
      if (rawTimestamp > 0 && !isTestEnvironment()) {
        let tsSec = rawTimestamp;
        if (tsSec > 1e11) tsSec = Math.floor(tsSec / 1000);
        const currentSeconds = Math.floor(Date.now() / 1000);
        const ageSeconds = currentSeconds - tsSec;

        // Descarta apenas mensagens de histórico offline acumulado (mais de 15 minutos)
        if (ageSeconds > 900) {
          continue;
        }
      }

      const { remoteJid, remoteJidAlt } = webMessage.key || {};
      if (remoteJid?.endsWith("@g.us") && !isVipGroup(remoteJid)) {
        if (!webMessage.message) continue;
        trackKnownChat({ remoteJid });
        const params = loadCommonFunctions({ socket, webMessage });
        if (params && isGroupFundraiserCommand(params)) {
          await dynamicCommand(params, startProcess);
        }
        continue;
      }
      const chatActive = isBotChatActive(remoteJid, remoteJidAlt);

      if (webMessage?.message) {
        const msgKeys = Object.keys(webMessage.message);

        // Registra mensagem na sessão ao vivo do WhatsApp Web do painel
        try {
          const m = webMessage.message;
          let textSnippet = "";
          if (m.conversation) textSnippet = m.conversation;
          else if (m.extendedTextMessage?.text) textSnippet = m.extendedTextMessage.text;
          else if (m.imageMessage?.caption) textSnippet = `📸 ${m.imageMessage.caption || "Foto"}`;
          else if (m.videoMessage?.caption) textSnippet = `🎬 ${m.videoMessage.caption || "Vídeo"}`;
          else if (m.stickerMessage) textSnippet = "🏷️ [Figurinha]";
          else if (m.audioMessage) textSnippet = "🎵 [Mensagem de Áudio]";
          else if (msgKeys.length) textSnippet = `[${msgKeys[0]}]`;

          if (textSnippet) {
            recordLiveMessage({
              remoteJid,
              remoteJidAlt,
              sender: webMessage.key?.participant || remoteJid,
              pushName: webMessage.pushName || "",
              text: textSnippet,
              fromMe: !!webMessage.key?.fromMe,
            });
          }
        } catch {}

        if (chatActive) messageHandler(socket, webMessage);
      }

      if (!chatActive) {
        if (webMessage.message) trackKnownChat({ remoteJid });
        if (remoteJid?.endsWith("@g.us") && webMessage.message) {
          const commonFunctions = loadCommonFunctions({ socket, webMessage });
          if (commonFunctions?.commandName === "on") {
            await dynamicCommand(commonFunctions, startProcess);
          }
        }
        continue;
      }

      if (isAddOrLeave.includes(webMessage.messageStubType)) {
        let action = "";
        if (webMessage.messageStubType === GROUP_PARTICIPANT_ADD) {
          action = "add";
        } else if (webMessage.messageStubType === GROUP_PARTICIPANT_LEAVE) {
          action = "remove";
        }

        await customMiddleware({
          socket,
          webMessage,
          type: "participant",
          action,
          data: webMessage.messageStubParameters[0],
          commonFunctions: null,
        });

        await onGroupParticipantsUpdate({
          data: webMessage.messageStubParameters[0],
          remoteJid: webMessage.key.remoteJid,
          socket,
          action,
        });

        continue;
      }
      if (
        checkIfMemberIsMuted(
          webMessage?.key?.remoteJid,
          webMessage?.key?.participant?.replace(/:[0-9][0-9]|:[0-9]/g, "")
        )
      ) {
        try {
          const { id, remoteJid, participant } = webMessage.key;

          const deleteKey = {
            remoteJid,
            fromMe: false,
            id,
            participant,
          };

          await socket.sendMessage(remoteJid, { delete: deleteKey });
        } catch (error) {
          errorLog(
            `Erro ao deletar mensagem de membro silenciado, provavelmente eu não sou administrador do grupo! ${error.message}`
          );
        }

        continue;
      }

      const commonFunctions = loadCommonFunctions({ socket, webMessage });

      if (!commonFunctions) {
        continue;
      }

      // Registra chat para transmissões e auto-cleaner de forma não-bloqueante
      setImmediate(() => {
        try {
          trackKnownChat({
            remoteJid: commonFunctions.remoteJid,
            userLid: commonFunctions.userLid,
          });
          recordChatActivity(commonFunctions.remoteJid);
        } catch {}
      });

      // 🛡️ Execução com timeout de proteção estrito (70s) para que NENHUM comando trave a fila do bot
      let cmdTimeoutTimer;
      const cmdTimeoutPromise = new Promise((_, reject) => {
        cmdTimeoutTimer = setTimeout(
          () => reject(new Error("Timeout de execução do comando (70s excedido)")),
          70_000
        );
      });

      try {
        await Promise.race([
          dynamicCommand(commonFunctions, startProcess),
          cmdTimeoutPromise,
        ]);
      } finally {
        if (cmdTimeoutTimer) clearTimeout(cmdTimeoutTimer);
      }
    } catch (error) {
      if (badMacHandler.handleError(error, "message-processing")) {
        continue;
      }

      if (badMacHandler.isSessionError(error)) {
        errorLog(`Erro de sessão ao processar mensagem: ${error.message}`);
        continue;
      }

      errorLog(
        `Erro ao processar mensagem: ${error.message} | Stack: ${error.stack}`
      );

      continue;
    }
  }
}
