import assert from "node:assert/strict";
import test from "node:test";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { setCachedGroupMetadata } from "../services/group-cache.js";
import { hasGroupAccess } from "../services/access-control.js";
import { getBotChatOverrides } from "../utils/database.js";

test("Apaga e avisa por palavrão sem comando, mesmo sem plano de grupo", async () => {
  const group = "120363000000177617@g.us";
  const sender = "765432109876543@lid";
  assert.equal(hasGroupAccess(group), false);
  assert.equal(getBotChatOverrides()[group], undefined);
  setCachedGroupMetadata(group, { id: group, participants: [{ id: sender }] });
  const sent = [];
  const socket = { sendMessage: async (jid, content) => sent.push({ jid, content }) };
  for (const [i, message] of [
    { conversation: "PORRA!" },
    { extendedTextMessage: { text: "pau no cu" } },
  ].entries()) {
    const key = { remoteJid: group, participant: sender, fromMe: false, id: "ofensa-" + i };
    await onMessagesUpsert({ socket, startProcess: Date.now(), messages: [
      { key, message, messageTimestamp: Math.floor(Date.now() / 1000) },
    ] });
    assert.deepEqual(sent.shift(), { jid: group, content: { delete: key } });
    assert.match(sent.shift()?.content.text, /palavrão/i);
  }
  assert.deepEqual(sent, []);
});
