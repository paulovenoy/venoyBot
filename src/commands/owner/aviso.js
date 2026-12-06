/**
 * Comando de Transmissão / Aviso em Massa (Broadcast).
 * Exclusivo para o Dono do Bot enviar comunicados oficiais para grupos e privados.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import {
  cancelBroadcast,
  getDefaultAnnouncementMessage,
  getKnownChats,
  isBroadcasting,
  runBroadcast,
} from "../../services/broadcast.js";
import { buildChristmasAnnouncementMessage } from "../../news.js";
import { errorLog, infoLog } from "../../utils/logger.js";

export default {
  name: "aviso",
  description:
    "Transmissão oficial de avisos e comunicados com proteção anti-ban.",
  commands: ["aviso", "broadcast", "transmissao", "anuncio", "comunicado"],
  usage: `${PREFIX}aviso [status | teste | grupos | pv | todos | cancelar]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    fullArgs,
    remoteJid,
    sendErrorReply,
    sendReact,
    sendReply,
    sendSuccessReply,
    sendWaitReact,
    socket,
  }) => {
    const subCommand = (args[0] || "").toLowerCase().trim();

    // 1. Cancelar transmissão em andamento
    if (subCommand === "cancelar" || subCommand === "parar" || subCommand === "stop") {
      if (!isBroadcasting()) {
        await sendReply("ℹ️ Não há nenhuma transmissão em andamento no momento.");
        return;
      }
      cancelBroadcast();
      await sendSuccessReply(
        "🛑 Solicitação de cancelamento enviada! A transmissão será finalizada após a mensagem atual."
      );
      return;
    }

    // 2. Teste do comunicado (envia apenas no chat atual)
    if (subCommand === "teste" || subCommand === "teste-natal") {
      await sendReact("🧪");
      const previewMessage =
        subCommand === "teste-natal"
          ? buildChristmasAnnouncementMessage(PREFIX)
          : getDefaultAnnouncementMessage();
      await sendReply(
        `📢 *PRÉVIA DO COMUNICADO OFICIAL (MODO TESTE)*\n\n` +
          `Abaixo está exatamente a mensagem que será enviada aos destinatários:\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
          previewMessage
      );
      return;
    }

    // 3. Status e Painel de Controle (Padrão quando não passa argumento de envio)
    if (!subCommand || subCommand === "status" || subCommand === "info" || subCommand === "ajuda") {
      await sendReact("📊");

      const known = getKnownChats();
      let liveGroupsCount = 0;
      try {
        if (typeof socket.groupFetchAllParticipating === "function") {
          const live = await socket.groupFetchAllParticipating();
          liveGroupsCount = Object.keys(live).length;
        }
      } catch {}

      const totalGroups = Math.max(known.groups?.length || 0, liveGroupsCount);
      const totalUsers = known.users?.length || 0;
      const broadcastingStatus = isBroadcasting()
        ? "🔴 *EM ANDAMENTO*"
        : "🟢 *OCIOSO / PRONTO*";

      const helpMessage = `💙 *PAINEL DE TRANSMISSÃO & AVISOS — VENOY BOT* 💙

📊 *Estatísticas de Destinatários:*
├─ 🏰 *Grupos Registrados:* ${totalGroups}
├─ 👤 *Usuários no Privado:* ${totalUsers}
├─ 🌐 *Total Alcance:* ${totalGroups + totalUsers} destinatários
╰─ 📡 *Status Atual:* ${broadcastingStatus}

━━━━━━━━━━━━━━━━━━━━━━━━
🛠️ *COMANDOS DISPONÍVEIS:*

👉 *${PREFIX}aviso teste*
Envia uma prévia da mensagem aqui para você visualizar.

👉 *${PREFIX}aviso grupos*
Dispara o aviso para todos os grupos com intervalo seguro anti-ban.

👉 *${PREFIX}aviso pv*
Dispara o aviso para todos os contatos no privado.

👉 *${PREFIX}aviso todos*
Dispara o aviso para grupos e usuários no privado.

👉 *${PREFIX}aviso cancelar*
Interrompe a transmissão caso precise parar.

👉 *${PREFIX}aviso natal*
Dispara o anúncio dos comandos de Natal (/natal e /natal-mensagem) para todos os grupos e usuários.

💡 *Mensagem Personalizada:*
Se quiser enviar um texto diferente, basta digitar:
*${PREFIX}aviso grupos Seu texto aqui...*`;

      await sendReply(helpMessage);
      return;
    }

    // 4. Iniciar Transmissão (grupos, pv, todos ou natal)
    if (["grupos", "grupo", "pv", "privado", "todos", "all", "natal"].includes(subCommand)) {
      if (isBroadcasting()) {
        await sendErrorReply(
          "Já existe uma transmissão em andamento! Use */aviso cancelar* se quiser interromper."
        );
        return;
      }

      let targetType = "todos";
      if (subCommand === "grupos" || subCommand === "grupo") {
        targetType = "grupos";
      } else if (subCommand === "pv" || subCommand === "privado") {
        targetType = "pv";
      }

      // Mensagem customizada se houver argumentos após o tipo (ou mensagem pronta de Natal)
      const customText =
        subCommand === "natal"
          ? buildChristmasAnnouncementMessage(PREFIX)
          : args.slice(1).join(" ").trim();

      await sendWaitReact();
      await sendReply(
        `🚀 *Transmissão Iniciada com Sucesso!*\n\n` +
          `📌 *Destino:* ${targetType.toUpperCase()}\n` +
          `🛡️ *Proteção Anti-Ban Ativa:* Intervalo aleatório de 3 a 5 segundos por mensagem com pausas programadas.\n\n` +
          `Você receberá atualizações de progresso aqui no chat conforme as mensagens forem entregues.`
      );

      // Executa a transmissão em background para não travar o socket
      runBroadcast({
        socket,
        targetType,
        customText,
        onProgress: async (progress) => {
          try {
            await socket.sendMessage(remoteJid, {
              text: `📡 *Progresso do Aviso:* ${progress.current}/${progress.total} processados\n✅ Sucessos: ${progress.success} | ❌ Falhas: ${progress.failed}`,
            });
          } catch (e) {
            errorLog(`Erro ao enviar status de progresso: ${e.message}`);
          }
        },
      })
        .then((result) => {
          socket.sendMessage(remoteJid, {
            text: `🎉 *TRANSMISSÃO CONCLUÍDA!* 🎉\n\n` +
              `📊 *Resumo Final:*\n` +
              `├─ 📦 Total Processado: ${result.total}\n` +
              `├─ ✅ Mensagens Entregues: ${result.success}\n` +
              `╰─ ❌ Falhas: ${result.failed}\n\n` +
              `Todos os destinatários foram notificados com segurança! 💙`,
          });
        })
        .catch((err) => {
          errorLog(`Erro na execução do broadcast: ${err.message}`);
          socket.sendMessage(remoteJid, {
            text: `❌ *Erro durante a transmissão:* ${err.message}`,
          });
        });

      return;
    }

    await sendErrorReply(
      `Subcomando inválido! Use *${PREFIX}aviso* para ver as opções disponíveis.`
    );
  },
};
