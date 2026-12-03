/**
 * Sistema Oficial de Economia e Progressão com vCoins (🪙) do Venoy Bot.
 * Gerencia carteiras, bancos, recompensas diárias, profissões, roubos, caça-níqueis, mineração, cassino, transferências, ranking e conquistas.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { onlyNumbers } from "../utils/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATABASE_DIR = path.resolve(__dirname, "..", "..", "database");
const ECONOMY_FILE = path.resolve(DATABASE_DIR, "economy.json");

let economyCache = null;
let lastCacheSync = 0;
const CACHE_TTL = 3000; // 3 segundos

function ensureDatabase() {
  if (!fs.existsSync(DATABASE_DIR)) {
    fs.mkdirSync(DATABASE_DIR, { recursive: true });
  }
  if (!fs.existsSync(ECONOMY_FILE)) {
    fs.writeFileSync(ECONOMY_FILE, JSON.stringify({ users: {}, transactions: [] }, null, 2), "utf-8");
  }
}

function loadEconomy() {
  ensureDatabase();
  const now = Date.now();
  if (economyCache && now - lastCacheSync < CACHE_TTL) {
    return economyCache;
  }
  try {
    const raw = fs.readFileSync(ECONOMY_FILE, "utf-8");
    economyCache = JSON.parse(raw);
    if (!economyCache.users) economyCache.users = {};
    if (!economyCache.transactions) economyCache.transactions = [];
    lastCacheSync = now;
    return economyCache;
  } catch (err) {
    console.error("[ECONOMY] Erro ao ler banco de economia:", err.message);
    return { users: {}, transactions: [] };
  }
}

function saveEconomy(data) {
  ensureDatabase();
  try {
    fs.writeFileSync(ECONOMY_FILE, JSON.stringify(data, null, 2), "utf-8");
    economyCache = data;
    lastCacheSync = Date.now();
  } catch (err) {
    console.error("[ECONOMY] Erro ao salvar banco de economia:", err.message);
  }
}

/**
 * Normaliza o identificador do usuário para apenas dígitos.
 */
export function normalizeUserKey(userKey) {
  if (!userKey) return "";
  const cleaned = String(userKey).split("@")[0].split(":")[0];
  return onlyNumbers(cleaned) || cleaned;
}

/**
 * Formata um número de telefone no padrão legível internacional / nacional.
 */
export function formatPhoneNumber(userKey) {
  const clean = normalizeUserKey(userKey);
  if (!clean) return "Membro";
  if (clean.length === 12 || clean.length === 13) {
    const ddi = clean.slice(0, 2);
    const ddd = clean.slice(2, 4);
    const rest = clean.slice(4);
    return `+${ddi} (${ddd}) ${rest.slice(0, rest.length - 4)}-${rest.slice(-4)}`;
  }
  return `+${clean}`;
}

/**
 * Sanitiza o nome do usuário removendo placeholders bizarros e garantindo exibição de prestígio.
 */
export function sanitizeUserName(name, userKey) {
  const cleanId = normalizeUserKey(userKey);
  if (!name || typeof name !== "string") return formatPhoneNumber(cleanId);
  const trimmed = name.trim();
  if (!trimmed || /^Membro_\d+$/i.test(trimmed) || trimmed === "undefined" || trimmed === "null") {
    return formatPhoneNumber(cleanId);
  }
  return trimmed;
}

/**
 * Catálogo Oficial de Conquistas & Emblemas (Badges).
 */
export const ACHIEVEMENTS = [
  { id: "pioneiro", name: "🪙 Pioneiro", desc: "Iniciou sua jornada na economia do Venoy", icon: "🪙", req: () => true },
  { id: "primeiro_comando", name: "⚡ Primeiro Comando", desc: "Executou seu primeiro comando no bot", icon: "⚡", req: (u) => (u.commandsUsed || 0) >= 1 },
  { id: "artesao_stickers", name: "🎨 Artesão de Figurinhas", desc: "Criou 10 ou mais figurinhas com som", icon: "🎨", req: (u) => (u.stickersCreated || 0) >= 10 },
  { id: "rei_dos_stickers", name: "👑 Rei dos Stickers", desc: "Criou 50 ou mais figurinhas", icon: "👑", req: (u) => (u.stickersCreated || 0) >= 50 },
  { id: "trabalhador", name: "💼 Trabalhador Dedicado", desc: "Completou 10 turnos de trabalho", icon: "💼", req: (u) => (u.workCount || 0) >= 10 },
  { id: "fora_da_lei", name: "🥷 Fora da Lei", desc: "Cometeu 5 crimes ou roubos com sucesso", icon: "🥷", req: (u) => ((u.crimeCount || 0) + (u.robberyCount || 0)) >= 5 },
  { id: "mestre_assalto", name: "🎯 Mestre do Assalto", desc: "Roubou mais de 3.000 vCoins com sucesso", icon: "🎯", req: (u) => (u.stolenTotal || 0) >= 3000 },
  { id: "minerador", name: "⛏️ Minerador Cripto", desc: "Realizou 5 minerações de vCoins", icon: "⛏️", req: (u) => (u.mineCount || 0) >= 5 },
  { id: "rei_cassino", name: "🎰 Rei do Cassino", desc: "Venceu 5 apostas no cassino ou caça-níquel", icon: "🎰", req: (u) => (u.casinoWins || 0) >= 5 },
  { id: "fogo_sagrado", name: "🔥 Fogo Sagrado", desc: "Manteve uma sequência diária de 7+ dias", icon: "🔥", req: (u) => (u.dailyStreak || 0) >= 7 },
  { id: "magnata", name: "💰 Magnata Emergente", desc: "Acumulou patrimônio acima de 50.000 vCoins", icon: "💰", req: (u) => ((u.wallet || 0) + (u.bank || 0)) >= 50000 },
  { id: "bilionario", name: "💎 Bilionário Venoy", desc: "Acumulou patrimônio acima de 250.000 vCoins", icon: "💎", req: (u) => ((u.wallet || 0) + (u.bank || 0)) >= 250000 },
  { id: "guardiao_cofre", name: "🏦 Guardião do Ouro", desc: "Guardou mais de 100.000 vCoins no cofre do banco", icon: "🏦", req: (u) => (u.bank || 0) >= 100000 },
  { id: "cidadao_vip", name: "🌟 Cidadão VIP", desc: "Membro com plano VIP ativo no Venoy Bot", icon: "🌟", req: (u, ctx) => !!ctx?.isVip || !!u?.isVip },
  { id: "lenda_viva", name: "⚔️ Lenda Viva", desc: "Alcançou o Nível 10 de prestígio", icon: "⚔️", req: (u) => (u.level || 1) >= 10 },
];

