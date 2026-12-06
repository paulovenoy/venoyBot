/**
 * Menu interativo com botões (Native Flow) para WhatsApp via Baileys v7.
 * Usa generateWAMessageFromContent + relayMessage com viewOnceMessage e nó biz/native_flow.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { generateWAMessageFromContent } from "baileys";
import pkg from "../../package.json" with { type: "json" };
import { OFFICIAL_GROUP_LINK, PREFIX } from "../config.js";
import { formatBrl, getEffectivePlan1Amount, isFlashPromoActive } from "../services/flash-promo.js";

const CATEGORIES = [
  { id: "figurinhas", label: "📸 Figurinhas", cmd: "menu figurinhas" },
  { id: "ia", label: "🤖 Inteligência Artificial", cmd: "menu ia" },
  { id: "downloads", label: "⬇️ Downloads", cmd: "menu downloads" },
  { id: "economia", label: "💰 Economia & vCoins", cmd: "menu economia" },
  { id: "jogos", label: "🎮 Jogos", cmd: "menu jogos" },
  { id: "utils", label: "🧰 Utilidades", cmd: "menu utils" },
  { id: "canvas", label: "🎨 Canvas", cmd: "menu canvas" },
  { id: "admin", label: "🛡️ Administração", cmd: "menu admin" },
  { id: "owner", label: "👑 Dono", cmd: "menu owner" },
];

const NATIVE_FLOW_NODES = [
  {
    tag: "biz",
    attrs: {},
    content: [
      {
        tag: "interactive",
        attrs: { type: "native_flow", v: "1" },
        content: [{ tag: "native_flow", attrs: { v: "9", name: "mixed" } }],
      },
    ],
  },
];

async function relayInteractiveButtons(socket, remoteJid, { title, subtitle, body, footer, buttons }) {
  if (!socket?.user?.id || typeof socket.relayMessage !== "function" || !remoteJid) {
    return false;
  }

  try {
    const content = {
      viewOnceMessage: {
        message: {
          messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
          },
          interactiveMessage: {
            header: {
              title,
              subtitle: subtitle || "",
              hasMediaAttachment: false,
            },
            body: {
              text: body,
            },
            footer: {
              text: footer || `Venoy Bot v${pkg.version} • Venoy Studio`,
            },
            nativeFlowMessage: {
              buttons,
            },
          },
        },
      },
    };

    const msg = generateWAMessageFromContent(remoteJid, content, {
      userJid: socket.user.id,
    });

    if (!msg?.message || !msg?.key?.id) {
      return false;
    }

    await socket.relayMessage(remoteJid, msg.message, {
      messageId: msg.key.id,
      additionalNodes: NATIVE_FLOW_NODES,
    });

    return true;
  } catch {
    return false;
  }
}

/**
 * Envia o menu principal interativo com botões de categorias + ações rápidas.
 * Faz fallback silencioso (retorna false) caso o WhatsApp/socket não suporte.
 */
export async function sendInteractiveMenu(socket, remoteJid, prefix = "/") {
  const buttons = [
    ...CATEGORIES.map((cat) => ({
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: cat.label,
        id: `${prefix}${cat.cmd}`,
      }),
    })),
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "📜 Menu Completo",
        id: `${prefix}menu tudo`,
      }),
    },
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "💎 Planos VIP",
        id: `${prefix}vip`,
      }),
    },
  ];

  return relayInteractiveButtons(socket, remoteJid, {
    title: `💙 VENOY BOT v${pkg.version}`,
    subtitle: "Central de Comandos Interativa",
    body:
      "Escolha uma categoria abaixo tocando no botão desejado.\n" +
      `Você também pode digitar *${prefix}menu A* … *${prefix}menu I* ou *${prefix}menu tudo*.`,
    footer: `Venoy Studio • Prefixo atual: ${prefix}`,
    buttons,
  });
}

/**
 * Envia o conteúdo de uma categoria com botões rápidos de navegação.
 */
export async function sendInteractiveCategory(socket, remoteJid, prefix = "/", title = "Categoria", bodyText = "") {
  const buttons = [
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "⬅️ Menu Principal",
        id: `${prefix}menu`,
      }),
    },
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "📜 Menu Completo",
        id: `${prefix}menu tudo`,
      }),
    },
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "💎 Planos VIP",
        id: `${prefix}vip`,
      }),
    },
  ];

  return relayInteractiveButtons(socket, remoteJid, {
    title,
    subtitle: `Venoy Bot v${pkg.version}`,
    body: bodyText,
    footer: `Toque em um botão para navegar • Prefixo: ${prefix}`,
    buttons,
  });
}

/**
 * Envia o catálogo de Planos VIP com botões interativos para escolha direta do plano.
 */
