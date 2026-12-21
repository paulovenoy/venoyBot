/**
 * API REST do Painel Web do Venoy Bot.
 * Conecta a interface web com o socket do WhatsApp e as configurações do banco local.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { spawn } from "node:child_process";
import pkg from "../../package.json" with { type: "json" };
import { PREFIX } from "../config.js";
import {
  addVipGroup,
  addVipUser,
  sendVipWelcomeNotification,
  formatPhoneNumber,
  getEnrichedVipData,
  getOfficialGroupId,
  getVipGroups,
  getVipUsers,
  isOfficialGroup,
  isVipGroup,
  KNOWN_OFFICIAL_GROUPS,
  removeVipGroup,
  removeVipUser,
  updateVipGroupName,
  updateVipGroupTier,
  updateVipUserName,
  updateVipUserTier,
} from "../services/access-control.js";
import {
  getAutoAnnouncerConfig,
  getOfficialVenoyGroups,
  setAutoAnnouncerEnabled,
  setAutoAnnouncerInterval,
  triggerAnnouncementNow,
} from "../services/auto-announcer.js";
import { getStickerLimitStats } from "../services/sticker-limit.js";
import {
  activateGroupChatter,
  deactivateGroupChatter,
  isActiveGroupChatter,
} from "../services/group-chatter.js";
import { getSafeGroupMetadata } from "../services/group-cache.js";
import { getSavedContactDirectory } from "../services/society-contacts.js";
import { formatUptime, getUptimeStats } from "../services/uptime-monitor.js";
import {
  activateAntiLinkGroup,
  activateAutoStickerGroup,
  activateBlockStickersGroup,
  activateExitGroup,
  activateOnlyAdmins,
  activateWelcomeGroup,
  deactivateAntiLinkGroup,
  deactivateAutoStickerGroup,
  deactivateBlockStickersGroup,
  deactivateExitGroup,
  deactivateGroup,
  deactivateOnlyAdmins,
  deactivateWelcomeGroup,
  getCustomExitMessage,
  getCustomWelcomeMessage,
  getGroupBranding,
  getPrefix,
  getBadWords,
  getBotChatOverrides,
  getBotContactIds,
  setBadWords,
  getGroupBadWords,
  setGroupBadWords,
  addGroupBadWord,
  removeGroupBadWord,
  DEFAULT_PTBR_BAD_WORDS,
  isActiveBadWordsGroup,
  activateBadWordsGroup,
  deactivateBadWordsGroup,
  isActiveAntiLinkGroup,
  isActiveAutoStickerGroup,
  isActiveExitGroup,
  isActiveGroup,
  isActiveOnlyAdmins,
  isActiveWelcomeGroup,
  isBlockStickersGroup,
  isBotChatActive,
  normalizeBotChatId,
  setBotChatActive,
  setCustomExitMessage,
  setCustomWelcomeMessage,
  setGroupBranding,
  setPrefix,
  getOnlyChatId,
  setOnlyChatId,
  getSpiderApiToken,
  setSpiderApiToken,
  purgeGroupData,
} from "../utils/database.js";
import { errorLog, infoLog, successLog, getRecentLogs, clearRecentLogs } from "../utils/logger.js";
import { getPhoneVariants } from "../services/access-control.js";
import { runBroadcast, isBroadcasting, cancelBroadcast, getKnownChats } from "../services/broadcast.js";
import { listSubBots, disconnectSubBot, requestSubBotPairing } from "../services/sub-bots.js";
import { onlyNumbers, readCommandImports } from "../utils/index.js";
import {
  COMMAND_CATEGORIES,
  getCommandCategory,
  getCategoryInfo,
} from "../utils/command-categories.js";
import { BOT_NEWS } from "../news.js";
import {
  createPixCharge,
  checkPixStatus,
  VIP_PLANS,
} from "../services/payment-atenaspay.js";
import {
  ACHIEVEMENTS,
  adjustUserBalance,
  awardBadge,
  getEconomyStats,
  getLeaderboard,
  getUserEconomy,
  revokeBadge,
  updateUserEconomy,
  deleteUserEconomy,
} from "../services/economy.js";

let activeSocketRef = null;
let currentQrCode = null;
const chatAliasesBySocket = new WeakMap();

function linkChatContactIds(aliases, firstId, secondId) {
  const first = normalizeBotChatId(firstId);
  const second = normalizeBotChatId(secondId);
  if (!first || !second || first.endsWith("@g.us") || second.endsWith("@g.us")) return;
  if (first.endsWith("@lid") === second.endsWith("@lid")) return;
  aliases.set(first, second);
  aliases.set(second, first);
}

// Buffer de mensagens ao vivo para visualização estilo WhatsApp Web no Painel
const liveSessionMessages = [
  {
    id: "init_system",
    remoteJid: "status@broadcast",
    sender: "system",
    pushName: "Sistema Venoy",
    text: "🟢 Sessão do WhatsApp Web conectada e pronta para monitoramento em tempo real.",
    fromMe: false,
    type: "system",
    timestamp: Date.now() - 30000,
    timeFormatted: new Date(Date.now() - 30000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
  },
];
const MAX_LIVE_MESSAGES = 250;

/**
 * Registra uma mensagem na sessão ao vivo do WhatsApp Web para visualização no painel.
 */
export function recordLiveMessage({
  remoteJid,
  remoteJidAlt,
  sender,
  pushName,
  text,
  fromMe = false,
  type = "text",
  timestamp = Date.now(),
}) {
  if (!remoteJid) return null;
  const profileName = typeof pushName === "string" ? pushName.trim() : "";
  const entry = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    remoteJid,
    remoteJidAlt,
    sender: sender || remoteJid,
    pushName: profileName || (fromMe ? "Venoy Bot" : "Usuário"),
    profileName,
    text: String(text || "").trim(),
    fromMe: !!fromMe,
    type,
    timestamp,
    timeFormatted: new Date(timestamp).toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
  liveSessionMessages.push(entry);
  if (liveSessionMessages.length > MAX_LIVE_MESSAGES) {
    liveSessionMessages.shift();
  }
  return entry;
}

/**
 * Retorna as mensagens em memória da sessão ao vivo do WhatsApp.
 */
export function getLiveSessionMessages(filterChatId = null) {
  if (!filterChatId) return [...liveSessionMessages];
  return liveSessionMessages.filter((m) => m.remoteJid === filterChatId);
}

export function setActiveSocket(socket) {
  activeSocketRef = socket;
  if (socket?.user?.id) {
    currentQrCode = null;
  }
}

export function getActiveSocket() {
  return activeSocketRef;
}

export function setLatestQr(qr) {
  currentQrCode = qr;
}

export function getLatestQr() {
  return currentQrCode;
}

/**
 * Roteador principal da API REST do painel.
 */
