/**
 * Serviço de Integração com a API AtenasPay para Pagamentos PIX.
 * Gerencia cobranças, QR Code, Copia e Cola, polling assíncrono e ativação VIP automática.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import https from "node:https";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { DATABASE_DIR, GROUP_VIP_AMOUNT, PRIVATE_VIP_AMOUNT } from "../config.js";
import {
  addPendingGroupSetup,
  addVipGroup,
  isVipGroup,
  addVipUser,
  getPendingGroupSetupForUser,
  processPendingVipInvites,
  VIP_STICKER_GROUP_LINK,
} from "./access-control.js";
import { errorLog, infoLog, successLog } from "../utils/logger.js";
import { activateGroup } from "../utils/database.js";
import { onlyNumbers } from "../utils/index.js";
import { formatBrl, getEffectivePlan1Amount } from "./flash-promo.js";

export const ATENASPAY_API_KEY =
  "atenaspay_live_d505366d6a56f9e2d47d4ad5d34228b613609f70f0003c3c47f2091ccac20956";
export const ATENASPAY_BASE_URL = "https://atenaspay.com.br/api";

export const VIP_PLANS = {
  1: {
    id: 1,
    name: "VIP Privado Vitalício",
    amount: PRIVATE_VIP_AMOUNT,
    description: "Venoy Bot - VIP Privado Vitalício (/som e Acesso Ilimitado no PV)",
    groupsAllowed: 0,
    features: [
      "⚡ Acesso DIRETO e ILIMITADO no Privado (PV) sem filas",
      "🔊 Criação de figurinhas com SOM NATIVO de até 30s (/som)",
      "📸 Figurinhas estáticas e animadas instantâneas sem limites (/s)",
      "🎬 Conversão de figurinhas para vídeo MP4 (/to-video)",
      "👑 Pagamento ÚNICO VITALÍCIO de apenas R$ 6,99 (Sem mensalidade)",
      "🚀 Servidor dedicado com processamento acelerado",
    ],
  },
  2: {
    id: 2,
    name: "VIP Privado + Grupo Oficial + Benefícios",
    amount: 13.99,
    description: "Venoy Bot - VIP Privado + Grupo Oficial + Benefícios Exclusivos",
    groupsAllowed: 0,
    features: [
      "✨ Todos os benefícios do VIP Privado Vitalício",
      "👑 Entrada exclusiva no Grupo VIP Oficial de Figurinhas Ilimitadas",
      "🏷️ Personalização de pacote e autor no PV com seu nome ou @ (/set-pack)",
      "🚀 Fila prioritária com processamento ultra-rápido",
      "📥 Downloads de TikTok sem marca d'água, Reels e YouTube em alta qualidade",
      "⭐ Insígnia e Conquistas VIP no comando /perfil",
    ],
  },
  3: {
    id: 3,
    name: "VIP Bot no seu Grupo",
    amount: GROUP_VIP_AMOUNT,
    description: "Venoy Bot - VIP Bot no seu Grupo (PV + 1 Grupo Próprio seu)",
    groupsAllowed: 1,
    features: [
      "👑 Todos os benefícios do VIP Privado + Grupo Oficial",
      "🏰 Liberado para adicionar o bot em 1 grupo próprio de WhatsApp seu",
      "🏷️ Figurinhas normais e com som liberadas para todos os membros do seu grupo",
      "👋 Mensagens de boas-vindas automáticas aos novos membros",
      "🛡️ Moderação completa (anti-link, anti-spam, auto-sticker)",
    ],
  },
};

// Aliases para compatibilidade retroativa
VIP_PLANS[0] = VIP_PLANS[1];
VIP_PLANS[4] = {
  id: 4,
  name: "VIP Venoy Supremo + Servidor",
  amount: 24.99,
  description: "Venoy Bot - VIP Venoy Supremo (PV + 3 Grupos + Bot no seu Servidor)",
  groupsAllowed: 3,
  allowsServer: true,
  features: [
    "👑 Todos os benefícios dos planos anteriores",
    "🖥️ Direito a adicionar e conectar o bot no seu próprio Servidor / Sub-Bot dedicado",
    "🏰 Adicione o bot em até 3 Grupos próprios de WhatsApp",
    "🔊 Figurinhas com som (/som), IA (/venoy, /ia-sticker) e Downloads ilimitados",
    "🛡️ Moderação completa + filtro de palavrões configurável",
  ],
};

const PENDING_PAYMENTS_FILE = path.resolve(DATABASE_DIR, "pending-payments.json");
const COMPLETED_PAYMENTS_FILE = path.resolve(
  DATABASE_DIR,
  "completed-payments.json"
);

let activeSocket = null;
let pollerInterval = null;
let pollingPayments = false;
const creatingGroupContributions = new Set();
const GROUP_GOAL_CENTS = Math.round(GROUP_VIP_AMOUNT * 100);
const PIX_MINIMUM_CENTS = 100;

export function setPaymentSocket(socket) {
  activeSocket = socket;
  startPaymentPoller();
}

export function getPaymentSocket() {
  return activeSocket;
}

function readJsonSafe(filePath, defaultValue) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2), "utf8");
      return defaultValue;
    }
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return defaultValue;
  }
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(DATABASE_DIR, { recursive: true });
  const tempFile = filePath + ".tmp";
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tempFile, filePath);
}

export function getPendingPayments() {
  return readJsonSafe(PENDING_PAYMENTS_FILE, []);
}

export function savePendingPayments(list) {
  writeJsonSafe(PENDING_PAYMENTS_FILE, list);
}

export function getCompletedPayments() {
  return readJsonSafe(COMPLETED_PAYMENTS_FILE, []);
}

export function saveCompletedPayment(record) {
  const list = getCompletedPayments();
  if (list.some(({ id }) => id === record.id)) return;
  list.push(record);
  writeJsonSafe(COMPLETED_PAYMENTS_FILE, list);
}

/**
 * Faz requisições HTTP HTTPS à API AtenasPay.
 */
