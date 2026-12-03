/**
 * Comando de Dono: Trocar Número / Desconectar.
 * Encerra a sessão ativa do WhatsApp, limpa as credenciais locais
 * e permite escanear um novo QR Code no terminal.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import fs from "node:fs";
import path from "node:path";
import { ASSETS_DIR, DATABASE_DIR, PREFIX } from "../../config.js";

export default {
  name: "trocar-numero",
  description: "Desconecta o bot e permite conectar um novo número via QR Code no terminal.",
  commands: ["trocar-numero", "trocarnumero", "desconectar", "reset-sessao", "novo-numero"],
  usage: `${PREFIX}trocar-numero`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ socket, sendWaitReact, sendSuccessReact, sendReply }) => {
    await sendWaitReact();

    await sendReply(
      `🔄 *DESCONECTANDO VENOY BOT...*\n\n` +
        `A sessão atual foi finalizada e as credenciais foram limpas.\n\n` +
        `📸 *Um novo QR Code foi gerado no terminal do servidor!*\n\n` +
        `📱 *Passo a passo para conectar o novo número:*\n` +
        `1. Abra o WhatsApp no novo aparelho celular;\n` +
        `2. Vá em *Configurações* (ou 3 pontinhos) > *Aparelhos Conectados*;\n` +
        `3. Toque em *Conectar um aparelho* e aponte para o QR Code no terminal!\n\n` +
        `_O bot será reiniciado automaticamente em instantes._`
    );

    await sendSuccessReact();

    const baileysFolder = path.resolve(ASSETS_DIR, "auth", "baileys");
    const botPhoneFile = path.resolve(DATABASE_DIR, "bot-phone.json");

    setTimeout(async () => {
      try {
        await socket?.logout?.().catch(() => {});
      } catch {}

      try {
        if (fs.existsSync(baileysFolder)) {
          fs.rmSync(baileysFolder, { recursive: true, force: true });
        }
        if (fs.existsSync(botPhoneFile)) {
          fs.unlinkSync(botPhoneFile);
        }
      } catch {}

      process.exit(0);
    }, 1500);
  },
};
