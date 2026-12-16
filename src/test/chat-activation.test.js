import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { onGroupParticipantsUpdate } from "../middlewares/onGroupParticipantsUpdate.js";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { handleApiRequest, recordLiveMessage, setActiveSocket } from "../panel/api.js";
import { deactivateGroup, isActiveGroup, setBotChatActive } from "../utils/database.js";

test("painel controla a ativação de grupos novos e contatos individuais", async (t) => {
  const groupId = "120363000000001234@g.us";
  const phoneId = "5511987654321@s.whatsapp.net";
  const lid = "987654321234567@lid";
  const sent = [];
  const socket = {
    user: { id: "5511000000000:1@s.whatsapp.net" },
    groupFetchAllParticipating: async () => ({ [groupId]: { subject: "Grupo novo" } }),
    sendMessage: async (...args) => sent.push(args),
  };
  deactivateGroup(groupId);
  setBotChatActive(phoneId, true, lid);
  setActiveSocket(socket);
  recordLiveMessage({ remoteJid: lid, remoteJidAlt: phoneId, pushName: "Contato", text: "Oi" });

  const server = createServer((req, res) => {
    void handleApiRequest(req, res, new URL(req.url, "http://localhost"));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    setActiveSocket(null);
    deactivateGroup(groupId);
    setBotChatActive(phoneId, true, lid);
    await new Promise((resolve) => server.close(resolve));
  });
  const url = `http://127.0.0.1:${server.address().port}/api/session/chats`;
  const list = async () => (await (await fetch(url)).json()).chats;
  const update = (id, active) => fetch(`${url}/${encodeURIComponent(id)}/activation`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ active }),
  });
  const receive = (remoteJid, text, key = {}) => onMessagesUpsert({
    socket,
    startProcess: Date.now(),
    messages: [{ key: { remoteJid, id: "test", ...key }, message: { conversation: text } }],
  });

  assert.equal((await list()).find((chat) => chat.id === groupId).isActive, false);
  await receive(groupId, "/on", { participant: phoneId });
  await onGroupParticipantsUpdate({ socket, remoteJid: groupId, action: "add", data: phoneId });
  assert.equal(isActiveGroup(groupId), false);
  assert.deepEqual(sent, []);

  assert.equal((await (await update(groupId, true)).json()).active, true);
  assert.equal(isActiveGroup(groupId), true);
  await onGroupParticipantsUpdate({ socket, remoteJid: groupId, action: "remove", data: socket.user.id });
  assert.equal(isActiveGroup(groupId), false);

  assert.equal((await (await update(phoneId, false)).json()).active, false);
  await receive(lid, "/menu", { remoteJidAlt: phoneId });
  assert.deepEqual(sent, []);
  assert.equal((await list()).find((chat) => chat.id === lid).isActive, false);
  assert.equal((await (await update(lid, true)).json()).active, true);
  assert.equal((await list()).find((chat) => chat.id === lid).isActive, true);
  assert.equal((await update(groupId, "false")).status, 400);
  assert.equal((await update("status@broadcast", true)).status, 400);
});
