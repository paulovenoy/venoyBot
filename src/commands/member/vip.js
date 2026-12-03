/**
 * Comando VIP / PIX AtenasPay.
 * Permite a qualquer usuário assinar os planos VIP do Venoy Bot via PIX direto.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX, OFFICIAL_GROUP_LINK } from "../../config.js";
import {
  createPixCharge,
  VIP_PLANS,
} from "../../services/payment-atenaspay.js";
import { getPrefix } from "../../utils/database.js";
import { sendInteractiveVipMenu } from "../../utils/interactive-menu.js";
import { errorLog } from "../../utils/logger.js";

export default {
  name: "vip",
  description: "Ver catálogo de planos VIP e assinar via PIX com ativação automática.",
  commands: [
    "vip",
    "planos",
    "plano",
    "valores",
    "precos",
    "preco",
    "tabela",
    "pix",
    "pagar",
    "comprar",
    "comprar-vip",
    "comprarvip",
    "quero-vip",
    "doar",
  ],
  usage: `${PREFIX}vip ou ${PREFIX}planos`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    fullArgs,
    pushName,
    remoteJid,
    sendErrorReply,
    sendReact,
    sendReply,
    sendWaitReact,
    socket,
    userLid,
    webMessage,
  }) => {
    const rawChoice = (args[0] || "").toLowerCase().trim();
    const prefix = getPrefix(remoteJid) || PREFIX;

    let selectedPlan = null;

    // Sem argumentos ou pedido explícito de tabela/lista: mostra o catálogo com botões para escolher o plano
    const isCatalogRequest =
      !rawChoice ||
      rawChoice === "tabela" ||
      rawChoice === "planos" ||
      rawChoice === "plano" ||
      rawChoice === "valores" ||
      rawChoice === "precos" ||
      rawChoice === "preco" ||
      rawChoice === "menu" ||
      rawChoice === "ajuda" ||
      rawChoice === "lista";

    if (isCatalogRequest) {
      selectedPlan = null;
    } else if (
      rawChoice === "1" ||
      rawChoice === "pv" ||
      rawChoice === "privado" ||
      rawChoice === "vitalicio" ||
      rawChoice === "7.99" ||
      rawChoice === "7,99"
    ) {
      selectedPlan = 1;
    } else if (
      rawChoice === "2" ||
      rawChoice === "oficial" ||
      rawChoice === "grupo" ||
      rawChoice === "beneficios" ||
      rawChoice === "13.99" ||
      rawChoice === "13,99"
    ) {
      selectedPlan = 2;
    } else if (
      rawChoice === "3" ||
      rawChoice === "seugrupo" ||
      rawChoice === "meugrupo" ||
      rawChoice === "botnogrupo" ||
      rawChoice === "17.99" ||
      rawChoice === "17,99"
    ) {
      selectedPlan = 3;
    } else if (
      rawChoice === "4" ||
      rawChoice === "supremo" ||
      rawChoice === "servidor" ||
      rawChoice === "server" ||
      rawChoice === "vps" ||
      rawChoice === "24.99" ||
      rawChoice === "24,99"
    ) {
      selectedPlan = 4;
    } else {
      selectedPlan = null;
    }

    // Se o usuário pediu o catálogo (ou clicou em Planos VIP no menu):
    if (selectedPlan === null) {
      await sendReact("💎");

      const menuMessage = `💙 *VENOY BOT — CATÁLOGO DE PLANOS VIP* 💙

Escolha o plano ideal abaixo tocando no botão ou enviando *${prefix}vip 1*, *2*, *3* ou *4*:

🌟 *1️⃣ VIP PRIVADO VITALÍCIO — R$ 7,99*
├─ ⚡ Figurinhas ilimitadas direto no seu PV (*/s*)
├─ 🔊 Figurinhas animadas com som nativo até 30s (*/som*)
├─ 🎙️ Comando de voz / TTS (*/voz*)
╰─ 💎 *Pagamento ÚNICO Vitalício*

