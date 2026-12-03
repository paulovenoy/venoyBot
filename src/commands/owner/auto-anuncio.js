/**
 * Comando de Controle do Auto-Anúncio Periódico.
 * Permite ao Dono ligar, desligar, alterar tempo e disparar comunicados no grupo oficial.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import {
  getAutoAnnouncerConfig,
  setAutoAnnouncerEnabled,
  setAutoAnnouncerInterval,
  triggerAnnouncementNow,
} from "../../services/auto-announcer.js";
import { getOfficialGroupId } from "../../services/access-control.js";

export default {
  name: "auto-anuncio",
  description:
    "Gerencia os anúncios periódicos automáticos no grupo oficial.",
  commands: ["auto-anuncio", "autoanuncio", "anuncio-automatico"],
  usage: `${PREFIX}auto-anuncio [on | off | tempo <minutos> | agora | status]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    sendErrorReply,
    sendReact,
    sendReply,
    sendSuccessReply,
    sendWaitReact,
    socket,
  }) => {
    const subCommand = (args[0] || "").toLowerCase().trim();

    // 1. Ativar auto-anúncio
    if (subCommand === "on" || subCommand === "ativar" || subCommand === "1") {
      await sendReact("✅");
      const cfg = setAutoAnnouncerEnabled(true);
      await sendSuccessReply(
        `Auto-anúncio periódico ATIVADO!\n\n` +
          `⏱️ Intervalo atual: a cada ${cfg.intervalMinutes} minutos.\n` +
          `🏰 Alvo: todos os grupos oficiais com *VENOY* ou *PATH* no nome.`
      );
      return;
    }

    // 2. Desativar auto-anúncio
    if (subCommand === "off" || subCommand === "desativar" || subCommand === "0") {
      await sendReact("🛑");
      setAutoAnnouncerEnabled(false);
      await sendSuccessReply(
        "Auto-anúncio periódico DESATIVADO no grupo oficial."
      );
      return;
    }

    // 3. Ajustar intervalo de tempo
    if (subCommand === "tempo" || subCommand === "minutos" || subCommand === "intervalo") {
      const minutes = parseInt(args[1], 10);
      if (!minutes || minutes < 1) {
        await sendErrorReply(
          `Informe um tempo válido em minutos! Exemplo: *${PREFIX}auto-anuncio tempo 5*`
        );
        return;
      }
      await sendReact("⏱️");
      const cfg = setAutoAnnouncerInterval(minutes);
      await sendSuccessReply(
        `Intervalo atualizado com sucesso!\nO bot agora enviará anúncios a cada *${cfg.intervalMinutes} minutos* nos grupos oficiais VENOY/PATH.`
      );
      return;
    }

    // 4. Disparar anúncio agora mesmo
    if (subCommand === "agora" || subCommand === "forcar" || subCommand === "disparar") {
      await sendWaitReact();
      try {
        const result = await triggerAnnouncementNow(socket);
        await sendSuccessReply(
          `Anúncio disparado em *${result.sentCount}* grupo(s) oficial(is) VENOY/PATH!`
        );
      } catch (err) {
        await sendErrorReply(
          `Falha ao disparar anúncio nos grupos oficiais: ${err.message}`
        );
      }
      return;
    }

    // 5. Status atual (Padrão)
    await sendReact("📊");
    const cfg = getAutoAnnouncerConfig();
    const officialId = getOfficialGroupId() || "Ainda não detectado (será resolvido ao iniciar)";
    const statusText = cfg.enabled ? "🟢 ATIVADO" : "🔴 DESATIVADO";

    const lastRun = cfg.lastTimestamp
      ? new Date(cfg.lastTimestamp).toLocaleTimeString("pt-BR")
      : "Nenhum ainda";

    const msg = `💙 *PAINEL DO AUTO-ANÚNCIO PERIÓDICO* 💙

📊 *Configurações Atuais:*
├─ 📡 *Status:* ${statusText}
├─ ⏱️ *Intervalo:* A cada ${cfg.intervalMinutes} minutos
├─ 🕒 *Último Disparo:* ${lastRun}
├─ 🏰 *Alvos:* todos os grupos com *VENOY* ou *PATH* no nome
╰─ 🎯 *Grupo oficial fixo:* \`${officialId}\`

━━━━━━━━━━━━━━━━━━━━━━━━
🛠️ *COMANDOS DISPONÍVEIS:*
👉 *${PREFIX}auto-anuncio on* — Ativa os anúncios periódicos
👉 *${PREFIX}auto-anuncio off* — Desativa os anúncios
👉 *${PREFIX}auto-anuncio tempo 5* — Define intervalo em minutos (ex: 5)
👉 *${PREFIX}auto-anuncio agora* — Força um anúncio nos grupos oficiais agora`;

    await sendReply(msg);
  },
};
