/**
 * Serviço de Transmissão / Broadcast Seguro de Mensagens.
 * Envia avisos e comunicados para grupos e contatos com controle anti-ban e rate limiting.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { delay } from "baileys";
import { DATABASE_DIR, OFFICIAL_GROUP_LINK } from "../config.js";
import { errorLog, infoLog, successLog } from "../utils/logger.js";
import { onlyNumbers } from "../utils/index.js";

const KNOWN_CHATS_FILE = path.resolve(DATABASE_DIR, "known-chats.json");
const AUTH_BAILEYS_DIR = path.resolve("assets", "auth", "baileys");

let isRunningBroadcast = false;
let shouldCancelBroadcast = false;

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
 * Escaneia a pasta de autenticação do Baileys para resgatar grupos e usuários históricos.
 */
function scanHistoricalChatsFromAuth() {
  const groups = new Set();
  const users = new Set();

  try {
    if (fs.existsSync(AUTH_BAILEYS_DIR)) {
      const files = fs.readdirSync(AUTH_BAILEYS_DIR);
      for (const file of files) {
        if (file.startsWith("sender-key-") && !file.includes("memory")) {
          const match = file.match(/sender-key-([0-9]+(-[0-9]+)?@g\.us)/);
          if (match && match[1]) groups.add(match[1]);
        }
        if (file.startsWith("session-") && !file.includes("memory")) {
          const rawId = file.replace("session-", "").split("_")[0];
          if (rawId && !rawId.includes("@")) {
            if (rawId.startsWith("55") || rawId.length >= 10) {
              users.add(`${rawId}@s.whatsapp.net`);
            } else {
              users.add(`${rawId}@lid`);
            }
          }
        }
      }
    }
  } catch (err) {
    errorLog(`Erro ao escanear auth do Baileys: ${err.message}`);
  }

  return {
    groups: Array.from(groups),
    users: Array.from(users),
  };
}

/**
 * Retorna os chats conhecidos (grupos e privados).
 */
export function getKnownChats() {
  const current = readJsonSafe(KNOWN_CHATS_FILE, null);
  if (current && (current.groups?.length || current.users?.length)) {
    // Sanitiza contra resquícios de chaves internas do Baileys (como memory-...)
    current.groups = (current.groups || []).filter(
      (g) => g && g.endsWith("@g.us") && !g.includes("memory") && /^[0-9]+(-[0-9]+)?@g\.us$/.test(g)
    );
    current.users = (current.users || []).filter(
      (u) => u && (u.endsWith("@s.whatsapp.net") || u.endsWith("@lid")) && !u.includes("memory")
    );
    return current;
  }

  // Se não existir, popula com os dados históricos do auth
  const historical = scanHistoricalChatsFromAuth();
  const initial = {
    groups: historical.groups,
    users: historical.users,
    updatedAt: new Date().toISOString(),
  };

  writeJsonSafe(KNOWN_CHATS_FILE, initial);
  return initial;
}

// Debounce para não salvar o arquivo de chats a cada milissegundo
let saveTimeout = null;
const pendingChatsToSave = {
  groups: new Set(),
  users: new Set(),
};

/**
 * Registra dinamicamente qualquer chat que envie mensagem para o bot.
 */
export function trackKnownChat({ remoteJid, userLid }) {
  if (!remoteJid) return;

  if (remoteJid.endsWith("@g.us")) {
    pendingChatsToSave.groups.add(remoteJid);
  } else if (remoteJid.endsWith("@s.whatsapp.net") || remoteJid.endsWith("@lid")) {
    pendingChatsToSave.users.add(remoteJid);
  }

  if (userLid && (userLid.endsWith("@lid") || userLid.endsWith("@s.whatsapp.net"))) {
    pendingChatsToSave.users.add(userLid);
  }

  if (!saveTimeout) {
    saveTimeout = setTimeout(() => {
      try {
        const data = getKnownChats();
        const groupSet = new Set(data.groups || []);
        const userSet = new Set(data.users || []);

        for (const g of pendingChatsToSave.groups) groupSet.add(g);
        for (const u of pendingChatsToSave.users) userSet.add(u);

        pendingChatsToSave.groups.clear();
        pendingChatsToSave.users.clear();

        data.groups = Array.from(groupSet);
        data.users = Array.from(userSet);
        data.updatedAt = new Date().toISOString();

        writeJsonSafe(KNOWN_CHATS_FILE, data);
      } catch (err) {
        errorLog(`Erro ao sincronizar chats conhecidos: ${err.message}`);
      } finally {
        saveTimeout = null;
      }
    }, 5000);
  }
}

/**
 * Mensagem padrão de comunicado solicitada pelo usuário.
 */
export function getDefaultAnnouncementMessage() {
  return `💙 *COMUNICADO OFICIAL — VENOY BOT* 💙

Olá a todos! Passando para dar um recado importante e transparente sobre o funcionamento do nosso bot:

Devido ao enorme número de usuários diários e milhões de mensagens, os servidores do bot e a infraestrutura do WhatsApp atingiram a capacidade máxima.

Para limitar a sobrecarga dos servidores, evitar bloqueios e manter o robô sempre online, ultra rápido e com resposta instantânea 24h, implementamos planos de manutenção com um valor simbólico apenas para cobrir os custos:

🌟 *PLANOS VIP DISPONÍVEIS:*
├─ ⚡ *VIP Privado (R$ 7,99):* Uso liberado direto no PV, figurinhas com som (*\/som*), conversão de figurinha para vídeo (*\/to-video*) e velocidade máxima.
├─ 🏰 *VIP Grupos (R$ 17,99):* Adicione o bot no seu próprio grupo, com nome do pacote e autor personalizados e moderação completa.
╰─ 💳 *Ativação instantânea via PIX:* digite *\/vip* no privado para assinar!

━━━━━━━━━━━━━━━━━━━━━━━━
🎁 *QUER UM PLANO VIP 100% GRÁTIS E VITALÍCIO?*
Você não precisa gastar nenhum centavo se ajudar nossa comunidade a crescer!

🔥 *Campanha de Indicação:*
👉 Divulgue e convide *até 20 amigos* para entrar no nosso grupo oficial:
🔗 ${OFFICIAL_GROUP_LINK}

Basta nos chamar no suporte informando quem você convidou para ganhar *qualquer plano VIP vitalício de graça*! 👑

👤 *Dúvidas e Suporte:* @paulovenoy
🌐 *Site Oficial:* venoystudio.online
💙 *Agradecemos a todos pela compreensão e pelo apoio constante!*`;
}

