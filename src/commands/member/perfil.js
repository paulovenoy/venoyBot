/**
 * Comando de Perfil de Elite do Venoy Bot.
 * Exibe o cartão visual com foto, nome real, cargo, nível, barra de progresso, vCoins, ranking e galeria de conquistas.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { ASSETS_DIR, PREFIX } from "../../config.js";
import { getProfileImageData } from "../../services/baileys.js";
import { getSafeGroupMetadata } from "../../services/group-cache.js";
import { isBotOwner } from "../../middlewares/index.js";
import { isVipUser } from "../../services/access-control.js";
import {
  ACHIEVEMENTS,
  checkAndAwardBadges,
  generateProgressBar,
  getUserEconomy,
  getUserRankPosition,
  getXpForNextLevel,
  normalizeUserKey,
  sanitizeUserName,
} from "../../services/economy.js";
import { isGroup, onlyNumbers } from "../../utils/index.js";

export default {
  name: "perfil",
  description: "Exibe o cartão de perfil detalhado com nome real, vCoins, nível, XP, cargo e conquistas.",
  commands: ["perfil", "profile", "card", "meuperfil"],
  usage: `${PREFIX}perfil (ou marque/responda alguém)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    socket,
    remoteJid,
    userLid,
    userAlt,
    userPhone,
    replyLid,
    fromMe,
    pushName,
    webMessage,
    sendWaitReact,
    sendSuccessReact,
  }) => {
    await sendWaitReact().catch(() => {});

    // Identifica o alvo
    let targetId = userLid;
    let targetPhone = userPhone || userAlt;

    const mentionedJid =
      webMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

    if (mentionedJid) {
      targetId = mentionedJid;
      targetPhone = mentionedJid;
    } else if (replyLid) {
      targetId = replyLid;
      targetPhone = replyLid;
    } else if (args && args[0] && onlyNumbers(args[0]).length >= 8) {
      const num = onlyNumbers(args[0]);
      targetId = `${num}@s.whatsapp.net`;
      targetPhone = targetId;
    }

    const cleanUserKey = normalizeUserKey(targetPhone || targetId);
    const resolvedName = targetId === userLid ? pushName : "";

    // Identificação de Cargo/Patente
    const isOwner = isBotOwner({ userLid: targetId, userPhone: targetPhone, fromMe: targetId === userLid && fromMe });
    const isVip = isVipUser(targetId, targetPhone) || isVipUser(cleanUserKey);
    let isAdminGroup = false;

    if (isGroup(remoteJid) && socket) {
      try {
        const groupMetadata = await getSafeGroupMetadata(socket, remoteJid);
        const participant = groupMetadata?.participants?.find(
          (p) => normalizeUserKey(p.id) === cleanUserKey
        );
        if (participant?.admin) {
          isAdminGroup = true;
        }
      } catch {}
    }

    // Atualiza e concede conquistas pendentes
    checkAndAwardBadges(cleanUserKey, { isVip });
    const eco = getUserEconomy(cleanUserKey, resolvedName);
    const rankPos = getUserRankPosition(cleanUserKey);

    const currentXp = eco.xp || 0;
    const currentLvl = eco.level || 1;
    const nextLvlXp = getXpForNextLevel(currentLvl);
    const prevLvlXp = (currentLvl - 1) * (currentLvl - 1) * 100;
    const xpInLevel = Math.max(0, currentXp - prevLvlXp);
    const xpNeededForLevel = Math.max(1, nextLvlXp - prevLvlXp);
    const progressBar = generateProgressBar(xpInLevel, xpNeededForLevel, 10);

    let roleTitle = "💎 Membro da Comunidade";
    if (isOwner) {
      roleTitle = "👑 Fundador & Dono Supremo";
    } else if (isVip) {
      roleTitle = "🌟 Membro VIP Exclusivo";
    } else if (isAdminGroup) {
      roleTitle = "🛡️ Administrador do Grupo";
    }

    const netWorth = (eco.wallet || 0) + (eco.bank || 0);
    const displayName = sanitizeUserName(eco.name, cleanUserKey);

    // Contagem e galeria de conquistas
    const userBadges = eco.badges && eco.badges.length > 0 ? eco.badges : ["🪙 Pioneiro"];
    const totalAchievements = ACHIEVEMENTS.length;
    const unlockedCount = userBadges.length;

    // Ícones em destaque
    const badgeIcons = userBadges.map((b) => {
      const match = b.match(/^([^\w\s]+)/);
      return match ? match[1] : "🏅";
    }).join(" ");

    // Busca foto de perfil com fallback seguro
    let profilePicUrl = `${ASSETS_DIR}/images/default-user.png`;
    try {
      const { profileImage } = await getProfileImageData(socket, targetId);
      if (profileImage) {
        profilePicUrl = profileImage;
      }
    } catch {
      profilePicUrl = `${ASSETS_DIR}/images/default-user.png`;
    }

    const dateFormatted = new Date(eco.createdAt || Date.now()).toLocaleDateString("pt-BR");

    const caption =
      `╔━━━━━━━━━━━━━━━━━━━━━━━━╗\n` +
      `║      🪪 *CARTÃO DE PERFIL VENOY*     ║\n` +
      `╚━━━━━━━━━━━━━━━━━━━━━━━━╝\n\n` +
      `👤 *Nome:* ${displayName}\n` +
      `📱 *WhatsApp:* @${cleanUserKey}\n` +
      `🎖️ *Cargo:* ${roleTitle}\n` +
      `🏷️ *Título:* _${eco.title || "Iniciante"}_\n\n` +
      `⚡ *PROGRESSÃO & EXPERIÊNCIA:*\n` +
      `├ 🆙 *Nível:* ${currentLvl}\n` +
      `├ 📊 *Progresso:* ${progressBar}\n` +
      `└ ✨ *XP:* ${currentXp.toLocaleString("pt-BR")} / ${nextLvlXp.toLocaleString("pt-BR")} XP\n\n` +
      `💰 *PATRIMÔNIO (vCoins):*\n` +
      `├ 💵 *Carteira:* 🪙 ${(eco.wallet || 0).toLocaleString("pt-BR")} vCoins\n` +
      `├ 🏦 *No Cofre:* 🪙 ${(eco.bank || 0).toLocaleString("pt-BR")} / ${eco.bankLimit.toLocaleString("pt-BR")}\n` +
      `├ 💎 *Fortuna Total:* 🪙 ${netWorth.toLocaleString("pt-BR")} vCoins\n` +
      `└ 🏆 *Posição Global:* #${rankPos} no Ranking\n\n` +
      `📈 *ESTATÍSTICAS DO MEMBRO:*\n` +
      `├ 🎨 *Figurinhas Feitas:* ${eco.stickersCreated || 0}\n` +
      `├ 🤖 *Comandos Usados:* ${eco.commandsUsed || 0}\n` +
      `├ 💼 *Turnos de Trabalho:* ${eco.workCount || 0}\n` +
      `├ 🥷 *Crimes/Roubos:* ${(eco.crimeCount || 0) + (eco.robberyCount || 0)}\n` +
      `├ 🔥 *Sequência Diária:* ${eco.dailyStreak || 0} dia(s)\n` +
      `└ 📅 *Cadastrado em:* ${dateFormatted}\n\n` +
      `🎖️ *CONQUISTAS & MEDALHAS (${unlockedCount}/${totalAchievements}):*\n` +
      `[ ${badgeIcons} ]\n` +
      `└ _${userBadges.slice(0, 3).join(" • ")}${userBadges.length > 3 ? "..." : ""}_\n\n` +
      `💡 _Use ${PREFIX}conquistas para ver a galeria completa ou ${PREFIX}roubar para assaltar!_`;

    try {
      await socket.sendMessage(remoteJid, {
        image: { url: profilePicUrl },
        caption,
        mentions: [targetId],
      });
      await sendSuccessReact().catch(() => {});
    } catch {
      await socket.sendMessage(remoteJid, {
        text: caption,
        mentions: [targetId],
      });
      await sendSuccessReact().catch(() => {});
    }
  },
};
