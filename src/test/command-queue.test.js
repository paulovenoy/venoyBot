import test from "node:test";
import assert from "node:assert/strict";
import {
  checkUserCooldown,
  applyUserCooldown,
  isUserExempt,
  enqueueCommand,
} from "../services/command-queue.js";
import { OWNER_LID } from "../config.js";

test("Command Queue - Execução lisa e instantânea sem delays", () => {
  const userA = "5511999990001@lid";
  const userB = "5511999990002@lid";

  // Ambos estão liberados para respostas instantâneas
  assert.equal(checkUserCooldown(userA).allowed, true);
  assert.equal(checkUserCooldown(userB).allowed, true);

  // Cooldown zerado para fluidez máxima
  const appliedSec = applyUserCooldown(userA);
  assert.equal(appliedSec, 0, "Delay zerado para resposta fluida e lisa");

  const statusA = checkUserCooldown(userA);
  const statusB = checkUserCooldown(userB);

  assert.equal(statusA.allowed, true, "Usuário A deve estar 100% liberado sem delay");
  assert.equal(statusB.allowed, true, "Usuário B deve estar 100% liberado");
});

test("Command Queue - Dono do bot deve ser isento de cooldown", () => {
  assert.equal(isUserExempt(OWNER_LID), true, "Dono do bot deve ser isento");
  assert.equal(isUserExempt("5521964873131@s.whatsapp.net"), true, "Novo número do dono deve ser isento");
  assert.equal(isUserExempt("21964873131"), true, "Novo número sem DDI deve ser isento");
});

test("Command Queue - Enfileiramento sequencial de comandos por chat", async () => {
  const executionOrder = [];
  const testJid = "120363999999999999@g.us";

  const p1 = enqueueCommand(testJid, async () => {
    await new Promise((r) => setTimeout(r, 20));
    executionOrder.push(1);
    return "done1";
  });

  const p2 = enqueueCommand(testJid, async () => {
    executionOrder.push(2);
    return "done2";
  });

  const [res1, res2] = await Promise.all([p1, p2]);

  assert.equal(res1, "done1");
  assert.equal(res2, "done2");
  assert.deepEqual(executionOrder, [1, 2], "Os comandos devem rodar em ordem sequencial sem colisão");
});
