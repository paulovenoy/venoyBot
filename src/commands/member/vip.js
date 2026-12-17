/**
 * Comando VIP / PIX AtenasPay.
 * Permite a qualquer usuário assinar os planos VIP do Venoy Bot via PIX direto.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX, OFFICIAL_GROUP_LINK } from "../../config.js";
import {
  createPixCharge,
} from "../../services/payment-atenaspay.js";
import {
  formatBrl,
  getEffectivePlan1Amount,
  isFlashPromoActive,
} from "../../services/flash-promo.js";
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
      rawChoice === "6.99" ||
      rawChoice === "6,99"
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
      rawChoice === "29.90" ||
      rawChoice === "29,90"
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

    if (remoteJid?.endsWith("@g.us")) {
      await sendReply(`Envie *${prefix}vip* no privado para comprar seu VIP ou *${prefix}vakinha* aqui para dividir o VIP deste grupo.`);
      return;
    }
    if (selectedPlan === 4) {
      await sendReply(`Para liberar um grupo, envie *${prefix}vip 3*.`);
      return;
    }

    // Se o usuário pediu o catálogo (ou clicou em Planos VIP no menu):
    if (selectedPlan === null) {
      await sendReact("💎");
      const promoActive = isFlashPromoActive();
      const plan1Price = formatBrl(getEffectivePlan1Amount());
      const plan1Tag = promoActive
        ? `~R$ 6,99~ → *R$ ${plan1Price}* 🔥 _(PROMOÇÃO VITALÍCIA até 20h!)_`
        : `*R$ ${plan1Price}* _(pagamento único VITALÍCIO)_`;

      const menuMessage = `💙 *PLANOS VIP — VENOY BOT*

Escolha abaixo tocando no botão ou enviando *${prefix}vip 1*, *2* ou *3*:

1️⃣ *VIP Privado VITALÍCIO* — ${plan1Tag}
• Figurinhas ilimitadas no PV (\`${prefix}s\`) e com som (\`${prefix}som\`)
• Comandos de Natal, \`${prefix}voz\` e \`${prefix}to-video\`
• Acesso *VITALÍCIO*, sem mensalidade

2️⃣ *VIP Privado + Grupo Oficial* — *R$ 13,99*
• Tudo do VIP Privado + Grupo VIP Oficial
• Downloads (TikTok, Reels, YouTube) e \`${prefix}set-pack\`

3️⃣ *VIP Bot no seu Grupo* — *R$ 29,90*
• Tudo dos anteriores + bot no *seu grupo*
• IA de figurinha (\`${prefix}ia-sticker\`) e moderação completa
• Para dividir R$ 29,90, use */vakinha* diretamente no grupo.

🌐 *Site oficial (PIX ou Cartão):* https://venoystickers.netlify.app/`;

      const sentButtons = await sendInteractiveVipMenu(socket, remoteJid, prefix, menuMessage);
      if (!sentButtons) {
        await sendReply(menuMessage);
      }
      return;
    }

    await sendWaitReact();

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
Assim que o banco confirmar o pagamento, o bot ativará seu acesso automaticamente.`;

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