export function isBroadcasting() {
  return isRunningBroadcast;
}

export function cancelBroadcast() {
  if (isRunningBroadcast) {
    shouldCancelBroadcast = true;
    return true;
  }
  return false;
}

/**
 * Executa o envio em lote com intervalo seguro anti-ban.
 */
export async function runBroadcast({
  socket,
  targetType = "todos", // "grupos", "pv" ou "todos"
  customText = "",
  onProgress = null,
  minDelayMs = 3000,
  maxDelayMs = 5000,
  composingDelayMs = 1200,
  cooldownPauseMs = 8000,
}) {
  if (isRunningBroadcast) {
    throw new Error("Já existe uma transmissão em andamento no momento!");
  }

  if (!socket || typeof socket.sendMessage !== "function") {
    throw new Error("Socket do WhatsApp não está conectado.");
  }

  isRunningBroadcast = true;
  shouldCancelBroadcast = false;

  const messageText = customText.trim() || getDefaultAnnouncementMessage();
  const known = getKnownChats();

  // Tenta sincronizar grupos ativos diretamente do WhatsApp em tempo real
  let liveGroups = [];
  try {
    if (typeof socket.groupFetchAllParticipating === "function") {
      const fetched = await socket.groupFetchAllParticipating();
      liveGroups = Object.keys(fetched);
    }
  } catch (err) {
    infoLog(`Aviso ao buscar grupos participantes em tempo real: ${err.message}`);
  }

  const allGroups = Array.from(new Set([...(known.groups || []), ...liveGroups]));
  const allUsers = Array.from(new Set(known.users || []));

  const validGroups = allGroups.filter(
    (g) => g && g.endsWith("@g.us") && !g.includes("memory") && /^[0-9]+(-[0-9]+)?@g\.us$/.test(g)
  );
  const validUsers = allUsers.filter(
    (u) => u && (u.endsWith("@s.whatsapp.net") || u.endsWith("@lid")) && !u.includes("memory")
  );

  let targets = [];
  if (targetType === "grupos") {
    targets = validGroups;
  } else if (targetType === "pv") {
    targets = validUsers;
  } else {
    targets = Array.from(new Set([...validGroups, ...validUsers]));
  }

  infoLog(`Iniciando transmissão para ${targets.length} destinatários (Tipo: ${targetType})...`);

  let successCount = 0;
  let failCount = 0;

  try {
    for (let i = 0; i < targets.length; i++) {
      if (shouldCancelBroadcast) {
        infoLog("Transmissão cancelada manualmente pelo dono.");
        break;
      }

      const jid = targets[i];

      try {
        // Envia presença digitando (composing) com timeout protetor de 2s
        try {
          let compTimer;
          const compTimeout = new Promise((_, reject) => {
            compTimer = setTimeout(() => reject(new Error("Timeout presença")), 2000);
          });
          await Promise.race([socket.sendPresenceUpdate("composing", jid), compTimeout]);
          if (compTimer) clearTimeout(compTimer);
        } catch {}

        if (composingDelayMs > 0) {
          await delay(composingDelayMs);
        }

        // Timeout protetor estrito de 5 segundos para NUNCA travar a fila do socket
        let sendTimer;
        const sendTimeout = new Promise((_, reject) => {
          sendTimer = setTimeout(() => reject(new Error("Timeout de 5s excedido no envio")), 5000);
        });

        await Promise.race([socket.sendMessage(jid, { text: messageText }), sendTimeout]);
        if (sendTimer) clearTimeout(sendTimer);
        successCount++;
        infoLog(`[BROADCAST] (${i + 1}/${targets.length}) Mensagem entregue com sucesso para: ${jid}`);
      } catch (sendErr) {
        failCount++;
        warningLog(`[BROADCAST] Falha ao enviar aviso para ${jid}: ${sendErr.message}`);
      }

      // Notifica progresso a cada 10 envios ou no final
      if (onProgress && (i % 10 === 0 || i === targets.length - 1)) {
        await onProgress({
          current: i + 1,
          total: targets.length,
          success: successCount,
          failed: failCount,
        });
      }

      // Intervalo seguro aleatório entre minDelayMs e maxDelayMs entre cada envio
      const randomDelay = Math.floor(Math.random() * (maxDelayMs - minDelayMs + 1)) + minDelayMs;
      await delay(randomDelay);

      // A cada 15 mensagens, realiza uma pausa maior de descanso
      if ((i + 1) % 15 === 0 && i + 1 < targets.length) {
        infoLog(`Pausa de segurança anti-ban após 15 mensagens...`);
        await delay(cooldownPauseMs);
      }
    }
  } finally {
    isRunningBroadcast = false;
    shouldCancelBroadcast = false;
  }

  return {
    total: targets.length,
    success: successCount,
    failed: failCount,
  };
}
