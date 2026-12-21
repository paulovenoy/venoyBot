import NodeCache from "node-cache";
import { storeBounded } from "../utils/bounded-cache.js";

const windowSeconds = 180;
const limit = 4096;
const replies = new NodeCache({ stdTTL: windowSeconds, maxKeys: limit });
const normalize = text => String(text || "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const cleanJid = jid => String(jid || "").replace(/:\d+@/, "@");

const provocations = [
  /\b(?:minha|tua|sua) chibata\b/,
  /\b(?:vo|vou) (?:bota|botar|colocar) (?:tu|voce|vc) (?:pra|para) mama[r]?\b/,
  /\b(?:ce|vc|voce|tu) nem goza(?:s)? ainda\b/,
  /\bhidrocefalia\b.*\bencher (?:o )?deserto\b/,
  /^(?:(?:vc|voce|tu|ce) (?:e|eh) (?:um[a]? )?|seu |sua )?(?:fdp|vsf|tnc|filh[oa] da puta|idiota|imbecil|babaca|otari[oa]|arrombad[oa]|cuzao)$/,
];

export function isHostileReply(text, config) {
  const normalized = normalize(text);
  if (provocations.some(pattern => pattern.test(normalized))) return true;
  const terms = config.useGlobal ? [...config.words, ...config.globalWords] : config.words;
  const padded = " " + normalized + " ";
  return terms.some(term => {
    const phrase = normalize(term);
    return phrase && padded.includes(" " + phrase + " ");
  });
}

export function trackReply({ group, sender, target, timestamp, revision }, now = Date.now() / 1000) {
  sender = cleanJid(sender);
  target = cleanJid(target);
  if (![sender, target].every(jid => /^\d+@(lid|s\.whatsapp\.net)$/.test(jid))
      || sender === target || !Number.isFinite(timestamp)
      || timestamp < now - windowSeconds || timestamp > now + 5) return null;
  const key = JSON.stringify([group, revision, ...[sender, target].sort()]);
  const previous = replies.get(key);
  if (previous && previous.sender !== sender && Math.abs(previous.timestamp - timestamp) <= windowSeconds) {
    replies.del(key);
    return [previous.sender, sender];
  }
  storeBounded(replies, key, { sender, timestamp }, limit);
  return null;
}

export async function removeModeratedMembers(socket, group, authors, isOwner) {
  const metadata = await socket.groupMetadata(group, { forceRefresh: true });
  const ids = [];
  for (const author of authors) {
    const member = metadata.participants.find(p =>
      [p.id, p.lid, p.phoneNumber].some(id => cleanJid(id) === author));
    if (!member || member.admin || !member.id) continue;
    const aliases = [member.id, member.lid, member.phoneNumber].filter(Boolean).map(cleanJid);
    if ([metadata.owner, socket.user?.id, socket.user?.lid].some(id => aliases.includes(cleanJid(id)))
        || isOwner({ userLid: member.id, userAlt: member.lid, userPhone: member.phoneNumber })) continue;
    ids.push(member.id);
  }
  if (!ids.length) return 0;
  const result = await socket.groupParticipantsUpdate(group, [...new Set(ids)], "remove");
  return result.filter(item => Number(item.status) === 200).length;
}
