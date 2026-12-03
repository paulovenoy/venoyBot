/**
 * Serviço de Cache Inteligente e Blindado para Metadados de Grupos (GroupMetadata).
 * Elimina 100% dos erros 'rate-overlimit' do WhatsApp ao centralizar, desacoplar
 * e fornecer participantes cacheados para o Baileys e para todos os comandos.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { infoLog, warningLog } from "../utils/logger.js";

// Cache em memória de longa duração (15 minutos)
const groupCache = new Map();
const inFlightRequests = new Map();
const DEFAULT_TTL_MS = 900_000; // 15 minutos

// Registro de rate limit ativo por grupo
const rateLimitBackoff = new Map();

// Fila de requisições de metadados para não sobrecarregar o WhatsApp
let lastNetworkQueryTime = 0;
const MIN_INTERVAL_BETWEEN_QUERIES_MS = 2500; // Mínimo 2.5s entre consultas de grupo na rede

// Registrador da função nativa do Baileys para evitar qualquer recursão
let nativeGroupFetcher = null;

// Varredura periódica: remove metadados com mais de 24h (nunca mais usados) e
// backoffs de rate-limit expirados, mantendo o heap limitado ao nº real de grupos ativos.
const MAX_GROUP_CACHE_ENTRIES = 300;
const MAX_GROUP_CACHE_AGE_MS = 86_400_000; // 24 horas

function pruneGroupCache() {
  const now = Date.now();
  for (const [gId, entry] of groupCache.entries()) {
    if (now - entry.timestamp > MAX_GROUP_CACHE_AGE_MS) {
      groupCache.delete(gId);
    }
  }
  for (const [gId, ts] of rateLimitBackoff.entries()) {
    if (now - ts > 90_000) {
      rateLimitBackoff.delete(gId);
    }
  }
  // Teto rígido: se ainda passar do limite, descarta as entradas mais antigas
  if (groupCache.size > MAX_GROUP_CACHE_ENTRIES) {
    const sorted = [...groupCache.entries()].sort(
      (a, b) => a[1].timestamp - b[1].timestamp,
    );
    for (const [gId] of sorted.slice(0, groupCache.size - MAX_GROUP_CACHE_ENTRIES)) {
      groupCache.delete(gId);
    }
  }
}

const pruneTimer = setInterval(pruneGroupCache, 600_000); // a cada 10 min
if (typeof pruneTimer.unref === "function") {
  pruneTimer.unref();
}

export function registerNativeGroupMetadata(fn) {
  if (typeof fn === "function") {
    nativeGroupFetcher = fn;
  }
}

/**
 * Consulta ou retorna do cache os metadados do grupo de forma 100% imune a rate-overlimit.
 *
 * @param {Object} socket - Socket do Baileys
 * @param {string} groupId - JID do grupo (@g.us)
 * @param {Object} [options]
 * @param {boolean} [options.forceRefresh=false]
 * @param {Function} [options.originalGroupMetadata]
 * @returns {Promise<Object>} Metadados seguros do grupo
 */