/**
 * Calcula o nível com base no XP acumulado.
 */
export function calculateLevel(xp = 0) {
  const safeXp = Math.max(0, Number(xp) || 0);
  return Math.floor(Math.sqrt(safeXp / 100)) + 1;
}

/**
 * Retorna quanto XP é necessário para atingir o próximo nível.
 */
export function getXpForNextLevel(currentLevel = 1) {
  const nextLvl = Math.max(1, currentLevel);
  return nextLvl * nextLvl * 100;
}

/**
 * Gera barra de progresso em ASCII/Unicode.
 */
export function generateProgressBar(current, target, totalBars = 10) {
  if (target <= 0) return "▰".repeat(totalBars) + " 100%";
  const ratio = Math.min(1, Math.max(0, current / target));
  const filledBars = Math.round(ratio * totalBars);
  const emptyBars = totalBars - filledBars;
  const percentage = Math.round(ratio * 100);
  return "▰".repeat(filledBars) + "▱".repeat(emptyBars) + ` ${percentage}%`;
}

/**
 * Obtém ou cria a conta de um usuário no sistema de economia.
 */
export function getUserEconomy(userKey, pushName = "") {
  const cleanId = normalizeUserKey(userKey);
  if (!cleanId) return null;

  const data = loadEconomy();
  const validPushName = pushName && !pushName.startsWith("Membro_") && pushName !== "undefined" ? pushName.trim() : "";

  if (!data.users[cleanId]) {
    data.users[cleanId] = {
      userId: cleanId,
      name: validPushName || formatPhoneNumber(cleanId),
      wallet: 1000, // Bônus de boas-vindas: 1.000 vCoins
      bank: 0,
      bankLimit: 50000,
      xp: 0,
      level: 1,
      title: "Iniciante",
      stickersCreated: 0,
      commandsUsed: 0,
      workCount: 0,
      crimeCount: 0,
      robberyCount: 0,
      stolenTotal: 0,
      mineCount: 0,
      casinoWins: 0,
      dailyStreak: 0,
      lastDaily: 0,
      lastWork: 0,
      lastCrime: 0,
      lastRobbery: 0,
      lastMine: 0,
      badges: ["🪙 Pioneiro"],
      inventory: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    saveEconomy(data);
  } else {
    // Atualiza nome real sempre que um pushName válido for detectado
    if (validPushName && validPushName !== data.users[cleanId].name) {
      data.users[cleanId].name = validPushName;
      saveEconomy(data);
    } else if (/^Membro_\d+$/i.test(data.users[cleanId].name)) {
      data.users[cleanId].name = formatPhoneNumber(cleanId);
      saveEconomy(data);
    }
  }

  // Recalcula nível e normaliza campos
  const user = data.users[cleanId];
  const calculatedLvl = calculateLevel(user.xp);
  if (calculatedLvl !== user.level) {
    user.level = calculatedLvl;
    saveEconomy(data);
  }

  return user;
}

/**
 * Verifica e concede automaticamente novos emblemas/conquistas ao usuário.
 */
export function checkAndAwardBadges(userKey, extraContext = {}) {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return [];

  const data = loadEconomy();
  const targetUser = data.users[cleanId];
  if (!targetUser.badges) targetUser.badges = ["🪙 Pioneiro"];

  const newBadges = [];

  for (const ach of ACHIEVEMENTS) {
    const badgeName = ach.name;
    const hasBadge = targetUser.badges.some((b) => b === badgeName || b.includes(ach.name.replace(/^[^\w\s]+\s*/, "")));
    if (!hasBadge) {
      const qualifies = typeof ach.req === "function" ? ach.req(targetUser, extraContext) : false;
      if (qualifies) {
        targetUser.badges.push(badgeName);
        newBadges.push(ach);
      }
    }
  }

  if (newBadges.length > 0) {
    targetUser.updatedAt = Date.now();
    saveEconomy(data);
  }

  return newBadges;
}

/**
 * Concede manualmente uma insígnia/emblema a um usuário (usado pelo Painel Web).
 */
export function awardBadge(userKey, badgeName) {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  const data = loadEconomy();
  if (!data.users[cleanId].badges) data.users[cleanId].badges = [];
  if (!data.users[cleanId].badges.includes(badgeName)) {
    data.users[cleanId].badges.push(badgeName);
    data.users[cleanId].updatedAt = Date.now();
    saveEconomy(data);
  }
  return { success: true, user: data.users[cleanId] };
}

/**
 * Revoga uma insígnia/emblema de um usuário (usado pelo Painel Web).
 */
export function revokeBadge(userKey, badgeName) {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  const data = loadEconomy();
  if (data.users[cleanId].badges) {
    data.users[cleanId].badges = data.users[cleanId].badges.filter((b) => b !== badgeName);
    data.users[cleanId].updatedAt = Date.now();
    saveEconomy(data);
  }
  return { success: true, user: data.users[cleanId] };
}

/**
 * Adiciona vCoins na carteira ou banco.
 */
export function addCoins(userKey, amount, target = "wallet", reason = "Bônus") {
  const cleanId = normalizeUserKey(userKey);
  const qty = Math.max(0, Math.floor(Number(amount) || 0));
  if (!cleanId || qty <= 0) return false;

  const data = loadEconomy();
  const user = getUserEconomy(cleanId);
  if (!user) return false;

  if (target === "bank") {
    data.users[cleanId].bank += qty;
  } else {
    data.users[cleanId].wallet += qty;
  }

  data.users[cleanId].updatedAt = Date.now();
  data.transactions.unshift({
    type: "ADD",
    userId: cleanId,
    amount: qty,
    target,
    reason,
    timestamp: Date.now(),
  });
  if (data.transactions.length > 200) data.transactions.pop();

  saveEconomy(data);
  checkAndAwardBadges(cleanId);
  return data.users[cleanId];
}

/**
 * Remove vCoins da carteira ou banco com segurança.
 */
export function removeCoins(userKey, amount, source = "wallet", reason = "Débito") {
  const cleanId = normalizeUserKey(userKey);
  const qty = Math.max(0, Math.floor(Number(amount) || 0));
  if (!cleanId || qty <= 0) return false;

  const data = loadEconomy();
  const user = getUserEconomy(cleanId);
  if (!user) return false;

  if (source === "bank") {
    if (data.users[cleanId].bank < qty) return false;
    data.users[cleanId].bank -= qty;
  } else {
    if (data.users[cleanId].wallet < qty) return false;
    data.users[cleanId].wallet -= qty;
  }

  data.users[cleanId].updatedAt = Date.now();
  data.transactions.unshift({
    type: "REMOVE",
    userId: cleanId,
    amount: qty,
    source,
    reason,
    timestamp: Date.now(),
  });
  if (data.transactions.length > 200) data.transactions.pop();

  saveEconomy(data);
  return data.users[cleanId];
}

/**
 * Adiciona XP e verifica se subiu de nível.
 */
export function addXp(userKey, xpGain = 15) {
  const cleanId = normalizeUserKey(userKey);
  const xp = Math.max(0, Math.floor(Number(xpGain) || 0));
  if (!cleanId || xp <= 0) return null;

  const data = loadEconomy();
  const user = getUserEconomy(cleanId);
  if (!user) return null;

  const oldLvl = user.level;
  data.users[cleanId].xp += xp;
  const newLvl = calculateLevel(data.users[cleanId].xp);

  let leveledUp = false;
  if (newLvl > oldLvl) {
    data.users[cleanId].level = newLvl;
    const bonus = newLvl * 500;
    data.users[cleanId].wallet += bonus;
    data.users[cleanId].bankLimit += 25000;
    leveledUp = true;
  }

  saveEconomy(data);
  checkAndAwardBadges(cleanId);

  return {
    user: data.users[cleanId],
    leveledUp,
    oldLevel: oldLvl,
    newLevel: newLvl,
  };
}

/**
 * Registra a criação de uma figurinha e concede vCoins e XP.
 */
export function recordStickerCreation(userKey, pushName = "") {
  const cleanId = normalizeUserKey(userKey);
  if (!cleanId) return;
  const user = getUserEconomy(cleanId, pushName);
  if (!user) return;

  const data = loadEconomy();
  data.users[cleanId].stickersCreated = (data.users[cleanId].stickersCreated || 0) + 1;
  saveEconomy(data);

  addCoins(cleanId, 50, "wallet", "Criação de Figurinha");
  addXp(cleanId, 20);
  checkAndAwardBadges(cleanId);
}

/**
 * Registra o uso de comandos gerais para progressão.
 */
export function recordCommandUsage(userKey, pushName = "") {
  const cleanId = normalizeUserKey(userKey);
  if (!cleanId) return;
  const user = getUserEconomy(cleanId, pushName);
  if (!user) return;

  const data = loadEconomy();
  data.users[cleanId].commandsUsed = (data.users[cleanId].commandsUsed || 0) + 1;
  saveEconomy(data);

  addXp(cleanId, 10);
  checkAndAwardBadges(cleanId);
}

/**
 * Deposita dinheiro da carteira no banco.
 */
export function depositToBank(userKey, amountOrAll) {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  let qty = 0;
  if (String(amountOrAll).toLowerCase() === "tudo" || String(amountOrAll).toLowerCase() === "all") {
    qty = user.wallet;
  } else {
    qty = Math.floor(Number(amountOrAll) || 0);
  }

  if (qty <= 0) {
    return { success: false, error: "Valor de depósito inválido." };
  }
  if (user.wallet < qty) {
    return { success: false, error: `Saldo insuficiente na carteira (Você possui 🪙 ${user.wallet.toLocaleString("pt-BR")} vCoins).` };
  }

  const availableBankSpace = Math.max(0, user.bankLimit - user.bank);
  if (qty > availableBankSpace) {
    return {
      success: false,
      error: `Seu cofre bancário suporta até 🪙 ${user.bankLimit.toLocaleString("pt-BR")} vCoins. Espaço restante: 🪙 ${availableBankSpace.toLocaleString("pt-BR")}. Expanda seu cofre na /loja!`,
    };
  }

  const data = loadEconomy();
  data.users[cleanId].wallet -= qty;
  data.users[cleanId].bank += qty;
  data.users[cleanId].updatedAt = Date.now();
  saveEconomy(data);
  checkAndAwardBadges(cleanId);

  return { success: true, deposited: qty, wallet: data.users[cleanId].wallet, bank: data.users[cleanId].bank };
}

/**
 * Saca dinheiro do banco para a carteira.
 */
export function withdrawFromBank(userKey, amountOrAll) {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  let qty = 0;
  if (String(amountOrAll).toLowerCase() === "tudo" || String(amountOrAll).toLowerCase() === "all") {
    qty = user.bank;
  } else {
    qty = Math.floor(Number(amountOrAll) || 0);
  }

  if (qty <= 0) {
    return { success: false, error: "Valor de saque inválido." };
  }
  if (user.bank < qty) {
    return { success: false, error: `Saldo insuficiente no banco (Você possui 🪙 ${user.bank.toLocaleString("pt-BR")} vCoins guardadas).` };
  }

  const data = loadEconomy();
  data.users[cleanId].bank -= qty;
  data.users[cleanId].wallet += qty;
  data.users[cleanId].updatedAt = Date.now();
  saveEconomy(data);

  return { success: true, withdrawn: qty, wallet: data.users[cleanId].wallet, bank: data.users[cleanId].bank };
}

/**
 * Transfere vCoins da carteira entre membros.
 */
export function transferCoins(senderKey, receiverKey, amount) {
  const senderId = normalizeUserKey(senderKey);
  const receiverId = normalizeUserKey(receiverKey);

  if (!senderId || !receiverId) {
    return { success: false, error: "Dados de remetente ou destinatário inválidos." };
  }
  if (senderId === receiverId) {
    return { success: false, error: "Você não pode transferir vCoins para você mesmo!" };
  }

  const qty = Math.floor(Number(amount) || 0);
  if (qty <= 0) {
    return { success: false, error: "Informe um valor de transferência maior que zero." };
  }

  const sender = getUserEconomy(senderId);
  if (!sender || sender.wallet < qty) {
    return { success: false, error: `Saldo insuficiente na sua carteira. Saldo atual: 🪙 ${sender?.wallet || 0} vCoins.` };
  }

  const receiver = getUserEconomy(receiverId);
  if (!receiver) {
    return { success: false, error: "Destinatário não encontrado." };
  }

  const data = loadEconomy();
  data.users[senderId].wallet -= qty;
  data.users[receiverId].wallet += qty;

  data.transactions.unshift({
    type: "TRANSFER",
    from: senderId,
    to: receiverId,
    amount: qty,
    timestamp: Date.now(),
  });
  if (data.transactions.length > 200) data.transactions.pop();

  saveEconomy(data);

  return {
    success: true,
    amount: qty,
    senderWallet: data.users[senderId].wallet,
    receiverWallet: data.users[receiverId].wallet,
    receiverName: data.users[receiverId].name,
  };
}

/**
 * Assalta outro membro (Roubo PvP) tirando moedas de sua carteira (o cofre bancário é protegido).
 */
export function robUser(robberKey, victimKey, robberPushName = "", victimPushName = "") {
  const robberId = normalizeUserKey(robberKey);
  const victimId = normalizeUserKey(victimKey);

  if (!robberId || !victimId) {
    return { success: false, error: "Usuário alvo não especificado ou inválido." };
  }
  if (robberId === victimId) {
    return { success: false, error: "Você não pode assaltar a si mesmo! Procure outro alvo." };
  }

  const robber = getUserEconomy(robberId, robberPushName);
  const victim = getUserEconomy(victimId, victimPushName);

  if (!robber || !victim) {
    return { success: false, error: "Usuário não encontrado na base da economia." };
  }

  const now = Date.now();
  const cooldownMs = 40 * 60 * 1000; // 40 minutos
  const timeDiff = now - (robber.lastRobbery || 0);

  if (timeDiff < cooldownMs) {
    const remainingMs = cooldownMs - timeDiff;
    const minutes = Math.floor(remainingMs / (1000 * 60));
    const seconds = Math.floor((remainingMs % (1000 * 60)) / 1000);
    return {
      success: false,
      cooldown: true,
      remainingTime: `${minutes}m ${seconds}s`,
    };
  }

  // A carteira da vítima precisa ter pelo menos 200 vCoins
  if (victim.wallet < 200) {
    return {
      success: false,
      error: `O membro ${victim.name} está liso! Ele possui apenas 🪙 ${victim.wallet.toLocaleString("pt-BR")} vCoins na carteira (o cofre bancário dele é blindado). Escolha outro alvo!`,
    };
  }

  // O assaltante precisa ter pelo menos 100 vCoins de saldo para bancar a fiança se falhar
  if (robber.wallet < 100) {
    return {
      success: false,
      error: `Você precisa de pelo menos 🪙 100 vCoins na carteira para bancar os riscos do assalto caso a polícia ou a vítima te surpreenda!`,
    };
  }

  const isSuccess = Math.random() < 0.48; // 48% chance de sucesso
  const data = loadEconomy();
  data.users[robberId].lastRobbery = now;

  if (isSuccess) {
    // Rouba entre 15% e 30% da carteira da vítima
    const percent = (Math.floor(Math.random() * 16) + 15) / 100;
    const stolenAmount = Math.max(50, Math.floor(victim.wallet * percent));

    data.users[robberId].wallet += stolenAmount;
    data.users[victimId].wallet -= stolenAmount;
    data.users[robberId].stolenTotal = (data.users[robberId].stolenTotal || 0) + stolenAmount;
    data.users[robberId].robberyCount = (data.users[robberId].robberyCount || 0) + 1;
    data.users[robberId].updatedAt = now;
    data.users[victimId].updatedAt = now;

    data.transactions.unshift({
      type: "ROBBERY_SUCCESS",
      robber: robberId,
      victim: victimId,
      amount: stolenAmount,
      timestamp: now,
    });
    if (data.transactions.length > 200) data.transactions.pop();
    saveEconomy(data);

    addXp(robberId, 60);
    checkAndAwardBadges(robberId);

    return {
      success: true,
      outcome: "SUCCESS",
      stolenAmount,
      victimName: victim.name,
      robberName: robber.name,
      newRobberWallet: data.users[robberId].wallet,
      newVictimWallet: data.users[victimId].wallet,
    };
  } else {
    // Flagrante: a vítima reage ou a polícia prende, pagando compensação à vítima
    const finePercent = (Math.floor(Math.random() * 11) + 15) / 100; // 15% a 25%
    const penalty = Math.min(robber.wallet, Math.max(100, Math.floor(robber.wallet * finePercent)));

    data.users[robberId].wallet -= penalty;
    data.users[victimId].wallet += penalty; // A vítima recebe a compensação
    data.users[robberId].updatedAt = now;
    data.users[victimId].updatedAt = now;

    data.transactions.unshift({
      type: "ROBBERY_FAILED",
      robber: robberId,
      victim: victimId,
      amount: penalty,
      timestamp: now,
    });
    if (data.transactions.length > 200) data.transactions.pop();
    saveEconomy(data);

    return {
      success: true,
      outcome: "FAILED",
      penalty,
      victimName: victim.name,
      robberName: robber.name,
      newRobberWallet: data.users[robberId].wallet,
      newVictimWallet: data.users[victimId].wallet,
    };
  }
}

/**
 * Mineração de vCoins e Cripto-Ativos na blockchain da Venoy Studio (cooldown de 20 min).
 */
export function mineCoins(userKey, pushName = "") {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId, pushName);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  const now = Date.now();
  const cooldownMs = 20 * 60 * 1000; // 20 minutos
  const timeDiff = now - (user.lastMine || 0);

  if (timeDiff < cooldownMs) {
    const remainingMs = cooldownMs - timeDiff;
    const minutes = Math.floor(remainingMs / (1000 * 60));
    const seconds = Math.floor((remainingMs % (1000 * 60)) / 1000);
    return {
      success: false,
      cooldown: true,
      remainingTime: `${minutes}m ${seconds}s`,
    };
  }

  // Base: 150 a 450 vCoins
  let reward = Math.floor(Math.random() * (450 - 150 + 1)) + 150;
  let rareFind = null;
  const rand = Math.random();

  if (rand < 0.05) {
    reward += 2500;
    rareFind = "🪙 Bloco Raro de Cripto vCoins (+2.500 vCoins)";
  } else if (rand < 0.20) {
    reward += 1000;
    rareFind = "💎 Diamante Bruto de Mineração (+1.000 vCoins)";
  }

  const data = loadEconomy();
  data.users[cleanId].wallet += reward;
  data.users[cleanId].lastMine = now;
  data.users[cleanId].mineCount = (data.users[cleanId].mineCount || 0) + 1;
  data.users[cleanId].updatedAt = now;
  saveEconomy(data);

  addXp(cleanId, 30);
  checkAndAwardBadges(cleanId);

  return {
    success: true,
    reward,
    rareFind,
    mineCount: data.users[cleanId].mineCount,
    newWallet: data.users[cleanId].wallet,
  };
}

