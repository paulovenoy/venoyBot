/**
 * Serviço de Interação Inteligente em Grupo (Group Chatter & Piadas Aleatórias).
 * Permite ao bot ler conversas em grupos, interagir contextualmente e soltar piadas/frases aleatórias.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { DATABASE_DIR, OFFICIAL_GROUP_LINK } from "../config.js";
import { getOfficialGroupId } from "./access-control.js";
import { askVenoyAI } from "./venoy-ai.js";
import { errorLog, infoLog } from "../utils/logger.js";

const GROUP_CHATTER_FILE = path.resolve(DATABASE_DIR, "group-chatter.json");

// Cooldown e contadores em memória por grupo
const lastInterventionByGroup = new Map();
const messageCountByGroup = new Map();

// Intervalo mínimo entre intervenções espontâneas no mesmo grupo (60 segundos)
const MIN_COOLDOWN_MS = 60_000;
// Quantidade mínima de mensagens de membros antes de cogitar uma fala espontânea
const MIN_MESSAGES_THRESHOLD = 8;

function readJsonSafe(filePath, defaultValue) {
  try {
    if (!fs.existsSync(filePath)) {
      return defaultValue;
    }
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return defaultValue;
  }
}

function writeJsonSafe(filePath, data) {
  try {
    if (!fs.existsSync(DATABASE_DIR)) {
      fs.mkdirSync(DATABASE_DIR, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    errorLog(`Erro ao salvar ${filePath}: ${err.message}`);
  }
}

/**
 * Retorna a lista de grupos onde a interação está desativada.
 */
function getInactiveGroups() {
  return readJsonSafe(GROUP_CHATTER_FILE, []);
}

export function isActiveGroupChatter(groupId) {
  if (!groupId || !groupId.endsWith("@g.us")) return false;
  const inactives = getInactiveGroups();
  return !inactives.includes(groupId);
}

export function activateGroupChatter(groupId) {
  if (!groupId) return;
  const inactives = getInactiveGroups();
  const filtered = inactives.filter((g) => g !== groupId);
  writeJsonSafe(GROUP_CHATTER_FILE, filtered);
}

export function deactivateGroupChatter(groupId) {
  if (!groupId) return;
  const inactives = getInactiveGroups();
  if (!inactives.includes(groupId)) {
    inactives.push(groupId);
    writeJsonSafe(GROUP_CHATTER_FILE, inactives);
  }
}

/**
 * Banco de piadas e tiradas rápidas de alta qualidade (Anti-Slop / Humor BR).
 */
export const CURATED_JOKES_AND_QUIPS = [
  // Piadas Rápidas
  "Por que o programador foi ao oftalmologista? Porque não conseguia ver C#! 😂",
  "O que o zero disse para o oito? Belo cinto, meu chapa! 🎩",
  "Por que os químicos são ótimos em resolver problemas? Porque eles têm todas as soluções! 🧪",
  "Qual é o café favorito do astronauta? O café expresso lunar com gravidade zero! ☕🚀",
  "O que o pato disse para a pata? Vem Quá! 🦆",
  "Por que o livro de matemática se suicidou? Porque tinha muitos problemas... 📚😢",
  "Por que a plantinha não foi atendida no hospital? Porque só tinha médico de plantão! 🌿",
  "O que o esqueleto foi fazer no baile? Chacoalhar os ossos! 💀🕺",
  "Por que o jacaré tirou o filho da escola? Porque ele réptil de ano! 🐊",
  "Como o programador se afoga? No mar de bugs que ele mesmo criou! 💻🌊",

  // Frases Aleatórias e Tiradas de Bot
  "Tava aqui só lendo a conversa de vocês em silêncio... Cada loucura que eu vejo nesse grupo! 🍿👀",
  "Passando aqui só pra lembrar: beber água faz bem pra saúde e pagar os boletos em dia evita juros! 💧💳",
  "Se a preguiça fosse profissão, metade desse grupo já tava milionário com aposentadoria integral! 😂🦥",
  "Dizem que conversar sozinho é sinal de loucura. Imagina eu, que sou um robô conversando com vocês! 🤖🧠",
  "Apenas observando vocês digitando textão enquanto eu gero figurinhas na velocidade da luz... ⚡😎",
  "A meta de hoje é não passar raiva. Mas aí eu abro o WhatsApp e vejo vocês falando! Brincadeira, amo vocês! 💙",
  "Alguém aí com sono ou é só o cansaço acumulado desde 2020 mesmo? 😴💤",
  "Dica do dia: Se nada der certo hoje, amanhã você tenta de novo com uma xícara de café bem forte! ☕✨",
  "Tô aqui pensando: se eu sou uma inteligência artificial, vocês são a inteligência natural ou biológica descalibrada? 🤔🤖",
  "Se alguém me perguntar o que aconteceu aqui nos últimos 5 minutos, eu juro que não conto nada pros administradores! 🤐🤫",
];

