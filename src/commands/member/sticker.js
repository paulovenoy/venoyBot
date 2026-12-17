/**
 * Desenvolvido por: Paulo Venoy / Venoy Studio
 * Implementação dos metadados feita por: MRX
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import { createSticker } from "../../services/sticker.js";
import { isVipUser } from "../../services/access-control.js";
import { isBotOwner } from "../../middlewares/index.js";
import { recordStickerCreation } from "../../services/economy.js";

export default {
  name: "sticker",
  description: "Cria figurinhas cortadas e ajustadas no tamanho ideal a partir de imagem, gif ou vídeo.",
  commands: ["f", "s", "sticker", "fig", "figu", "figurinha", "stk"],
  usage: `${PREFIX}s (na legenda da foto/vídeo ou respondendo uma mídia)`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async (paramsHandler) => {
    const { isImage, isVideo, sendWaitReact, sendSuccessReact, remoteJid, userLid, userAlt, userPhone, fromMe, sendReply } = paramsHandler;

    const isGroup = remoteJid && remoteJid.endsWith("@g.us");
    if (!isGroup) {
      const isOwner = fromMe || isBotOwner({ userLid, userAlt, userPhone, fromMe });
      const isVip = isVipUser(userLid, userAlt) || isVipUser(userPhone) || isVipUser(remoteJid);
      if (!isOwner && !isVip) {
        if (typeof sendReply === "function") {
          await sendReply(
            `🔒 *ACESSO EXCLUSIVO — VENOY BOT* 🔒\n\n` +
            `A criação de figurinhas no Privado (PV) é *exclusiva para assinantes VIP*.\n\n` +
            `🌐 *Compre pelo site oficial:* https://venoystickers.netlify.app/\n` +
            `⚡ *Ou pague via PIX na hora:* Envie */vip 1* para gerar o código Pix Copia e Cola instantâneo (R$ 6,99)!`
          );
        }
        return;
      }
    }

    if (!isImage && !isVideo) {
      throw new InvalidParameterError(
        `Você precisa enviar uma foto/vídeo com o comando na legenda ou responder a uma foto/vídeo existente!`
      );
    }

    await sendWaitReact();
    const result = await createSticker(paramsHandler);
    if (result !== false) {
      try {
        recordStickerCreation(userPhone || userAlt || userLid, paramsHandler.pushName || "");
      } catch {}
      await sendSuccessReact();
    }
  },
};
