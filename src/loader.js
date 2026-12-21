/**
 * Este script é responsável por carregar os eventos
 * que serão escutados pelo socket do WhatsApp.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { TIMEOUT_IN_MILLISECONDS_BY_EVENT } from "./config.js";
import { onGroupParticipantsUpdate } from "./middlewares/onGroupParticipantsUpdate.js";
import { onMessagesUpsert } from "./middlewares/onMesssagesUpsert.js";
import { startAutoAnnouncer } from "./services/auto-announcer.js";
import { startAutoCleaner } from "./services/auto-cleaner.js";
import { startGroupBreather } from "./services/group-breather.js";
import { setPaymentSocket } from "./services/payment-atenaspay.js";
import { hasGroupAccess, processPendingVipInvites } from "./services/access-control.js";
import { initSubBotsManager } from "./services/sub-bots.js";
import { badMacHandler } from "./utils/badMacHandler.js";
import { errorLog } from "./utils/logger.js";

let loadGlobalHandlersInstalled = false;

export function load(socket) {
  // Conecta o socket ao sistema de pagamentos automáticos AtenasPay
  setPaymentSocket(socket);

  // Inicia o serviço de auto-limpeza contínua de mídias temporárias e cache
  startAutoCleaner(socket);

  // Processa convites pendentes de grupos VIP para entrada e liberação automática
  processPendingVipInvites(socket);

  // Inicia o serviço de auto-anúncios periódicos exclusivos nos grupos oficiais com nome VENOY
  startAutoAnnouncer(socket);

  // Inicializa o gerenciador de sub-bots e restaura conexões ativas
  initSubBotsManager(socket).catch((err) => {
    errorLog(`Erro ao restaurar sub-bots: ${err.message}`);
  });
  const safeEventHandler = async (callback, data, eventName) => {
    try {
      await callback(data);
    } catch (error) {
      if (badMacHandler.handleError(error, eventName)) {
        return;
      }
      errorLog(`Erro ao processar evento ${eventName}: ${error.message}`);
      if (error.stack) {
        errorLog(`Stack trace: ${error.stack}`);
      }
    }
  };

  socket.ev.on("messages.upsert", async (data) => {
    const startProcess = Date.now();
    safeEventHandler(
      () =>
        onMessagesUpsert({
          socket,
          messages: data.messages,
          startProcess,
        }),
      data,
      "messages.upsert"
    );
  });

  // Escuta entradas e saídas de membros nativas do WhatsApp em grupos
  socket.ev.on("group-participants.update", async (data) => {
    safeEventHandler(
      async () => {
        const { id: remoteJid, participants, action } = data;
        if (!hasGroupAccess(remoteJid) || !participants?.length) return;

        for (const participant of participants) {
          await onGroupParticipantsUpdate({
            data: participant,
            remoteJid,
            socket,
            action,
          });
        }
      },
      data,
      "group-participants.update"
    );
  });

  // Instala os handlers globais uma única vez (reconexões reutilizam o processo).
  if (!loadGlobalHandlersInstalled) {
    loadGlobalHandlersInstalled = true;

    process.on("uncaughtException", (error) => {
      if (badMacHandler.handleError(error, "uncaughtException")) {
        return;
      }
      errorLog(`Erro não capturado: ${error.message}`);
    });

    process.on("unhandledRejection", (reason) => {
      if (badMacHandler.handleError(reason, "unhandledRejection")) {
        return;
      }
      errorLog(`Promessa rejeitada não tratada: ${reason}`);
    });
  }
}
