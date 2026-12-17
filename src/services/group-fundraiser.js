import { GROUP_VIP_AMOUNT, PREFIX } from "../config.js";
import { isVipGroup } from "./access-control.js";
import { formatBrl } from "./flash-promo.js";
import { verifyPrefix } from "../middlewares/index.js";
import { getPrefix } from "../utils/database.js";
import { createGroupContribution, getGroupFundraiser } from "./payment-atenaspay.js";

export function isGroupFundraiserCommand({ commandName, prefix, remoteJid }) {
  return ["vakinha", "vaquinha"].includes(commandName) && verifyPrefix(prefix, remoteJid);
}

export async function handleGroupFundraiser({ args, remoteJid, userLid, pushName, sendReply, socket }) {
  const prefix = getPrefix(remoteJid) || PREFIX;
  const fundraiser = getGroupFundraiser(remoteJid);
  if (isVipGroup(remoteJid)) {
    await sendReply("✅ Este grupo já está liberado para usar o venoyBOT.");
    return;
  }

  const input = args?.[0] || "";
  if (!input || input.toLowerCase() === "status") {
    await sendReply(`💎 *VAQUINHA DE FIGURINHAS — VENOY BOT*

Meta do grupo: *R$ ${formatBrl(GROUP_VIP_AMOUNT)}*
PIX confirmados: *R$ ${formatBrl(fundraiser.paidCents / 100)}*
Falta confirmar: *R$ ${formatBrl(fundraiser.missingCents / 100)}*
Disponível para novas contribuições: *R$ ${formatBrl(fundraiser.availableCents / 100)}*

Para contribuir a partir de *R$ 1,00*, envie *${prefix}vakinha 5,00* com o valor que quiser pagar. A liberação do grupo é automática quando os pagamentos confirmados alcançam a meta.`);
    return;
  }

  if (!/^\d{1,2}(?:[,.]\d{1,2})?$/.test(input) || args.length !== 1) {
    await sendReply(`Informe um valor em reais. Exemplo: *${prefix}vakinha 5,00*.`);
    return;
  }
  const amountCents = Math.round(Number(input.replace(",", ".")) * 100);

  let charge;
  try {
    charge = await createGroupContribution({ groupId: remoteJid, amountCents, userLid, userName: pushName });
  } catch (err) {
    await sendReply(err.message);
    return;
  }

  const text = `💳 *PIX de R$ ${formatBrl(charge.amount)} para a vaquinha deste grupo.*
Cada cobrança pode ser paga uma vez. A contribuição conta após a confirmação do PIX.`;
  if (charge.qrCodeBuffer) {
    await socket.sendMessage(remoteJid, { image: charge.qrCodeBuffer, caption: text });
  } else {
    await sendReply(text);
  }
  await socket.sendMessage(remoteJid, { text: charge.pixCopiaCola });
}
