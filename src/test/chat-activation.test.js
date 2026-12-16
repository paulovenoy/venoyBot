import assert from "node:assert/strict";
import { createServer } from "node:http";
import { EventEmitter, once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { onGroupParticipantsUpdate } from "../middlewares/onGroupParticipantsUpdate.js";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { getLiveSessionMessages, handleApiRequest, recordLiveMessage, setActiveSocket } from "../panel/api.js";
import { addVipUser, removeVipUser } from "../services/access-control.js";
import { bindSocietyContacts, getSavedContactDirectory, isSocietySender } from "../services/society-contacts.js";
import { deactivateGroup, isActiveGroup, setBotChatActive } from "../utils/database.js";

test("painel controla a ativação de grupos novos e contatos individuais", async (t) => {
  const groupId = "120363000000001234@g.us";
  const phoneId = "5511987654321@s.whatsapp.net";
  const lid = "987654321234567@lid";
  const directoryLid = "987654321234568@lid";
  const directoryPhone = "5511987654322@s.whatsapp.net";
  const memberLid = "987654321234569@lid";
  const memberPhone = "5511987654323@s.whatsapp.net";
  const vipLid = "987654321234570@lid";
  const vipPhone = "5511987654324@s.whatsapp.net";
  const avatar = "https://example.com/whatsapp-photo.jpg";
  const sent = [];
  const socket = {
    ev: new EventEmitter(),
    user: { id: "5511000000000:1@s.whatsapp.net" },
    groupFetchAllParticipating: async () => ({
      [groupId]: { subject: "Grupo novo", participants: [{ id: memberLid, phoneNumber: memberPhone }] },
    }),
    profilePictureUrl: async (id) => id === memberLid ? avatar : undefined,
    signalRepository: {
      lidMapping: {
        getPNsForLIDs: async (lids) => lids.includes(vipLid)
          ? [{ lid: vipLid, pn: vipPhone.replace("@", ":0@") }]
          : [],
      },
    },
    sendMessage: async (...args) => sent.push(args),
  };
  deactivateGroup(groupId);
  setBotChatActive(phoneId, true, lid);
  t.after(() => setBotChatActive(directoryPhone, true, directoryLid));
  addVipUser(vipPhone, "privado", "Nome dos Assinantes");
  t.after(() => removeVipUser(vipPhone));
  const folder = mkdtempSync(path.join(tmpdir(), "venoy-panel-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  bindSocietyContacts(socket, folder);
  socket.ev.emit("contacts.upsert", [{ id: directoryPhone, lid: directoryLid, name: "João da Agenda" }]);
  socket.ev.emit("contacts.update", [{ id: memberLid, notify: "Perfil do grupo" }]);
  setActiveSocket(socket);
  recordLiveMessage({ remoteJid: lid, remoteJidAlt: phoneId, pushName: "Contato", text: "Oi" });
  recordLiveMessage({ remoteJid: lid, fromMe: true, text: "Olá" });
  recordLiveMessage({ remoteJid: directoryLid, pushName: "Nome de perfil", text: "Oi" });
  recordLiveMessage({ remoteJid: memberLid, fromMe: true, text: "Mensagem enviada" });
  recordLiveMessage({ remoteJid: vipLid, fromMe: true, text: "Mensagem enviada" });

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
  const contacts = (await list()).filter((chat) => !chat.isGroup);
  assert.equal(contacts.find((chat) => chat.id === lid).name, "Contato");
  assert.equal(contacts.find((chat) => chat.id === lid).phone, "+55 (11) 98765-4321");
  assert.equal(contacts.find((chat) => chat.id === directoryLid).name, "João da Agenda");
  assert.equal(contacts.find((chat) => chat.id === directoryLid).phone, "+55 (11) 98765-4322");
  assert.equal(contacts.filter((chat) => chat.phone === "+55 (11) 98765-4322").length, 1);
  const member = contacts.find((chat) => chat.id === memberLid);
  assert.equal(member.name, "Perfil do grupo");
  assert.equal(member.phone, "+55 (11) 98765-4323");
  const picture = await fetch(new URL(member.avatarUrl, url), { redirect: "manual" });
  assert.equal(picture.status, 302);
  assert.equal(picture.headers.get("location"), avatar);
  const vip = contacts.find((chat) => chat.id === vipLid);
  assert.equal(vip.name, "Nome dos Assinantes");
  assert.equal(vip.phone, "+55 (11) 98765-4324");
  assert.equal((await (await update(directoryLid, false)).json()).active, false);
  assert.equal((await (await update(directoryPhone, true)).json()).active, true);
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

test("ignora quem tem Society no nome salvo, inclusive quando o perfil usa outro nome", async (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), "venoy-society-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const phoneId = "5511987654333@s.whatsapp.net";
  const lid = "987654321234333@lid";
  const groupId = "120363000000001333@g.us";
  const socket = { ev: new EventEmitter() };
  const keys = { get: async () => ({ "987654321234333_reverse": "5511987654333" }) };
  bindSocietyContacts(socket, folder, keys);
  const privateMessage = {
    key: { remoteJid: phoneId, id: "society-message" },
    pushName: "Nome de perfil",
    message: { conversation: "/menu" },
  };

  socket.ev.emit("contacts.update", [{ id: phoneId, notify: "Society no perfil" }]);
  assert.equal(await isSocietySender(socket, privateMessage), false);
  socket.ev.emit("contacts.upsert", [{ id: phoneId, name: "Equipe sOcIeTy" }]);
  const groupMessage = { key: { remoteJid: groupId, participant: lid } };
  assert.equal(await isSocietySender(socket, groupMessage), true);
  assert.equal(await isSocietySender(socket, { key: { remoteJid: phoneId, fromMe: true } }), false);

  await onMessagesUpsert({ socket, messages: [privateMessage], startProcess: Date.now() });
  assert.equal(getLiveSessionMessages(phoneId).length, 0);

  const reconnected = { ev: new EventEmitter() };
  bindSocietyContacts(reconnected, folder, keys);
  assert.equal(await isSocietySender(reconnected, privateMessage), true);
  reconnected.ev.emit("contacts.upsert", [{ id: phoneId, name: "Equipe Society", lid }]);
  reconnected.ev.emit("contacts.upsert", [{ id: phoneId, name: "Equipe" }]);
  assert.equal(getSavedContactDirectory(reconnected).get(lid).name, "Equipe");
  assert.equal(await isSocietySender(reconnected, privateMessage), false);
  assert.equal(await isSocietySender(reconnected, groupMessage), false);
});
