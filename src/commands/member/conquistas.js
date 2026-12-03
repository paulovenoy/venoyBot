/**
 * Comando Conquistas: Galeria de medalhas e insígnias conquistadas pelo membro.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { isVipUser } from "../../services/access-control.js";
import {
  ACHIEVEMENTS,
  checkAndAwardBadges,
  generateProgressBar,
  getUserEconomy,
  normalizeUserKey,
} from "../../services/economy.js";
import { onlyNumbers } from "../../utils/index.js";

export default {
  name: "conquistas",
  description: "Exibe a galeria de medalhas, emblemas e conquistas desbloqueadas e pendentes.",
  commands: ["conquistas", "medalhas", "emblemas", "badges", "trofeus"],
  usage: `${PREFIX}conquistas (ou marque alguém)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    userLid,
    userPhone,
    userAlt,
    replyLid,
    pushName,
    webMessage,
    sendReply,
    sendSuccessReact,
  }) => {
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
      targetId = onlyNumbers(args[0]);
      targetPhone = targetId;
    }

    const cleanId = normalizeUserKey(targetPhone || targetId);
    const isVip = isVipUser(targetId, targetPhone) || isVipUser(cleanId);

    // Avalia conquistas atualizadas
    checkAndAwardBadges(cleanId, { isVip });
    const user = getUserEconomy(cleanId, targetId === userLid ? pushName : "");
    const userBadges = user.badges || ["🪙 Pioneiro"];

    const totalAchievements = ACHIEVEMENTS.length;
    let unlockedCount = 0;

    let listText = "";
    for (const ach of ACHIEVEMENTS) {
      const isUnlocked = userBadges.some(
        (b) => b === ach.name || b.includes(ach.name.replace(/^[^\w\s]+\s*/, ""))
      );
      if (isUnlocked) {
        unlockedCount++;
        listText += `✅ *${ach.name}*\n   └ _${ach.desc}_\n`;
      } else {
        listText += `🔒 *${ach.name}* (Bloqueada)\n   └ _${ach.desc}_\n`;
      }
    }

    const progressBar = generateProgressBar(unlockedCount, totalAchievements, 8);

    await sendSuccessReact().catch(() => {});

    await sendReply(
      `🎖️ *GALERIA OFICIAL DE CONQUISTAS & MEDALHAS*\n` +
        `👤 *Membro:* ${user.name} (@${cleanId})\n` +
        `🏆 *Progresso:* ${unlockedCount}/${totalAchievements} Desbloqueadas\n` +
        `📊 *Status:* ${progressBar}\n\n` +
        `╭━━━〔 🎖️ EMBLEMAS & DESAFIOS 〕━━━┈\n` +
        listText +
        `╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┈\n\n` +
        `💡 _Use comandos como ${PREFIX}trabalhar, ${PREFIX}crime, ${PREFIX}roubar, ${PREFIX}minerar e crie figurinhas para conquistar mais medalhas!_`
    );
  },
};
