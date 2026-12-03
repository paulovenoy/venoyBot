/**
 * Comando de Dono: Reiniciar o Bot.
 * Reinicia o bot por completo, encerra conexões pendentes,
 * libera memória RAM e restabelece a conexão do WhatsApp.
 * Exclusivo para o Dono do Bot.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PREFIX, TEMP_DIR } from "../../config.js";
import { isBotOwner } from "../../middlewares/index.js";
import { cleanTempMediaFiles } from "../../services/auto-cleaner.js";
import { infoLog, successLog } from "../../utils/logger.js";

export default {
  name: "reiniciar",
  description: "Reinicia o bot por completo, recarrega módulos e renova a conexão com o WhatsApp (Apenas Dono).",
  commands: ["reiniciar", "restart", "reboot", "recarregar", "resetar"],
  usage: `${PREFIX}reiniciar`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    socket,
    remoteJid,
    userLid,
    userAlt,
    userPhone,
    fromMe,
    sendWaitReact,
    sendSuccessReact,
    sendReply,
    sendReact,
  }) => {
    // 🔒 Verificação estrita de dono
    const isOwner = fromMe || isBotOwner({ userLid, userAlt, userPhone, fromMe });
    if (!isOwner) {
      if (typeof sendReply === "function") {
        await sendReply("❌ *Acesso negado!* Este comando é restrito ao dono do bot.");
      }
      return;
    }

    if (typeof sendReact === "function") {
      await sendReact("🔄");
    }

    if (typeof sendReply === "function") {
      await sendReply(
        `🔄 *REINICIANDO O VENOY BOT...*\n\n` +
          `⚡ Finalizando processos pendentes e limpando buffers de memória...\n` +
          `🔌 A conexão com o WhatsApp será restabelecida imediatamente.\n\n` +
          `⏱️ *Voltarei em poucos segundos!* Envie qualquer comando quando o bot voltar.`
      );
    }

    infoLog(`[REINICIAR] Comando de reinicialização disparado pelo dono (${userPhone || userLid || "Dono"}).`);

    // Limpa arquivos temporários antigos antes de reiniciar
    try {
      cleanTempMediaFiles(0);
    } catch {}

    // Remove arquivo PID para não conflitar com a nova instância
    try {
      const pidFile = path.resolve(TEMP_DIR, "bot.pid");
      if (fs.existsSync(pidFile)) {
        fs.unlinkSync(pidFile);
      }
    } catch {}

    // Aguarda 1.5 segundo para envio completo da mensagem de confirmação
    setTimeout(() => {
      try {
        successLog("[REINICIAR] Iniciando novo processo limpo do bot...");

        // Spawna uma nova instância desanexada para garantir reinicialização mesmo sem .bat ou PM2
        const isWindows = process.platform === "win32";
        const nodeExecutable = process.argv[0];
        const scriptPath = process.argv[1];
        const scriptArgs = process.argv.slice(2);

        // Se estiver rodando via script normal, spawna nova instância antes de sair
        const child = spawn(nodeExecutable, [scriptPath, ...scriptArgs], {
          detached: true,
          stdio: "ignore",
          cwd: process.cwd(),
          shell: isWindows,
        });

        child.unref();
      } catch (spawnErr) {
        infoLog(`[REINICIAR] Spawn direto falhou (${spawnErr.message}), contando com o auto-restart do inicializador.`);
      }

      // Encerra o socket se ativo
      try {
        socket?.end?.(new Error("Reinicialização solicitada pelo dono"));
      } catch {}

      // Encerra o processo atual
      process.exit(0);
    }, 1500);
  },
};
