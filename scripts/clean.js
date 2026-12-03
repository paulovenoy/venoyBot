/**
 * Limpeza manual do Venoy Bot.
 * Remove mídias temporárias, logs e caches gerados em execução.
 *
 * Uso: npm run clean
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEMP_DIR = path.join(ROOT, "assets", "temp");
const PROTECTED = new Set(["bot.pid", "wa-logs.txt", ".gitkeep"]);

function human(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${bytes} B`;
}

function cleanTemp() {
  let freed = 0;
  let removed = 0;
  if (!fs.existsSync(TEMP_DIR)) return { removed, freed };

  for (const entry of fs.readdirSync(TEMP_DIR, { withFileTypes: true })) {
    if (!entry.isFile() || PROTECTED.has(entry.name)) continue;
    const full = path.join(TEMP_DIR, entry.name);
    try {
      freed += fs.statSync(full).size;
      fs.unlinkSync(full);
      removed++;
    } catch {
      // arquivo em uso: ignora
    }
  }
  return { removed, freed };
}

function cleanLogs(dir) {
  let freed = 0;
  let removed = 0;
  if (!fs.existsSync(dir)) return { removed, freed };

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const sub = cleanLogs(path.join(dir, entry.name));
      freed += sub.freed;
      removed += sub.removed;
      continue;
    }
    if (!entry.name.endsWith(".log")) continue;
    const full = path.join(dir, entry.name);
    try {
      freed += fs.statSync(full).size;
      fs.unlinkSync(full);
      removed++;
    } catch {
      // ignora
    }
  }
  return { removed, freed };
}

const temp = cleanTemp();
const logs = cleanLogs(ROOT);

console.log(
  `Venoy Bot · limpeza concluída — ${temp.removed + logs.removed} arquivo(s), ${human(temp.freed + logs.freed)} liberados.`,
);
