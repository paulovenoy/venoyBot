/**
 * Changelog vivo do bot: o menu, o comando /novidades e o anúncio automático
 * nos grupos e usuários leem daqui.
 *
 * Ao lançar comandos novos, adicione em BOT_NEWS.items. O anúncio é enviado
 * uma única vez por versão (controle em database/news-announced.json e
 * database/release-broadcast-announced.json).
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";

import pkg from "../package.json" with { type: "json" };
import { BOT_NAME, DATABASE_DIR, OFFICIAL_GROUP_LINK, PREFIX } from "./config.js";
import { getPrefix } from "./utils/database.js";
import { infoLog, warningLog } from "./utils/logger.js";
import { isBroadcasting, runBroadcast } from "./services/broadcast.js";

export const BOT_NEWS = {
  version: pkg.version,
  date: "06/12/2026",
  headline: "Especial de Natal 2.0: /natal, /natal-mensagem e /natal-perfil!",
  items: [
    "🎅 `/natal` — coloca gorro de Natal realista na sua foto (detecção de rosto aprimorada)",
    "🎄 `/natal-mensagem` — gorro + mensagem de *Feliz Natal!* + selo `@venoystudio`",
    "🖼️ `/natal-perfil` — moldura circular natalina pronta para foto de perfil (WhatsApp/Instagram)",
    "🔄 `/atualizar` — atualiza o bot direto da VPS pelo WhatsApp (exclusivo do dono)",
    "🧭 *Menu por Botões:* toque direto nas categorias em `/menu`",
    "💎 *Planos VIP interativos (`/vip`):* escolha entre 4 planos",
  ],
};

const NEWS_MARKER = path.resolve(DATABASE_DIR, "news-announced.json");
const RELEASE_BROADCAST_MARKER = path.resolve(DATABASE_DIR, "release-broadcast-announced.json");

function readJsonMarker(filePath) {
  try {
    if (!fs.existsSync(filePath)) return {};
    return JSON.parse(fs.readFileSync(filePath, "utf8")) || {};
  } catch {
    return {};
  }
}

function writeJsonMarker(filePath, data) {
  try {
    fs.mkdirSync(DATABASE_DIR, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  } catch (err) {
    warningLog(`Não foi possível salvar o marcador de novidades: ${err.message}`);
  }
}

/**
 * Texto do changelog para o WhatsApp.
 */
export function newsMessage(prefix = "/") {
  const items = BOT_NEWS.items.map((item) => `• ${item.replace(/`\//g, `\`${prefix}`)}`).join("\n");

  return `🆕 *${BOT_NAME} v${BOT_NEWS.version}* · ${BOT_NEWS.date}
_${BOT_NEWS.headline}_

${items}

💡 Use \`${prefix}menu\` para ver todas as categorias.`;
}

/**
 * Comunicado especial da atualização de Natal para envio em grupos e usuários.
 */
export function buildChristmasAnnouncementMessage(prefix = PREFIX) {
  return `🎄 *NOVIDADES DE NATAL — ${BOT_NAME.toUpperCase()}*

Três comandos novos prontos para usar agora:

• \`${prefix}natal\` — Gorro de Natal realista na sua foto
• \`${prefix}natal-mensagem\` — Gorro + mensagem de *Feliz Natal!* + \`@venoystudio\`
• \`${prefix}natal-perfil\` — Moldura circular natalina para foto de perfil

💡 Envie uma foto com o comando na legenda (ou responda uma foto). No \`${prefix}natal-perfil\`, você pode mandar só o comando para usar sua própria foto do WhatsApp!

🏰 *Grupo Oficial:* ${OFFICIAL_GROUP_LINK}`;
}

/**
 * Envia o changelog uma vez por versão nos grupos oficiais.
 */
export async function announceNewsOnce(socket) {
  if (!socket || typeof socket.sendMessage !== "function") return;

  const marker = readJsonMarker(NEWS_MARKER);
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
    writeJsonMarker(NEWS_MARKER, { version: BOT_NEWS.version, at: new Date().toISOString(), sent });
    infoLog(`[NOVIDADES] Changelog v${BOT_NEWS.version} anunciado em ${sent} grupo(s).`);
  } else {
    warningLog(
      `[NOVIDADES] Nenhum grupo oficial disponível para anunciar a v${BOT_NEWS.version}.`
    );
  }
}

let releaseBroadcastScheduled = false;

/**
 * Dispara uma única vez por versão o comunicado de novidade para todos os
 * grupos e usuários conhecidos (com proteção anti-ban do serviço de broadcast).
 */
export async function announceReleaseBroadcastOnce(socket) {
  if (!socket || typeof socket.sendMessage !== "function") return;
  if (releaseBroadcastScheduled || isBroadcasting()) return;

  const marker = readJsonMarker(RELEASE_BROADCAST_MARKER);
  if (marker.version === BOT_NEWS.version) return;

  releaseBroadcastScheduled = true;

  // Marca imediatamente antes do disparo para evitar duplicidade em reconexões rápidas.
  writeJsonMarker(RELEASE_BROADCAST_MARKER, {
    version: BOT_NEWS.version,
    startedAt: new Date().toISOString(),
    status: "scheduled",
  });

  setTimeout(async () => {
    try {
      const customText = buildChristmasAnnouncementMessage(PREFIX);
      infoLog(`[NOVIDADES] Iniciando anúncio geral da v${BOT_NEWS.version} para grupos e usuários...`);
      const result = await runBroadcast({
        socket,
        targetType: "todos",
        customText,
      });

      writeJsonMarker(RELEASE_BROADCAST_MARKER, {
        version: BOT_NEWS.version,
        finishedAt: new Date().toISOString(),
        status: "completed",
        ...result,
      });
      infoLog(
        `[NOVIDADES] Anúncio geral v${BOT_NEWS.version} finalizado: ${result.success}/${result.total} enviados.`
      );
    } catch (err) {
      warningLog(`[NOVIDADES] Erro no anúncio geral v${BOT_NEWS.version}: ${err.message}`);
    }
  }, 15_000);
}
