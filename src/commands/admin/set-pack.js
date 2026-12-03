import { DEFAULT_PACK_AUTHOR, DEFAULT_PACK_NAME, PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";
import {
  getGroupBranding,
  removeGroupBranding,
  setGroupBranding,
} from "../../utils/database.js";

export default {
  name: "set-pack",
  description: "Define o nome do pacote e autor padrão das figurinhas criadas neste grupo.",
  commands: [
    "set-pack",
    "setpack",
    "set-branding",
    "mudar-pacote",
    "mudar-autor",
    "pack-grupo",
  ],
  usage: `${PREFIX}set-pack [Nome do Pacote / Nome do Autor]`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    args,
    fullArgs,
    remoteJid,
    sendReply,
    sendSuccessReply,
    sendWarningReply,
    isGroup,
  }) => {
    if (!isGroup) {
      throw new InvalidParameterError("Este comando só pode ser utilizado dentro de grupos!");
    }

    const current = getGroupBranding(remoteJid);
    const rawInput = (fullArgs || "").trim();

    if (!rawInput) {
      const packName = current?.pack || `${DEFAULT_PACK_NAME} (Padrão)`;
      const authorName = current?.author || `${DEFAULT_PACK_AUTHOR} (Padrão)`;

      await sendReply(
        `🏷️ *PERSONALIZAÇÃO DE FIGURINHAS DESTE GRUPO*\n\n` +
          `📦 *Pacote Atual:* ${packName}\n` +
          `👤 *Autor Atual:* ${authorName}\n\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
          `✏️ *Como alterar para o nome do seu grupo:*\n` +
          `👉 *${PREFIX}set-pack Nome do Grupo / @seunome*\n\n` +
          `🔄 *Como resetar para o padrão do bot:*\n` +
          `👉 *${PREFIX}set-pack reset*\n\n` +
          `💡 _Todas as figurinhas criadas com ${PREFIX}s, ${PREFIX}som ou fotos enviadas usarão essa marca automaticamente!_`
      );
      return;
    }

    if (rawInput.toLowerCase() === "reset" || rawInput.toLowerCase() === "padrao") {
      removeGroupBranding(remoteJid);
      await sendSuccessReply(
        `✅ *Branding Resetado!*\nAs figurinhas deste grupo voltaram a usar o pacote e autor padrão do bot.`
      );
      return;
    }

    // Suporta separador "/" ou "|"
    const parts = rawInput.split(/[/|]/).map((p) => p.trim()).filter(Boolean);
    const newPack = parts[0];
    const newAuthor = parts[1] || current?.author || DEFAULT_PACK_AUTHOR;

    if (!newPack) {
      throw new InvalidParameterError(
        `Informe o nome do pacote!\nExemplo: *${PREFIX}set-pack Nome do Grupo / Seu Nome*`
      );
    }

    setGroupBranding(remoteJid, { pack: newPack, author: newAuthor });

    await sendSuccessReply(
      `🎉 *BRANDING DO GRUPO CONFIGURADO COM SUCESSO!* 🎉\n\n` +
        `📦 *Novo Pacote:* ${newPack}\n` +
        `👤 *Novo Autor:* ${newAuthor}\n\n` +
        `✅ A partir de agora, *todas* as figurinhas criadas neste grupo (com *${PREFIX}s*, *${PREFIX}som* ou envio automático) sairão com a marca exclusiva deste grupo!`
    );
  },
};
