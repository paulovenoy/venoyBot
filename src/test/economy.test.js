/**
 * Testes Unitários do Sistema de Economia vCoins e Progressão do Venoy Bot.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import assert from "node:assert";
import {
  ACHIEVEMENTS,
  addCoins,
  addXp,
  adjustUserBalance,
  awardBadge,
  buyShopItem,
  calculateLevel,
  checkAndAwardBadges,
  claimDaily,
  commitCrime,
  depositToBank,
  doWork,
  formatPhoneNumber,
  getEconomyStats,
  getLeaderboard,
  getUserEconomy,
  getUserRankPosition,
  mineCoins,
  normalizeUserKey,
  playBet,
  playSlotMachine,
  removeCoins,
  revokeBadge,
  robUser,
  sanitizeUserName,
  transferCoins,
  withdrawFromBank,
} from "../services/economy.js";

export async function runEconomyTests() {
  console.log("🧪 Iniciando testes do Sistema de Economia & vCoins...");

  const testUserA = "5511999991111";
  const testUserB = "5511999992222";

  // 1. Criação e Boas-Vindas
  const userA = getUserEconomy(testUserA, "Paulo Venoy");
  assert.strictEqual(userA.userId, testUserA);
  assert.strictEqual(typeof userA.wallet, "number");
  assert.ok(userA.wallet >= 1000, "Deve receber bônus de boas-vindas");
  console.log("✅ 1. Conta de economia criada com bônus de boas-vindas.");

  // 2. Depósito no Banco
  const depRes = depositToBank(testUserA, 500);
  assert.strictEqual(depRes.success, true);
  assert.ok(depRes.bank >= 500);
  console.log("✅ 2. Depósito no banco efetuado com sucesso.");

  // 3. Saque do Banco
  const withRes = withdrawFromBank(testUserA, 200);
  assert.strictEqual(withRes.success, true);
  assert.strictEqual(withRes.withdrawn, 200);
  console.log("✅ 3. Saque do banco efetuado com sucesso.");

  // 4. Transferência entre Usuários
  const userB = getUserEconomy(testUserB, "Cliente Teste");
  const initB = userB.wallet;
  const transRes = transferCoins(testUserA, testUserB, 150);
  assert.strictEqual(transRes.success, true);
  assert.strictEqual(transRes.amount, 150);
  assert.strictEqual(transRes.receiverWallet, initB + 150);
  console.log("✅ 4. Transferência PIX-Coin entre membros efetuada com sucesso.");

  // 5. Recompensa Diária (Daily)
  userA.lastDaily = 0;
  const dailyRes = claimDaily(testUserA);
  assert.strictEqual(dailyRes.success, true);
  assert.ok(dailyRes.reward >= 750);
  assert.ok(dailyRes.streak >= 1);
  console.log(`✅ 5. Recompensa diária coletada: 🪙 ${dailyRes.reward} vCoins (Streak: ${dailyRes.streak}).`);

  // 6. Trabalho e Profissões
  userA.lastWork = 0;
  const workRes = doWork(testUserA);
  assert.strictEqual(workRes.success, true);
  assert.ok(workRes.salary >= 200);
  assert.ok(workRes.job.length > 0);
  console.log(`✅ 6. Turno de trabalho concluído: ${workRes.job} (+🪙 ${workRes.salary} vCoins).`);

  // 7. Crime e Risco
  userA.lastCrime = 0;
  const crimeRes = commitCrime(testUserA);
  assert.strictEqual(crimeRes.success, true);
  assert.ok(["SUCCESS", "BUSTED"].includes(crimeRes.outcome));
  console.log(`✅ 7. Tentativa de crime processada com sucesso (Resultado: ${crimeRes.outcome}).`);

  // 8. Apostas / Cassino
  addCoins(testUserA, 2000, "wallet", "Fundo para Teste de Cassino");
  const betRes = playBet(testUserA, "moeda", "cara", 100);
  assert.strictEqual(betRes.success, true);
  assert.ok(typeof betRes.won === "boolean");
  console.log(`✅ 8. Aposta no Cassino (Cara ou Coroa) executada (Ganhou: ${betRes.won}).`);

  // 9. Loja de Itens e Títulos
  addCoins(testUserA, 20000, "wallet", "Fundos para Loja");
  const shopRes = buyShopItem(testUserA, "titulo_magnata");
  assert.strictEqual(shopRes.success, true);
  assert.strictEqual(shopRes.item.id, "titulo_magnata");
  const updatedUserA = getUserEconomy(testUserA);
  assert.strictEqual(updatedUserA.title, "👑 Magnata dos Stickers");
  console.log("✅ 9. Compra de título de prestígio na loja validada com sucesso.");

  // 10. Cálculo de Nível e XP
  const lvl1 = calculateLevel(0);
  const lvl2 = calculateLevel(150);
  const lvl5 = calculateLevel(1800);
  assert.strictEqual(lvl1, 1);
  assert.strictEqual(lvl2, 2);
  assert.ok(lvl5 >= 4);
  const xpRes = addXp(testUserA, 500);
  assert.ok(xpRes.user.level >= 1);
  console.log(`✅ 10. Sistema de Progressão e Nível validado (Level: ${xpRes.user.level}, XP: ${xpRes.user.xp}).`);

  // 11. Ranking e Placar
  const leaderboard = getLeaderboard(5);
  assert.ok(leaderboard.length >= 2);
  assert.ok(leaderboard[0].netWorth >= leaderboard[1].netWorth);
  const rankUserA = getUserRankPosition(testUserA);
  assert.ok(typeof rankUserA === "number" && rankUserA >= 1);
  console.log(`✅ 11. Ranking Global validado com ${leaderboard.length} posições (#1: ${leaderboard[0].name}).`);

  // 12. Estatísticas Globais
  const stats = getEconomyStats();
  assert.ok(stats.totalAccounts >= 2);
  assert.ok(stats.totalCirculation > 0);
  console.log(`✅ 12. Estatísticas globais da economia validadas (Circulante: 🪙 ${stats.totalCirculation.toLocaleString("pt-BR")}).`);

  // 13. Assalto PvP (Roubar)
  userA.lastRobbery = 0;
  addCoins(testUserB, 1500, "wallet", "Carteira da Vítima");
  const robRes = robUser(testUserA, testUserB, "Paulo Venoy", "Cliente Teste");
  assert.strictEqual(robRes.success, true);
  assert.ok(["SUCCESS", "FAILED"].includes(robRes.outcome));
  console.log(`✅ 13. Assalto PvP (Roubar) validado com sucesso (Resultado: ${robRes.outcome}).`);

  // 14. Mineração Cripto
  userA.lastMine = 0;
  const mineRes = mineCoins(testUserA, "Paulo Venoy");
  assert.strictEqual(mineRes.success, true);
  assert.ok(mineRes.reward >= 150);
  console.log(`✅ 14. Mineração Cripto validada com sucesso (+🪙 ${mineRes.reward} vCoins).`);

  // 15. Caça-Níquel (Slot Machine)
  addCoins(testUserA, 1000, "wallet", "Saldo Caça-Níquel");
  const slotRes = playSlotMachine(testUserA, 100, "Paulo Venoy");
  assert.strictEqual(slotRes.success, true);
  assert.strictEqual(slotRes.reels.length, 3);
  console.log(`✅ 15. Caça-Níquel (Slot Machine) validado: [ ${slotRes.reels.join(" | ")} ] (Ganhou: ${slotRes.won}).`);

  // 16. Sistema de Conquistas e Emblemas (Badges)
  const awardedBadges = checkAndAwardBadges(testUserA);
  assert.ok(Array.isArray(awardedBadges));
  const grantRes = awardBadge(testUserA, "👑 Emblema Especial");
  assert.strictEqual(grantRes.success, true);
  assert.ok(grantRes.user.badges.includes("👑 Emblema Especial"));
  const revokeRes = revokeBadge(testUserA, "👑 Emblema Especial");
  assert.strictEqual(revokeRes.success, true);
  assert.ok(!revokeRes.user.badges.includes("👑 Emblema Especial"));
  console.log("✅ 16. Sistema de Conquistas e Emblemas dinâmicos validado com 100% de sucesso.");

  // 17. Sanitização de Nomes Reais
  const cleanPhone = formatPhoneNumber("5511999998888");
  assert.strictEqual(cleanPhone, "+55 (11) 99999-8888");
  const sanitizedReal = sanitizeUserName("Paulo Venoy", "5511999991111");
  assert.strictEqual(sanitizedReal, "Paulo Venoy");
  const sanitizedDoido = sanitizeUserName("Membro_1234", "5511999991111");
  assert.strictEqual(sanitizedDoido, "+55 (11) 99999-1111");
  console.log("✅ 17. Sanitização de Nomes Reais e eliminação de nomes bizarros validada com sucesso.");

  console.log("\n🎉 TODOS OS TESTES DE ECONOMIA & vCoins PASSARAM COM 100% DE SUCESSO!\n");
}

if (process.argv[1]?.includes("economy.test.js")) {
  runEconomyTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