export async function sendInteractiveVipMenu(socket, remoteJid, prefix = "/", catalogText = "") {
  const plan1Price = formatBrl(getEffectivePlan1Amount());
  const buttons = [
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: `⚡ Comprar VIP 1 (Vitalício) — R$ ${plan1Price}`,
        id: `${prefix}vip 1`,
      }),
    },
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "2️⃣ Oficial + Bônus — R$ 13,99",
        id: `${prefix}vip 2`,
      }),
    },
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "3️⃣ Bot no Grupo — R$ 17,99",
        id: `${prefix}vip 3`,
      }),
    },
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "4️⃣ Supremo + Servidor — R$ 24,99",
        id: `${prefix}vip 4`,
      }),
    },
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "⬅️ Menu Principal",
        id: `${prefix}menu`,
      }),
    },
  ];

  return relayInteractiveButtons(socket, remoteJid, {
    title: "💎 VENOY BOT — PLANOS VIP",
    subtitle: "Ativação automática via PIX",
    body: catalogText,
    footer: `Toque no plano desejado para gerar seu PIX • Prefixo: ${prefix}`,
    buttons,
  });
}

/**
 * Envia boas-vindas do Privado (PV) para usuários não-VIP com botão direto
 * para comprar o VIP 1 na hora via PIX.
 */
export async function sendInteractivePrivateOffer(socket, remoteJid, prefix = "/", pushName = "") {
  const plan1Price = formatBrl(getEffectivePlan1Amount());
  const promoLine = isFlashPromoActive()
    ? `🔥 *Promoção Relâmpago:* de ~R$ 7,99~ por *R$ ${plan1Price}* (VITALÍCIO!)`
    : `💎 *VIP Privado VITALÍCIO:* apenas *R$ ${plan1Price}* (pagamento único)`;

  const body =
    `Olá, *${pushName || "amigo(a)"}*! 👋\n\n` +
    `O uso do *Venoy Bot* no privado é exclusivo para membros VIP — nos grupos oficiais o acesso continua *100% gratuito*.\n\n` +
    `${promoLine}\n\n` +
    `✨ *O que você libera no PV para sempre:*\n` +
    `• Figurinhas ilimitadas (\`${prefix}s\`) e com som até 30s (\`${prefix}som\`)\n` +
    `• Comandos de Natal (\`${prefix}natal\`, \`${prefix}natal-perfil\`)\n` +
    `• Áudios (\`${prefix}voz\`), \`${prefix}to-video\` e IA sem filas\n\n` +
    `👇 *Toque abaixo para gerar seu PIX na hora:*`;

  const buttons = [
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: `⚡ Comprar VIP 1 (Vitalício) — R$ ${plan1Price}`,
        id: `${prefix}vip 1`,
      }),
    },
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "💎 Ver Todos os Planos",
        id: `${prefix}vip`,
      }),
    },
    {
      name: "cta_url",
      buttonParamsJson: JSON.stringify({
        display_text: "🛒 VenoyStore (Loja)",
        url: "https://venoystore.sharpify.online/",
        merchant_url: "https://venoystore.sharpify.online/",
      }),
    },
    {
      name: "cta_url",
      buttonParamsJson: JSON.stringify({
        display_text: "🏰 Grupo Oficial Grátis",
        url: OFFICIAL_GROUP_LINK,
        merchant_url: OFFICIAL_GROUP_LINK,
      }),
    },
  ];

  return relayInteractiveButtons(socket, remoteJid, {
    title: "💙 VENOY BOT — ACESSO VIP",
    subtitle: "Liberação automática via PIX",
    body,
    footer: "Venoy Studio • Pagamento único vitalício",
    buttons,
  });
}

export async function sendInteractiveVenoyStore(socket, remoteJid, { text, storeUrl, prefix = PREFIX } = {}) {
  const buttons = [
    {
      name: "cta_url",
      buttonParamsJson: JSON.stringify({
        display_text: "🛒 Abrir VenoyStore",
        url: storeUrl,
        merchant_url: storeUrl,
      }),
    },
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "💎 Ver Planos VIP",
        id: `${prefix}vip`,
      }),
    },
    {
      name: "quick_reply",
      buttonParamsJson: JSON.stringify({
        display_text: "📋 Menu Principal",
        id: `${prefix}menu`,
      }),
    },
  ];

  return relayInteractiveButtons(socket, remoteJid, {
    title: "🛒 VENOY STORE",
    subtitle: "Entrega automática • +1000 usuários satisfeitos",
    body: text,
    footer: "Assinaturas, streaming e serviços digitais",
    buttons,
  });
}

export { CATEGORIES };
