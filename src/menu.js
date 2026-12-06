/**
 * Menu Oficial do Venoy Bot.
 * Hub por categorias (A–I) + menu completo + boas-vindas.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import pkg from "../package.json" with { type: "json" };
import { BOT_NAME } from "./config.js";
import { getPrefix } from "./utils/database.js";
import { readMore } from "./utils/index.js";
import { BOT_NEWS } from "./news.js";
import { COMMAND_CATEGORIES, resolveMenuCategory } from "./utils/command-categories.js";

const CATEGORY_COMMANDS = {
  figurinhas: [
    ["s", "Criar figurinha de foto ou vídeo (até 10s)"],
    ["sticker", "Mesmo que /s, aceita imagem, vídeo ou GIF"],
    ["som", "Figurinha animada com som nativo (até 30s)"],
    ["to-video", "Converter figurinha em vídeo MP4"],
    ["to-image", "Converter figurinha em foto"],
    ["to-mp3", "Extrair áudio de vídeo/figurinha em MP3"],
    ["to-gif", "Converter figurinha/vídeo em GIF"],
    ["attp", "Figurinha animada colorida com texto"],
    ["brat", "Figurinha estilo álbum Brat"],
    ["ttp", "Figurinha com texto estilizado"],
    ["rename", "Renomear pacote e autor da figurinha"],
    ["fake-chat", "Gerar print falso de conversa"],
    ["pack", "Baixar o pacote de figurinhas atual"],
  ],
  ia: [
    ["venoy", "Assistente oficial [VENOY]"],
    ["gemini", "IA Google Gemini"],
    ["gpt-5-mini", "IA OpenAI GPT"],
    ["flux", "Gerador de imagens ultra-realistas"],
    ["ia-sticker", "Criar figurinha a partir de descrição"],
    ["resumir", "Resumir textos longos com IA"],
    ["codigo", "Enviar snippet de código formatado"],
  ],
  downloads: [
    ["tik-tok", "TikTok sem marca d'água"],
    ["instagram", "Reels e fotos do Instagram"],
    ["facebook", "Vídeos do Facebook"],
    ["pinterest", "Fotos e vídeos do Pinterest"],
    ["play-audio", "Baixar música do YouTube"],
    ["play-video", "Baixar clipe do YouTube"],
    ["yt-mp3", "Áudio de link do YouTube"],
    ["yt-mp4", "Vídeo de link do YouTube"],
  ],
  economia: [
    ["perfil", "Card com nível, XP, saldo e conquistas"],
    ["saldo", "Extrato de carteira, banco e patrimônio"],
    ["daily", "Recompensa diária com bônus de sequência"],
    ["trabalhar", "Ganhar vCoins e XP com trabalho"],
    ["crime", "Arriscar um golpe por lucro alto"],
    ["roubar", "Assaltar a carteira de outro membro"],
    ["minerar", "Minerar vCoins e blocos raros"],
    ["cacaniquel", "Caça-níquel com jackpot 777 (15x)"],
    ["apostar", "Cassino: cara/coroa, dado e roleta"],
    ["pagar", "Transferir vCoins para outro membro"],
    ["depositar", "Guardar no banco protegido"],
    ["sacar", "Sacar do banco para a carteira"],
    ["rank", "Ranking dos mais ricos do grupo"],
    ["loja", "Títulos, cofres e badges"],
    ["vip", "Planos VIP (PV, Grupos e Servidor) via PIX"],
  ],
  jogos: [
    ["ppt", "Jokenpô contra o bot"],
    ["caracoroa", "Apostar cara ou coroa"],
    ["roletarussa", "Roleta russa da sorte"],
    ["casal", "Sortear um casal no grupo"],
    ["par", "Testar compatibilidade entre dois membros"],
    ["corno", "Medidor de corno (%)"],
    ["gadometro", "Medidor de gado (%)"],
    ["bafometro", "Nível de teor alcoólico (%)"],
    ["chance", "Chance de algo acontecer (%)"],
    ["sorteiomembro", "Sortear um membro do grupo"],
    ["top5", "Ranking Top 5 do grupo"],
    ["piada", "Piadas e tiradas"],
    ["dado", "Rolar dado de 1 a 6"],
    ["enquete", "Criar votação no grupo"],
    ["horoscopo", "Previsão diária do seu signo"],
    ["lutar", "Duelo contra outro membro"],
    ["ship", "Medidor de ship entre duas pessoas"],
    ["quiz", "Quiz de conhecimentos (+vCoins)"],
  ],
  utils: [
    ["voz", "Falar qualquer texto em áudio natural"],
    ["github", "Consultar perfil ou repo no GitHub"],
    ["letra", "Buscar letra de qualquer música"],
    ["dicionario", "Significado de palavras em PT-BR"],
    ["clima", "Previsão do tempo ao vivo"],
    ["dolar", "Cotação USD, EUR e BTC"],
    ["moeda", "Converter moedas em tempo real"],
    ["qrcode", "Gerar QR Code de link ou texto"],
    ["wiki", "Resumo oficial da Wikipédia"],
    ["curiosidade", "Fatos fascinantes"],
    ["conselho", "Conselho do dia"],
    ["calc", "Calculadora matemática"],
    ["ddd", "Estado e região pelo DDD"],
    ["encurtar", "Encurtador de links"],
    ["filmes", "Filmes em alta no cinema"],
    ["cep", "Endereço por CEP"],
    ["traduzir", "Tradução em tempo real"],
    ["hora", "Hora atual em qualquer fuso"],
    ["senha", "Gerador de senhas seguras"],
    ["morse", "Texto ↔ código Morse"],
    ["base64", "Codificar e decodificar Base64"],
    ["pokemon", "Ficha completa de um Pokémon"],
    ["anime", "Sinopse, nota e capa de anime"],
    ["imc", "Calcular IMC e faixa de peso"],
    ["ping", "Latência, RAM, uptime e versão"],
    ["uptime", "Tempo online e saúde do bot"],
    ["suporte", "Suporte inteligente com IA"],
    ["novidades", "Ver o que chegou de novo no bot"],
    ["conectar", "Conectar o bot no seu número/servidor"],
    ["desconectar", "Desconectar seu sub-bot"],
    ["meu-bot", "Status do seu sub-bot"],
  ],
  canvas: [
    ["natal", "Colocar gorro de Natal na foto"],
    ["natal-mensagem", "Gorro de Natal + mensagem de Feliz Natal"],
    ["natal-perfil", "Moldura circular natalina para foto de perfil"],
    ["blur", "Efeito de desfoque"],
    ["contraste", "Realçar cores e sombras"],
    ["espelhar", "Espelhar imagem horizontalmente"],
    ["gray", "Preto e branco profissional"],
    ["inverter", "Inverter cores (negativo)"],
    ["pixel", "Pixelar imagem"],
    ["cadeia", "Efeito atrás das grades"],
    ["rip", "Meme funeral / lápide"],
    ["bolsonaro", "Meme do Bolsonaro"],
    ["gerar-link", "Transformar imagem em link"],
  ],
  admin: [
    ["abrir", "Abrir o grupo"],
    ["fechar", "Fechar o grupo"],
    ["antipalavrao", "Filtro de palavrões por grupo (delete/warn/mute/ban)"],
    ["ban", "Remover membro"],
    ["promover", "Promover membro a admin"],
    ["rebaixar", "Rebaixar admin"],
    ["hidetag", "Marcar todos os membros"],
    ["anti-link", "Bloquear convites e links"],
    ["anti-sticker", "Bloquear figurinhas"],
    ["anti-audio", "Bloquear áudios"],
    ["anti-video", "Bloquear vídeos"],
    ["anti-image", "Bloquear imagens"],
    ["welcome", "Boas-vindas para novos membros"],
    ["mute", "Silenciar membro"],
    ["unmute", "Devolver fala ao membro"],
    ["warn", "Aplicar advertência"],
    ["delete", "Apagar mensagem citada"],
    ["limpar", "Limpar mensagens do bot"],
    ["link-grupo", "Gerar link do grupo"],
    ["auto-sticker", "Converter fotos em figurinhas"],
    ["auto-responder", "Respostas automáticas"],
    ["agendar-mensagem", "Agendar mensagem no grupo"],
    ["only-admin", "Restringir comandos a admins"],
    ["painel", "Painel administrativo no PV"],
  ],
  owner: [
    ["atualizar", "Baixar atualizações do GitHub e reiniciar VPS"],
    ["reiniciar", "Reiniciar o bot e reconectar"],
    ["painel-web", "Link do Painel Web"],
    ["aviso", "Publicar aviso nos grupos"],
    ["add-vip", "Cadastrar VIP manualmente"],
    ["list-vip", "Listar todos os VIPs"],
    ["add-vip-group", "Ativar bot em grupo VIP"],
    ["list-vip-groups", "Listar grupos VIP"],
    ["pix-grupo-vip", "Cobrança do grupo VIP"],
    ["limpar-cache", "Limpar mídias temporárias"],
    ["trocar-numero", "Trocar número via QR Code"],
    ["exec", "Executar código no servidor"],
    ["on", "Ligar o bot"],
    ["off", "Desligar o bot"],
    ["set-prefix", "Alterar prefixo"],
    ["auto-anuncio", "Configurar auto-anúncio"],
    ["aviso-vip", "Comunicado VIP oficial"],
    ["privar-chat", "Restringir o bot a um chat"],
    ["set-official-group", "Definir grupo oficial"],
    ["testing", "Modo de testes"],
  ],
};

function commandLines(prefix, categoryKey) {
  const list = CATEGORY_COMMANDS[categoryKey] || [];
  return list
    .map(([cmd, desc]) => `• \`${prefix}${cmd}\` — ${desc}`)
    .join("\n");
}

function categoryHeader(prefix, category) {
  return `${category.emoji} *${category.label.toUpperCase()}* ${category.emoji}`;
}

/**
 * Hub principal: top comandos, novidades e escolha de categoria.
 */