function requestAtenasPay(endpoint, method = "GET", data = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${ATENASPAY_BASE_URL}${endpoint}`);
    const postData = data ? JSON.stringify(data) : null;

    const headers = {
      "x-api-key": ATENASPAY_API_KEY,
      "Content-Type": "application/json",
    };

    if (postData) {
      headers["Content-Length"] = Buffer.byteLength(postData);
    }

    const options = {
      hostname: url.hostname,
      port: 443,
      path: `${url.pathname}${url.search}`,
      method,
      headers,
    };

    const req = https.request(options, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.setTimeout(8000, () => {
      req.destroy(new Error("Timeout de 8s na API AtenasPay"));
    });

    req.on("error", (err) => reject(err));

    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

/**
 * Cria uma cobrança PIX na AtenasPay.
 *
 * @param {Object} options
 * @param {number} options.plan - Identificador do plano VIP
 * @param {string} options.userLid - LID ou número do pagador
 * @param {string} options.remoteJid - JID onde a cobrança foi solicitada
 * @param {string} [options.userName] - Nome do usuário
 */
export async function createPixCharge({
  plan,
  customAmount,
  customPlanName,
  groupFundraiserId,
  userLid,
  remoteJid,
  userName = "Cliente Venoy",
}) {
  if (Number(plan) === 4) throw new Error("Plano indisponível para novas compras.");
  const planInfo = (plan !== undefined && VIP_PLANS[plan]) ? VIP_PLANS[plan] : VIP_PLANS[1];
  const defaultAmount =
    planInfo.id === 1 ? getEffectivePlan1Amount() : planInfo.amount;
  const finalAmount =
    typeof customAmount === "number" && customAmount > 0
      ? Number(customAmount.toFixed(2))
      : defaultAmount;
  const finalPlanName = customPlanName || planInfo.name;
  const cleanUser = onlyNumbers(userLid) || "anonimo";
  const externalId = `vip-${planInfo.id}-${cleanUser}-${randomUUID()}`;

  const payload = {
    amount: finalAmount,
    external_id: externalId,
    expiration: 900,
  };

  infoLog(`Criando cobrança PIX AtenasPay: Plano ${finalPlanName} (R$ ${finalAmount}) para ${userLid}...`);

  const response = await requestAtenasPay("/pix/create", "POST", payload);

  if (!response?.data?.success || !response?.data?.transaction) {
    const errMsg = response?.data?.error || "Falha na criação da cobrança PIX";
    errorLog(`Erro AtenasPay /pix/create: ${JSON.stringify(response.data)}`);
    throw new Error(errMsg);
  }

  const tx = response.data.transaction;

  let qrCodeBuffer = null;
  if (tx.qr_code_base64) {
    const rawBase64 = tx.qr_code_base64.replace(/^data:image\/\w+;base64,/, "");
    qrCodeBuffer = Buffer.from(rawBase64, "base64");
  }

  const pendingRecord = {
    id: tx.id,
    external_id: tx.external_id || externalId,
    txid: tx.txid,
    plan: planInfo.id,
    ...(groupFundraiserId && { groupFundraiserId }),
    planName: finalPlanName,
    amount: finalAmount,
    pixCopiaCola: tx.pix_copia_cola,
    userLid: userLid || remoteJid,
    remoteJid,
    userName,
    status: "pending",
    createdAt: new Date().toISOString(),
    expiresAt: tx.expires_at,
  };

  const currentPending = getPendingPayments();
  currentPending.push(pendingRecord);
  savePendingPayments(currentPending);

  startPaymentPoller();

  return {
    success: true,
    transactionId: tx.id,
    plan: {
      ...planInfo,
      name: finalPlanName,
      amount: finalAmount,
    },
    amount: finalAmount,
    pixCopiaCola: tx.pix_copia_cola,
    qrCodeBuffer,
    qrCodeBase64: tx.qr_code_base64,
    expiresAt: tx.expires_at,
  };
}

export function getGroupFundraiser(groupId) {
  const paid = getCompletedPayments().filter((item) =>
    item.groupFundraiserId === groupId && item.status === "paid"
  );
  const paidIds = new Set(paid.map(({ id }) => id));
  const paidCents = paid.reduce((total, item) => total + Math.round(item.amount * 100), 0);
  const reservedCents = getPendingPayments()
    .filter((item) => item.groupFundraiserId === groupId && !paidIds.has(item.id))
    .reduce((total, item) => total + Math.round(item.amount * 100), 0);

  return {
    paidCents,
    missingCents: Math.max(0, GROUP_GOAL_CENTS - paidCents),
    availableCents: Math.max(0, GROUP_GOAL_CENTS - paidCents - reservedCents),
  };
}

export async function createGroupContribution({ groupId, amountCents, userLid, userName }) {
  if (!groupId?.endsWith("@g.us") || !userLid) throw new Error("Contribuição disponível apenas para membros do grupo.");
  if (isVipGroup(groupId)) throw new Error("Este grupo já está liberado.");
  if (creatingGroupContributions.has(groupId)) {
    throw new Error("Outra contribuição está sendo gerada para este grupo. Tente novamente em instantes.");
  }

  const { availableCents } = getGroupFundraiser(groupId);
  if (availableCents < PIX_MINIMUM_CENTS) {
    throw new Error("O valor da meta já foi coberto por PIX gerados. Aguarde a confirmação ou o vencimento.");
  }
  const remainingCents = availableCents - amountCents;
  if (!Number.isInteger(amountCents) || amountCents < PIX_MINIMUM_CENTS || remainingCents < 0
    || (remainingCents > 0 && remainingCents < PIX_MINIMUM_CENTS)) {
    throw new Error(`Contribua com pelo menos R$ 1,00 e deixe no mínimo R$ 1,00 livre, ou pague todo o saldo de R$ ${formatBrl(availableCents / 100)}.`);
  }

  creatingGroupContributions.add(groupId);
  try {
    return await createPixCharge({
      plan: 3,
      customAmount: amountCents / 100,
      customPlanName: "Vaquinha de figurinhas",
      groupFundraiserId: groupId,
      userLid,
      remoteJid: groupId,
      userName,
    });
  } catch (err) {
    errorLog(`Erro ao criar contribuição para ${groupId}: ${err.message}`);
    throw new Error("Não foi possível gerar o PIX. Tente novamente em instantes.");
  } finally {
    creatingGroupContributions.delete(groupId);
  }
}

async function finishGroupContribution(groupId) {
  const { missingCents } = getGroupFundraiser(groupId);
  if (missingCents > 0 || isVipGroup(groupId)) return;

  activateGroup(groupId);
  addVipGroup(groupId, "executive");
  if (!isVipGroup(groupId)) throw new Error("Não foi possível registrar o VIP do grupo.");

  if (activeSocket) {
    try {
      await activeSocket.sendMessage(groupId, {
        text: `🎉 A vaquinha atingiu *R$ ${formatBrl(GROUP_VIP_AMOUNT)}* em PIX confirmados. O venoyBOT está liberado neste grupo! Use */s* para figurinhas e */som* para figurinhas com áudio.`,
      });
    } catch (err) {
      errorLog(`Falha ao avisar o grupo ${groupId} sobre a liberação: ${err.message}`);
    }
  }
}

/**
 * Consulta o status de um pagamento pelo ID da transação.
 */
export async function checkPixStatus(transactionId) {
  const response = await requestAtenasPay(`/pix/${transactionId}`, "GET");
  return response?.data || null;
}

/**
 * Inicia o verificador automático de pagamentos (polling).
 */
export function startPaymentPoller() {
  if (pollerInterval) return;

  infoLog("Iniciando monitoramento automático de pagamentos AtenasPay...");

  pollerInterval = setInterval(async () => {
    try {
      await pollPendingPayments();
    } catch (err) {
      errorLog(`Erro no polling de pagamentos: ${err.message}`);
    }
  }, 6000);
}

export function stopPaymentPoller() {
  if (pollerInterval) {
    clearInterval(pollerInterval);
    pollerInterval = null;
  }
}

/**
 * Executa uma rodada de verificação em todas as cobranças pendentes.
 */
export async function pollPendingPayments() {
  if (pollingPayments) return;
  pollingPayments = true;
  try {
    await checkPendingPayments();
  } finally {
    pollingPayments = false;
  }
}

async function checkPendingPayments() {
  if (activeSocket) {
    await processPendingVipInvites(activeSocket);
  }

  const pending = getPendingPayments();
  if (!pending.length) {
    return;
  }

  const processed = new Set();

  for (const item of pending) {
    try {
      const statusData = await checkPixStatus(item.id);

      const isPaid =
        statusData &&
        (statusData.status === "paid" ||
          statusData.status === "completed" ||
          statusData.status === "approved" ||
          statusData.paid_at !== null && statusData.paid_at !== undefined);

      const isExpired =
        statusData &&
        (statusData.status === "expired" ||
          statusData.status === "cancelled" ||
          (!item.groupFundraiserId && item.expiresAt && new Date(item.expiresAt).getTime() < Date.now()));

      if (isPaid) {
        if (item.groupFundraiserId && (
          statusData.id !== item.id || Math.round(Number(statusData.amount) * 100) !== Math.round(item.amount * 100)
        )) {
          throw new Error("Confirmação PIX divergente da contribuição registrada.");
        }
        successLog(`🎉 Pagamento AtenasPay APROVADO! ID: ${item.id} | Plano: ${item.planName} | Usuário: ${item.userLid}`);

        if (!item.groupFundraiserId) await handlePaymentApproved(item, statusData);

        saveCompletedPayment({
          ...item,
          status: "paid",
          paidAt: statusData.paid_at || new Date().toISOString(),
        });
        if (item.groupFundraiserId) {
          await finishGroupContribution(item.groupFundraiserId);
        }
        processed.add(item.id);
      } else if (isExpired) {
        infoLog(`Cobrança expirada ou cancelada: ID ${item.id}`);
        saveCompletedPayment({
          ...item,
          status: "expired",
          expiredAt: new Date().toISOString(),
        });
        processed.add(item.id);
      }
    } catch (err) {
      errorLog(`Erro ao consultar transação ${item.id}: ${err.message}`);
    }
  }

  savePendingPayments(getPendingPayments().filter(({ id }) => !processed.has(id)));
}

/**
 * Processa a liberação imediata do VIP após confirmação do pagamento.
 */
async function handlePaymentApproved(item, statusData) {
  const { plan, userLid, remoteJid } = item;
  const socket = activeSocket;

  // Garante liberação do usuário no PV usando userLid e/ou remoteJid
  if (userLid) addVipUser(userLid);
  if (remoteJid && remoteJid !== userLid) addVipUser(remoteJid);

  if (plan === 1) {
    // Plano 1: VIP Privado (R$ 5,99)
    const message = `🎉 *PAGAMENTO CONFIRMADO COM SUCESSO!* 🎉

💙 *Bem-vindo(a) ao VIP Privado do Venoy Bot!* 💙

Seu acesso está *oficialmente liberado*! Agora você pode usar todos os recursos aqui no privado:
✨ Figurinhas animadas sem limites
🔊 Figurinhas com som nativo (*\/som*)
🎬 Conversão de figurinhas para vídeo (*\/to-video*)
🤖 Comandos de IA, Downloads e ferramentas sem filas!

Envie qualquer foto ou vídeo com *\/s* ou *\/som* para testar agora mesmo! 🚀`;

    if (socket && typeof socket.sendMessage === "function") {
      try {
        await socket.sendMessage(remoteJid, { text: message });
      } catch (err) {
        errorLog(`Erro ao enviar mensagem de aprovação VIP Privado: ${err.message}`);
      }
    }
  } else if (plan === 2) {
    // Plano 2: VIP Premium / Grupo VIP Stickers (R$ 9,90)
    addVipUser(userLid, "premium");

    const message = `🎉 *PAGAMENTO CONFIRMADO COM SUCESSO!* 🎉

👑 *BEM-VINDO(A) AO GRUPO VIP DE FIGURINHAS ILIMITADAS!* 👑

Seu acesso vitalício foi ativado com sucesso!
Para entrar agora mesmo no nosso Grupo VIP Oficial onde a criação de figurinhas normais e com som (*\/som*) é *100% liberada e ilimitada*, utilize o seu link de convite exclusivo abaixo:

🔗 *Link de Entrada no Grupo VIP:*
${VIP_STICKER_GROUP_LINK}

✨ *Seus Benefícios Ativados:*
• Figurinhas normais e animadas ilimitadas
• Figurinhas com som nativo (*\/som*)
• Conversão de figurinhas para vídeo (*\/to-video*)
• Sem limites diários e processamento imediato

Aproveite ao máximo! 💙`;

    let sentPrivate = false;
    const targetPv = userLid && !userLid.endsWith("@g.us") ? userLid : null;

    if (targetPv && socket && typeof socket.sendMessage === "function") {
      try {
        await socket.sendMessage(targetPv, { text: message });
        sentPrivate = true;
      } catch (err) {
        errorLog(`Erro ao enviar convite VIP no PV de ${targetPv}: ${err.message}`);
      }
    }

    if (remoteJid && socket && typeof socket.sendMessage === "function") {
      try {
        if (remoteJid.endsWith("@g.us")) {
          const cleanUser = onlyNumbers(userLid);
          const mentionTag = userLid ? `@${cleanUser}` : "Membro";
          const groupAlert = `🎉 *PAGAMENTO VIP CONFIRMADO!* 🎉\n\n` +
            `Parabéns ${mentionTag}! Seu pagamento foi aprovado e seu acesso ao *Grupo VIP de Figurinhas Ilimitadas Vitalício* está liberado!\n\n` +
            (sentPrivate
              ? `📩 *Enviamos o seu link de entrada exclusivo no seu privado!* Verifique suas mensagens.`
              : `🔗 Link de Entrada: ${VIP_STICKER_GROUP_LINK}`);

          await socket.sendMessage(remoteJid, {
            text: groupAlert,
            mentions: userLid ? [userLid] : [],
          });
        } else if (!sentPrivate || remoteJid !== targetPv) {
          await socket.sendMessage(remoteJid, { text: message });
        }
      } catch (err) {
        errorLog(`Erro ao enviar confirmação VIP: ${err.message}`);
      }
    }
  } else if (plan === 3) {
    // Plano 3: VIP Executive (R$ 14,99)
    addVipUser(userLid, "executive");

    addPendingGroupSetup({
      userLid,
      remoteJid,
      transactionId: item.id,
      plan: 3,
      planName: "VIP Executive",
      amount: item.amount,
      maxGroups: 1,
      registeredGroups: [],
      createdAt: new Date().toISOString(),
    });

    const message = `🎉 *PAGAMENTO CONFIRMADO COM SUCESSO!* 🎉

🏰 *SEU PLANO VIP EXECUTIVE FOI APROVADO!* 🏰

Benefícios liberados no Privado e para o seu Grupo:
👑 Acesso completo no PV (todos os recursos Premium inclusos)
🏰 Adicione o bot no seu próprio Grupo de WhatsApp!
🏷️ Figurinhas 100% personalizadas para todos os membros do grupo
👋 Boas-vindas automáticas aos novos membros
🛡️ Moderação completa (anti-link, anti-spam, auto-responder)

━━━━━━━━━━━━━━━━━━━━━━━━
👉 *Agora envie o LINK DO SEU GRUPO aqui no chat!*
Exemplo: \`https://chat.whatsapp.com/ABC123xyz\`

O bot identificará o grupo, extrairá o JID e fará a liberação imediata! 🚀`;

    if (socket && typeof socket.sendMessage === "function") {
      try {
        await socket.sendMessage(remoteJid, { text: message });
      } catch (err) {
        errorLog(`Erro ao enviar mensagem de aprovação VIP Executive: ${err.message}`);
      }
    }
  } else if (plan === 4) {
    // Plano 4: VIP Venoy Supremo (R$ 24,99)
    addVipUser(userLid, "venoy");

    addPendingGroupSetup({
      userLid,
      remoteJid,
      transactionId: item.id,
      plan: 4,
      planName: "VIP Venoy (Supremo)",
      amount: item.amount,
      maxGroups: 3,
      registeredGroups: [],
      createdAt: new Date().toISOString(),
    });

    const message = `🎉 *PAGAMENTO CONFIRMADO COM SUCESSO!* 🎉

💎 *PARABÉNS! VOCÊ AGORA É VIP VENOY SUPREMO!* 💎
Você acaba de desbloquear o nível mais alto e exclusivo de todo o bot:

✨ *Benefícios Exclusivos do VIP Venoy:*
👑 Uso liberado e ilimitado no Privado
🏰 *Até 3 Grupos de WhatsApp Simultâneos Liberados!*
🏷️ *Branding Total:* Nome do pacote, autor e link oficial nas figurinhas
🚀 Acesso antecipado a novos comandos e recursos antes de todos
📦 Packs mensais de figurinhas exclusivas curadas pelo Venoy Studio
⭐ Selo VIP Venoy oficial nos comandos de perfil
👤 Canal de suporte VIP direto com o desenvolvedor (@paulovenoy)

━━━━━━━━━━━━━━━━━━━━━━━━
👉 *Envie aqui o LINK DO SEU 1º GRUPO:*
Exemplo: \`https://chat.whatsapp.com/ABC123xyz\`

Você pode cadastrar até 3 grupos! Assim que enviar o primeiro, o bot registrará e liberará o bot na hora! 🚀`;

    if (socket && typeof socket.sendMessage === "function") {
      try {
        await socket.sendMessage(remoteJid, { text: message });
      } catch (err) {
        errorLog(`Erro ao enviar mensagem de aprovação VIP Venoy: ${err.message}`);
      }
    }
  }
}