/**
 * Caça-Níquel (Slot Machine) Clássico 🎰.
 */
export function playSlotMachine(userKey, betAmount, pushName = "") {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId, pushName);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  const amount = Math.floor(Number(betAmount) || 0);
  if (amount < 50) {
    return { success: false, error: "A aposta mínima no Caça-Níquel é de 🪙 50 vCoins." };
  }
  if (user.wallet < amount) {
    return { success: false, error: `Saldo insuficiente na carteira (Você possui 🪙 ${user.wallet.toLocaleString("pt-BR")} vCoins).` };
  }

  const symbols = [
    { emoji: "🍒", name: "Cereja", weight: 35, mult3: 2.5 },
    { emoji: "🍋", name: "Limão", weight: 30, mult3: 3.5 },
    { emoji: "🍇", name: "Uva", weight: 20, mult3: 5.0 },
    { emoji: "💎", name: "Diamante", weight: 10, mult3: 8.0 },
    { emoji: "7️⃣", name: "Sete da Sorte", weight: 5, mult3: 15.0 },
  ];

  function pickRandomSymbol() {
    const totalWeight = symbols.reduce((acc, s) => acc + s.weight, 0);
    let r = Math.random() * totalWeight;
    for (const s of symbols) {
      if (r < s.weight) return s;
      r -= s.weight;
    }
    return symbols[0];
  }

  const s1 = pickRandomSymbol();
  const s2 = pickRandomSymbol();
  const s3 = pickRandomSymbol();
  const reels = [s1.emoji, s2.emoji, s3.emoji];

  const data = loadEconomy();
  let won = false;
  let multiplier = 0;
  let payout = 0;
  let prizeName = "";

  if (s1.emoji === s2.emoji && s2.emoji === s3.emoji) {
    won = true;
    multiplier = s1.mult3;
    payout = Math.floor(amount * multiplier);
    prizeName = `🎉 TRINCADA DE ${s1.name.toUpperCase()} (JACKPOT ${multiplier}x)`;
  } else if (s1.emoji === s2.emoji || s2.emoji === s3.emoji || s1.emoji === s3.emoji) {
    won = true;
    multiplier = 1.5;
    payout = Math.floor(amount * multiplier);
    prizeName = "✨ PAR PREMIADO (1.5x)";
  }

  if (won) {
    const profit = payout - amount;
    data.users[cleanId].wallet += profit;
    data.users[cleanId].casinoWins = (data.users[cleanId].casinoWins || 0) + 1;
    data.users[cleanId].updatedAt = Date.now();
    saveEconomy(data);

    addXp(cleanId, 40);
    checkAndAwardBadges(cleanId);

    return {
      success: true,
      won: true,
      reels,
      multiplier,
      payout,
      profit,
      prizeName,
      newWallet: data.users[cleanId].wallet,
    };
  } else {
    data.users[cleanId].wallet -= amount;
    data.users[cleanId].updatedAt = Date.now();
    saveEconomy(data);

    return {
      success: true,
      won: false,
      reels,
      loss: amount,
      newWallet: data.users[cleanId].wallet,
    };
  }
}