export function menuMessage(groupJid) {
  const prefix = getPrefix(groupJid);

  const categories = COMMAND_CATEGORIES.map((cat) => {
    const total = (CATEGORY_COMMANDS[cat.key] || []).length;
    return `*${cat.menuKey}* ${cat.emoji} ${cat.label} \`(${total})\``;
  }).join("\n");

  const newsPreview = BOT_NEWS.items.slice(0, 3).map((item) => `• ${item}`).join("\n");

  return `💙 *${BOT_NAME}* • v${pkg.version}
⚡ *Prefixo:* \`${prefix}\` | 👑 *Dev:* @paulovenoy
━━━━━━━━━━━━━━━━━━━━━━━━

🔥 *MAIS USADOS*
• \`${prefix}s\` — Figurinha de foto ou vídeo
• \`${prefix}som\` — Figurinha animada com som
• \`${prefix}voz <texto>\` — Áudio falado com voz natural
• \`${prefix}venoy <texto>\` — IA oficial [VENOY]
• \`${prefix}menu\` — Este menu
• \`${prefix}vip\` — Planos e ativação por PIX

🆕 *NOVIDADES v${BOT_NEWS.version}*
${newsPreview}
• \`${prefix}novidades\` — Changelog completo

━━━━━━━━━━━━━━━━━━━━━━━━
📂 *ESCOLHA UMA CATEGORIA*
${categories}

👉 Envie \`${prefix}menu A\` (ou \`${prefix}menu figurinhas\`)
👉 Tudo de uma vez: \`${prefix}menu tudo\`
━━━━━━━━━━━━━━━━━━━━━━━━
💡 *Dica:* \`${prefix}menu F\` mostra as utilidades e \`${prefix}menu B\` a IA.`;
}

