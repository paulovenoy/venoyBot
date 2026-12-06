/**
 * Categorias oficiais de comandos — usadas pelo menu do WhatsApp e pelo
 * painel web, para manter os dois sempre iguais.
 *
 * @author Paulo Venoy / Venoy Studio
 */

export const COMMAND_CATEGORIES = [
  { key: "figurinhas", menuKey: "A", emoji: "📸", label: "Figurinhas & Mídia" },
  { key: "ia", menuKey: "B", emoji: "🤖", label: "Inteligência Artificial" },
  { key: "downloads", menuKey: "C", emoji: "📥", label: "Downloads" },
  { key: "economia", menuKey: "D", emoji: "💰", label: "Economia & vCoins" },
  { key: "jogos", menuKey: "E", emoji: "🎮", label: "Jogos & Diversão" },
  { key: "utils", menuKey: "F", emoji: "🛠️", label: "Utilidades" },
  { key: "canvas", menuKey: "G", emoji: "🎨", label: "Canvas & Imagem" },
  { key: "admin", menuKey: "H", emoji: "🛡️", label: "Administração de Grupos" },
  { key: "owner", menuKey: "I", emoji: "👑", label: "Painel do Dono" },
];

const CATEGORY_SETS = {
  figurinhas: [
    "sticker", "fig", "s", "som", "figsom", "to-video", "to-image", "to-mp3",
    "to-gif", "attp", "brat", "ttp", "rename", "fake-chat", "pack", "set-pack",
    "auto-sticker",
  ],
  ia: ["venoy", "gemini", "gpt-5-mini", "gpt-5", "gpt", "flux", "ia-sticker", "ia-fig", "resumir", "resumo", "tldr"],
  downloads: [
    "tik-tok", "tiktok", "instagram", "facebook", "pinterest",
    "play-audio", "play", "play-video", "yt-mp3", "yt-mp4", "yt-audio", "yt-video",
  ],
  economia: [
    "perfil", "conquistas", "saldo", "daily", "trabalhar", "crime", "roubar",
    "minerar", "cacaniquel", "apostar", "pagar", "depositar", "sacar", "rank",
    "loja", "vip", "pix", "planos",
  ],
  jogos: [
    "ppt", "caracoroa", "roletarussa", "casal", "par", "corno", "gadometro",
    "bafometro", "chance", "sorteiomembro", "top5", "piada", "dado", "abracar",
    "beijar", "socar", "lutar", "matar", "jantar", "enquete", "horoscopo",
    "ship", "shipar", "amor", "quiz", "trivia", "pergunta",
  ],
  utils: [
    "conectar", "desconectar", "meu-bot", "voz", "clima", "dolar", "cotacao",
    "moeda", "qrcode", "wiki", "curiosidade", "conselho", "calc", "ddd",
    "encurtar", "filmes", "cep", "traduzir", "hora", "senha", "morse", "base64",
    "ping", "uptime", "suporte", "info", "meu-lid", "pokemon", "anime", "imc",
    "github", "gh", "gituser", "letra", "lyrics", "dicionario", "dicio", "significado",
    "novidades", "news", "menu", "venoystore", "loja-venoy", "vsstore",
  ],
  canvas: [
    "natal", "gorro", "papainoel", "noel", "natal-mensagem", "natalmensagem", "natalmsg", "feliznatal",
    "natal-perfil", "natalperfil", "moldura-natal", "molduranatal", "perfil-natal",
    "blur", "contraste", "espelhar", "gray", "inverter", "pixel", "cadeia",
    "rip", "bolsonaro", "gerar-link",
  ],
  admin: [
    "abrir", "fechar", "ban", "promover", "rebaixar", "hidetag", "anti-link",
    "anti-audio", "anti-document", "anti-event", "anti-image", "anti-product",
    "anti-sticker", "anti-video", "welcome", "set-name", "mute", "unmute",
    "warn", "unwarn", "warn-reactivate", "delete", "limpar", "link-grupo",
    "interagir", "only-admin", "auto-responder", "agendar-mensagem",
    "block-wpp", "exit", "set-proxy", "add-auto-responder",
    "delete-auto-responder", "list-auto-responder",
  ],
  owner: [
    "atualizar", "deploy", "gitpull", "reiniciar", "painel-web", "add-vip", "add-vip-group", "list-vip",
    "list-vip-groups", "pix-grupo-vip", "limpar-cache", "trocar-numero", "exec",
    "on", "off", "set-prefix", "set-spider-api-token", "set-menu-image",
    "set-official-group", "privar-chat", "auto-anuncio", "aviso", "aviso-vip",
    "get-group-id", "testing", "painel",
  ],
};

const NAME_TO_CATEGORY = new Map();
for (const [category, names] of Object.entries(CATEGORY_SETS)) {
  for (const name of names) {
    NAME_TO_CATEGORY.set(name, category);
  }
}

/** Normaliza o nome do comando: remove prefixo e minúsculas. */
export function normalizeCommandName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/^[/.!#]+/, "")
    .trim();
}

/** Retorna a chave da categoria de um comando (ou "outros"). */
export function getCommandCategory(name) {
  return NAME_TO_CATEGORY.get(normalizeCommandName(name)) || "outros";
}

/** Retorna a definição da categoria (label/emoji/menuKey). */
export function getCategoryInfo(key) {
  return COMMAND_CATEGORIES.find((c) => c.key === key) || null;
}

/**
 * Resolve o que o usuário digitou em `/menu A`, `/menu ia`, etc.
 * Retorna a chave da categoria ou null.
 */
export function resolveMenuCategory(input) {
  const raw = normalizeCommandName(input);
  if (!raw) return null;

  const byMenuKey = COMMAND_CATEGORIES.find((c) => c.menuKey.toLowerCase() === raw);
  if (byMenuKey) return byMenuKey.key;

  if (CATEGORY_SETS[raw]) return raw;

  const alias = {
    fig: "figurinhas",
    figurinha: "figurinhas",
    figurinhas: "figurinhas",
    midia: "figurinhas",
    sticker: "figurinhas",
    ai: "ia",
    inteligencia: "ia",
    download: "downloads",
    baixar: "downloads",
    economia: "economia",
    dinheiro: "economia",
    coins: "economia",
    vcoins: "economia",
    jogos: "jogos",
    jogo: "jogos",
    diversao: "jogos",
    fun: "jogos",
    util: "utils",
    uteis: "utils",
    utilitarios: "utils",
    ferramentas: "utils",
    canvas: "canvas",
    imagem: "canvas",
    edicao: "canvas",
    adm: "admin",
    admin: "admin",
    administracao: "admin",
    grupo: "admin",
    dono: "owner",
    owner: "owner",
    adminmaster: "owner",
  };

  return alias[raw] || null;
}
