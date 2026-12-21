import { PREFIX } from "../../config.js";
import { getGroupPassExpiry, setGroupPassExpiry } from "../../utils/database.js";

export default {
  name: "liberar-grupos",
  description: "Libera temporariamente o bot em todos os grupos.",
  commands: ["liberar-grupos"],
  usage: `${PREFIX}liberar-grupos 24h | status | off`,
  handle: async ({ args, sendReply, sendWarningReply }) => {
    const option = args.join(" ").trim().toLowerCase();
    if (!option || option === "status") {
      const expiry = getGroupPassExpiry();
      return sendReply(expiry > Date.now()
        ? `Grupos liberados até ${new Date(expiry).toLocaleString("pt-BR", { timeZone: "UTC" })} UTC.`
        : "A liberação temporária dos grupos está desligada.");
    }
    if (option === "off") {
      setGroupPassExpiry(0);
      return sendReply("Liberação temporária encerrada.");
    }
    const match = /^([1-9]\d{0,5})(m|h|d)$/.exec(option);
    if (!match) {
      return sendWarningReply(`Use ${PREFIX}liberar-grupos com um prazo (30m, 24h ou 7d), status ou off.`);
    }
    const duration = Number(match[1]) * { m: 60000, h: 3600000, d: 86400000 }[match[2]];
    setGroupPassExpiry(Date.now() + duration);
    return sendReply(`Bot liberado nos grupos por ${option}. O privado continua seguindo os planos VIP.`);
  },
};
