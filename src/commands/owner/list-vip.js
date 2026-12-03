import { PREFIX } from "../../config.js";
import { getEnrichedVipData } from "../../services/access-control.js";

export async function generateVipListText(socket = null) {
  const { users, groups } = await getEnrichedVipData(socket);

  let text = `👑 *SISTEMA DE ASSINATURAS VIP — VENOY BOT* 👑\n`;
  text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;

  text += `👤 *USUÁRIOS VIP CADASTRADOS (${users.length}):*\n`;
  if (!users.length) {
    text += `_Nenhum usuário VIP cadastrado._\n`;
  } else {
    users.forEach((u, i) => {
      text += `├─ *${i + 1}.* *${u.phone || u.id}*\n`;
      text += `│  🏷️ *Plano:* \`${u.tier}\`\n`;
      if (u.name) {
        text += `│  👤 *Nome:* ${u.name}\n`;
      }
      if (u.addedAt) {
        const dateStr = new Date(u.addedAt).toLocaleDateString("pt-BR");
        text += `│  📅 *Ativo desde:* ${dateStr}\n`;
      }
    });
  }

  text += `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;
  text += `🏰 *GRUPOS VIP CADASTRADOS (${groups.length}):*\n`;
  if (!groups.length) {
    text += `_Nenhum grupo VIP registrado._\n`;
  } else {
    groups.forEach((g, i) => {
      text += `├─ *${i + 1}.* *${g.name || "Grupo VIP"}*\n`;
      text += `│  🆔 \`${g.groupId}\`\n`;
      text += `│  🏷️ *Plano:* \`${g.tier}\`\n`;
      if (g.addedAt) {
        const dateStr = new Date(g.addedAt).toLocaleDateString("pt-BR");
        text += `│  📅 *Registrado em:* ${dateStr}\n`;
      }
    });
  }

  text += `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  text += `💡 *Comandos do Painel:*\n`;
  text += `• \`${PREFIX}add-vip <número> <plano>\` — Adicionar VIP\n`;
  text += `• \`${PREFIX}del-vip <número>\` — Remover VIP\n`;
  text += `• \`${PREFIX}add-vip-group <link|id> <plano>\` — Ativar Grupo\n`;

  return text;
}

export default {
  name: "list-vip",
  description: "Lista detalhadamente todos os usuários e grupos VIP com planos ativos.",
  commands: [
    "list-vip",
    "listvip",
    "vips",
    "vip-list",
    "viplist",
    "listavips",
    "listar-vip",
    "listar-vips",
    "list",
    "listar",
    "vips-ativos",
  ],
  usage: `${PREFIX}list-vip ou ${PREFIX}vips`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    commandName,
    args,
    sendReply,
    sendReact,
    socket,
  }) => {
    // Se for invocado como "list" ou "listar", mas o primeiro argumento não for sobre VIP ou estiver vazio
    if ((commandName === "list" || commandName === "listar") && args[0]) {
      const sub = args[0].toLowerCase();
      if (!sub.includes("vip")) {
        // Se pedir algo diferente de vip, orienta
        await sendReply(
          `📌 Use *${PREFIX}list vip* para ver todos os usuários e grupos VIP cadastrados com seus planos!`
        );
        return;
      }
    }

    await sendReact("👑");
    const reportText = await generateVipListText(socket);
    await sendReply(reportText);
  },
};