/**
 * Menu de uma categoria específica.
 */
export function menuCategoryMessage(groupJid, categoryKey) {
  const prefix = getPrefix(groupJid);
  const category = COMMAND_CATEGORIES.find((c) => c.key === categoryKey);

  if (!category) {
    return menuMessage(groupJid);
  }

  const total = (CATEGORY_COMMANDS[categoryKey] || []).length;

  return `${categoryHeader(prefix, category)}
━━━━━━━━━━━━━━━━━━━━━━━━

${commandLines(prefix, categoryKey)}

━━━━━━━━━━━━━━━━━━━━━━━━
📦 *${total} comandos* nesta categoria
🔙 Voltar: \`${prefix}menu\` · Outra: \`${prefix}menu A\` até \`${prefix}menu I\`
💡 Dica: \`${prefix}menu tudo\` lista o menu completo.`;
}

/**
 * Menu completo (todas as categorias em uma mensagem).
 */
export function menuFullMessage(groupJid) {
  const prefix = getPrefix(groupJid);

  const blocks = COMMAND_CATEGORIES.map((category) => {
    return `${category.emoji} *${category.label.toUpperCase()}*\n${commandLines(prefix, category.key)}`;
  }).join("\n\n");

  return `💙 *${BOT_NAME}* • v${pkg.version}
⚡ *Prefixo:* \`${prefix}\` | 👑 *Dev:* @paulovenoy
━━━━━━━━━━━━━━━━━━━━━━━━

${blocks}

━━━━━━━━━━━━━━━━━━━━━━━━
🆕 *NOVIDADES:* \`${prefix}novidades\`
💡 *Dica:* use \`${prefix}menu A\` … \`${prefix}menu I\` para ver uma categoria por vez.`;
}

