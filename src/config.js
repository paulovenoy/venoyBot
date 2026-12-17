import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Prefixo padrão dos comandos.
export const PREFIX = "/";

// Emoji do bot (mude se preferir).
export const BOT_EMOJI = "💙";

// Nome do bot (mude se preferir).
export const BOT_NAME = "Venoy Bot";

// LID do bot.
// Para obter o LID do bot, use o comando <prefixo>lid respondendo em cima de uma mensagem do número do bot
// Troque o <prefixo> pelo prefixo do bot (ex: /lid).
export const BOT_LID = "266704735211728@lid";

// LID e Telefones do dono do bot.
export const OWNER_LID = "266704735211728@lid";
export const OWNER_PHONE = "5521964873131";
export const OWNER_PHONES = [
  "5521964873131",
  "21964873131",
  "5567992574353",
  "556792574353",
  "67992574353",
  "6792574353",
  "5521938087721",
  "5567938087721",
  "5566938087721",
  "5511938087721",
  "11938087721",
  "21938087721",
  "67938087721",
  "66938087721",
  "938087721",
  "556684210158",
  "6684210158",
  "27153320140829",
  "219615351275678",
  "63346858561760",
];
export const OWNER_LIDS = [
  "27153320140829@lid",
  "27153320140829@s.whatsapp.net",
  "266704735211728@lid",
  "5521964873131@s.whatsapp.net",
  "21964873131@s.whatsapp.net",
  "5521964873131@lid",
  "21964873131@lid",
  "5567992574353@s.whatsapp.net",
  "556792574353@s.whatsapp.net",
  "5567992574353@lid",
  "556792574353@lid",
  "5521938087721@s.whatsapp.net",
  "5567938087721@s.whatsapp.net",
  "5566938087721@s.whatsapp.net",
  "5511938087721@s.whatsapp.net",
  "5511938087721@lid",
  "266704735211728@lid",
  "27153320140829@lid",
  "219615351275678@lid",
  "63346858561760@lid",
  "556684210158@s.whatsapp.net",
  "556684210158@lid",
];

// Diretório dos comandos
export const COMMANDS_DIR = path.join(__dirname, "commands");

// Diretório de arquivos de mídia.
export const DATABASE_DIR = path.resolve(__dirname, "..", "database");

// Diretório de arquivos de mídia.
export const ASSETS_DIR = path.resolve(__dirname, "..", "assets");

// Diretório de arquivos temporários.
export const TEMP_DIR = path.resolve(__dirname, "..", "assets", "temp");

// Timeout em milissegundos por evento (0 = resposta instantânea).
export const TIMEOUT_IN_MILLISECONDS_BY_EVENT = 0;

// Delay de segurança anti-ban entre comandos para usuários comuns (VIPs e Dono são isentos)
export const MIN_COMMAND_DELAY_MS = 1800;
export const MAX_COMMAND_DELAY_MS = 3800;

// Delay de cooldown entre comandos (0 = sem espera de 1:30 min, resposta fluida)
export const COMMON_USER_DELAY_SECONDS = 0;
export const MIN_USER_DELAY_SECONDS = 0;
export const MAX_USER_DELAY_SECONDS = 0;

// Plataforma de API's
export const SPIDER_API_BASE_URL = "https://api.spiderx.com.br/api";

// Obtenha seu token, criando uma conta em: https://api.spiderx.com.br.
export const SPIDER_API_TOKEN = "L7ZNmZU3SJK34if6ZMH1";

// Plataforma de geração de links a partir de imagens
export const LINKER_BASE_URL = "https://linker.devgui.dev/api";

// Obtenha sua chave em: https://linker.devgui.dev.
export const LINKER_API_KEY = "R01ZpM7C";

// ─────────────────────────────────────────────────────────────────────────
// 🤖 IA — cadeia de fallback. O bot tenta na ordem e usa o primeiro que responder.
// Basta preencher UMA chave gratuita para a IA ficar estável e rápida.
// ─────────────────────────────────────────────────────────────────────────

