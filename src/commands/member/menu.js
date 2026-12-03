import { PREFIX } from "../../config.js";
import {
  menuMessage,
  menuCategoryMessage,
  menuFullMessage,
  resolveMenuCategory,
} from "../../menu.js";

import { sendInteractiveCategory, sendInteractiveMenu } from "../../utils/interactive-menu.js";
import { getPrefix } from "../../utils/database.js";
import { findCommandImport } from "../../utils/index.js";
import { getCategoryInfo, getCommandCategory } from "../../utils/command-categories.js";

export default {
  name: "menu",
  description:
    "Menu interativo por botões e categorias (A–I), ou detalhes de um comando específico.",
  commands: ["menu", "help", "comandos", "ajuda", "start", "comecar", "inicio", "comando"],
  usage: `${PREFIX}menu [A–I | categoria | tudo | nome-do-comando]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ remoteJid, fullArgs, args, sendSuccessReact, sendReply, socket }) => {
    try {
      if (typeof sendSuccessReact === "function") {
        await sendSuccessReact();
      }
    } catch {}

    const input = (fullArgs || args?.[0] || "").trim();
    const prefix = getPrefix(remoteJid) || PREFIX;

    if (!input) {
      const sent = await sendInteractiveMenu(socket, remoteJid, prefix);
      if (sent) {
        return;
      }
      await sendReply(menuMessage(remoteJid));
      return;
    }

    if (["tudo", "all", "completo", "full"].includes(input.toLowerCase())) {
      await sendReply(menuFullMessage(remoteJid));
      return;
    }

    const categoryKey = resolveMenuCategory(input);

    if (!categoryKey) {
      // Tenta localizar um comando específico (ex: /ajuda antipalavrao ou /menu som)
      const cleanName = input.replace(/^[/.!#=]+/, "").trim().toLowerCase();
      const found = await findCommandImport(cleanName);
      if (found?.command) {
        const cmd = found.command;
        const catKey = getCommandCategory(cmd.name);
        const catInfo = getCategoryInfo(catKey);
        const aliases = (cmd.commands || []).map((c) => `\`${prefix}${c}\``).join(", ");
        const infoMsg =
          `📘 *DETALHES DO COMANDO: ${prefix}${cmd.name}*\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
          `📂 *Categoria:* ${catInfo.emoji} ${catInfo.label}\n` +
          `📝 *Descrição:* ${cmd.description || "Sem descrição."}\n` +
          `⚡ *Como usar:* \`${(cmd.usage || `${prefix}${cmd.name}`).replace(/\//g, prefix)}\`\n` +
          `🔁 *Sinônimos:* ${aliases || `\`${prefix}${cmd.name}\``}`;

        const sentDetail = await sendInteractiveCategory(
          socket,
          remoteJid,
          prefix,
          `📘 Comando ${prefix}${cmd.name}`,
          infoMsg
        );
        if (!sentDetail) {
          await sendReply(infoMsg);
        }
        return;
      }

      await sendReply(
        `❓ Categoria ou comando "*${input}*" não encontrado.\n\n` +
          `Use:\n${["A", "B", "C", "D", "E", "F", "G", "H", "I"]
            .map((k) => `• \`${prefix}menu ${k}\``)
            .join("\n")}\n\n` +
          `👉 \`${prefix}menu\` para ver os botões · \`${prefix}menu tudo\` para o menu completo.`
      );
      return;
    }

    const categoryText = menuCategoryMessage(remoteJid, categoryKey);
    const sentCat = await sendInteractiveCategory(
      socket,
      remoteJid,
      prefix,
      `💙 VENOY BOT — CATEGORIA`,
      categoryText
    );
    if (!sentCat) {
      await sendReply(categoryText);
    }
  },
};
