/**
 * Changelog vivo do bot: o menu, o comando /novidades e o anúncio automático
 * no grupo oficial leem daqui.
 *
 * Ao lançar comandos novos, adicione em BOT_NEWS.items. O anúncio é enviado
 * uma única vez por versão (controle em database/news-announced.json).
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";

import pkg from "../package.json" with { type: "json" };
import { BOT_NAME, DATABASE_DIR } from "./config.js";
import { getPrefix } from "./utils/database.js";
import { infoLog, warningLog } from "./utils/logger.js";

export const BOT_NEWS = {
  version: pkg.version,
  date: "01/12/2026",
  headline: "Menu por botões, Planos VIP com Servidor, Antipalavrão por Grupo e Painel Web 2.0",
  items: [
    "🧭 *Menu por Botões:* toque direto nas categorias em `/menu`",
    "💎 *Planos VIP interativos (`/vip`):* escolha entre 4 planos — o Supremo (R$ 24,99) inclui o bot no seu Servidor!",
    "🤬 *Antipalavrão por Grupo:* lista e punição exclusivas por grupo (`/antipalavrao` e Painel Web)",
    "🖥️ *Painel Web 2.0:* visual moderno com modal dedicado para palavrões por grupo",
    "🔊 `/som` — figurinhas animadas com áudio nativo de até 30s",
    "🔄 `/reiniciar` — reinicialização rápida do bot (exclusivo do dono)",
  ],
};

const NEWS_MARKER = path.resolve(DATABASE_DIR, "news-announced.json");

function readMarker() {
  try {
    if (!fs.existsSync(NEWS_MARKER)) return {};
    return JSON.parse(fs.readFileSync(NEWS_MARKER, "utf8")) || {};
  } catch {
    return {};
  }
}

function writeMarker(data) {
  try {
    fs.mkdirSync(DATABASE_DIR, { recursive: true });
    fs.writeFileSync(NEWS_MARKER, JSON.stringify(data, null, 2));
  } catch (err) {
    warningLog(`Não foi possível salvar o marcador de novidades: ${err.message}`);
  }
}

/**
 * Texto do changelog para o WhatsApp.
 */
export function newsMessage(prefix = "/") {
  const items = BOT_NEWS.items.map((item) => `• ${item.replace(/`\//g, `\`${prefix}`)}`).join("\n");

  return `🆕 *NOVIDADES DO ${BOT_NAME}* — v${BOT_NEWS.version}
📅 ${BOT_NEWS.date}

✨ ${BOT_NEWS.headline}

${items}

━━━━━━━━━━━━━━━━━━━━━━━━
💡 Use \`${prefix}menu\` para ver o menu por categorias
💬 Dúvidas? \`${prefix}suporte\` fala com a IA do bot`;
}

/**
 * Envia o changelog uma vez por versão nos grupos oficiais.
 */
export async function announceNewsOnce(socket) {
  if (!socket || typeof socket.sendMessage !== "function") return;

  const marker = readMarker();
  if (marker.version === BOT_NEWS.version) return;

  let { getOfficialGroupId, KNOWN_OFFICIAL_GROUPS } =
    await import("./services/access-control.js");

  const targets = new Set(
    [getOfficialGroupId(), ...(KNOWN_OFFICIAL_GROUPS || [])].filter(Boolean)
  );

  let sent = 0;

  for (const jid of targets) {
    if (!String(jid).endsWith("@g.us")) continue;
    try {
      await socket.sendMessage(jid, { text: newsMessage(getPrefix(jid)) });
      sent++;
    } catch {
      // Bot não está no grupo ou não tem permissão: segue para o próximo.
    }
  }

  if (sent > 0) {
    writeMarker({ version: BOT_NEWS.version, at: new Date().toISOString(), sent });
    infoLog(`[NOVIDADES] Changelog v${BOT_NEWS.version} anunciado em ${sent} grupo(s).`);
  } else {
    warningLog(
      `[NOVIDADES] Nenhum grupo oficial disponível para anunciar a v${BOT_NEWS.version}.`
    );
  }
}