/**
 * Coleta a recompensa diária (Daily) com bônus de sequência (streak).
 */
export function claimDaily(userKey) {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  const now = Date.now();
  const cooldownMs = 24 * 60 * 60 * 1000; // 24h
  const streakToleranceMs = 48 * 60 * 60 * 1000; // 48h para manter a sequência

  const timeDiff = now - (user.lastDaily || 0);
  if (timeDiff < cooldownMs) {
    const remainingMs = cooldownMs - timeDiff;
    const hours = Math.floor(remainingMs / (1000 * 60 * 60));
    const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
    return {
      success: false,
      cooldown: true,
      remainingTime: `${hours}h ${minutes}m`,
    };
  }

  let currentStreak = user.dailyStreak || 0;
  if (timeDiff <= streakToleranceMs) {
    currentStreak += 1;
  } else {
    currentStreak = 1;
  }

  const streakBonus = Math.min(currentStreak, 5) * 250;
  const totalReward = 750 + streakBonus;
  const xpReward = 50 + currentStreak * 15;

  const data = loadEconomy();
  data.users[cleanId].wallet += totalReward;
  data.users[cleanId].dailyStreak = currentStreak;
  data.users[cleanId].lastDaily = now;
  saveEconomy(data);

  addXp(cleanId, xpReward);
  checkAndAwardBadges(cleanId);

  return {
    success: true,
    reward: totalReward,
    baseReward: 750,
    streakBonus,
    streak: currentStreak,
    xp: xpReward,
    newWallet: data.users[cleanId].wallet,
  };
}

