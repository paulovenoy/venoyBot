import { PREFIX } from "../../config.js";
import { generateVipListText } from "./list-vip.js";

export default {
  name: "list-vip-groups",
  description: "Lista todos os grupos VIPs ativos e suas configurações.",
  commands: [
    "list-vip-groups",
    "listvipgroups",
    "grupos-vip",
    "gruposvip",
    "vipgroups",
    "vip-groups",
  ],
  usage: `${PREFIX}list-vip-groups`,
  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({ sendReply, sendReact, socket }) => {
    await sendReact("🏰");
    const text = await generateVipListText(socket);
    await sendReply(text);
  },
};
