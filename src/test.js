/**
 * Arquivo de testes automatizados do Venoy Bot.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { runTests as runPaymentTests } from "./test/payment-and-vip.test.js";
import { runBroadcastTests } from "./test/broadcast.test.js";
import { runAiAndPlansTests } from "./test/ai-and-plans.test.js";
import { testGroupBreather } from "./test/group-breather.test.js";
import { runPanelTests } from "./test/panel.test.js";
import { runEconomyTests } from "./test/economy.test.js";
import { runPrivateVipTests } from "./test/private-vip.test.js";
import { runMediaBatchTests } from "./test/media-batch.test.js";
import { runRestartAndResilienceTests } from "./test/restart-and-resilience.test.js";
import { runSoundStickerTests } from "./test/sound-sticker.test.js";
import { runNatalTests } from "./test/natal.test.js";

(async () => {
  try {
    await runPaymentTests();
    await runBroadcastTests();
    await runAiAndPlansTests();
    await testGroupBreather();
    await runEconomyTests();
    await runPrivateVipTests();
    await runMediaBatchTests();
    await runRestartAndResilienceTests();
    await runSoundStickerTests();
    await runNatalTests();
    await runPanelTests();
    console.log("\n🚀 TODOS OS TESTES DO BOT FORAM EXECUTADOS COM 100% DE SUCESSO!");
    process.exit(0);
  } catch (error) {
    console.error("❌ Erro na execução dos testes:", error);
    process.exit(1);
  }
})();