// Google Gemini (GRÁTIS): https://aistudio.google.com/apikey
export const GEMINI_API_KEY = "";
export const GEMINI_MODEL = "gemini-2.0-flash";

// Groq (GRÁTIS, muito rápido): https://console.groq.com/keys
export const GROQ_API_KEY = "";
export const GROQ_MODEL = "llama-3.3-70b-versatile";

// OpenRouter (modelos :free): https://openrouter.ai/keys
export const OPENROUTER_API_KEY = "";
export const OPENROUTER_MODEL = "meta-llama/llama-3.3-70b-instruct:free";

// OpenAI (opcional, pago). A chave fica em OPENAI_API_KEY mais abaixo.
export const OPENAI_MODEL = "gpt-4o-mini";

// Pollinations — grátis e SEM chave. Fallback final quando nada mais responde.
export const POLLINATIONS_ENABLED = true;
export const POLLINATIONS_API_KEY = "";
export const POLLINATIONS_MODEL = "openai";

// Ollama local (opcional). Ex: "http://127.0.0.1:11434"
export const OLLAMA_BASE_URL = "";
export const OLLAMA_MODEL = "llama3.1";

// 🔒 MODO TESTE / PRIVADO: Restringe o bot a responder APENAS 1 conversa ou grupo
// Deixe vazio ("") para o bot funcionar normalmente em todos os grupos/conversas.
// Se preenchido com o ID de um grupo (ex: "120363xxxx@g.us") ou número/conversa (ex: "5521964873131"):
// O bot ignorará COMPLETAMENTE qualquer outro grupo ou conversa e funcionará 100% liberado apenas nele!
export const ONLY_CHAT_ID = "";
export const ONLY_GROUP_ID = ONLY_CHAT_ID;

// Configuração para modo de desenvolvimento
// mude o valor para ( true ) sem os parênteses
// caso queira ver os logs de mensagens recebidas
export const DEVELOPER_MODE = false;

// Caso queira usar proxy.
export const PROXY_PROTOCOL = "http";
export const PROXY_HOST = "";
export const PROXY_PORT = "";
export const PROXY_USERNAME = "";
export const PROXY_PASSWORD = "";

// Versão do WhatsApp Web
export const WAWEB_VERSION = [2, 3000, 1056616254];

// 🌙 Modo Noturno: das 00:00 às 09:00 somente VIPs usam o bot.
// Ajuste as horas abaixo se quiser outro intervalo.
export const NIGHT_MODE_ENABLED = true;
export const NIGHT_MODE_START_HOUR = 0;
export const NIGHT_MODE_END_HOUR = 9;

// 🔥 Promoção Relâmpago (VIP Privado Vitalício de R$ 6,99 por R$ 4,99)
export const PRIVATE_VIP_AMOUNT = 6.99;
export const GROUP_VIP_AMOUNT = 29.90;

export const FLASH_PROMO = {
  enabled: true,
  planId: 1,
  originalAmount: PRIVATE_VIP_AMOUNT,
  promoAmount: 4.99,
  startIso: "2026-12-06T12:00:00-03:00",
  endIso: "2026-12-06T20:00:00-03:00",
};

// Chave da OpenAI para o comando de suporte
export const OPENAI_API_KEY = "";

// Metadados padrão de figurinhas (Sticker Pack)
export const DEFAULT_PACK_NAME = "ig: @paulovenoy";
export const DEFAULT_PACK_AUTHOR = "venoystudio.online";

// Grupo Oficial Exclusivo do Bot
export const OFFICIAL_GROUP_INVITE_CODE = "L9dzJSUeNW51DaNGFoFC5I";
export const OFFICIAL_GROUP_LINK = "https://chat.whatsapp.com/L9dzJSUeNW51DaNGFoFC5I";
