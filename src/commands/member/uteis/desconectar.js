import { PREFIX } from "../../../config.js";
import { disconnectSubBot, getSubBotStatus } from "../../../services/sub-bots.js";
import { onlyNumbers } from "../../../utils/index.js";
import { extractTargetPhone } from "./conectar.js";

export default {
  name: "desconectar",
  description: "Desconecta seu sub-bot e encerra a sessão do seu número com segurança.",
  commands: ["desconectar", "pararbot", "sairbot", "delbot", "desconectar-bot", "stopbot"],
  usage: `${PREFIX}desconectar [ou responda a uma mensagem com ${PREFIX}desconectar]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    fullArgs,
    replyLid,
    userPhone,
    remoteJid,
    webMessage,
    sendWaitReact,
    sendSuccessReact,
    sendReply,
    sendWarningReply,
  }) => {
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
        `Digite o número que deseja desconectar ou responda a uma mensagem!\nExemplo: \`${PREFIX}desconectar 11988887777\``
      );
      return;
    }

    sendWaitReact().catch(() => {});

    const status = getSubBotStatus(clean);
    if (!status.connected) {
      await sendWarningReply(
        `ℹ️ O número *+${clean}* não possui nenhum sub-bot conectado no momento.\n\n` +
          `👉 Para conectar agora, digite: \`${PREFIX}conectar ${clean}\``
      );
      return;
    }

    await disconnectSubBot(clean);
    sendSuccessReact().catch(() => {});

    await sendReply(
      `✅ *SUB-BOT DESCONECTADO COM SUCESSO!*\n\n` +
        `O número *+${clean}* foi desvinculado e sua sessão foi encerrada com segurança.\n\n` +
        `💡 _Para reconectar a qualquer momento, basta digitar \`${PREFIX}conectar ${clean}\`._`
    );
  },
};
