import assert from "node:assert/strict";
import test from "node:test";
import { findProfanity } from "../services/profanity.js";
import fs from "node:fs";
import { containsBadWordForGroup } from "../utils/database.js";
import antiSticker from "../commands/admin/anti-sticker.js";
import antipalavrao from "../commands/admin/antipalavrao.js";
import { isHostileReply, removeModeratedMembers, trackReply } from "../services/discussions.js";

test("Reconhece provocações e expressões ensinadas ao grupo", () => {
  const check = text => ({ matched: Boolean(findProfanity(text, ["cabeça de vento"])) });
  for (const text of ["Vô bota tu pra mama ela", "Cê nem goza ainda mlk", "Sua cabeça de vento!"]) {
    assert.ok(isHostileReply(text, check(text)));
  }
  for (const text of ["Ele tem hidrocefalia", "Para de chamar ele de idiota", "panaca", "mlk"]) {
    assert.equal(isHostileReply(text, check(text)), false);
  }
});

test("Vocabulário distribuído cobre gírias e palavras inteiras", () => {
  for (const text of ["FDP!", "gozou?", "mijou", "peito", "peitos", "só mija", "seu burro", "boquete"]) {
    assert.ok(findProfanity(text), text);
  }
  for (const text of ["respeito", "computador", "comprei frango", "o seu cachorro está bem"]) {
    assert.equal(findProfanity(text), null, text);
  }
});

test("Grupo antigo com lista exclusiva e discussão desligada recebe a regra permanente", t => {
  const group = "987654321@g.us";
  const read = fs.readFileSync;
  t.mock.method(fs, "readFileSync", (file, ...args) => {
    if (String(file).endsWith("bad-words-config.json")) {
      return JSON.stringify({ [group]: { discussions: false, active: false, words: ["termo local"], useGlobal: false } });
    }
    return read(file, ...args);
  });
  for (const word of ["fdp", "termo local"]) {
    const result = containsBadWordForGroup(group, word);
    assert.equal(result.config.active, false);
    assert.equal(result.config.discussions, true);
    assert.ok(isHostileReply(word, result));
  }
});

test("Comandos antigos de desligar informam a proteção permanente", async () => {
  const replies = [];
  await antiSticker.handle({ isGroup: true, args: ["sexual off"], sendSuccessReply: text => replies.push(text) });
  await antipalavrao.handle({ remoteJid: "123@g.us", fullArgs: "discussao off", sendReply: text => replies.push(text) });
  assert.equal(replies.length, 2);
  assert.ok(replies.every(text => text.includes("sempre ativ")));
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
