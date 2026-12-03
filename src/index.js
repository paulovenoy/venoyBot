/*
 * Se você clicou aqui é porque provavelmente já usou um bot de "case" e com um "index.js" de 20 mil linhas...
 * Eu sei, eu entendo você!
 * O que é melhor? Dar erro no seu play, você ir no arquivo "play.js" e corrigir
 * ou ir na linha 71023 do "index.js" e corrigir?
 *
 * Imagina se vc cola sua "case" errado e esquece de fechar
 * ou abrir um parênteses, uma chave...
 * Você põe o bot pra rodar, dá vários erros e você não sabe resolver...
 * Adivinha o que você faz?
 * Você volta "a index.js" pra que estava antes, não é verdade?
 *
 * É isso que não queremos! Queremos um código limpo, legível e de fácil manutenção!
 * Nós criamos código para humanos, não para máquinas, então, quanto mais simples, melhor!
 *
 * A partir de agora, vamos trocar a palavra "case" por "comando", ok? Vamos lá!
 *
 * ---------------- 🤖 ONDE ESTÃO OS COMANDOS? 🤖 ----------------
 *
 * Você encontra os comandos dentro da pasta "src/commands"
 * Não entendeu? Vamos lá:
 *
 * Abra a pasta "src"
 * Depois, abra a pasta "commands"
 *
 * Perceba que dentro dela tem 3 pastas:
 *
 * - 📁 admin
 * - 📁 member
 * - 📁 owner
 *
 * Dentro da pasta admin tem comandos administrativos.
 * Dentro da pasta member tem comandos para membros.
 * Dentro da pasta owner tem comandos que são acessados somente pelo dono do bot/grupo!
 *
 * Simples, não é mesmo? Ah, detalhe, não precisa colocar um "if" para saber se o comando é de admin ou de dono.
 * O bot já faz isso para você! Basta colocar o comando na pasta correspondente!
 *
 * O arquivo 🤖-como-criar-comandos.js é um gabarito para você copiar e colar no seu comando!
 *
 * ---------------- 🤖 ONDE MODIFICO O MENU? 🤖 ----------------
 *
 * Abra a pasta "src"
 * Vá no arquivo "menu.js" e edite o menu!
 * Só lembrando, faça tudo dentro das crases (`), pois é um template string!
 *
 * Não entendeu?
 * Veja:
 *
 * `Olá tudo bem?` - Isto está CORRETO ✅
 *
 * Olá `tudo bem?` - Isto está ERRADO (veja que o "Olá" está fora das crases) ❌
 *
 * ---------------- 🤖 COMO TROCO A FOTO DO BOT? 🤖 ----------------
 *
 * Abra a pasta "assets"
 * Depois, abra a pasta "images"
 * Substitua a imagem "venoy-bot.png" por outra de sua preferência!
 * Só não esqueça de manter o nome "venoy-bot.png"
 *
 * Ou se preferir, digite <prefixo>set-menu-image mencionando
 * imagem que deseja definir como foto do menu.
 *
 * ---------------- 🚀 IMPORTANTE 🚀 ----------------
 *
 * Leia o tutorial completo em: https://github.com/guiireal/venoy-bot?tab=readme-ov-file#instala%C3%A7%C3%A3o-no-termux-
 *
 * Não pule etapas! Leia-o completo, pois ele é muito importante para você entender como o bot funciona!
 *
 * By: Paulo Venoy / Venoy Studio
 *
 * Não modifique nada abaixo, a não ser que saiba o que está fazendo!
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { DEVELOPER_MODE, TEMP_DIR } from "./config.js";
import { connect } from "./connection.js";
import { load } from "./loader.js";
import { badMacHandler } from "./utils/badMacHandler.js";
import { bannerLog, errorLog, infoLog, warningLog } from "./utils/logger.js";
import { startPanelServer } from "./panel/server.js";
import { setActiveSocket } from "./panel/api.js";
import { cleanTempMediaFiles } from "./services/auto-cleaner.js";

function ensureSingleInstance() {
  const pidFile = path.resolve(TEMP_DIR, "bot.pid");

  const isAlive = (pid) => {
    if (!pid) return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };

  if (fs.existsSync(pidFile)) {
    try {
      const existingPid = parseInt(fs.readFileSync(pidFile, "utf8"), 10);
      if (existingPid && existingPid !== process.pid && isAlive(existingPid)) {
        warningLog(
          `Finalizando instância anterior pendente (PID ${existingPid}) para liberar a sessão do WhatsApp...`
        );

        // Tenta encerrar até 3 vezes (Windows pode negar se o processo estiver
        // subindo ainda ou com privilégios diferentes).
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            if (process.platform === "win32") {
              execSync(`taskkill /F /T /PID ${existingPid}`, {
                stdio: "ignore",
              });
            } else {
              process.kill(existingPid, "SIGKILL");
            }
          } catch {}

          if (!isAlive(existingPid)) break;

          // Espera curta e síncrona entre tentativas.
          try {
            execSync(
              process.platform === "win32"
                ? "ping -n 2 127.0.0.1 >nul"
                : "sleep 1",
              { stdio: "ignore" }
            );
          } catch {}
        }

        // Se ainda estiver vivo, NÃO abre uma segunda conexão: duas sessões
        // com a mesma conta geram erro 440 (connectionReplaced) em loop.
        if (isAlive(existingPid)) {
          errorLog(
            `❌ Outra instância do bot (PID ${existingPid}) continua ativa e não pôde ser encerrada. ` +
              `Feche-a manualmente antes de iniciar este bot (erro 440 = sessão duplicada). Encerrando esta instância.`
          );
          process.exit(1);
        }
      }
    } catch {}
  }

  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }
  fs.writeFileSync(pidFile, String(process.pid), "utf8");

  process.on("exit", () => {
    try {
      if (fs.existsSync(pidFile)) {
        const cur = parseInt(fs.readFileSync(pidFile, "utf8"), 10);
        if (cur === process.pid) fs.unlinkSync(pidFile);
      }
    } catch {}
  });
}

if (!DEVELOPER_MODE) {
  const LIBSIGNAL_NOISE_PREFIXES = [
    "Closing session:",
    "Opening session:",
    "Removing old closed session:",
    "Closing open session in favor of incoming prekey bundle",
    "Session already closed",
    "Session already open",
    "Decrypted message with closed session.",
    "Failed to decrypt message with any known session",
    "Session error:Error: Bad MAC",
    "Session error:Error: No session record",
    "Session error:Error: No matching sessions",
    "Session error:Error: No sessions",
  ];

  const isLibsignalNoise = (firstArg) => {
    if (typeof firstArg === "string") {
      return LIBSIGNAL_NOISE_PREFIXES.some((prefix) => firstArg.includes(prefix));
    }
    const msg = firstArg?.message || String(firstArg || "");
    return LIBSIGNAL_NOISE_PREFIXES.some((prefix) => msg.includes(prefix));
  };

  const originalInfo = console.info.bind(console);
  const originalWarn = console.warn.bind(console);
  const originalError = console.error.bind(console);

  console.info = (...args) => {
    if (isLibsignalNoise(args[0])) return;
    originalInfo(...args);
  };

  console.warn = (...args) => {
    if (isLibsignalNoise(args[0])) return;
    originalWarn(...args);
  };

  console.error = (...args) => {
    if (isLibsignalNoise(args[0])) return;
    originalError(...args);
  };
}

// 🛡️ SISTEMA ANTI-CRASH E WATCHDOG (BOT ONLINE 100% DO TEMPO)
process.on("uncaughtException", (error) => {
  try {
    if (badMacHandler.handleError(error, "uncaughtException")) {
      return;
    }

    const errorMsg = error?.message || String(error || "");
    if (
      errorMsg.includes("rate-overlimit") ||
      errorMsg.includes("Bad MAC") ||
      errorMsg.includes("decryption") ||
      errorMsg.includes("PreKey") ||
      errorMsg.includes("Session")
    ) {
      warningLog(`[ANTI-CRASH] Protocolo recuperado com sucesso: ${errorMsg}`);
      return;
    }

    warningLog(`[ANTI-CRASH] Exceção capturada com segurança: ${errorMsg}`);
  } catch {}
});

process.on("unhandledRejection", (reason) => {
  try {
    if (badMacHandler.handleError(reason, "unhandledRejection")) {
      return;
    }

    const message = reason?.message || String(reason || "");
    if (
      message.includes("rate-overlimit") ||
      message.includes("Bad MAC") ||
      message.includes("Session") ||
      message.includes("PreKey")
    ) {
      warningLog(`[ANTI-CRASH] Rejeição assíncrona absorvida com segurança: ${message}`);
      return;
    }

    warningLog(`[ANTI-CRASH] Promessa rejeitada absorvida: ${message}`);
  } catch {}
});

async function startBot() {
  try {
    ensureSingleInstance();
    process.setMaxListeners(1500);

    bannerLog();
    infoLog("Iniciando meus componentes internos...");

    // Limpa mídias temporárias antigas no boot para não acumular nem reaproveitar arquivos velhos
    try {
      const cleanStats = cleanTempMediaFiles(0);
      if (cleanStats?.deletedFiles > 0) {
        infoLog(`[AUTO-CLEANER] ${cleanStats.deletedFiles} arquivos temporários antigos eliminados na inicialização.`);
      }
    } catch {}

    // Inicia o Painel Web Administrativo (porta 3000)
    startPanelServer({ socket: null, port: 3000 }).catch((panelErr) => {
      warningLog(`[PAINEL WEB] Aviso ao iniciar painel: ${panelErr.message}`);
    });

    const stats = badMacHandler.getStats();
    if (stats.errorCount > 0) {
      warningLog(
        `BadMacHandler stats: ${stats.errorCount}/${stats.maxRetries} erros`,
      );
    }

    const socket = await connect();

    setActiveSocket(socket);

    load(socket);

    setInterval(() => {
      const currentStats = badMacHandler.getStats();
      if (currentStats.errorCount > 0) {
        warningLog(
          `BadMacHandler stats: ${currentStats.errorCount}/${currentStats.maxRetries} erros`,
        );
      }
    }, 300_000);
  } catch (error) {
    if (badMacHandler.handleError(error, "bot-startup")) {
      warningLog("Erro Bad MAC durante inicialização, tentando novamente...");

      setTimeout(() => {
        startBot();
      }, 5000);
      return;
    }

    errorLog(`Aviso ao iniciar o bot: ${error.message}. Reiniciando automaticamente em 5s...`);
    setTimeout(() => {
      startBot();
    }, 5000);
  }
}

startBot();
