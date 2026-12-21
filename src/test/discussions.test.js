import assert from "node:assert/strict";
import test from "node:test";
import { isHostileReply, removeModeratedMembers, trackReply } from "../services/discussions.js";

test("Reconhece provocações e expressões ensinadas ao grupo", () => {
  const config = { words: ["cabeça de vento"], globalWords: ["panaca"], useGlobal: false };
  for (const text of ["Vô bota tu pra mama ela", "Cê nem goza ainda mlk", "Sua cabeça de vento!"]) {
    assert.ok(isHostileReply(text, config));
  }
  for (const text of ["Ele tem hidrocefalia", "Para de chamar ele de idiota", "panaca", "mlk"]) {
    assert.equal(isHostileReply(text, config), false);
  }
});

test("Exige ofensas recíprocas recentes entre as mesmas contas no mesmo grupo", () => {
  const a = "1@lid", b = "2@lid", c = "3@lid";
  const record = (group, sender, target, timestamp) =>
    trackReply({ group, sender, target, timestamp }, 1000);
  assert.equal(record("g", a, b, 999), null);
  assert.equal(record("g", a, b, 1000), null);
  assert.equal(record("h", b, a, 1000), null);
  assert.equal(record("g", c, a, 1000), null);
  assert.equal(record("g", b, a, 700), null);
  assert.deepEqual(record("g", b, a, 1000), [a, b]);
});

test("Confere os cargos atuais e conta apenas remoções confirmadas", async () => {
  const socket = {
    groupMetadata: async () => ({ participants: [
      { id: "1@lid", admin: "admin" }, { id: "2@lid" }, { id: "3@lid" },
    ] }),
    groupParticipantsUpdate: async (group, ids, action) => {
      assert.deepEqual([group, ids, action], ["g", ["2@lid", "3@lid"], "remove"]);
      return [{ status: "403" }, { status: "200" }];
    },
  };
  assert.equal(await removeModeratedMembers(socket, "g", ["1@lid", "2@lid", "3@lid"], () => false), 1);
});
