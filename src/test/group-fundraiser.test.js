import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { DATABASE_DIR } from "../config.js";
import { checkChatAccess, isVipGroup, isVipUser } from "../services/access-control.js";
import { getDefaultAnnouncementMessage, runBroadcast } from "../services/broadcast.js";
import {
  createGroupContribution,
  createPixCharge,
  getGroupFundraiser,
  pollPendingPayments,
  stopPaymentPoller,
} from "../services/payment-atenaspay.js";
import { onMessagesUpsert } from "../middlewares/onMesssagesUpsert.js";
import { isActiveGroup } from "../utils/database.js";
import { dynamicCommand } from "../utils/dynamicCommand.js";

test("confirma contribuições isoladas por grupo e libera apenas ao atingir R$ 29,90", async (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "venoy-fundraiser-"));
  const files = /^(?:completed-payments|pending-payments|chat-activation|vip-groups|vip-users)\.json(?:\.tmp)?$/;
  const redirect = (file) => typeof file === "string" && path.dirname(file) === DATABASE_DIR
    && files.test(path.basename(file)) ? path.join(temp, path.basename(file)) : file;

  for (const method of ["existsSync", "readFileSync", "writeFileSync"]) {
    const original = fs[method];
    t.mock.method(fs, method, (file, ...args) => original(redirect(file), ...args));
  }
  const originalRename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => originalRename(redirect(from), redirect(to)));
  t.after(() => {
    stopPaymentPoller();
    fs.rmSync(temp, { recursive: true, force: true });
  });

  const transactions = new Map();
  t.mock.method(https, "request", (options, callback) => {
    const request = new EventEmitter();
    let payload;
    request.write = (body) => { payload = JSON.parse(body); };
    request.setTimeout = () => {};
    request.end = () => {
      let result;
      if (options.method === "POST") {
        const id = String(transactions.size + 1);
        const transaction = {
          id,
          amount: payload.amount,
          status: "pending",
          pix_copia_cola: "PIX-SIMULADO-" + id,
        };
        transactions.set(id, transaction);
        result = { success: true, transaction };
      } else {
        result = transactions.get(options.path.split("/").pop());
      }
      const response = new EventEmitter();
      response.statusCode = 200;
      callback(response);
      response.emit("data", JSON.stringify(result));
      response.emit("end");
    };
    return request;
  });

  const groupId = "1900000000000001@g.us";
  const otherGroupId = "1900000000000002@g.us";
  const userLid = "199999999900001@lid";
  const otherUser = "199999999900002@lid";
  const privateCharge = await createPixCharge({ plan: 1, userLid, remoteJid: userLid });
  assert.equal(privateCharge.amount, 6.99);
  const directGroupCharge = await createPixCharge({ plan: 3, userLid, remoteJid: userLid });
  assert.equal(directGroupCharge.amount, 29.90);

  const attemptedReplies = [];
  const dispatch = { remoteJid: groupId, userLid, prefix: "/", sendReply: async (text) => attemptedReplies.push(text) };
  await dynamicCommand({ ...dispatch, commandName: "s", fullMessage: "/s" });
  assert.equal(attemptedReplies.length, 0);

  const sentMessages = [];
  const socket = { sendMessage: async (jid, content) => sentMessages.push({ jid, ...content }) };
  const groupMessage = (id, message) => ({
    key: { remoteJid: groupId, participant: userLid, id },
    message,
  });
  await onMessagesUpsert({
    socket,
    messages: [
      groupMessage("plain-som", { conversation: "som" }),
      groupMessage("sticker-command", { conversation: "/s" }),
      groupMessage("text-som", { conversation: "/som" }),
      groupMessage("media-som", { videoMessage: { caption: "/som" } }),
    ],
    startProcess: Date.now(),
  });
  assert.equal(sentMessages.length, 2);
  for (const { jid, text } of sentMessages) {
    assert.equal(jid, groupId);
    assert.match(text, /BLOQUEADA NESTE GRUPO/);
    assert.match(text, /R\$ 29,90/);
    assert.match(text, /\/vakinha/);
    assert.match(text, /R\$ 6,99/);
  }
  assert.equal(transactions.size, 2, "O aviso não gera cobrança PIX");

  assert.equal((await checkChatAccess({ remoteJid: groupId, userLid, fromMe: true })).allowed, false);
  assert.equal((await checkChatAccess({ remoteJid: userLid, userLid })).allowed, false);
  await dynamicCommand({ ...dispatch, commandName: "vakinha", fullMessage: "/vakinha", args: [] });
  assert.match(attemptedReplies[0], /29,90/);

  await assert.rejects(createGroupContribution({ groupId, amountCents: 99, userLid }));
  await assert.rejects(createGroupContribution({ groupId, amountCents: 2950, userLid }));
  const first = await createGroupContribution({ groupId, amountCents: 1000, userLid });
  const second = await createGroupContribution({ groupId, amountCents: 1990, userLid: otherUser });
  assert.deepEqual(getGroupFundraiser(groupId), { paidCents: 0, missingCents: 2990, availableCents: 0 });
  await assert.rejects(createGroupContribution({ groupId, amountCents: 100, userLid }));
  assert.equal(getGroupFundraiser(otherGroupId).availableCents, 2990);

  transactions.get(first.transactionId).status = "paid";
  await pollPendingPayments();
  assert.equal(getGroupFundraiser(groupId).paidCents, 1000);
  assert.equal(isVipGroup(groupId), false);
  assert.equal(isVipUser(userLid), false);

  transactions.get(second.transactionId).status = "expired";
  await pollPendingPayments();
  assert.equal(getGroupFundraiser(groupId).availableCents, 1990);
  const replacement = await createGroupContribution({ groupId, amountCents: 1990, userLid: otherUser });
  transactions.get(replacement.transactionId).status = "paid";
  await Promise.all([pollPendingPayments(), pollPendingPayments()]);
  await pollPendingPayments();

  assert.equal(getGroupFundraiser(groupId).paidCents, 2990);
  assert.equal(isVipGroup(groupId), true);
  assert.equal(isActiveGroup(groupId), true);
  assert.equal(isVipGroup(otherGroupId), false);
  assert.equal((await checkChatAccess({ remoteJid: groupId, userLid: otherUser })).allowed, true);
  assert.equal((await checkChatAccess({ remoteJid: userLid, userLid })).allowed, false);
  assert.equal(isVipUser(otherUser), false);
  await assert.rejects(createGroupContribution({ groupId, amountCents: 100, userLid }));
});

test("o comunicado usa os novos valores e é enviado apenas aos grupos participantes", async () => {
  const group = "1900000000000001@g.us";
  const skipGroup = "1900000000000002@g.us";
  const sent = [];
  const socket = {
    groupFetchAllParticipating: async () => ({ [group]: {}, [skipGroup]: {} }),
    sendPresenceUpdate: async () => {},
    sendMessage: async (jid, message) => sent.push({ jid, ...message }),
  };
  const result = await runBroadcast({
    socket,
    targetType: "grupos",
    participatingGroupsOnly: true,
    skipGroupIds: new Set([skipGroup]),
    composingDelayMs: 0,
    minDelayMs: 0,
    maxDelayMs: 0,
  });

  assert.deepEqual(result, { total: 1, success: 1, failed: 0 });
  assert.deepEqual(sent, [{ jid: group, text: getDefaultAnnouncementMessage() }]);
  assert.match(sent[0].text, /6,99/);
  assert.match(sent[0].text, /29,90/);
  assert.match(sent[0].text, /\/vakinha/);
  assert.doesNotMatch(sent[0].text, /venoy\s*store/i);
});
