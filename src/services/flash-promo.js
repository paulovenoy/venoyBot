/**
 * Serviço de Promoção Relâmpago do VIP Privado VITALÍCIO.
 * Ativa automaticamente o preço promocional (R$ 4,99) e dispara o anúncio
 * nos grupos e usuários na janela configurada em FLASH_PROMO (12:00 às 20:00).
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { BOT_NAME, DATABASE_DIR, FLASH_PROMO, PREFIX } from "../config.js";
import { infoLog, warningLog } from "../utils/logger.js";
import { isBroadcasting, runBroadcast } from "./broadcast.js";

const FLASH_PROMO_MARKER = path.resolve(DATABASE_DIR, "flash-promo-announced.json");

let promoTimer = null;
let promoBroadcastInFlight = false;

function readMarker() {
  try {
    if (!fs.existsSync(FLASH_PROMO_MARKER)) return {};
    return JSON.parse(fs.readFileSync(FLASH_PROMO_MARKER, "utf8")) || {};
  } catch {
    return {};
  }
}

function writeMarker(data) {
  try {
    fs.mkdirSync(DATABASE_DIR, { recursive: true });
    fs.writeFileSync(FLASH_PROMO_MARKER, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    warningLog(`[PROMO] Erro ao salvar marcador da promoção: ${err.message}`);
  }
}

/**
 * Retorna true quando a janela da promoção relâmpago está ativa.
 */
export function isFlashPromoActive(now = new Date()) {
  if (!FLASH_PROMO?.enabled) return false;
  const startMs = Date.parse(FLASH_PROMO.startIso);
  const endMs = Date.parse(FLASH_PROMO.endIso);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return false;
  const currentMs = now.getTime();
  return currentMs >= startMs && currentMs < endMs;
}

/**
 * Retorna o preço efetivo do Plano 1 (VIP Privado Vitalício):
 * R$ 4,99 durante a promoção ou R$ 7,99 no valor normal.
 */
export function getEffectivePlan1Amount(now = new Date()) {
  return isFlashPromoActive(now)
    ? FLASH_PROMO.promoAmount
    : FLASH_PROMO.originalAmount;
}

/**
 * Formata valor em reais com vírgula (ex: "4,99").
 */
export function formatBrl(amount) {
  return Number(amount).toFixed(2).replace(".", ",");
}

/**
 * Mensagem clean e direta da Promoção Maluca (12:00 às 20:00).
 */
export function buildFlashPromoMessage(prefix = PREFIX) {
  const fromVal = formatBrl(FLASH_PROMO.originalAmount);
  const toVal = formatBrl(FLASH_PROMO.promoAmount);

  return `🔥 *PROMOÇÃO RELÂMPAGO — ${BOT_NAME.toUpperCase()}* 🔥

Somente hoje, das *12:00 às 20:00*:

💎 *ACESSO PRIVADO VITALÍCIO*
De ~R$ ${fromVal}~ por apenas *R$ ${toVal}*
_(Pagamento único • Acesso *VITALÍCIO*, sem mensalidade!)_

✨ *O que você libera para sempre no seu PV:*
• 📸 Figurinhas ilimitadas e instantâneas (\`${prefix}s\`)
• 🔊 Figurinhas animadas com som até 30s (\`${prefix}som\`)
• 🎅 Comandos de Natal: \`${prefix}natal\`, \`${prefix}natal-mensagem\` e \`${prefix}natal-perfil\`
• 🎙️ Áudios com voz natural (\`${prefix}voz\`) e \`${prefix}to-video\`
• ⚡ Prioridade máxima sem filas e sem bloqueio no Modo Noturno

💳 *Ative agora via PIX na hora:*
Envie *${prefix}vip 1* (ou apenas *1*) aqui no privado do bot!`;
}

async function checkAndTriggerPromoBroadcast(socket) {
  if (!socket || typeof socket.sendMessage !== "function") return;
  if (!isFlashPromoActive()) return;
  if (promoBroadcastInFlight || isBroadcasting()) return;

  const promoKey = `${FLASH_PROMO.startIso}_${FLASH_PROMO.promoAmount}`;
  const marker = readMarker();
  if (marker.promoKey === promoKey) return;

  promoBroadcastInFlight = true;
  writeMarker({
    promoKey,
    startedAt: new Date().toISOString(),
    status: "running",
  });

  try {
    infoLog("[PROMO] Janela 12h–20h iniciada! Disparando Promoção Maluca R$ 4,99 VITALÍCIO...");
    const result = await runBroadcast({
      socket,
      targetType: "todos",
      customText: buildFlashPromoMessage(PREFIX),
    });
    writeMarker({
      promoKey,
      finishedAt: new Date().toISOString(),
      status: "completed",
      ...result,
    });
    infoLog(`[PROMO] Disparo concluído: ${result.success}/${result.total} enviados.`);
  } catch (err) {
    warningLog(`[PROMO] Falha no disparo da promoção: ${err.message}`);
  } finally {
    promoBroadcastInFlight = false;
  }
}

/**
 * Inicia o verificador da promoção relâmpago (checa a cada 60s).
 */
export function startFlashPromoScheduler(socket) {
  if (promoTimer) {
    clearInterval(promoTimer);
    promoTimer = null;
  }

  // Checa 25s após conectar (para não colidir com o boot inicial) e depois a cada 60s
  setTimeout(() => {
    checkAndTriggerPromoBroadcast(socket).catch(() => {});
  }, 25_000);

  promoTimer = setInterval(() => {
    checkAndTriggerPromoBroadcast(socket).catch(() => {});
  }, 60_000);

  if (typeof promoTimer.unref === "function") {
    promoTimer.unref();
  }
}