✨ *2️⃣ VIP PRIVADO + GRUPO OFICIAL — R$ 13,99*
├─ 👑 Todos os benefícios do VIP Privado
├─ 👑 Acesso ao Grupo VIP Oficial
├─ 🏷️ Pacote/autor personalizados no PV (*/set-pack*)
├─ 📥 Downloads liberados (TikTok, Reels, YouTube)
╰─ ⭐ Insígnia VIP no */perfil*

🏰 *3️⃣ VIP BOT NO SEU GRUPO — R$ 17,99*
├─ 👑 Todos os benefícios dos planos anteriores
├─ 🏰 *Adicione o bot em 1 Grupo próprio de WhatsApp!*
├─ 🎨 IA de figurinhas (*/ia-sticker*) e */som* liberados no grupo
╰─ 🛡️ Moderação completa (anti-link, antipalavrão, boas-vindas)

🖥️ *4️⃣ VIP SUPREMO + SERVIDOR — R$ 24,99* _(MAIS COMPLETO)_
├─ 👑 Todos os benefícios dos planos anteriores
├─ 🖥️ *Direito a adicionar e conectar o bot no seu próprio SERVIDOR!*
├─ 🏰 Adicione o bot em até *3 Grupos próprios*
├─ 🚀 Prioridade máxima e suporte dedicado
╰─ 💎 *Pagamento ÚNICO — sem mensalidade!*

━━━━━━━━━━━━━━━━━━━━━━━━
🌐 *Ou pague pelo site oficial (PIX ou Cartão):*
👉 https://venoystickers.netlify.app/`;

      const sentButtons = await sendInteractiveVipMenu(socket, remoteJid, prefix, menuMessage);
      if (!sentButtons) {
        await sendReply(menuMessage);
      }
      return;
    }

    await sendWaitReact();

    const planInfo = VIP_PLANS[selectedPlan];

    try {
      const charge = await createPixCharge({
        plan: selectedPlan,
        userLid,
        remoteJid,
        userName: pushName || "Cliente WhatsApp",
      });

      await sendReact("💳");

      const captionText = `💙 *VENOY BOT — COBRANÇA PIX GERADA* 💙

📦 *Plano Selecionado:* ${charge.plan.name}
💰 *Valor:* R$ ${charge.amount.toFixed(2).replace(".", ",")}
⏱️ *Validade:* 15 minutos

👉 *Benefícios do Plano:*
${charge.plan.features.map((f) => `• ${f}`).join("\n")}

👉 *Como pagar:*
1. Escaneie o QR Code acima pelo app do seu banco, ou
2. Copie o código *Pix Copia e Cola* enviado logo abaixo, ou
3. Pague pelo site oficial: https://venoystickers.netlify.app/

⚡ *Liberação Automática:*
Assim que o banco confirmar o pagamento, o robô enviará na mesma hora seu convite exclusivo para o Grupo VIP e ativará seu acesso vitalício! Não é necessário enviar comprovante.`;

      // Envia a imagem do QR Code
      if (charge.qrCodeBuffer && socket && typeof socket.sendMessage === "function") {
        await socket.sendMessage(
          remoteJid,
          {
            image: charge.qrCodeBuffer,
            caption: captionText,
          },
          { quoted: JSON.parse(JSON.stringify(webMessage)) }
        );
      } else {
        await sendReply(captionText);
      }

      // Envia o Pix Copia e Cola de forma isolada para facilitar a cópia com 1 clique
      if (charge.pixCopiaCola && socket && typeof socket.sendMessage === "function") {
        await socket.sendMessage(remoteJid, {
          text: `${charge.pixCopiaCola}`,
        });

        await socket.sendMessage(remoteJid, {
          text: `👆 *Código Pix Copia e Cola acima!* Toque e segure na mensagem para copiar facilmente.`,
        });
      }
    } catch (err) {
      errorLog(`Erro ao gerar cobrança PIX: ${err.message}`);
      await sendErrorReply(
        `Não foi possível gerar a cobrança PIX no momento: ${err.message}. Tente novamente em instantes.`
      );
    }
  },
};