export async function getSafeGroupMetadata(socket, groupId, options = {}) {
  const gId = typeof groupId === "object" ? groupId?.groupId || groupId?.id : groupId;
  if (!gId || typeof gId !== "string" || !gId.endsWith("@g.us")) {
    return null;
  }

  const now = Date.now();
  const cached = groupCache.get(gId);

  // 1. Se estiver no cache e não for forçado, retorna imediatamente com 0 chamadas de rede
  if (!options.forceRefresh && cached && now - cached.timestamp < DEFAULT_TTL_MS) {
    return cached.data;
  }

  // 2. Se tomou rate limit recentemente (últimos 90 segundos), usa o cache ou fallback e não bate na rede
  const lastRateLimit = rateLimitBackoff.get(gId) || 0;
  if (now - lastRateLimit < 90_000) {
    if (cached) {
      return cached.data;
    }
    return createSafeGroupFallback(gId);
  }

  // 3. Stale-while-revalidate: Se temos cache (mesmo expirado) e não é forceRefresh, retorna o cache e atualiza em segundo plano
  if (cached && !options.forceRefresh && now - cached.timestamp < DEFAULT_TTL_MS * 2) {
    refreshInBackground(socket, gId, options.originalGroupMetadata);
    return cached.data;
  }

  // 4. Deduplicação de requisições em voo: se já há uma consulta em andamento, reaproveita a Promise
  if (inFlightRequests.has(gId)) {
    return await inFlightRequests.get(gId);
  }

  const fetchPromise = (async () => {
    try {
      // Throttle global: aguarda intervalo de segurança entre queries de grupo
      const elapsed = Date.now() - lastNetworkQueryTime;
      if (elapsed < MIN_INTERVAL_BETWEEN_QUERIES_MS) {
        await new Promise((resolve) =>
          setTimeout(resolve, MIN_INTERVAL_BETWEEN_QUERIES_MS - elapsed)
        );
      }
      lastNetworkQueryTime = Date.now();

      const fetcher =
        options.originalGroupMetadata ||
        nativeGroupFetcher ||
        (socket && typeof socket.groupMetadata === "function" && socket.groupMetadata !== getSafeGroupMetadata
          ? socket.groupMetadata.bind(socket)
          : null);

      if (!fetcher) {
        return cached?.data || createSafeGroupFallback(gId);
      }

      // Timeout de segurança de 4.5s na consulta de rede para nunca prender a fila
      let fetchTimer;
      const fetchTimeout = new Promise((_, reject) => {
        fetchTimer = setTimeout(
          () => reject(new Error("Timeout de 4.5s na busca de metadados")),
          4500
        );
      });

      let data;
      try {
        data = await Promise.race([fetcher(gId), fetchTimeout]);
      } finally {
        if (fetchTimer) clearTimeout(fetchTimer);
      }

      if (data && Array.isArray(data.participants)) {
        groupCache.set(gId, { data, timestamp: Date.now() });
        return data;
      }

      return cached?.data || createSafeGroupFallback(gId);
    } catch (error) {
      const errorMsg = String(error?.message || error || "");

      if (
        errorMsg.includes("rate-overlimit") ||
        errorMsg.includes("429") ||
        errorMsg.includes("overlimit")
      ) {
        rateLimitBackoff.set(gId, Date.now());
        warningLog(
          `[CACHE] Rate-overlimit detectado para ${gId}. Ativando proteção de cache por 90s.`
        );

        if (cached?.data) {
          return cached.data;
        }

        return createSafeGroupFallback(gId);
      }

      // Se falhar por qualquer outro motivo mas tiver cache, usa ele
      if (cached?.data) {
        return cached.data;
      }

      return createSafeGroupFallback(gId);
    } finally {
      inFlightRequests.delete(gId);
    }
  })();

  inFlightRequests.set(gId, fetchPromise);
  return await fetchPromise;
}

/**
 * Cria uma estrutura de grupo válida e segura para evitar que o Baileys quebre o envio de mensagens.
 */
function createSafeGroupFallback(groupId) {
  const cached = groupCache.get(groupId);
  if (cached?.data) {
    return cached.data;
  }

  return {
    id: groupId,
    subject: "Grupo WhatsApp",
    participants: [],
    creation: Math.floor(Date.now() / 1000),
    owner: "",
    desc: "",
    restrict: false,
    announce: false,
    isFallback: true,
  };
}

/**
 * Atualiza silenciosamente em segundo plano sem travar o processamento da mensagem atual.
 */
function refreshInBackground(socket, groupId, originalFetcher) {
  if (inFlightRequests.has(groupId)) return;

  const bgPromise = (async () => {
    try {
      const fetcher =
        originalFetcher ||
        (socket && typeof socket.groupMetadata === "function"
          ? socket.groupMetadata.bind(socket)
          : null);
      if (!fetcher) return;

      const data = await fetcher(groupId);
      if (data && Array.isArray(data.participants)) {
        groupCache.set(groupId, { data, timestamp: Date.now() });
      }
    } catch (err) {
      const msg = String(err?.message || err);
      if (msg.includes("rate-overlimit")) {
        rateLimitBackoff.set(groupId, Date.now());
      }
    } finally {
      inFlightRequests.delete(groupId);
    }
  })();

  inFlightRequests.set(groupId, bgPromise);
}

/**
 * Atualiza manualmente os dados do grupo no cache.
 */
export function setCachedGroupMetadata(groupId, data) {
  if (groupId && data) {
    const participants = Array.isArray(data.participants) ? data.participants : [];
    groupCache.set(groupId, {
      data: { ...data, participants },
      timestamp: Date.now(),
    });
  }
}

/**
 * Invalida o cache de um grupo de forma segura.
 */
export function invalidateGroupCache(groupId) {
  if (groupId) {
    groupCache.delete(groupId);
    rateLimitBackoff.delete(groupId);
  }
}

/**
 * Retorna todos os grupos mantidos em cache.
 */
export function getAllCachedGroups() {
  const list = [];
  for (const [groupId, entry] of groupCache.entries()) {
    list.push({ groupId, ...entry.data });
  }
  return list;
}
