import { PREFIX } from "../../config.js";
import {
  activateBadWordsGroup,
  addGroupBadWord,
  deactivateBadWordsGroup,
  getGroupBadWords,
  isActiveBadWordsGroup,
  removeGroupBadWord,
  setGroupBadWords,
} from "../../utils/database.js";

const ACTION_LABELS = {
  delete: "🗑️ Apagar + Avisar",
  warn: "⚠️ Advertência (Warn)",
  mute: "🔇 Silenciar (Mute)",
  remove: "🚪 Remover do Grupo",
};

export default {
  name: "antipalavrao",
  description: "Ativa/desativa filtro de palavrões no grupo e gerencia a lista exclusiva do grupo.",
  commands: ["antipalavrao", "badwords", "antipalavra", "palavroes"],
  usage: `${PREFIX}antipalavrao on/off | discussao on/off | add <expressão> | del <expressão> | acao <delete|warn|mute|remove> | lista`,
  handle: async ({ remoteJid, fullArgs, sendReply, sendSuccessReact }) => {
    try { if (typeof sendSuccessReact === "function") await sendSuccessReact(); } catch {}
    if (!remoteJid || !remoteJid.endsWith("@g.us")) {
      await sendReply("Este comando só funciona em grupos.");
      return;
    }

    const raw = (fullArgs || "").trim();
    const input = raw.toLowerCase();

    if (/^discuss[ãa]o (on|off)$/.test(input)) {
      const enabled = input.endsWith("on");
      setGroupBadWords(remoteJid, {
        discussions: enabled,
        ...(enabled && { active: true }),
      });
      await sendReply(enabled
        ? "Filtro ativo. Ofensas em respostas recíprocas em até 3 minutos podem remover os dois autores."
        : "Remoção por discussão desativada.");
      return;
    }

    if (input === "on" || input === "ativar") {
      activateBadWordsGroup(remoteJid);
      await sendReply("✅ Filtro de palavrões *ativado* neste grupo.");
      return;
    }
    if (input === "off" || input === "desativar") {
      deactivateBadWordsGroup(remoteJid);
      await sendReply("❌ Filtro de palavrões *desativado* neste grupo.");
      return;
    }
    if (input.startsWith("add ")) {
      const words = raw.slice(4).trim();
      if (!words) {
        await sendReply(`Informe a(s) palavra(s). Ex: ${PREFIX}antipalavrao add palavra1, palavra2`);
        return;
      }
      const cfg = addGroupBadWord(remoteJid, words);
      await sendReply(`✅ Palavra(s) adicionada(s) neste grupo! Total exclusivo: *${cfg.words.length}*`);
      return;
    }
    if (input.startsWith("del ") || input.startsWith("rem ")) {
      const word = raw.slice(4).trim();
      if (!word) {
        await sendReply(`Informe a palavra para remover. Ex: ${PREFIX}antipalavrao del palavra1`);
        return;
      }
      const cfg = removeGroupBadWord(remoteJid, word);
      await sendReply(`🗑️ Palavra removida deste grupo. Total exclusivo: *${cfg.words.length}*`);
      return;
    }
    if (input.startsWith("acao ") || input.startsWith("ação ")) {
      const action = input.replace(/^a[çc][ãa]o\s+/, "").trim();
      if (!ACTION_LABELS[action]) {
        await sendReply(`Ação inválida. Use: *delete*, *warn*, *mute* ou *remove*.`);
        return;
      }
      setGroupBadWords(remoteJid, { action });
      await sendReply(`✅ Ação ao detectar palavrão alterada para: *${ACTION_LABELS[action]}*`);
      return;
    }
    if (input.startsWith("lista")) {
      const words = raw.replace(/^lista\s*/i, "").trim();
      if (!words) {
        const cfg = getGroupBadWords(remoteJid);
        const lista = cfg.words.length ? cfg.words.join(", ") : "(nenhuma exclusiva)";
        await sendReply(
          `🤬 *Palavrões Proibidos do Grupo*\n` +
          `• Status: ${cfg.active ? "🟢 ATIVO" : "🔴 INATIVO"}\n` +
          `• Ação: ${ACTION_LABELS[cfg.action]}\n` +
          `• Usa lista global: ${cfg.useGlobal ? "Sim" : "Não"}\n` +
          `• Remover por discussão: ${cfg.discussions ? "Sim" : "Não"}\n` +
          `• Palavras do grupo (${cfg.words.length}): ${lista}`
        );
        return;
      }
      const cfg = setGroupBadWords(remoteJid, { words, useGlobal: false });
      await sendReply(`✅ Lista exclusiva do grupo atualizada (*${cfg.words.length}* palavras): ${cfg.words.join(", ")}`);
      return;
    }

    const cfg = getGroupBadWords(remoteJid);
    await sendReply(
      `🤬 *Filtro de Palavrões do Grupo*\n` +
      `• Status: ${isActiveBadWordsGroup(remoteJid) ? "🟢 ATIVO" : "🔴 INATIVO"}\n` +
      `• Ação: ${ACTION_LABELS[cfg.action]}\n` +
      `• Palavras exclusivas: *${cfg.words.length}*\n\n` +
      `Comandos:\n` +
      `• \`${PREFIX}antipalavrao on\` / \`off\`\n` +
      `• \`${PREFIX}antipalavrao discussao on|off\`\n` +
      `• \`${PREFIX}antipalavrao add p1, p2\`\n` +
      `• \`${PREFIX}antipalavrao del p1\`\n` +
      `• \`${PREFIX}antipalavrao acao delete|warn|mute|remove\`\n` +
      `• \`${PREFIX}antipalavrao lista\``
    );
  },
};