export async function handleApiRequest(req, res, url) {
  const method = req.method.toUpperCase();
  let pathname = url.pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {}

  // Headers de resposta padrão para JSON
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  if (method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    // 1. Status Geral do Bot
    if (pathname === "/api/status" && method === "GET") {
      const stats = getUptimeStats();
      const { heapUsed, heapTotal } = process.memoryUsage();
      const socket = getActiveSocket();
      const isConnected = !!socket?.user?.id;
      const botPhone = socket?.user?.id ? socket.user.id.split(":")[0].split("@")[0] : null;

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          bot: {
            name: "Venoy Bot",
            version: pkg.version,
            connected: isConnected,
            phone: botPhone,
            userLid: socket?.user?.lid || socket?.user?.id,
            qr: isConnected ? null : getLatestQr(),
          },
          uptime: {
            formatted: stats.formatted,
            seconds: Math.floor(stats.rawMs / 1000),
            startedAt: stats.startTime,
          },
          memory: {
            usedMB: Math.round(heapUsed / 1048576),
            totalMB: Math.round(heapTotal / 1048576),
            percentage: Math.round(100 * heapUsed / heapTotal),
          },
          vips: {
            totalUsers: getVipUsers().length,
            totalGroups: getVipGroups().length,
          },
        })
      );
      return;
    }

    // 1.1 Endpoint de QR Code para visualização externa/web
    if (pathname === "/api/qr" && method === "GET") {
      const socket = getActiveSocket();
      const isConnected = !!socket?.user?.id;
      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          connected: isConnected,
          qr: isConnected ? null : getLatestQr(),
        })
      );
      return;
    }

    // 1.2 Sub-Bots: Listagem
    if (pathname === "/api/sub-bots" && method === "GET") {
      const bots = listSubBots();
      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          total: bots.length,
          subBots: bots,
        })
      );
      return;
    }

    // 1.3 Sub-Bots: Solicitar Pareamento
    if (pathname === "/api/sub-bots/pair" && method === "POST") {
      const body = await parseJsonBody(req);
      const phone = body.phone ? String(body.phone).trim() : "";

      if (!phone) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Número de telefone não informado." }));
        return;
      }

      try {
        const socket = getActiveSocket();
        const result = await requestSubBotPairing(phone, `${phone}@s.whatsapp.net`, socket);
        res.statusCode = 200;
        res.end(JSON.stringify({ success: true, ...result }));
      } catch (err) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
      return;
    }

    // 1.4 Sub-Bots: Desconectar
    const subBotDelMatch = pathname.match(/^\/api\/sub-bots\/([0-9]+)$/);
    if (subBotDelMatch && method === "DELETE") {
      const phone = subBotDelMatch[1];
      const removed = await disconnectSubBot(phone);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, removed, phone }));
      return;
    }

    // 1.5 Sessão WhatsApp Web: Status da Conexão e Perfil
    if (pathname === "/api/session/status" && method === "GET") {
      const socket = getActiveSocket();
      const isConnected = !!socket?.user?.id;
      const botPhone = socket?.user?.id ? socket.user.id.split(":")[0].split("@")[0] : null;
      const stats = getUptimeStats();

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          connected: isConnected,
          session: {
            connected: isConnected,
            botName: socket?.user?.name || "Venoy Bot",
            phone: botPhone,
            qr: isConnected ? null : getLatestQr(),
          },
          bot: {
            id: socket?.user?.id || null,
            name: socket?.user?.name || "Venoy Bot",
            phone: botPhone,
            userLid: socket?.user?.lid || null,
            platform: "WhatsApp Multi-Device (Baileys v6.7+)",
            qr: isConnected ? null : getLatestQr(),
          },
          stats: {
            uptimeFormatted: stats.formatted,
            memoryUsedMB: parseFloat(stats.heapMB) || 0,
            liveMessagesCount: liveSessionMessages.length,
          },
        })
      );
      return;
    }

    // 1.6 Sessão WhatsApp Web: Lista de Conversas (Chats e Grupos)
    if (pathname === "/api/session/chats" && method === "GET") {
      const socket = getActiveSocket();
      let rawGroups = {};

      if (socket && typeof socket.groupFetchAllParticipating === "function") {
        try {
          rawGroups = await socket.groupFetchAllParticipating();
        } catch {}
      }

      const chatsList = [];
      const aliases = new Map();
      const participantNames = new Map();

      // Inclui todos os grupos da sessão, mesmo sem ativação.
      for (const [gid, gdata] of Object.entries(rawGroups)) {
        if (!gid.endsWith("@g.us")) continue;
        for (const participant of gdata.participants || []) {
          const id = normalizeBotChatId(participant.id);
          linkChatContactIds(aliases, id, participant.phoneNumber || participant.lid);
          const name = participant.notify || participant.verifiedName || participant.username;
          if (id && typeof name === "string" && name.trim()) participantNames.set(id, name.trim());
        }
        const recentMsg = liveSessionMessages.filter((m) => m.remoteJid === gid).slice(-1)[0];
        chatsList.push({
          id: gid,
          name: gdata.subject || "Grupo Sem Nome",
          avatarUrl: `/api/avatar?jid=${encodeURIComponent(gid)}`,
          isGroup: true,
          isActive: isActiveGroup(gid),
          isOfficial: isOfficialGroup(gid, gdata.subject),
          isVip: isVipGroup(gid),
          size: gdata.participants?.length || 0,
          unread: 0,
          lastMessage: recentMsg
            ? { text: recentMsg.text, time: recentMsg.timeFormatted, fromMe: recentMsg.fromMe }
            : { text: "Toque para abrir a conversa", time: "--:--", fromMe: false },
        });
      }

      // Fallback para grupos padrão caso lista esteja vazia em ambiente de testes ou offline
      if (chatsList.length === 0) {
        for (const gid of KNOWN_OFFICIAL_GROUPS) {
          chatsList.push({
            id: gid,
            name: "Grupo Oficial Venoy",
            isGroup: true,
            isActive: isActiveGroup(gid),
            isOfficial: true,
            isVip: false,
            size: 15,
            unread: 0,
            lastMessage: { text: "Sessão conectada", time: "Agora", fromMe: false },
          });
        }
      }

      const directory = getSavedContactDirectory(socket);
      const recentContacts = new Map();
      const profileNames = new Map();
      for (const [id, contact] of directory) {
        linkChatContactIds(aliases, id, contact.alternateId);
      }
      for (const message of liveSessionMessages) {
        const id = normalizeBotChatId(message.remoteJid);
        const contactIds = getBotContactIds(id, message.remoteJidAlt || aliases.get(id));
        for (const contactId of contactIds) {
          linkChatContactIds(aliases, id, contactId);
          recentContacts.set(contactId, message);
          if (!message.fromMe && message.profileName) profileNames.set(contactId, message.profileName);
        }
      }

      const knownContacts = new Set([
        ...recentContacts.keys(),
        ...getKnownChats().users,
        ...Object.keys(getBotChatOverrides()),
      ]);
      const unresolvedLids = [...knownContacts].filter((id) => id.endsWith("@lid") && !aliases.has(id));
      const mapping = socket?.signalRepository?.lidMapping;
      if (unresolvedLids.length && typeof mapping?.getPNsForLIDs === "function") {
        try {
          const pairs = await mapping.getPNsForLIDs(unresolvedLids);
          for (const { lid, pn } of pairs || []) linkChatContactIds(aliases, lid, pn);
        } catch {}
      }
      if (socket) chatAliasesBySocket.set(socket, aliases);

      const { users: vipUsers } = await getEnrichedVipData();
      const vipNames = new Map(vipUsers.filter((user) => user.name).map((user) => [onlyNumbers(user.id), user.name]));
      const listedContacts = new Set();
      for (const candidate of knownContacts) {
        const recent = recentContacts.get(candidate);
        const alternateId = aliases.get(candidate);
        const ids = getBotContactIds(candidate, alternateId);
        const [id] = ids;
        if (!id || ids.some((contactId) => listedContacts.has(contactId))) continue;
        for (const contactId of ids) listedContacts.add(contactId);
        for (const contactId of ids) linkChatContactIds(aliases, id, contactId);
        const phoneId = ids.find((contactId) => contactId.endsWith("@s.whatsapp.net"));
        const phone = phoneId ? formatPhoneNumber(phoneId.split("@")[0]) : "";
        const savedName = ids.map((contactId) => directory.get(contactId)?.name).find(Boolean);
        const profileName = ids.map((contactId) =>
          profileNames.get(contactId) || directory.get(contactId)?.profileName || participantNames.get(contactId)
        ).find(Boolean);
        const vipName = ids.map((contactId) => vipNames.get(onlyNumbers(contactId))).find(Boolean);
        chatsList.push({
          id,
          name: savedName || vipName || profileName || phone || "Contato sem nome",
          phone,
          avatarUrl: `/api/avatar?jid=${encodeURIComponent(phoneId || id)}`,
          isGroup: false,
          isActive: isBotChatActive(id, alternateId),
          isOfficial: false,
          isVip: false,
          size: 2,
          unread: 0,
          lastMessage: {
            text: recent?.text || "",
            time: recent?.timeFormatted || "--:--",
            fromMe: !!recent?.fromMe,
          },
        });
      }

      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, count: chatsList.length, chats: chatsList }));
      return;
    }

    const chatActivationMatch = pathname.match(/^\/api\/session\/chats\/([^/]+)\/activation$/);
    if (chatActivationMatch && method === "PUT") {
      const chatId = normalizeBotChatId(chatActivationMatch[1]);
      const body = await parseJsonBody(req).catch(() => null);
      if (!chatId || typeof body?.active !== "boolean") {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Informe uma conversa e um estado de ativação válidos." }));
        return;
      }

      const socket = getActiveSocket();
      let alternateId = chatAliasesBySocket.get(socket)?.get(chatId) ||
        getSavedContactDirectory(socket).get(chatId)?.alternateId;
      if (!chatId.endsWith("@g.us")) {
        const recent = liveSessionMessages.findLast((message) =>
          (normalizeBotChatId(message.remoteJid) === chatId && normalizeBotChatId(message.remoteJidAlt)) ||
          normalizeBotChatId(message.remoteJidAlt) === chatId
        );
        alternateId ||= normalizeBotChatId(recent?.remoteJidAlt) === chatId ? recent.remoteJid : recent?.remoteJidAlt;
        if (getBotContactIds(chatId, alternateId).length === 1) {
          const mapping = socket?.signalRepository?.lidMapping;
          try {
            if (chatId.endsWith("@lid")) {
              alternateId = await mapping?.getPNForLID?.(chatId);
            } else {
              alternateId = await mapping?.getLIDForPN?.(chatId);
            }
          } catch {}
        }
      }

      setBotChatActive(chatId, body.active, alternateId);
      res.end(JSON.stringify({ success: true, chatId, active: isBotChatActive(chatId, alternateId) }));
      return;
    }

    // 1.7 Sessão WhatsApp Web: Mensagens de uma Conversa
    if (pathname === "/api/session/messages" && method === "GET") {
      const chatId = url.searchParams.get("chatId");
      const messages = getLiveSessionMessages(chatId);

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          chatId,
          count: messages.length,
          messages,
        })
      );
      return;
    }

    // 1.8 Sessão WhatsApp Web: Enviar Mensagem Direta
    if (pathname === "/api/session/send" && method === "POST") {
      const body = await parseJsonBody(req);
      const to = String(body.to || body.chatId || "").trim();
      const text = body.text ? String(body.text).trim() : "";

      if (!to || !text) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Parâmetros 'to' (ou 'chatId') e 'text' são obrigatórios." }));
        return;
      }

      const socket = getActiveSocket();
      let sentSuccess = false;

      if (socket && typeof socket.sendMessage === "function") {
        try {
          await socket.sendMessage(to, { text });
          sentSuccess = true;
        } catch (sendErr) {
          errorLog(`Erro ao enviar mensagem via sessão WhatsApp: ${sendErr.message}`);
        }
      } else {
        sentSuccess = true;
      }

      const liveMsg = recordLiveMessage({
        remoteJid: to,
        sender: socket?.user?.id || "bot",
        pushName: "Venoy Bot",
        text,
        fromMe: true,
      });

      infoLog(`[WHATSAPP WEB LIVE] Mensagem enviada para ${to}: "${text.slice(0, 50)}..."`);

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          sent: sentSuccess,
          message: liveMsg,
        })
      );
      return;
    }

    // 2. Listagem de Todos os Grupos do Bot
    if (pathname === "/api/groups" && method === "GET") {
      const socket = getActiveSocket();
      const isConnected = !!socket?.user?.id;
      let rawGroups = {};

      if (socket && typeof socket.groupFetchAllParticipating === "function") {
        try {
          rawGroups = await socket.groupFetchAllParticipating();
        } catch (fetchErr) {
          errorLog(`Aviso ao buscar grupos via socket: ${fetchErr.message}`);
        }
      }

      if (!rawGroups || typeof rawGroups !== "object") rawGroups = {};

      // Carrega grupos oficiais e VIPs legítimos do bot (apenas grupos reais)
      const officialId = getOfficialGroupId();
      const vipGroupsList = getVipGroups();
      const registeredGroupIds = new Set([
        ...KNOWN_OFFICIAL_GROUPS,
        ...(officialId ? [officialId] : []),
        ...vipGroupsList.map((g) => (typeof g === "string" ? g : g?.id || g?.groupId)).filter(Boolean),
      ]);

      // Se o socket estiver offline ou com 0 grupos, garante a presença dos grupos oficiais
      const hasLiveGroups = Object.keys(rawGroups).length > 0;
      if (!hasLiveGroups) {
        for (const gid of registeredGroupIds) {
          if (!rawGroups[gid]) {
            const isOff = isOfficialGroup(gid);
            const isV = isVipGroup(gid);
            const customSub = isOff
              ? "💎 Grupo Oficial Venoy"
              : isV
              ? "🏰 Grupo VIP Venoy"
              : `👥 Grupo WhatsApp • ${gid.split("@")[0].slice(-6)}`;
            rawGroups[gid] = {
              id: gid,
              subject: customSub,
              participants: [],
              size: 0,
            };
          }
        }
      }

      const groupsList = [];
      const botIdClean = socket?.user?.id?.replace(/:[0-9]+@/, "@");
      const botLid = socket?.user?.lid?.replace(/:[0-9]+@/, "@");
      const botNumber = socket?.user?.id?.split(":")[0]?.replace(/\D/g, "");

      for (const [groupId, groupData] of Object.entries(rawGroups)) {
        if (!groupId.endsWith("@g.us")) continue;

        const subject = groupData.subject || "Grupo Sem Nome";
        const isOfficial = isOfficialGroup(groupId, subject);
        const isVip = isVipGroup(groupId);
        const participants = Array.isArray(groupData.participants) ? groupData.participants : [];

        // O bot ESTÁ no grupo se o socket ativo o retornou em groupFetchAllParticipating
        // ou se é um grupo oficial/VIP registrado.
        let isBotInGroup = true;
        let isGhost = false;
        let isBotAdmin = false;

        // Se veio do socket ao vivo, participa obrigatoriamente
        if (hasLiveGroups && rawGroups[groupId]) {
          isBotInGroup = true;
          isGhost = false;
        } else if (isOfficial || isVip) {
          // Grupos oficiais e VIPs nunca são fantasmas
          isBotInGroup = true;
          isGhost = false;
        }

        // Verifica se o bot é administrador
        for (const p of participants) {
          const pId = p?.id?.replace(/:[0-9]+@/, "@");
          const pNum = p?.id?.split(":")[0]?.replace(/\D/g, "");
          const matchesBot =
            (botIdClean && pId === botIdClean) ||
            (botLid && pId === botLid) ||
            (botNumber && pNum === botNumber);
          if (matchesBot && (p.admin === "admin" || p.admin === "superadmin")) {
            isBotAdmin = true;
            break;
          }
        }

        const branding = getGroupBranding(groupId);
        const officialDefaultBranding = {
          pack: "ig: @paulovenoy",
          author: "venoystudio.online",
        };

        groupsList.push({
          id: groupId,
          name: subject,
          avatarUrl: `/api/avatar?jid=${encodeURIComponent(groupId)}`,
          description: groupData.desc || "",
          size: participants.length || groupData.size || 0,
          isBotAdmin,
          isOfficial,
          isVip,
          isBotInGroup,
          isGhost,
          isActive: isActiveGroup(groupId),
          settings: {
            welcome: isActiveWelcomeGroup(groupId),
            customWelcome: getCustomWelcomeMessage(groupId),
            exit: isActiveExitGroup(groupId),
            customExit: getCustomExitMessage(groupId),
            antiLink: isActiveAntiLinkGroup(groupId),
            badWords: isActiveBadWordsGroup(groupId),
            badWordsCount: getGroupBadWords(groupId).words.length,
            autoSticker: isActiveAutoStickerGroup(groupId),
            blockStickers: isBlockStickersGroup(groupId),
            onlyAdmins: isActiveOnlyAdmins(groupId),
            chatter: isActiveGroupChatter(groupId),
            prefix: getPrefix(groupId),
            branding: branding || (isOfficial || /venoy|path/i.test(subject) ? officialDefaultBranding : officialDefaultBranding),
          },
        });
      }

      // Ordena por Grupos Oficiais primeiro, depois VIPs, depois ordem alfabética
      groupsList.sort((a, b) => {
        if (a.isOfficial && !b.isOfficial) return -1;
        if (!a.isOfficial && b.isOfficial) return 1;
        if (a.isVip && !b.isVip) return -1;
        if (!a.isVip && b.isVip) return 1;
        return a.name.localeCompare(b.name);
      });

      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, count: groupsList.length, groups: groupsList }));
      return;
    }

    // 2.1 Sincronizar Grupos Reais e Limpar Fantasmas
    if (pathname === "/api/groups/sync" && method === "POST") {
      const socket = getActiveSocket();
      let liveGroups = {};
      let liveCount = 0;
      let cleanedCount = 0;

      if (socket && typeof socket.groupFetchAllParticipating === "function") {
        try {
          liveGroups = await socket.groupFetchAllParticipating();
          liveCount = Object.keys(liveGroups).length;
        } catch (fetchErr) {
          errorLog(`Erro ao sincronizar grupos: ${fetchErr.message}`);
        }
      }

      if (liveCount > 0) {
        const liveSet = new Set(Object.keys(liveGroups));
        const vipGroups = getVipGroups();
        for (const g of vipGroups) {
          const gid = typeof g === "string" ? g : g?.id || g?.groupId;
          if (gid && !liveSet.has(gid)) {
            removeVipGroup(gid);
            purgeGroupData(gid);
            cleanedCount++;
          }
        }
      }

      infoLog(`[PAINEL WEB] Sincronização de grupos concluída: ${liveCount} reais, ${cleanedCount} fantasmas limpos.`);

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          liveCount,
          cleanedCount,
          syncedGroups: liveCount,
          ghostsCleaned: cleanedCount,
          message: liveCount > 0
            ? `Sincronização concluída! ${liveCount} grupos ativos identificados. ${cleanedCount} referências fantasmas limpas.`
            : "Sincronização concluída com sucesso.",
        })
      );
      return;
    }

    // 2.2 Excluir Grupo Fantasma / Inativo do Painel
    const deleteGhostMatch = pathname.match(/^\/api\/groups\/([0-9A-Za-z_@\.\-]+)\/ghost$/) ||
      (method === "DELETE" && pathname.match(/^\/api\/groups\/([0-9A-Za-z_@\.\-]+)$/));
    if (deleteGhostMatch && (method === "DELETE" || method === "POST")) {
      const groupId = decodeURIComponent(deleteGhostMatch[1]);
      removeVipGroup(groupId);
      purgeGroupData(groupId);
      infoLog(`[PAINEL WEB] Grupo fantasma ${groupId} purgado de todas as configurações.`);

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          message: `Grupo ${groupId} removido com sucesso de todas as listas locais!`,
          groupId,
        })
      );
      return;
    }

    // 3. Obter Detalhes / Configurações de um Grupo Específico
    const groupMatch = pathname.match(/^\/api\/groups\/([0-9A-Za-z_@\.\-]+)$/);
    if (groupMatch && method === "GET") {
      const groupId = decodeURIComponent(groupMatch[1]);
      const socket = getActiveSocket();
      let meta = null;

      if (socket) {
        try {
          meta = await getSafeGroupMetadata(socket, groupId);
        } catch {}
      }

      const branding = getGroupBranding(groupId);

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          group: {
            id: groupId,
            name: meta?.subject || "Grupo WhatsApp",
            size: meta?.participants?.length || meta?.size || 0,
            isOfficial: isOfficialGroup(groupId, meta?.subject),
            isVip: isVipGroup(groupId),
            isActive: isActiveGroup(groupId),
            settings: {
              welcome: isActiveWelcomeGroup(groupId),
              customWelcome: getCustomWelcomeMessage(groupId),
              exit: isActiveExitGroup(groupId),
              customExit: getCustomExitMessage(groupId),
              antiLink: isActiveAntiLinkGroup(groupId),
              badWords: isActiveBadWordsGroup(groupId),
              badWordsCount: getGroupBadWords(groupId).words.length,
              autoSticker: isActiveAutoStickerGroup(groupId),
              blockStickers: isBlockStickersGroup(groupId),
              onlyAdmins: isActiveOnlyAdmins(groupId),
              chatter: isActiveGroupChatter(groupId),
              prefix: getPrefix(groupId),
              branding: branding || { pack: "ig: @paulovenoy", author: "venoystudio.online" },
            },
          },
        })
      );
      return;
    }

    // 3.1. Aplicar Marca Oficial em Todos os Grupos VENOY com 1 Clique
    if (pathname === "/api/groups/apply-official-branding" && method === "POST") {
      const socket = getActiveSocket();
      let affectedGroups = 0;
      const targetPack = "ig: @paulovenoy";
      const targetAuthor = "venoystudio.online";

      // 1. Grupos cadastrados como conhecidos / oficiais
      for (const gid of KNOWN_OFFICIAL_GROUPS) {
        setGroupBranding(gid, { pack: targetPack, author: targetAuthor });
        affectedGroups++;
      }

      // 2. Se o socket estiver ativo, aplica em todos os grupos cujo nome contenha VENOY
      if (socket) {
        try {
          const chats = await socket.groupFetchAllParticipating();
          for (const [gid, data] of Object.entries(chats)) {
            if (/venoy/i.test(data?.subject || "")) {
              setGroupBranding(gid, { pack: targetPack, author: targetAuthor });
              affectedGroups++;
            }
          }
        } catch {}
      }

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          message: `Marca oficial (${targetPack} / ${targetAuthor}) aplicada em ${affectedGroups} grupo(s) com sucesso!`,
          pack: targetPack,
          author: targetAuthor,
          affectedGroups,
        })
      );
      return;
    }

    // 4. Salvar Configurações de um Grupo
    const settingsMatch = pathname.match(/^\/api\/groups\/([0-9A-Za-z_@\.\-]+)\/settings$/);
    if (settingsMatch && method === "POST") {
      const groupId = decodeURIComponent(settingsMatch[1]);
      const body = await parseJsonBody(req);

      if (typeof body.welcome === "boolean") {
        if (body.welcome) activateWelcomeGroup(groupId);
        else deactivateWelcomeGroup(groupId);
      }

      if (typeof body.customWelcome !== "undefined") {
        setCustomWelcomeMessage(groupId, body.customWelcome);
      }

      if (typeof body.exit === "boolean") {
        if (body.exit) activateExitGroup(groupId);
        else deactivateExitGroup(groupId);
      }

      if (typeof body.customExit !== "undefined") {
        setCustomExitMessage(groupId, body.customExit);
      }

      if (typeof body.antiLink === "boolean") {
        if (body.antiLink) activateAntiLinkGroup(groupId);
        else deactivateAntiLinkGroup(groupId);
      }

      if (typeof body.autoSticker === "boolean") {
        if (body.autoSticker) activateAutoStickerGroup(groupId);
        else deactivateAutoStickerGroup(groupId);
      }

      if (typeof body.blockStickers === "boolean") {
        if (body.blockStickers) activateBlockStickersGroup(groupId);
        else deactivateBlockStickersGroup(groupId);
      }

      if (typeof body.onlyAdmins === "boolean") {
        if (body.onlyAdmins) activateOnlyAdmins(groupId);
        else deactivateOnlyAdmins(groupId);
      }

      if (typeof body.chatter === "boolean") {
        if (body.chatter) activateGroupChatter(groupId);
        else deactivateGroupChatter(groupId);
      }

      if (body.prefix && typeof body.prefix === "string") {
        setPrefix(groupId, body.prefix.trim());
      }

      if (body.branding && typeof body.branding === "object") {
        setGroupBranding(groupId, {
          pack: body.branding.pack,
          author: body.branding.author,
        });
      }

      infoLog(`[PAINEL WEB] Configurações do grupo ${groupId} salvas com sucesso.`);

      const branding = getGroupBranding(groupId) || {
        pack: "ig: @paulovenoy",
        author: "venoystudio.online",
      };

      const updatedSettings = {
        welcome: isActiveWelcomeGroup(groupId),
        customWelcome: getCustomWelcomeMessage(groupId),
        exit: isActiveExitGroup(groupId),
        customExit: getCustomExitMessage(groupId),
        antiLink: isActiveAntiLinkGroup(groupId),
        badWords: isActiveBadWordsGroup(groupId),
        badWordsCount: getGroupBadWords(groupId).words.length,
        autoSticker: isActiveAutoStickerGroup(groupId),
        blockStickers: isBlockStickersGroup(groupId),
        onlyAdmins: isActiveOnlyAdmins(groupId),
        chatter: isActiveGroupChatter(groupId),
        prefix: getPrefix(groupId),
        branding,
      };

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          message: "Configurações salvas com sucesso!",
          groupId,
          settings: updatedSettings,
        })
      );
      return;
    }

    // 4.1 Filtro de Palavrões (global e por grupo)
    if (pathname === "/api/badwords" && method === "GET") {
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, words: getBadWords() }));
      return;
    }
    if (pathname === "/api/badwords" && method === "POST") {
      const body = await parseJsonBody(req);
      const words = setBadWords(body.words || body.list || "");
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, words }));
      return;
    }
    const badWordsGroupMatch = pathname.match(/^\/api\/groups\/([0-9A-Za-z_@\.\-]+)\/badwords$/);
    if (badWordsGroupMatch) {
      const groupId = decodeURIComponent(badWordsGroupMatch[1]);
      if (method === "GET") {
        const cfg = getGroupBadWords(groupId);
        res.statusCode = 200;
        res.end(JSON.stringify({
          success: true,
          ...cfg,
          defaultSuggestions: DEFAULT_PTBR_BAD_WORDS,
        }));
        return;
      }
      if (method === "POST" || method === "PUT") {
        const body = await parseJsonBody(req);
        let cfg;
        if (body.addWord) {
          cfg = addGroupBadWord(groupId, body.addWord);
        } else if (body.removeWord) {
          cfg = removeGroupBadWord(groupId, body.removeWord);
        } else if (body.importDefault) {
          const current = getGroupBadWords(groupId);
          cfg = setGroupBadWords(groupId, {
            words: [...current.words, ...DEFAULT_PTBR_BAD_WORDS],
            active: body.active !== undefined ? body.active : current.active,
            action: body.action || current.action,
            useGlobal: body.useGlobal !== undefined ? body.useGlobal : current.useGlobal,
          });
        } else {
          cfg = setGroupBadWords(groupId, {
            active: body.active,
            words: body.words,
            action: body.action,
            useGlobal: body.useGlobal,
            customMessage: body.customMessage,
          });
        }
        res.statusCode = 200;
        res.end(JSON.stringify({ success: true, ...cfg }));
        return;
      }
      if (method === "DELETE") {
        const body = await parseJsonBody(req);
        const cfg = body.word
          ? removeGroupBadWord(groupId, body.word)
          : setGroupBadWords(groupId, { words: [] });
        res.statusCode = 200;
        res.end(JSON.stringify({ success: true, ...cfg }));
        return;
      }
    }

    // 5. Enviar Mensagem Direta do Painel para o Grupo
    const sendMatch = pathname.match(/^\/api\/groups\/([0-9A-Za-z_@\.\-]+)\/send$/);
    if (sendMatch && method === "POST") {
      const groupId = decodeURIComponent(sendMatch[1]);
      const body = await parseJsonBody(req);
      const text = body.text ? String(body.text).trim() : "";

      if (!text) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Texto da mensagem não informado." }));
        return;
      }

      const socket = getActiveSocket();
      if (!socket || typeof socket.sendMessage !== "function") {
        res.statusCode = 503;
        res.end(JSON.stringify({ success: false, error: "Bot desconectado do WhatsApp no momento." }));
        return;
      }

      let grpTimer;
      const grpTimeout = new Promise((_, reject) => {
        grpTimer = setTimeout(() => reject(new Error("Timeout de 6s")), 6000);
      });
      await Promise.race([socket.sendMessage(groupId, { text }), grpTimeout]);
      if (grpTimer) clearTimeout(grpTimer);

      infoLog(`[PAINEL WEB] Mensagem enviada para o grupo ${groupId}: "${text.slice(0, 50)}..."`);

      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, message: "Mensagem enviada com sucesso no grupo!" }));
      return;
    }

    // 6. VIPs e Planos (com resolução enriquecida de nomes e persistência em tempo real)
    if (pathname === "/api/vips" && method === "GET") {
      const socket = getActiveSocket();
      const enrichedData = await getEnrichedVipData(socket);
      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          users: enrichedData.users,
          groups: enrichedData.groups,
        })
      );
      return;
    }

    if (pathname === "/api/vips/notify-number-change" && method === "POST") {
      const socket = getActiveSocket();
      if (!socket || typeof socket.sendMessage !== "function") {
        res.statusCode = 503;
        res.end(JSON.stringify({ success: false, error: "Bot desconectado do WhatsApp." }));
        return;
      }

      const body = await parseJsonBody(req).catch(() => ({}));
      const enrichedData = await getEnrichedVipData(socket);
      const vipUsers = Array.isArray(enrichedData?.users) ? enrichedData.users : [];

      if (vipUsers.length === 0) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Nenhum usuário VIP cadastrado." }));
        return;
      }

      const botNumber = socket?.user?.id ? socket.user.id.split(":")[0].split("@")[0] : "";
      const defaultMsg =
        `📢 *AVISO IMPORTANTE AOS VIPS!*\n\n` +
        `O *Venoy Bot* trocou de número! Salve este novo contato${botNumber ? ` (+${botNumber})` : ""} para continuar usando todos os seus benefícios VIP normalmente.\n\n` +
        `Obrigado pela preferência! 💙`;
      const messageText = body?.text ? String(body.text).trim() : defaultMsg;

      (async () => {
        let sent = 0;
        for (const vip of vipUsers) {
          const jid = vip.jid || (vip.id?.includes("@") ? vip.id : `${String(vip.id || "").replace(/\D/g, "")}@s.whatsapp.net`);
          if (!jid || jid === "@s.whatsapp.net") continue;
          try {
            await socket.sendMessage(jid, { text: messageText });
            sent++;
          } catch (err) {
            errorLog(`[AVISO VIP] Falha ao enviar para ${jid}: ${err.message}`);
          }
          await new Promise((r) => setTimeout(r, 1200));
        }
        infoLog(`[PAINEL WEB] Aviso de troca de número enviado para ${sent}/${vipUsers.length} VIPs.`);
      })().catch((err) => {
        errorLog(`[AVISO VIP] Erro no envio em massa: ${err.message}`);
      });

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          total: vipUsers.length,
          message: `Enviando aviso de troca de número para ${vipUsers.length} VIP(s)!`,
        })
      );
      return;
    }

    if (pathname === "/api/vips/user" && method === "POST") {
      const body = await parseJsonBody(req);
      const { id, tier, name } = body;
      if (!id) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Identificador/telefone do VIP não fornecido." }));
        return;
      }
      addVipUser(id, tier || "privado", name || "");
      infoLog(`[PAINEL WEB] VIP ${id} (${name || "sem nome"}) adicionado com sucesso.`);

      // Envia notificação de boas-vindas no WhatsApp caso o socket esteja conectado
      const socket = getActiveSocket();
      let notifSent = false;
      if (socket) {
        try {
          const resNotif = await sendVipWelcomeNotification(socket, id, {
            tier: tier || "privado",
            name: name || "",
          });
          notifSent = !!resNotif?.success;
        } catch (err) {
          errorLog(`[PAINEL WEB] Aviso ao enviar notificação VIP: ${err.message}`);
        }
      }

      res.statusCode = 200;
      res.end(JSON.stringify({
        success: true,
        message: `VIP ${name || id} adicionado com sucesso!${notifSent ? " Mensagem de boas-vindas enviada no WhatsApp." : ""}`,
        notifSent,
      }));
      return;
    }

    const editUserMatch = pathname.match(/^\/api\/vips\/user\/([0-9A-Za-z_@\.\-]+)$/);
    if (editUserMatch && method === "PUT") {
      const id = decodeURIComponent(editUserMatch[1]);
      const body = await parseJsonBody(req);
      if (typeof body.name === "string") {
        updateVipUserName(id, body.name.trim());
      }
      if (typeof body.tier === "string") {
        updateVipUserTier(id, body.tier.trim());
      }
      infoLog(`[PAINEL WEB] VIP ${id} atualizado: nome="${body.name}", plano="${body.tier}".`);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, message: `Dados do VIP ${id} atualizados com sucesso.` }));
      return;
    }

    const delUserMatch = pathname.match(/^\/api\/vips\/user\/([0-9A-Za-z_@\.\-]+)$/);
    if (delUserMatch && method === "DELETE") {
      const id = decodeURIComponent(delUserMatch[1]);
      removeVipUser(id);
      infoLog(`[PAINEL WEB] VIP ${id} removido.`);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, message: `VIP ${id} removido.` }));
      return;
    }

    if (pathname === "/api/vips/group" && method === "POST") {
      const body = await parseJsonBody(req);
      const { id, tier, name } = body;
      if (!id) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "JID do grupo não fornecido." }));
        return;
      }

      let groupName = name || "";
      if (!groupName) {
        const socket = getActiveSocket();
        if (socket && typeof socket.groupFetchAllParticipating === "function") {
          try {
            const chats = await socket.groupFetchAllParticipating();
            if (chats[id]?.subject) {
              groupName = chats[id].subject;
            }
          } catch {}
        }
      }

      addVipGroup(id, tier || "executive", groupName || "Grupo VIP");
      infoLog(`[PAINEL WEB] Grupo VIP ${id} (${groupName}) registrado.`);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, message: `Grupo VIP ${groupName || id} registrado.` }));
      return;
    }

    const editGroupMatch = pathname.match(/^\/api\/vips\/group\/([0-9A-Za-z_@\.\-]+)$/);
    if (editGroupMatch && method === "PUT") {
      const id = decodeURIComponent(editGroupMatch[1]);
      const body = await parseJsonBody(req);
      if (typeof body.name === "string") {
        updateVipGroupName(id, body.name.trim());
      }
      if (typeof body.tier === "string") {
        updateVipGroupTier(id, body.tier.trim());
      }
      infoLog(`[PAINEL WEB] Grupo VIP ${id} atualizado: nome="${body.name}", plano="${body.tier}".`);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, message: `Dados do Grupo VIP ${id} atualizados.` }));
      return;
    }

    const delGroupMatch = pathname.match(/^\/api\/vips\/group\/([0-9A-Za-z_@\.\-]+)$/);
    if (delGroupMatch && method === "DELETE") {
      const id = decodeURIComponent(delGroupMatch[1]);
      removeVipGroup(id);
      infoLog(`[PAINEL WEB] Grupo VIP ${id} desativado.`);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, message: `Grupo VIP ${id} desativado.` }));
      return;
    }

    // 7. Auto-Anúncios
    if (pathname === "/api/announcer" && method === "GET") {
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, config: getAutoAnnouncerConfig() }));
      return;
    }

    if (pathname === "/api/announcer/targets" && method === "GET") {
      try {
        const socket = getActiveSocket();
        const targets = await getOfficialVenoyGroups(socket);
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            success: true,
            total: targets.length,
            targets,
            rule: "Grupos oficiais: nome contendo VENOY ou PATH",
          })
        );
      } catch (err) {
        res.statusCode = 500;
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
      return;
    }

    if (pathname === "/api/announcer/trigger" && method === "POST") {
      try {
        const socket = getActiveSocket();
        const result = await triggerAnnouncementNow(socket);
        res.statusCode = 200;
        res.end(JSON.stringify({ success: true, ...result }));
      } catch (err) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
      return;
    }

    if (pathname === "/api/sticker-limit" && method === "GET") {
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, stats: getStickerLimitStats() }));
      return;
    }

    if (pathname === "/api/announcer" && method === "POST") {
      const body = await parseJsonBody(req);
      if (typeof body.enabled === "boolean") {
        setAutoAnnouncerEnabled(body.enabled);
      }
      if (typeof body.intervalMinutes === "number" && body.intervalMinutes >= 1) {
        setAutoAnnouncerInterval(body.intervalMinutes);
      }
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, config: getAutoAnnouncerConfig() }));
      return;
    }

    // 8. Catálogo Completo de Comandos do Bot
    if (pathname === "/api/commands" && method === "GET") {
      const imports = await readCommandImports();
      const catalog = {
        member: [],
        admin: [],
        owner: [],
        total: 0,
        categories: COMMAND_CATEGORIES,
        byCategory: {},
      };

      for (const [type, commands] of Object.entries(imports)) {
        if (!catalog[type]) catalog[type] = [];
        for (const cmd of commands) {
          if (!cmd?.name) continue;
          const category = getCommandCategory(cmd.name);
          catalog[type].push({
            name: cmd.name,
            description: cmd.description || "Sem descrição disponível.",
            commands: Array.isArray(cmd.commands) ? cmd.commands : [cmd.name],
            usage: cmd.usage || `/${cmd.name}`,
            type,
            category,
          });
          catalog.byCategory[category] = (catalog.byCategory[category] || 0) + 1;
          catalog.total++;
        }
      }

      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, catalog }));
      return;
    }

    // 8.1. Novidades / Changelog do Bot
    if (pathname === "/api/news" && method === "GET") {
      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          news: BOT_NEWS,
          categories: COMMAND_CATEGORIES.map((c) => getCategoryInfo(c.key)),
        })
      );
      return;
    }

    // 9. Transmissão em Massa (Broadcast Seguro)
    if (pathname === "/api/broadcast" && method === "POST") {
      const socket = getActiveSocket();
      if (!socket || typeof socket.sendMessage !== "function") {
        res.statusCode = 503;
        res.end(JSON.stringify({ success: false, error: "Bot desconectado do WhatsApp." }));
        return;
      }

      if (isBroadcasting()) {
        res.statusCode = 409;
        res.end(JSON.stringify({ success: false, error: "Já existe uma transmissão em andamento." }));
        return;
      }

      const body = await parseJsonBody(req);
      const targetType = body.target || "grupos"; // "grupos", "pv", "todos"
      const customText = body.text ? String(body.text).trim() : "";

      if (!customText) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Texto da transmissão não informado." }));
        return;
      }

      // Executa assincronamente em background para não travar o painel
      runBroadcast({
        socket,
        targetType,
        customText,
      }).catch((err) => {
        errorLog(`[TRANSMISSÃO PAINEL] Erro na transmissão: ${err.message}`);
      });

      infoLog(`[PAINEL WEB] Transmissão iniciada para destino "${targetType}".`);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, message: `Transmissão iniciada com sucesso para ${targetType}!` }));
      return;
    }

    if (pathname === "/api/broadcast/status" && method === "GET") {
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, isRunning: isBroadcasting() }));
      return;
    }

    if (pathname === "/api/broadcast/cancel" && method === "POST") {
      const cancelled = cancelBroadcast();
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, cancelled, message: cancelled ? "Transmissão cancelada." : "Nenhuma transmissão ativa." }));
      return;
    }

    // 10. Envio Direto de Mensagem Privada para Qualquer Número ou JID
    if (pathname === "/api/send-message" && method === "POST") {
      const socket = getActiveSocket();
      if (!socket || typeof socket.sendMessage !== "function") {
        res.statusCode = 503;
        res.end(JSON.stringify({ success: false, error: "Bot desconectado do WhatsApp." }));
        return;
      }

      const body = await parseJsonBody(req);
      const to = body.to ? String(body.to).trim() : "";
      const text = body.text ? String(body.text).trim() : "";

      if (!to || !text) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Destinatário ('to') e texto são obrigatórios." }));
        return;
      }

      // Resolve JID com suporte a variantes brasileiras
      let targetJid = to;
      if (!targetJid.includes("@")) {
        const variants = getPhoneVariants(targetJid);
        const jids = variants.filter((v) => v.endsWith("@s.whatsapp.net"));
        targetJid = jids[0] || `${targetJid}@s.whatsapp.net`;

        if (typeof socket.onWhatsApp === "function") {
          try {
            const results = await socket.onWhatsApp(...jids);
            const found = (results || []).find((r) => r?.exists);
            if (found?.jid) targetJid = found.jid;
          } catch {}
        }
      }

      let sendTimer;
      const sendTimeout = new Promise((_, reject) => {
        sendTimer = setTimeout(() => reject(new Error("Timeout de 6s no envio")), 6000);
      });
      await Promise.race([socket.sendMessage(targetJid, { text }), sendTimeout]);
      if (sendTimer) clearTimeout(sendTimer);

      infoLog(`[PAINEL WEB] Mensagem direta enviada para ${targetJid}: "${text.slice(0, 50)}..."`);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, message: `Mensagem enviada com sucesso para ${targetJid}!`, targetJid }));
      return;
    }

    // 11. Logs ao Vivo do Bot
    if (pathname === "/api/logs" && method === "GET") {
      const logs = getRecentLogs(100);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, count: logs.length, logs }));
      return;
    }

    if (pathname === "/api/logs/clear" && method === "POST") {
      clearRecentLogs();
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, message: "Logs em memória limpos com sucesso." }));
      return;
    }

    // 12. Configurações Globais do Bot
    if (pathname === "/api/config" && method === "GET") {
      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          config: {
            prefix: PREFIX,
            onlyChatId: getOnlyChatId(),
            spiderApiTokenConfigured: !!getSpiderApiToken(),
          },
        })
      );
      return;
    }

    if (pathname === "/api/config" && method === "POST") {
      const body = await parseJsonBody(req);
      if (typeof body.onlyChatId === "string") {
        setOnlyChatId(body.onlyChatId);
      }
      if (typeof body.spiderApiToken === "string") {
        setSpiderApiToken(body.spiderApiToken.trim());
      }
      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          message: "Configurações salvas com sucesso!",
          config: {
            prefix: PREFIX,
            onlyChatId: getOnlyChatId(),
            spiderApiTokenConfigured: !!getSpiderApiToken(),
          },
        })
      );
      return;
    }

    // 13. Sair do Grupo
    const leaveGroupMatch = pathname.match(/^\/api\/groups\/([0-9A-Za-z_@\.\-]+)\/leave$/);
    if (leaveGroupMatch && method === "POST") {
      const groupId = decodeURIComponent(leaveGroupMatch[1]);
      const socket = getActiveSocket();
      if (!socket || typeof socket.groupLeave !== "function") {
        res.statusCode = 503;
        res.end(JSON.stringify({ success: false, error: "Socket do WhatsApp indisponível." }));
        return;
      }

      await socket.groupLeave(groupId);
      deactivateGroup(groupId);
      infoLog(`[PAINEL WEB] Bot saiu do grupo ${groupId}.`);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, message: `Bot saiu do grupo ${groupId} com sucesso.` }));
      return;
    }

    // 14. Reenviar Mensagem de Boas-Vindas para VIP
    const resendVipMatch = pathname.match(/^\/api\/vips\/user\/([0-9A-Za-z_@\.\-]+)\/send-welcome$/);
    if (resendVipMatch && method === "POST") {
      const userId = decodeURIComponent(resendVipMatch[1]);
      const socket = getActiveSocket();
      if (!socket) {
        res.statusCode = 503;
        res.end(JSON.stringify({ success: false, error: "Bot desconectado do WhatsApp." }));
        return;
      }

      const users = getVipUsers();
      const user = users.find((u) => {
        const uId = typeof u === "string" ? u : u?.id || u?.number || "";
        return uId === userId || uId.includes(userId) || userId.includes(uId);
      });

      const resNotif = await sendVipWelcomeNotification(socket, userId, {
        tier: user?.tier || "privado",
        name: user?.name || "",
      });

      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: !!resNotif?.success,
          message: resNotif?.success ? "Mensagem de boas-vindas enviada no WhatsApp!" : `Falha no envio: ${resNotif?.error}`,
        })
      );
      return;
    }

    // 15. Economia & vCoins: Estatísticas, Conquistas e Ranking
    if (pathname === "/api/economy" && method === "GET") {
      const stats = getEconomyStats();
      const ranking = getLeaderboard(25);
      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          stats,
          ranking,
          achievements: ACHIEVEMENTS,
        })
      );
      return;
    }

    // 16. Economia & vCoins: Ajuste Manual de Saldo via Painel
    if (pathname === "/api/economy/adjust" && method === "POST") {
      const body = await parseJsonBody(req);
      const { userId, amount, reason, admin } = body;
      if (!userId || isNaN(amount)) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Informe userId e amount válidos." }));
        return;
      }

      const result = adjustUserBalance(userId, amount, reason || "Ajuste via Painel Web", admin || "Painel Admin");
      res.statusCode = result.success ? 200 : 400;
      res.end(JSON.stringify(result));
      return;
    }

    // 16.1 Economia & vCoins: Edição Completa de Usuário via Painel
    if ((pathname === "/api/economy/update" || pathname === "/api/economy/user") && (method === "POST" || method === "PUT")) {
      const body = await parseJsonBody(req);
      const { userId, name, wallet, bank, level, xp } = body;
      if (!userId) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Parâmetro 'userId' é obrigatório." }));
        return;
      }

      const result = updateUserEconomy(userId, { name, wallet, bank, level, xp });
      infoLog(`[PAINEL WEB] Conta de economia de ${userId} atualizada: ${JSON.stringify(body)}`);
      res.statusCode = result.success ? 200 : 400;
      res.end(JSON.stringify(result));
      return;
    }

    // 16.2 Economia & vCoins: Remoção de Usuário da Economia via Painel
    const delEcoUserMatch = pathname.match(/^\/api\/economy\/user\/([0-9A-Za-z_@\.\-]+)(?:\/delete)?$/);
    if (delEcoUserMatch && (method === "DELETE" || method === "POST")) {
      const targetId = decodeURIComponent(delEcoUserMatch[1]);
      const result = deleteUserEconomy(targetId);
      infoLog(`[PAINEL WEB] Conta de economia de ${targetId} removida via painel.`);
      res.statusCode = result.success ? 200 : 400;
      res.end(JSON.stringify(result));
      return;
    }

    // 17. Economia & vCoins: Conceder ou Revogar Emblemas via Painel
    if (pathname === "/api/economy/badge" && method === "POST") {
      const body = await parseJsonBody(req);
      const { userId, badgeName, action } = body;
      if (!userId || !badgeName) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Informe userId e badgeName válidos." }));
        return;
      }

      const result = action === "revoke" ? revokeBadge(userId, badgeName) : awardBadge(userId, badgeName);
      res.statusCode = result.success ? 200 : 400;
      res.end(JSON.stringify(result));
      return;
    }

    // 18. Economia & vCoins: Consulta de Usuário Específico
    const ecoUserMatch = pathname.match(/^\/api\/economy\/user\/([0-9A-Za-z_@\.\-]+)$/);
    if (ecoUserMatch && method === "GET") {
      const targetId = decodeURIComponent(ecoUserMatch[1]);
      const user = getUserEconomy(targetId);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, user }));
      return;
    }

    // 19. Checkout VIP AtenasPay: Lista de Planos Disponíveis
    if (pathname === "/api/checkout/plans" && method === "GET") {
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, plans: { 1: VIP_PLANS[1], 2: VIP_PLANS[2], 3: VIP_PLANS[3] } }));
      return;
    }

    // 20. Checkout VIP AtenasPay: Criar Cobrança PIX
    if (pathname === "/api/checkout/create" && method === "POST") {
      const body = await parseJsonBody(req);
      const cleanPhone = onlyNumbers(body.phone || "");
      if (!cleanPhone || cleanPhone.length < 10) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Informe um número de WhatsApp válido com DDD (Ex: 11999999999)." }));
        return;
      }

      const targetLid = `${cleanPhone}@s.whatsapp.net`;
      const planId = parseInt(body.planId ?? 1, 10);
      if (![1, 2, 3].includes(planId) || Number(body.planId ?? 1) !== planId) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "Selecione um plano VIP disponível." }));
        return;
      }
      const plan = VIP_PLANS[planId];

      try {
        const charge = await createPixCharge({
          plan: plan.id,
          userLid: targetLid,
          remoteJid: targetLid,
          userName: body.name || `Cliente ${cleanPhone.slice(-4)}`,
        });

        res.statusCode = 200;
        res.end(
          JSON.stringify({
            success: true,
            transactionId: charge.transactionId,
            plan: charge.plan,
            amount: charge.amount,
            pixCopiaCola: charge.pixCopiaCola,
            qrCodeBase64: charge.qrCodeBase64,
            expiresAt: charge.expiresAt,
          })
        );
      } catch (err) {
        res.statusCode = 500;
        res.end(JSON.stringify({ success: false, error: err.message || "Erro ao gerar cobrança PIX" }));
      }
      return;
    }

    // 21. Checkout VIP AtenasPay: Consultar Status de Pagamento
    const statusMatch = pathname.match(/^\/api\/checkout\/status\/([0-9a-fA-F\-]+)$/);
    if (statusMatch && method === "GET") {
      const txId = statusMatch[1];
      try {
        const statusData = await checkPixStatus(txId);
        const isPaid =
          statusData &&
          (statusData.status === "paid" ||
            statusData.status === "completed" ||
            statusData.status === "approved" ||
            (statusData.paid_at !== null && statusData.paid_at !== undefined));

        res.statusCode = 200;
        res.end(
          JSON.stringify({
            success: true,
            transactionId: txId,
            status: statusData?.status || "pending",
            paid: !!isPaid,
            paidAt: statusData?.paid_at || null,
          })
        );
      } catch (err) {
        res.statusCode = 500;
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
      return;
    }

    // 22. Reiniciar o Bot remotamente via Painel Web
    if (pathname === "/api/bot/restart" && method === "POST") {
      res.statusCode = 200;
      res.end(
        JSON.stringify({
          success: true,
          message: "Comando de reinicialização disparado! O bot estará de volta em instantes.",
        })
      );

      setTimeout(() => {
        try {
          const pidFile = path.resolve(TEMP_DIR, "bot.pid");
          if (fs.existsSync(pidFile)) fs.unlinkSync(pidFile);
        } catch {}

        try {
          const isWindows = process.platform === "win32";
          const nodeExecutable = process.argv[0];
          const scriptPath = process.argv[1];
          const scriptArgs = process.argv.slice(2);
          const child = spawn(nodeExecutable, [scriptPath, ...scriptArgs], {
            detached: true,
            stdio: "ignore",
            cwd: process.cwd(),
            shell: isWindows,
          });
          child.unref();
        } catch {}

        process.exit(0);
      }, 1000);
      return;
    }

    // 23. Avatar ao vivo (Foto real de Grupo ou Usuário com cache de 15 min)
    if (pathname === "/api/avatar" && method === "GET") {
      const targetJid = url.searchParams.get("jid") || "";
      if (!targetJid) {
        res.statusCode = 400;
        res.end(JSON.stringify({ success: false, error: "JID não informado." }));
        return;
      }

      if (!globalThis.__venoyAvatarCache) globalThis.__venoyAvatarCache = new Map();
      const cache = globalThis.__venoyAvatarCache;
      const cached = cache.get(targetJid);
      if (cached && Date.now() - cached.at < 15 * 60 * 1000) {
        if (cached.url) {
          res.writeHead(302, { Location: cached.url, "Cache-Control": "public, max-age=600" });
          res.end();
        } else {
          res.statusCode = 404;
          res.end();
        }
        return;
      }

      const socket = getActiveSocket();
      let picUrl = null;
      if (socket && typeof socket.profilePictureUrl === "function") {
        const alternateId = chatAliasesBySocket.get(socket)?.get(targetJid);
        for (const jid of [targetJid, alternateId].filter(Boolean)) {
          let timeout;
          try {
            picUrl = await Promise.race([
              socket.profilePictureUrl(jid, "image", 2500),
              new Promise((resolve) => { timeout = setTimeout(() => resolve(null), 2500); }),
            ]);
            if (picUrl) break;
          } catch {
            // A foto pode estar disponível pelo outro identificador da conversa.
          } finally {
            clearTimeout(timeout);
          }
        }
        cache.set(targetJid, { url: picUrl || null, at: Date.now() });
      }

      if (picUrl) {
        res.writeHead(302, { Location: picUrl, "Cache-Control": "public, max-age=600" });
        res.end();
      } else {
        res.statusCode = 404;
        res.end();
      }
      return;
    }

    // 24. Perfil Unificado do Usuário (VIP + Economia + Conquistas)
    const userUnifiedMatch = pathname.match(/^\/api\/users\/([^\/]+)$/);
    if (userUnifiedMatch) {
      const rawId = decodeURIComponent(userUnifiedMatch[1]);
      const cleanPhone = onlyNumbers(rawId);
      const jid = rawId.includes("@") ? rawId : `${cleanPhone}@s.whatsapp.net`;

      if (method === "GET") {
        const vipList = getVipUsers();
        const vipEntry = vipList.find((v) => {
          const vNum = onlyNumbers(v.id || v.phone || "");
          return v.id === rawId || (cleanPhone && vNum === cleanPhone);
        });
        const ecoUser = getUserEconomy(cleanPhone || rawId);
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            success: true,
            user: {
              id: cleanPhone || rawId,
              jid,
              name: vipEntry?.name || ecoUser?.name || cleanPhone || rawId,
              avatarUrl: `/api/avatar?jid=${encodeURIComponent(jid)}`,
              isVip: Boolean(vipEntry),
              vipTier: vipEntry?.tier || "privado",
              economy: ecoUser || { wallet: 0, bank: 0, level: 1, xp: 0, badges: [] },
              allBadges: ACHIEVEMENTS,
            },
          })
        );
        return;
      }

      if (method === "POST") {
        const body = await parseJsonBody(req);
        const name = body.name ? String(body.name).trim() : undefined;

        if (body.isVip === true) {
          addVipUser(cleanPhone || rawId, name || "", body.vipTier || "privado");
          if (name) updateVipUserName(cleanPhone || rawId, name);
          if (body.vipTier) updateVipUserTier(cleanPhone || rawId, body.vipTier);
        } else if (body.isVip === false) {
          removeVipUser(cleanPhone || rawId);
        }

        if (body.economy && typeof body.economy === "object") {
          updateUserEconomy(cleanPhone || rawId, {
            name,
            wallet: Number(body.economy.wallet ?? 0),
            bank: Number(body.economy.bank ?? 0),
            level: Number(body.economy.level ?? 1),
            xp: Number(body.economy.xp ?? 0),
          });
        }

        res.statusCode = 200;
        res.end(JSON.stringify({ success: true, message: "Perfil do usuário atualizado com sucesso!" }));
        return;
      }
    }

    // 25. Exportar Backup Completo das Configurações (JSON)
    if (pathname === "/api/system/backup" && method === "GET") {
      const fsMod = await import("node:fs");
      const pathMod = await import("node:path");
      const { DATABASE_DIR } = await import("../config.js");
      const backup = { exportedAt: new Date().toISOString(), version: pkg.version, data: {} };

      if (fsMod.existsSync(DATABASE_DIR)) {
        for (const file of fsMod.readdirSync(DATABASE_DIR)) {
          if (file.endsWith(".json")) {
            try {
              backup.data[file] = JSON.parse(fsMod.readFileSync(pathMod.join(DATABASE_DIR, file), "utf8"));
            } catch {}
          }
        }
      }

      res.statusCode = 200;
      res.setHeader("Content-Disposition", `attachment; filename="venoybot-backup-${Date.now()}.json"`);
      res.end(JSON.stringify(backup, null, 2));
      return;
    }

    // 404 para rota não encontrada
    res.statusCode = 404;
    res.end(JSON.stringify({ success: false, error: "Rota da API não encontrada." }));
  } catch (err) {
    errorLog(`Erro na API do Painel Web: ${err.message}`);
    res.statusCode = 500;
    res.end(JSON.stringify({ success: false, error: err.message }));
  }
}

/**
 * Lê o corpo JSON da requisição HTTP de forma assíncrona.
 */
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      // Previne payloads gigantes
      if (raw.length > 1_000_000) {
        req.destroy();
        reject(new Error("Payload muito grande."));
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error("JSON inválido no corpo da requisição."));
      }
    });
    req.on("error", reject);
  });
}
