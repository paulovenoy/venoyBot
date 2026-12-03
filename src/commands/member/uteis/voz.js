import { PREFIX } from "../../../config.js";
import { generateSpeechAudio } from "../../../services/tts.js";

export default {
  name: "voz",
  description: "Transforma textos em áudio falado com voz natural e ondas sonoras no WhatsApp.",
  commands: ["voz", "fala", "falar", "tts", "audio", "audiovoz"],
  usage: `${PREFIX}voz <texto> ou responda uma mensagem com ${PREFIX}voz`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    isReply,
    replyText,
    sendWaitReact,
    sendSuccessReact,
    sendWarningReply,
    sendErrorReply,
    sendAudioFromBuffer,
  }) => {
    // 1. Obtém o texto a ser falado (argumentos ou mensagem respondida)
    let textToSpeak = (fullArgs || "").trim();

    if (!textToSpeak && isReply && replyText) {
      textToSpeak = replyText.trim();
    }

    if (!textToSpeak) {
      await sendWarningReply(
        `🗣️ *SISTEMA DE VOZ DO VENOY BOT*\n\nDigite o texto que deseja falar ou responda a qualquer mensagem com \`${PREFIX}voz\`!\n\n👉 *Exemplo:* \`${PREFIX}voz Olá família, boa tarde para todos!\``
      );
      return;
    }

    // 2. Reação de processamento imediata
    await sendWaitReact().catch(() => {});

    try {
      // 3. Síntese do áudio
      const audioBuffer = await generateSpeechAudio(textToSpeak, { lang: "pt-BR" });

      if (!audioBuffer || audioBuffer.length === 0) {
        throw new Error("Buffer de áudio vazio retornado pela síntese.");
      }

      // 4. Envio como mensagem de voz nativa (PTT - áudio gravado com ondas sonoras)
      await sendAudioFromBuffer(audioBuffer, true);
      await sendSuccessReact().catch(() => {});
    } catch (err) {
      console.error("[VENOY BOT | TTS ERROR]", err);
      await sendErrorReply(
        `❌ Não foi possível gerar o áudio no momento: ${err.message || "Erro desconhecido"}. Tente novamente em instantes.`
      );
    }
  },
};