const PROFESSIONS = [
  { title: "Desenvolvedor Fullstack na Venoy Studio", min: 450, max: 800, emoji: "💻" },
  { title: "Criador Oficial de Sound Stickers", min: 400, max: 700, emoji: "🔊" },
  { title: "Editor de Reels no Remotion", min: 380, max: 680, emoji: "🎬" },
  { title: "Trader de Cripto e vCoins", min: 300, max: 900, emoji: "📈" },
  { title: "Moderador de Grupos do WhatsApp", min: 250, max: 550, emoji: "🛡️" },
  { title: "Piloto de Drone Audiovisual", min: 350, max: 650, emoji: "🚁" },
  { title: "Barista Gourmet de Cafeteria Tech", min: 220, max: 480, emoji: "☕" },
  { title: "Engenheiro de Prompt da Venoy AI", min: 420, max: 780, emoji: "🤖" },
  { title: "Designer de Interfaces Anti-AI Slop", min: 460, max: 820, emoji: "🎨" },
  { title: "Consultor de Marketing e Tráfego Pago", min: 390, max: 750, emoji: "🎯" },
];

/**
 * Realiza um trabalho e ganha vCoins (cooldown de 30 min).
 */
export function doWork(userKey) {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  const now = Date.now();
  const cooldownMs = 30 * 60 * 1000; // 30 minutos
  const timeDiff = now - (user.lastWork || 0);

  if (timeDiff < cooldownMs) {
    const remainingMs = cooldownMs - timeDiff;
    const minutes = Math.floor(remainingMs / (1000 * 60));
    const seconds = Math.floor((remainingMs % (1000 * 60)) / 1000);
    return {
      success: false,
      cooldown: true,
      remainingTime: `${minutes}m ${seconds}s`,
    };
  }

  const job = PROFESSIONS[Math.floor(Math.random() * PROFESSIONS.length)];
  const salary = Math.floor(Math.random() * (job.max - job.min + 1)) + job.min;
  const xpReward = 35;

  const data = loadEconomy();
  data.users[cleanId].wallet += salary;
  data.users[cleanId].lastWork = now;
  data.users[cleanId].workCount = (data.users[cleanId].workCount || 0) + 1;
  saveEconomy(data);

  addXp(cleanId, xpReward);
  checkAndAwardBadges(cleanId);

  return {
    success: true,
    job: job.title,
    emoji: job.emoji,
    salary,
    xp: xpReward,
    newWallet: data.users[cleanId].wallet,
  };
}

