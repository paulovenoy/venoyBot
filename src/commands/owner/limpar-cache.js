import { BOT_NAME, PREFIX } from "../../config.js";
import {
  cleanOldChats,
  cleanTempMediaFiles,
  rotateLogsFile,
} from "../../services/auto-cleaner.js";

export default {
  name: "limpar-cache",
  description:
    "Limpa arquivos temporários de mídias, rotaciona logs e limpa cache de conversas privadas antigas.",
  commands: [
    "limpar-cache",
    "limparcache",
    "limpar-conversas",
    "limparconversas",
    "limpar-temp",
    "clean-cache",
    "faxina",
  ],
  usage: `${PREFIX}limpar-cache`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ socket, sendWaitReact, sendSuccessReact, sendReply }) => {
    await sendWaitReact();

    const mediaResult = cleanTempMediaFiles(0);
    const logsRotated = rotateLogsFile(1024 * 1024); // força se tiver mais de 1MB
    const chatResult = await cleanOldChats(socket, { maxAgeHours: 12 });

    if (typeof global.gc === "function") {
      try {
        global.gc();
      } catch {}
    }

    const mem = process.memoryUsage();
    const rssMb = (mem.rss / (1024 * 1024)).toFixed(1);
    const heapUsedMb = (mem.heapUsed / (1024 * 1024)).toFixed(1);

    await sendSuccessReact();

    await sendReply(
      `🧹 *LIMPEZA DE CACHE & MÍDIAS CONCLUÍDA!*\n\n` +
        `🗑️ *Mídias Deletadas:* ${mediaResult.deletedFiles} arquivos\n` +
        `💾 *Espaço Liberado:* ${mediaResult.freedMb} MB\n` +
        `💬 *Conversas Privadas Limpas:* ${chatResult.cleanedCount}\n` +
        `📜 *Logs:* ${logsRotated ? "Rotacionados e compactados" : "Dentro do limite seguro"}\n\n` +
        `🧠 *Memória RAM Atual:* ${rssMb} MB (Heap: ${heapUsedMb} MB)\n` +
        `⚡ *Status:* Bot 100% otimizado e com cache zero!`
    );
  },
};
