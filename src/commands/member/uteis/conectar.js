import { PREFIX } from "../../../config.js";
import { getSubBotStatus, requestSubBotPairing } from "../../../services/sub-bots.js";
import { getPhoneFromLid, onlyNumbers } from "../../../utils/index.js";

/**
 * Extrai o número de telefone alvo a partir de argumentos, citação (resposta), menção ou remetente.
 */
export function extractTargetPhone({ fullArgs, replyLid, userPhone, remoteJid, webMessage }) {
  // 1. Argumentos explícitos (ex: /conectar 5511999999999 ou 11999999999)
  const argDigits = onlyNumbers(fullArgs || "");
  if (argDigits && argDigits.length >= 10) {
    return argDigits;
  }

  // 2. Se o usuário estiver respondendo a uma mensagem de alguém
  if (replyLid) {
    const resolved = getPhoneFromLid(replyLid) || replyLid;
    const digits = onlyNumbers(resolved);
    if (digits && digits.length >= 10) {
      return digits;
    }
  }

  // 3. Menções explícitas na mensagem (@membro)
  const mentions =
    webMessage?.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  if (mentions.length > 0) {
    const resolved = getPhoneFromLid(mentions[0]) || mentions[0];
    const digits = onlyNumbers(resolved);
    if (digits && digits.length >= 10) {
      return digits;
    }
  }

  // 4. Telefone do próprio remetente (userPhone)
  if (userPhone) {
    const digits = onlyNumbers(userPhone);
    if (digits && digits.length >= 10) {
      return digits;
    }
  }

  // 5. Chat privado (@s.whatsapp.net)
  if (remoteJid && remoteJid.endsWith("@s.whatsapp.net")) {
    const digits = onlyNumbers(remoteJid);
    if (digits && digits.length >= 10) {
      return digits;
    }
  }

  return "";
}

export default {
  name: "conectar",
  description:
    "Transforma seu próprio número de WhatsApp em um Venoy Bot ativo via Código de Pareamento oficial.",
  commands: ["conectar", "virarbot", "subbot", "parear", "conectar-bot", "serbot"],
  usage: `${PREFIX}conectar [número com DDD ou responda a uma mensagem]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    replyLid,
    userPhone,
    userLid,
    remoteJid,
    socket,
    isGroup,
    webMessage,
    sendWaitReact,
    sendSuccessReact,
    sendWarningReply,
    sendErrorReply,
    sendReply,
  }) => {
    // 1. Identifica o número do telefone com busca inteligente
    let rawNumber = extractTargetPhone({
      fullArgs,
      replyLid,
      userPhone,
      remoteJid,
      webMessage,
    });

    let clean = onlyNumbers(rawNumber);
    if (clean.length === 10 || clean.length === 11) {
      clean = `55${clean}`;
    }

    if (!clean || clean.length < 12) {
      await sendWarningReply(
        `📲 *COMO CONECTAR E VIRAR UM VENOY BOT*\n\n` +
          `Você pode se conectar de qualquer uma destas formas:\n\n` +
          `1️⃣ *No privado:* Envie apenas \`${PREFIX}conectar\`\n` +
          `2️⃣ *Com número:* \`${PREFIX}conectar 11988887777\`\n` +
          `3️⃣ *Respondendo:* Marque uma mensagem sua ou de alguém e digite \`${PREFIX}conectar\`\n\n` +
          `💡 _Para consultar o status do seu bot a qualquer momento, digite \`${PREFIX}meu-bot\`_`
      );
      return;
    }

    // 2. Se o número já estiver conectado e online, avisa de forma inteligente
    const currentStatus = getSubBotStatus(clean);
    if (currentStatus.connected) {
      await sendReply(
        `🟢 *SEU NÚMERO JÁ É UM VENOY BOT ATIVO!*\n\n` +
          `📱 *Número:* +${clean}\n` +
          `⚡ *Status:* Online e respondendo a todos os comandos!\n\n` +
          `👉 Digite \`${PREFIX}meu-bot\` para ver os detalhes da sessão.\n` +
          `👉 Se desejar desconectar para parear outro número, digite \`${PREFIX}desconectar\`.`
      );
      return;
    }

    sendWaitReact().catch(() => {});

    try {
      await sendReply(
        `⏳ *Gerando seu Código de Pareamento oficial do WhatsApp...*\nAguarde cerca de 3 segundos.`
      );

      const targetJid = userPhone
        ? userPhone.includes("@") ? userPhone : `${userPhone}@s.whatsapp.net`
        : remoteJid;

      const { pairingCode, cleanPhone } = await requestSubBotPairing(
        clean,
        targetJid,
        socket
      );

      sendSuccessReact().catch(() => {});

      const message =
        `📲 *CÓDIGO DE PAREAMENTO DO SUB-BOT*\n\n` +
        `📱 *Número:* +${cleanPhone}\n` +
        `🔑 *Seu código:* *\`${pairingCode}\`*\n\n` +
        `📋 *COMO ATIVAR NO SEU CELULAR EM 10 SEGUNDOS:*\n` +
        `1️⃣ Abra o WhatsApp no seu celular.\n` +
        `2️⃣ Toque nos *3 pontinhos* (Android) ou *Configurações* (iPhone).\n` +
        `3️⃣ Vá em *Aparelhos Conectados* > *Conectar um aparelho*.\n` +
        `4️⃣ Toque em *Conectar com número de telefone* (ou *Inserir código*).\n` +
        `5️⃣ Digite o código de 8 dígitos acima: *${pairingCode}*\n\n` +
        `⏳ _Este código expira em 2 minutos._\n` +
        `🚀 _Assim que você digitar, seu número responderá a todos os 172 comandos do Venoy Bot!_`;

      await sendReply(message);
    } catch (err) {
      console.error("[VENOY BOT | PAIRING ERROR]", err);
      await sendErrorReply(
        `❌ Não foi possível gerar o código de pareamento: ${err.message || "Erro desconhecido"}. Verifique o número e tente novamente.`
      );
    }
  },
};