export function getRandomCuratedJoke() {
  const index = Math.floor(Math.random() * CURATED_JOKES_AND_QUIPS.length);
  return `[VENOY] ${CURATED_JOKES_AND_QUIPS[index]}`;
}

/**
 * Processa mensagens em grupos e decide se o bot deve responder contextualmente
 * ou soltar uma tirada/piada espontânea.
 */
export async function processGroupChatter({
  socket,
  remoteJid,
  fullMessage,
  pushName = "Membro",
}) {
  if (!remoteJid || !remoteJid.endsWith("@g.us")) {
    return false;
  }

  // Verifica se o recurso está ativado neste grupo
  if (!isActiveGroupChatter(remoteJid)) {
    return false;
  }

  const messageText = (fullMessage || "").trim();
  if (!messageText) return false;

  const now = Date.now();
  const lastTime = lastInterventionByGroup.get(remoteJid) || 0;
  const currentCount = (messageCountByGroup.get(remoteJid) || 0) + 1;
  messageCountByGroup.set(remoteJid, currentCount);

  const lower = messageText.toLowerCase();

  // 1. Gatilho direto de piada: se alguém pedir explicitamente no chat ("conta uma piada", "manda uma piada")
  const isAskingJoke =
    lower.includes("conta uma piada") ||
    lower.includes("manda uma piada") ||
    lower.includes("solta uma piada") ||
    lower.includes("fala uma piada") ||
    lower.includes("bot conta piada");

  if (isAskingJoke) {
    infoLog(`Gatilho de piada ativado em grupo por ${pushName}!`);
    lastInterventionByGroup.set(remoteJid, now);
    messageCountByGroup.set(remoteJid, 0);

    const joke = getRandomCuratedJoke();
    try {
      await socket.sendPresenceUpdate("composing", remoteJid);
      await socket.sendMessage(remoteJid, { text: joke });
      return true;
    } catch (e) {
      errorLog(`Erro ao enviar piada no grupo: ${e.message}`);
    }
  }

  // 2. Intervenção Espontânea Aleatória
  // Condições: pelo menos MIN_MESSAGES_THRESHOLD mensagens, mais de 60s desde a última fala
  const timeElapsed = now - lastTime;
  if (currentCount < MIN_MESSAGES_THRESHOLD || timeElapsed < MIN_COOLDOWN_MS) {
    return false;
  }

  // Chance de 12% por mensagem quando o limiar for atingido, ou se houver palavras de engajamento
  const hasEngagingKeywords =
    lower.includes("fome") ||
    lower.includes("sono") ||
    lower.includes("trabalho") ||
    lower.includes("café") ||
    lower.includes("boleto") ||
    lower.includes("dinheiro") ||
    lower.includes("futebol") ||
    lower.includes("tédio") ||
    lower.includes("cansado");

  const rollChance = Math.random() < 0.12;

  if (rollChance || hasEngagingKeywords) {
    lastInterventionByGroup.set(remoteJid, now);
    messageCountByGroup.set(remoteJid, 0);

    infoLog(`Intervenção espontânea ativada no grupo [${remoteJid}] após ${currentCount} mensagens.`);

    try {
      await socket.sendPresenceUpdate("composing", remoteJid);

      let chosenText = "";

      // 50% de chance de gerar comentário IA contextual, 50% de piada/tirada do banco
      if (Math.random() < 0.5) {
        try {
          const aiPrompt = `Um membro chamado "${pushName}" disse no grupo do WhatsApp: "${messageText}".
Solte uma resposta muito curta (1 ou 2 frases no máximo), engraçada, bem-humorada ou irônica no estilo zoeira de grupo brasileiro.
Não seja ofensivo, apenas divertido e descontraído.
Comece obrigatoriamente com: [VENOY]`;

          chosenText = await askVenoyAI(aiPrompt, { userName: pushName, isGroup: true });
        } catch {}
      }

      if (!chosenText || chosenText.length < 5) {
        chosenText = getRandomCuratedJoke();
      }

      await socket.sendMessage(remoteJid, { text: chosenText });
      return true;
    } catch (err) {
      errorLog(`Erro ao enviar intervenção espontânea: ${err.message}`);
    }
  }

  return false;
}
