/**
 * Serviço de Respiro Automático do Grupo Oficial (Group Breather).
 * Fecha o grupo oficial a cada 5 a 10 minutos por 2 minutos para desanuviar o servidor,
 * enviando mensagens bem-humoradas variadas ao fechar e ao reabrir.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { getOfficialGroupId, resolveOfficialGroupId } from "./access-control.js";
import { getSafeGroupMetadata } from "./group-cache.js";
import { isActiveGroup } from "../utils/database.js";
import { infoLog, warningLog, errorLog } from "../utils/logger.js";

const CLOSING_MESSAGES = [
  "Fui respirar um pouco, vocês estão gastando muita água! 🚿 Já volto em 2 minutinhos...",
  "Pausa pro café e pro bot respirar! ☕ O servidor tá fritando com tanta figurinha kkk. Volto em 2 minutos!",
  "Calma calabreso! 🛑 Fui beber uma água e respirar fundo porque vocês não param um segundo kkkk. Grupo reabre em 2 minutos!",
  "Pausa técnica de 2 minutos pra máquina respirar! 💨 Segurem a ansiedade que já reabro!",
  "Respiro de 2 minutinhos ativado! 🫁 Resfriando os motores pra não explodir o servidor...",
  "Mano, quanta figurinha! 🤯 Fui tomar um ar fresco e respirar um pouco. Volto em 2 minutos!",
  "Bot precisa de oxigênio! 🤿 Vocês mandam comando mais rápido que a velocidade da luz kkk. Pausa de 2 min!",
];

const REOPENING_MESSAGES = [
  "Pronto, respirei! 🫁 Grupo reaberto! Podem mandar comandos novamente!",
  "Voltei renovado! ⚡ Grupo liberado pra vocês mandarem bala!",
  "Água tomada e motor resfriado! 🚀 Grupo liberado, façam a festa!",
  "Baterias recarregadas! 🔋 O bot tá 100% pronto pro combate, manda ver!",
  "Respiração em dia! 💨 Podem voltar a criar suas figurinhas à vontade!",
];

let breatherTimeout = null;
let isBreathing = false;

function getRandomItem(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function getRandomIntervalMs() {
  // Entre 5 e 10 minutos (300.000 ms a 600.000 ms)
  const minMs = 5 * 60 * 1000;
  const maxMs = 10 * 60 * 1000;
  return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
}

const BREATH_DURATION_MS = 2 * 60 * 1000; // 2 minutos

/**
 * Inicia o ciclo contínuo de respiro no grupo oficial.
 *
 * @param {Object} socket - Instância do Baileys
 */
export function startGroupBreather(socket) {
  stopGroupBreather();

  if (!socket) return;

  const nextInterval = getRandomIntervalMs();
  const nextMinutes = (nextInterval / 60000).toFixed(1);
  infoLog(`[BREATHER] Sistema de respiro do grupo oficial ativado. Próxima pausa em ${nextMinutes} min.`);

  breatherTimeout = setTimeout(() => {
    executeBreatherCycle(socket);
  }, nextInterval);
}

/**
 * Para qualquer ciclo ativo de respiro.
 */
export function stopGroupBreather() {
  if (breatherTimeout) {
    clearTimeout(breatherTimeout);
    breatherTimeout = null;
  }
}

/**
 * Executa a rotina de fechar por 2 minutos e reabrir.
 */
async function executeBreatherCycle(socket) {
  if (isBreathing) return;

  try {
    let officialGroupId = getOfficialGroupId();
    if (!officialGroupId) {
      officialGroupId = await resolveOfficialGroupId(socket);
    }

    if (!officialGroupId) {
      warningLog("[BREATHER] Grupo oficial não configurado. Pulando ciclo de respiro.");
      scheduleNextCycle(socket);
      return;
    }

    // Verifica se o bot é admin no grupo oficial
    const metadata = await getSafeGroupMetadata(socket, officialGroupId);
    if (!metadata || !Array.isArray(metadata.participants)) {
      warningLog("[BREATHER] Não foi possível obter participantes do grupo oficial. Agendando próximo.");
      scheduleNextCycle(socket);
      return;
    }

    const botNumber = socket?.user?.id?.split(":")[0]?.split("@")[0];
    const isBotAdmin = metadata.participants.some((p) => {
      const pClean = (p.id || "").split(":")[0].split("@")[0];
      return pClean === botNumber && (p.admin === "admin" || p.admin === "superadmin");
    });

    if (!isBotAdmin) {
      warningLog("[BREATHER] Bot não é administrador do grupo oficial. Não é possível alterar configurações.");
      scheduleNextCycle(socket);
      return;
    }

    if (!isActiveGroup(officialGroupId)) return;
    isBreathing = true;
    infoLog("[BREATHER] Iniciando pausa de 2 minutos no grupo oficial...");

    // 1. Envia mensagem de fechamento bem-humorada
    const closeMsg = getRandomItem(CLOSING_MESSAGES);
    await socket.sendMessage(officialGroupId, { text: `💙 *VENOY BOT INFORMA:*\n\n${closeMsg}` });

    // 2. Fecha o grupo para apenas admins
    await socket.groupSettingUpdate(officialGroupId, "announcement");

    // 3. Aguarda os 2 minutos de respiro
    await new Promise((resolve) => setTimeout(resolve, BREATH_DURATION_MS));

    // 4. Reabre o grupo para todos os participantes
    await socket.groupSettingUpdate(officialGroupId, "not_announcement");
    if (!isActiveGroup(officialGroupId)) return;

    // 5. Envia mensagem alegre de reabertura
    const reopenMsg = getRandomItem(REOPENING_MESSAGES);
    await socket.sendMessage(officialGroupId, { text: `💙 *VENOY BOT RENOVADO:*\n\n${reopenMsg}` });

    infoLog("[BREATHER] Grupo oficial reaberto com sucesso após 2 minutos de respiro.");
  } catch (error) {
    errorLog(`[BREATHER] Erro durante o ciclo de respiro do grupo: ${error.message}`);
  } finally {
    isBreathing = false;
    scheduleNextCycle(socket);
  }
}

function scheduleNextCycle(socket) {
  const nextInterval = getRandomIntervalMs();
  const nextMinutes = (nextInterval / 60000).toFixed(1);
  infoLog(`[BREATHER] Próximo respiro programado para daqui a ${nextMinutes} minutos.`);

  breatherTimeout = setTimeout(() => {
    executeBreatherCycle(socket);
  }, nextInterval);
}
