/**
 * Comando de Dono: Atualizar o Bot direto na VPS pelo WhatsApp.
 * Executa git pull, instala dependências de produção e reinicia o processo (PM2 ou Node).
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { exec, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { PREFIX, TEMP_DIR } from "../../config.js";
import { isBotOwner } from "../../middlewares/index.js";
import { infoLog, successLog, warningLog } from "../../utils/logger.js";

const execAsync = promisify(exec);

export default {
  name: "atualizar",
  description:
    "Baixa as atualizações do GitHub na VPS, instala dependências e reinicia o bot (Apenas Dono).",
  commands: ["atualizar", "deploy", "gitpull"],
  usage: `${PREFIX}atualizar`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    socket,
    userLid,
    userAlt,
    userPhone,
    fromMe,
    sendReply,
    sendErrorReply,
    sendReact,
  }) => {
    const isOwner = fromMe || isBotOwner({ userLid, userAlt, userPhone, fromMe });
    if (!isOwner) {
      await sendReply("❌ *Acesso negado!* Este comando é restrito ao dono do bot.");
      return;
    }

    const cwd = process.cwd();
    if (!fs.existsSync(path.join(cwd, ".git"))) {
      await sendErrorReply(
        "Esta pasta na VPS não é um repositório Git. Clone pelo GitHub e execute `install.ps1` no PowerShell primeiro."
      );
      return;
    }

    await sendReact("🔄");
    await sendReply(
      `🚀 *ATUALIZANDO O VENOY BOT NA VPS...*\n\n` +
        `1️⃣ Baixando código novo do GitHub...\n` +
        `2️⃣ Atualizando pacotes (` + "`npm install --omit=dev`" + `)...\n` +
        `3️⃣ Reiniciando o bot automaticamente.`
    );

    try {
      const branch = process.env.BRANCH || "main";
      await execAsync(`git fetch origin ${branch}`, { cwd, timeout: 60_000, windowsHide: true });

      // Salva eventuais mudanças locais não comitadas na VPS para não travar o pull
      try {
        await execAsync(`git stash push -m "auto-update-${Date.now()}"`, {
          cwd,
          timeout: 30_000,
          windowsHide: true,
        });
      } catch {}

      const { stdout: pullOut } = await execAsync(`git pull --ff-only origin ${branch}`, {
        cwd,
        timeout: 60_000,
        windowsHide: true,
      });

      const alreadyUpdated = /Already up to date|Já atualizado/i.test(pullOut);

      infoLog(`[ATUALIZAR] Git pull concluído:\n${pullOut}`);

      await execAsync("npm install --omit=dev", {
        cwd,
        timeout: 180_000,
        windowsHide: true,
      });

      const summary = alreadyUpdated
        ? "ℹ️ O repositório já estava na versão mais recente, dependências verificadas."
        : `✅ *Código atualizado com sucesso!*\n\n\`\`\`${pullOut.trim().slice(0, 600)}\`\`\``;

      await sendReply(`${summary}\n\n🔄 Reiniciando o processo agora...`);

      try {
        const pidFile = path.resolve(TEMP_DIR, "bot.pid");
        if (fs.existsSync(pidFile)) fs.unlinkSync(pidFile);
      } catch {}

      setTimeout(async () => {
        const processName = process.env.PROCESS_NAME || "venoy-bot";

        // Se estiver sob PM2, reinicia pelo PM2; senão faz respawn limpo
        try {
          await execAsync(`pm2 restart ${processName} --update-env`, {
            cwd,
            timeout: 15_000,
            windowsHide: true,
          });
          successLog(`[ATUALIZAR] PM2 reiniciado (${processName}).`);
          return;
        } catch {
          warningLog("[ATUALIZAR] PM2 não detectado, reiniciando processo Node diretamente...");
        }

        try {
          const isWindows = process.platform === "win32";
          const child = spawn(process.argv[0], process.argv.slice(1), {
            detached: true,
            stdio: "ignore",
            cwd,
            shell: isWindows,
          });
          child.unref();
        } catch {}

        try {
          socket?.end?.(new Error("Atualização concluída pelo dono"));
        } catch {}
        process.exit(0);
      }, 1500);
    } catch (error) {
      await sendErrorReply(
        `Falha ao atualizar na VPS:\n\`\`\`${(error?.stderr || error?.message || String(error)).slice(0, 800)}\`\`\``
      );
    }
  },
};