/**
 * Tenta realizar um crime com risco de ser pego pela polícia (cooldown de 45 min).
 */
export function commitCrime(userKey) {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  const now = Date.now();
  const cooldownMs = 45 * 60 * 1000; // 45 minutos
  const timeDiff = now - (user.lastCrime || 0);

  if (timeDiff < cooldownMs) {
    const remainingMs = cooldownMs - timeDiff;
    const minutes = Math.floor(remainingMs / (1000 * 60));
    const seconds = Math.floor((remainingMs % (1000 * 60)) / 1000);
    return {
      success: false,
      cooldown: true,
      remainingTime: `${minutes}m ${seconds}s`,
    };
  }

  const isSuccess = Math.random() < 0.55; // 55% de chance de sucesso
  const data = loadEconomy();
  data.users[cleanId].lastCrime = now;

  if (isSuccess) {
    const loot = Math.floor(Math.random() * (1400 - 400 + 1)) + 400;
    data.users[cleanId].wallet += loot;
    data.users[cleanId].crimeCount = (data.users[cleanId].crimeCount || 0) + 1;
    saveEconomy(data);

    addXp(cleanId, 50);
    checkAndAwardBadges(cleanId);

    const successfulMissions = [
      "Invadiu os servidores da concorrência e vendeu as credenciais na dark web",
      "Hackeou uma máquina de cassino e sacou todo o jackpot de vCoins",
      "Interceptou um caminhão de transportes de figurinhas raras e faturou pesado",
      "Realizou um golpe elegante de engenharia reversa e lucrou sem deixar rastros",
    ];
    const story = successfulMissions[Math.floor(Math.random() * successfulMissions.length)];

    return {
      success: true,
      outcome: "SUCCESS",
      loot,
      story,
      newWallet: data.users[cleanId].wallet,
    };
  } else {
    const fine = Math.min(user.wallet, Math.floor(Math.random() * (700 - 250 + 1)) + 250);
    data.users[cleanId].wallet -= fine;
    saveEconomy(data);

    const failureStories = [
      "O alarme tocou, a polícia cercou o local e você pagou fiança para não ir em cana!",
      "A câmera de segurança gravou seu rosto e o BO te custou uma multa pesada!",
      "O comparsa te traiu e dedurou o esquema para a SWAT do WhatsApp!",
    ];
    const story = failureStories[Math.floor(Math.random() * failureStories.length)];

    return {
      success: true,
      outcome: "BUSTED",
      fine,
      story,
      newWallet: data.users[cleanId].wallet,
    };
  }
}

/**
 * Apostas de Cassino em vCoins (Cara ou Coroa, Dado, Roleta).
 */
