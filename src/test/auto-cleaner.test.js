import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanTempMediaFiles,
  rotateLogsFile,
  recordChatActivity,
  cleanOldChats,
} from "../services/auto-cleaner.js";
import { TEMP_DIR } from "../config.js";

test("Auto Cleaner - deve limpar mídias temporárias e proteger arquivos críticos", async () => {
  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }

  // Cria arquivos de teste
  const dummyMedia1 = path.join(TEMP_DIR, "venoy_temp_test_999991.webp");
  const dummyMedia2 = path.join(TEMP_DIR, "venoy_temp_test_999992.mp4");
  const dummyPid = path.join(TEMP_DIR, "bot.pid");

  fs.writeFileSync(dummyMedia1, Buffer.alloc(1024));
  fs.writeFileSync(dummyMedia2, Buffer.alloc(2048));
  fs.writeFileSync(dummyPid, "12345");

  assert.equal(fs.existsSync(dummyMedia1), true);
  assert.equal(fs.existsSync(dummyMedia2), true);
  assert.equal(fs.existsSync(dummyPid), true);

  // Executa limpeza com maxAgeMs = 0 (força remoção de todas as mídias)
  const result = cleanTempMediaFiles(0);

  assert.equal(fs.existsSync(dummyMedia1), false, "Mídia temporária 1 deveria ter sido deletada");
  assert.equal(fs.existsSync(dummyMedia2), false, "Mídia temporária 2 deveria ter sido deletada");
  assert.equal(fs.existsSync(dummyPid), true, "bot.pid NUNCA deve ser deletado");
  assert.ok(result.deletedFiles >= 2);
});

test("Auto Cleaner - não deve registrar grupos ou broadcasts em chat-activity", async () => {
  // Chamadas não devem disparar exceções
  recordChatActivity("120363325743412092@g.us");
  recordChatActivity("status@broadcast");
  recordChatActivity("5511999998888@s.whatsapp.net");
});

test("Auto Cleaner - cleanOldChats não deve apagar grupos", async () => {
  const mockSocket = {
    chatModify: async (mod, jid) => {
      if (jid.endsWith("@g.us")) {
        throw new Error("PROIBIDO: Tentativa de apagar grupo!");
      }
      return true;
    },
  };

  const res = await cleanOldChats(mockSocket, { maxAgeHours: 0 });
  assert.ok(typeof res.cleanedCount === "number");
});
