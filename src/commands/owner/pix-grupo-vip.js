/**
 * Comando Exclusivo do Dono (21964873131)
 * Gera cobrança PIX personalizada com convite e liberação de Stickers no Grupo VIP Oficial:
 * https://chat.whatsapp.com/KcKWqUQmNWv2fuBwm84Aq9
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { isBotOwner } from "../../middlewares/index.js";
import {
  addVipGroup,
  addPendingVipInvite,
  VIP_STICKER_GROUP_INVITE_CODE,
  VIP_STICKER_GROUP_LINK,
} from "../../services/access-control.js";
import { createPixCharge } from "../../services/payment-atenaspay.js";
import { onlyNumbers } from "../../utils/index.js";
import { errorLog, infoLog } from "../../utils/logger.js";

export default {
  name: "pix-grupo-vip",
  description:
    "Gera cobrança PIX com link de entrada no Grupo VIP de Figurinha (Exclusivo Dono 21964873131).",
  commands: [
    "pixgrupovip",
    "pixgrupo",
    "grupovip",
    "addgrupovip",
    "gerarpixgrupo",
    "promogrupo",
    "grupofigurinhas",
  ],
  usage: `${PREFIX}pixgrupo [valor de 5.99 a 15.99] [nome ou contato do cliente]`,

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
    userAlt,
    userPhone,
    fromMe,
    webMessage,
  }) => {
    // 1. Verificação Estrita de Dono do Bot (21964873131)
    const isOwner =
      fromMe ||
      isBotOwner({ userLid, userAlt, userPhone, fromMe }) ||
      isBotOwner({ userLid: remoteJid });

    const cleanUser = onlyNumbers(userLid);
    const cleanAlt = onlyNumbers(userAlt);
    const cleanPhone = onlyNumbers(userPhone);
    const cleanRemote = onlyNumbers(remoteJid);

    const matchesOwnerPhone = [cleanUser, cleanAlt, cleanPhone, cleanRemote].some(
      (num) =>
        num &&
        (num.includes("21964873131") ||
          num.includes("6684210158") ||
          num.includes("92574353") ||
          num.includes("938087721") ||
          num === "27153320140829" ||
          num === "266704735211728")
    );

    if (!isOwner && !matchesOwnerPhone) {
      await sendErrorReply(
        "❌ Apenas o dono do bot (21964873131) tem permissão para executar este comando!"
      );
      return;
    }

    // 2. Processa o valor customizado (de R$ 5,99 a R$ 15,99) ou adota R$ 9,99 promocional
    let chosenAmount = 9.99;
    let clientNameOrContact = "Cliente VIP WhatsApp";

    if (args.length > 0) {
      const rawFirstArg = (args[0] || "").replace(",", ".").trim();
      const parsedNum = parseFloat(rawFirstArg);

      if (!isNaN(parsedNum) && parsedNum >= 1 && parsedNum <= 100) {
        // Enquadra entre os limites sugeridos ou mantém o valor definido pelo dono
        chosenAmount = Number(parsedNum.toFixed(2));
        if (args.length > 1) {
          clientNameOrContact = args.slice(1).join(" ").trim();
        }
      } else {
        // Primeiro argumento é o nome do cliente e usa o valor promocional padrão R$ 9,99
        clientNameOrContact = fullArgs.trim();
      }
    }

    await sendWaitReact();

    try {
      // 3. Garante que o Grupo VIP de Stickers esteja pré-cadastrado no sistema
      addPendingVipInvite(VIP_STICKER_GROUP_INVITE_CODE);

      // Se o socket estiver online, tenta ingressar no grupo caso ainda não esteja nele
      if (socket && typeof socket.groupGetInviteInfo === "function") {
        socket
          .groupGetInviteInfo(VIP_STICKER_GROUP_INVITE_CODE)
          .then(async (groupInfo) => {
            if (groupInfo?.id) {
              addVipGroup(groupInfo.id, "Grupo VIP Stickers", "Grupo VIP Venoy Stickers");
              if (typeof socket.groupAcceptInvite === "function") {
                await socket.groupAcceptInvite(VIP_STICKER_GROUP_INVITE_CODE).catch(() => {});
              }
            }
          })
          .catch(() => {});
      }

      // 4. Cria a cobrança PIX via AtenasPay
      const charge = await createPixCharge({
        plan: 2,
        customAmount: chosenAmount,
        customPlanName: "VIP Grupo Stickers Liberados",
        userLid: userLid || remoteJid,
        remoteJid,
        userName: clientNameOrContact,
      });

      await sendReact("💎");

      const valorFormatado = chosenAmount.toFixed(2).replace(".", ",");

      // 5. Copy de Conversão Padrão Venoy Studio (Anti-AI Slop)
      const captionText = `👑 *VENOY BOT — GRUPO VIP DE FIGURINHAS LIBERADAS* 👑

Olá *${clientNameOrContact}*! Você foi convidado para o grupo mais exclusivo do WhatsApp:

🔥 *O QUE VOCÊ TEM DIREITO NESSE GRUPO:*
├─ ⚡ *Figurinhas Instantâneas:* Criação liberada para TODOS os participantes!
├─ 🔊 *Figurinhas com SOM NATIVO (*\/som*)* 100% liberadas!
├─ 🎬 *Conversor de Vídeo (*\/to-video*)* sem travas e sem limites!
├─ 🚀 *Sem Filas:* Servidor dedicado de altíssima velocidade!
├─ 🏷️ *Personalização:* Figurinhas com pacote e autor personalizados!
╰─ 💎 *ACESSO VITALÍCIO:* Pague apenas uma vez e use para sempre!

💥 *PROMOÇÃO EXCLUSIVA DE LANÇAMENTO:*
├─ De: ~R$ 29,90~
╰─ 👉 *Por apenas: R$ ${valorFormatado} (Pagamento Único Vitalício!)*

━━━━━━━━━━━━━━━━━━━━━━━━
💳 *PAGAMENTO INSTANTÂNEO VIA PIX:*
1. Escaneie o QR Code acima pelo app do seu banco, ou
2. Copie o código *Pix Copia e Cola* enviado logo abaixo.

🏰 *LINK DIRETO DE ENTRADA NO GRUPO VIP:*
🔗 ${VIP_STICKER_GROUP_LINK}

⚡ *Ativação Automática:*
Assim que o banco confirmar o pagamento, seu acesso está 100% liberado para criar figurinhas ilimitadas no grupo!`;

      // 6. Envia o QR Code com a copy explicativa com fallback resiliente
      let imgSent = false;
      if (charge?.qrCodeBuffer && socket && typeof socket.sendMessage === "function") {
        try {
          await socket.sendMessage(
            remoteJid,
            {
              image: charge.qrCodeBuffer,
              caption: captionText,
            },
            webMessage?.message ? { quoted: JSON.parse(JSON.stringify(webMessage)) } : undefined
          );
          imgSent = true;
        } catch (imgQuoteErr) {
          try {
            await socket.sendMessage(remoteJid, {
              image: charge.qrCodeBuffer,
              caption: captionText,
            });
            imgSent = true;
          } catch (imgDirectErr) {
            imgSent = false;
          }
        }
      }

      if (!imgSent) {
        await sendReply(captionText);
      }

      // 7. Envia a chave Pix Copia e Cola isolada para facilitar a cópia rápida
      if (charge?.pixCopiaCola && socket && typeof socket.sendMessage === "function") {
        try {
          await socket.sendMessage(remoteJid, {
            text: `${charge.pixCopiaCola}`,
          });
          await socket.sendMessage(remoteJid, {
            text: `👆 *Código Pix Copia e Cola acima!* Toque e segure para copiar facilmente e pagar no app do seu banco.`,
          });
        } catch (pixSendErr) {
          await sendReply(`${charge.pixCopiaCola}`).catch(() => {});
        }
      }

      infoLog(
        `[PIX GRUPO VIP] Cobrança de R$ ${valorFormatado} gerada com sucesso para: ${clientNameOrContact}`
      );
    } catch (err) {
      errorLog(`Erro ao gerar PIX para Grupo VIP: ${err.message}`);
      await sendErrorReply(
        `Não foi possível gerar a cobrança PIX para o Grupo VIP no momento: ${err.message}. Tente novamente em instantes.`
      );
    }
  },
};