export function playBet(userKey, gameType, choice, betAmount) {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  const amount = Math.floor(Number(betAmount) || 0);
  if (amount < 50) {
    return { success: false, error: "A aposta mínima é de 🪙 50 vCoins." };
  }
  if (user.wallet < amount) {
    return { success: false, error: `Saldo insuficiente na carteira (Você possui 🪙 ${user.wallet.toLocaleString("pt-BR")} vCoins).` };
  }

  const cleanGame = String(gameType || "").toLowerCase().trim();
  const cleanChoice = String(choice || "").toLowerCase().trim();

  // 1. Cara ou Coroa (2x)
  if (["cara", "coroa", "moeda", "coin"].includes(cleanGame) || ["cara", "coroa"].includes(cleanChoice)) {
    const userChoice = ["cara", "coroa"].includes(cleanChoice) ? cleanChoice : cleanGame;
    const result = Math.random() < 0.5 ? "cara" : "coroa";
    const won = userChoice === result;

    const data = loadEconomy();
    if (won) {
      data.users[cleanId].wallet += amount;
      data.users[cleanId].casinoWins = (data.users[cleanId].casinoWins || 0) + 1;
      saveEconomy(data);
      addXp(cleanId, 25);
      checkAndAwardBadges(cleanId);
      return {
        success: true,
        won: true,
        game: "Cara ou Coroa",
        result,
        userChoice,
        multiplier: 2,
        profit: amount,
        newWallet: data.users[cleanId].wallet,
      };
    } else {
      data.users[cleanId].wallet -= amount;
      saveEconomy(data);
      return {
        success: true,
        won: false,
        game: "Cara ou Coroa",
        result,
        userChoice,
        loss: amount,
        newWallet: data.users[cleanId].wallet,
      };
    }
  }

  // 2. Dado [1 a 6] (5x)
  if (["dado", "dice"].includes(cleanGame)) {
    const userNum = parseInt(cleanChoice, 10);
    if (isNaN(userNum) || userNum < 1 || userNum > 6) {
      return { success: false, error: "Escolha um número entre 1 e 6 para apostar no dado! Ex: `/apostar dado 4 500`" };
    }
    const rolled = Math.floor(Math.random() * 6) + 1;
    const won = userNum === rolled;

    const data = loadEconomy();
    if (won) {
      const profit = amount * 5;
      data.users[cleanId].wallet += profit;
      data.users[cleanId].casinoWins = (data.users[cleanId].casinoWins || 0) + 1;
      saveEconomy(data);
      addXp(cleanId, 50);
      checkAndAwardBadges(cleanId);
      return {
        success: true,
        won: true,
        game: "Dado da Sorte",
        result: rolled,
        userChoice: userNum,
        multiplier: 5,
        profit,
        newWallet: data.users[cleanId].wallet,
      };
    } else {
      data.users[cleanId].wallet -= amount;
      saveEconomy(data);
      return {
        success: true,
        won: false,
        game: "Dado da Sorte",
        result: rolled,
        userChoice: userNum,
        loss: amount,
        newWallet: data.users[cleanId].wallet,
      };
    }
  }

  // Default: Roleta (vermelho/preto/verde)
  const rouletteChoice = ["vermelho", "preto", "verde"].includes(cleanChoice)
    ? cleanChoice
    : ["vermelho", "preto", "verde"].includes(cleanGame)
      ? cleanGame
      : "vermelho";

  const num = Math.floor(Math.random() * 37);
  let color = num === 0 ? "verde" : num % 2 === 0 ? "preto" : "vermelho";
  const won = rouletteChoice === color;

  const data = loadEconomy();
  if (won) {
    const mult = color === "verde" ? 14 : 2;
    const profit = amount * (mult - 1);
    data.users[cleanId].wallet += profit;
    data.users[cleanId].casinoWins = (data.users[cleanId].casinoWins || 0) + 1;
    saveEconomy(data);
    addXp(cleanId, color === "verde" ? 100 : 30);
    checkAndAwardBadges(cleanId);
    return {
      success: true,
      won: true,
      game: "Roleta VIP",
      result: `${num} (${color})`,
      userChoice: rouletteChoice,
      multiplier: mult,
      profit,
      newWallet: data.users[cleanId].wallet,
    };
  } else {
    data.users[cleanId].wallet -= amount;
    saveEconomy(data);
    return {
      success: true,
      won: false,
      game: "Roleta VIP",
      result: `${num} (${color})`,
      userChoice: rouletteChoice,
      loss: amount,
      newWallet: data.users[cleanId].wallet,
    };
  }
}

export const SHOP_CATALOG = [
  {
    id: "titulo_magnata",
    name: "Título: 👑 Magnata dos Stickers",
    price: 10000,
    type: "title",
    value: "👑 Magnata dos Stickers",
    description: "Exibe no topo do seu /perfil com emblema dourado de prestígio.",
  },
  {
    id: "titulo_dj",
    name: "Título: 🔊 DJ Oficial do WhatsApp",
    price: 7500,
    type: "title",
    value: "🔊 DJ Oficial do WhatsApp",
    description: "Para quem é viciado em criar figurinhas com áudio.",
  },
  {
    id: "titulo_bilionario",
    name: "Título: 💎 Bilionário de Elite",
    price: 25000,
    type: "title",
    value: "💎 Bilionário de Elite",
    description: "O título mais cobiçado de toda a economia Venoy.",
  },
  {
    id: "cofre_suico",
    name: "Expansão: 🏦 Cofre Suíço (+50.000)",
    price: 3500,
    type: "bank_limit",
    value: 50000,
    description: "Aumenta o limite de vCoins guardadas no banco em +50.000.",
  },
  {
    id: "cofre_blindado",
    name: "Expansão: 🏰 Cofre Blindado (+200.000)",
    price: 12000,
    type: "bank_limit",
    value: 20000,
    description: "Aumenta o limite de vCoins guardadas no banco em +200.000.",
  },
  {
    id: "badge_patrao",
    name: "Distintivo: ⚜️ Patrão da Economia",
    price: 5000,
    type: "badge",
    value: "⚜️ Patrão da Economia",
    description: "Emblema exclusivo adicionado à galeria de conquistas do seu perfil.",
  },
];

/**
 * Compra um item da loja com vCoins.
 */
export function buyShopItem(userKey, itemId) {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  const item = SHOP_CATALOG.find((i) => i.id === itemId);
  if (!item) {
    return { success: false, error: "Item não encontrado no catálogo da loja." };
  }

  if (user.wallet < item.price) {
    return {
      success: false,
      error: `Saldo insuficiente na carteira. O item custa 🪙 ${item.price.toLocaleString("pt-BR")} vCoins e você tem 🪙 ${user.wallet.toLocaleString("pt-BR")}.`,
    };
  }

  const data = loadEconomy();
  data.users[cleanId].wallet -= item.price;

  if (item.type === "title") {
    data.users[cleanId].title = item.value;
  } else if (item.type === "bank_limit") {
    data.users[cleanId].bankLimit = (data.users[cleanId].bankLimit || 50000) + item.value;
  } else if (item.type === "badge") {
    if (!data.users[cleanId].badges) data.users[cleanId].badges = [];
    if (!data.users[cleanId].badges.includes(item.value)) {
      data.users[cleanId].badges.push(item.value);
    }
  }

  data.users[cleanId].updatedAt = Date.now();
  saveEconomy(data);

  return {
    success: true,
    item,
    newWallet: data.users[cleanId].wallet,
  };
}

/**
 * Retorna o Ranking dos membros mais ricos em vCoins (Patrimônio = Carteira + Banco).
 */