/**
 * Menu rápido de boas-vindas / boas práticas para novos chats.
 */
export function quickWelcomeMenu(groupJid, pushName = "Amigo(a)", isVip = false) {
  const prefix = getPrefix(groupJid);

  if (isVip) {
    return `👑 *BEM-VINDO(A) VIP, ${pushName || "Amigo(a)"}!* 👑\n\n` +
      `Seu acesso VIP ao *${BOT_NAME}* está 100% ativo e liberado!\n\n` +
      `🔥 *COMANDOS MAIS UTILIZADOS:*\n` +
      `• \`${prefix}s\` — Criar figurinha de foto ou vídeo\n` +
      `• \`${prefix}som\` — Figurinha animada com som nativo\n` +
      `• \`${prefix}to-video\` — Converter figurinha em vídeo MP4\n` +
      `• \`${prefix}venoy <texto>\` — Conversar com a IA\n` +
      `• \`${prefix}menu\` — Ver todos os comandos!`;
  }

  return `💙 *OLÁ, ${pushName || "Amigo(a)"}!* 👋\n\n` +
    `Sou o *${BOT_NAME}*, o bot oficial do Venoy Studio!\n\n` +
    `🔥 *COMANDOS MAIS UTILIZADOS:*\n` +
    `• \`${prefix}s\` — Criar figurinha de foto ou vídeo\n` +
    `• \`${prefix}som\` — Figurinha animada com som nativo\n` +
    `• \`${prefix}to-video\` — Converter figurinha em vídeo MP4\n` +
    `• \`${prefix}venoy <texto>\` — Conversar com a IA\n` +
    `• \`${prefix}clima <cidade>\` — Previsão do tempo\n` +
    `• \`${prefix}menu\` — Menu completo de comandos\n\n` +
    `📂 *MENU POR CATEGORIAS:*\n` +
    `• \`${prefix}menu A\` Figurinhas · \`${prefix}menu B\` IA · \`${prefix}menu C\` Downloads\n` +
    `• \`${prefix}menu D\` Economia · \`${prefix}menu E\` Jogos · \`${prefix}menu F\` Utilidades\n\n` +
    `💎 *PLANOS VIP & ATIVAÇÃO PIX:*\n` +
    `• VIP Privado Vitalício por apenas R$ 7,99\n` +
    `• Quer plano grátis? Convide 20 amigos para o grupo oficial e ganhe VIP vitalício!\n` +
    `👉 Envie \`${prefix}vip\` para ativar seu acesso vitalício sem filas! 🚀`;
}

export { resolveMenuCategory };
export { readMore };