export function getLeaderboard(limit = 10) {
  const data = loadEconomy();
  const allUsers = Object.values(data.users || {});

  const sorted = allUsers
    .map((u) => ({
      userId: u.userId,
      name: sanitizeUserName(u.name, u.userId),
      wallet: u.wallet || 0,
      bank: u.bank || 0,
      netWorth: (u.wallet || 0) + (u.bank || 0),
      level: u.level || 1,
      title: u.title || "Iniciante",
      badges: u.badges || ["🪙 Pioneiro"],
    }))
    .sort((a, b) => b.netWorth - a.netWorth)
    .slice(0, limit);

  return sorted;
}

/**
 * Obtém a posição de um usuário específico no Ranking Global.
 */
export function getUserRankPosition(userKey) {
  const cleanId = normalizeUserKey(userKey);
  const data = loadEconomy();
  const allUsers = Object.values(data.users || {});

  const sorted = allUsers
    .map((u) => ({
      userId: u.userId,
      netWorth: (u.wallet || 0) + (u.bank || 0),
    }))
    .sort((a, b) => b.netWorth - a.netWorth);

  const index = sorted.findIndex((u) => u.userId === cleanId);
  return index >= 0 ? index + 1 : sorted.length + 1;
}

/**
 * Estatísticas globais da Economia para o Painel Web.
 */
export function getEconomyStats() {
  const data = loadEconomy();
  const allUsers = Object.values(data.users || {});

  let totalWallet = 0;
  let totalBank = 0;
  let totalXp = 0;
  let highestNetWorth = 0;
  let richestUser = null;

  for (const u of allUsers) {
    const net = (u.wallet || 0) + (u.bank || 0);
    totalWallet += u.wallet || 0;
    totalBank += u.bank || 0;
    totalXp += u.xp || 0;

    if (net > highestNetWorth) {
      highestNetWorth = net;
      richestUser = u;
    }
  }

  const totalCirculation = totalWallet + totalBank;
  const userCount = allUsers.length;
  const avgLevel = userCount > 0 ? (allUsers.reduce((sum, u) => sum + (u.level || 1), 0) / userCount).toFixed(1) : 1;

  // Estatísticas de Conquistas Globais
  const achievementStats = ACHIEVEMENTS.map((ach) => {
    const unlockedCount = allUsers.filter((u) => (u.badges || []).includes(ach.name)).length;
    return {
      id: ach.id,
      name: ach.name,
      icon: ach.icon,
      desc: ach.desc,
      unlockedCount,
      unlockedPercent: userCount > 0 ? Math.round((unlockedCount / userCount) * 100) : 0,
    };
  });

  return {
    totalAccounts: userCount,
    totalCirculation,
    totalWallet,
    totalBank,
    highestNetWorth,
    richestUser: richestUser ? { name: sanitizeUserName(richestUser.name, richestUser.userId), netWorth: highestNetWorth } : null,
    avgLevel,
    achievementStats,
    recentTransactions: (data.transactions || []).slice(0, 25),
  };
}

/**
 * Ajusta o saldo de um usuário manualmente (usado pelo Painel Web Administrativo).
 */
export function adjustUserBalance(userKey, amount, reason = "Ajuste Administrativo", admin = "Admin") {
  const cleanId = normalizeUserKey(userKey);
  const user = getUserEconomy(cleanId);
  if (!user) return { success: false, error: "Usuário não encontrado." };

  const delta = Number(amount) || 0;
  const data = loadEconomy();

  data.users[cleanId].wallet = Math.max(0, (data.users[cleanId].wallet || 0) + delta);
  data.users[cleanId].updatedAt = Date.now();

  data.transactions.unshift({
    type: delta >= 0 ? "ADMIN_GRANT" : "ADMIN_DEDUCT",
    userId: cleanId,
    amount: delta,
    admin,
    reason,
    timestamp: Date.now(),
  });
  if (data.transactions.length > 200) data.transactions.pop();

  saveEconomy(data);
  checkAndAwardBadges(cleanId);

  return {
    success: true,
    user: data.users[cleanId],
    adjustedAmount: delta,
  };
}

/**
 * Atualiza o perfil completo de um usuário na economia (nome, carteira, banco, nível, xp).
 */
export function updateUserEconomy(userKey, updates = {}) {
  const cleanId = normalizeUserKey(userKey);
  if (!cleanId) return { success: false, error: "Identificador de usuário inválido." };

  const data = loadEconomy();
  if (!data.users[cleanId]) {
    getUserEconomy(cleanId);
  }
  const user = data.users[cleanId];

  if (typeof updates.name === "string" && updates.name.trim()) {
    user.name = sanitizeUserName(updates.name.trim(), cleanId);
  }
  if (typeof updates.wallet !== "undefined" && !isNaN(updates.wallet)) {
    user.wallet = Math.max(0, Math.floor(Number(updates.wallet)));
  }
  if (typeof updates.bank !== "undefined" && !isNaN(updates.bank)) {
    user.bank = Math.max(0, Math.floor(Number(updates.bank)));
  }
  if (typeof updates.level !== "undefined" && !isNaN(updates.level)) {
    user.level = Math.max(1, Math.floor(Number(updates.level)));
  }
  if (typeof updates.xp !== "undefined" && !isNaN(updates.xp)) {
    user.xp = Math.max(0, Math.floor(Number(updates.xp)));
  }
  user.updatedAt = Date.now();

  saveEconomy(data);
  checkAndAwardBadges(cleanId);

  return {
    success: true,
    user,
    message: `Usuário ${cleanId} atualizado com sucesso.`,
  };
}

/**
 * Remove completamente um usuário da economia e do ranking.
 */
export function deleteUserEconomy(userKey) {
  const cleanId = normalizeUserKey(userKey);
  if (!cleanId) return { success: false, error: "Identificador de usuário inválido." };

  const data = loadEconomy();
  if (!data.users[cleanId]) {
    return { success: false, error: "Usuário não encontrado na base de dados da economia." };
  }

  delete data.users[cleanId];
  if (Array.isArray(data.transactions)) {
    data.transactions = data.transactions.filter((t) => t.userId !== cleanId);
  }

  saveEconomy(data);

  return {
    success: true,
    userId: cleanId,
    message: `Usuário ${cleanId} removido da economia com sucesso.`,
  };
}
