/**
 * Serviço de Inteligência Artificial VENOY.
 * Responde mensagens e perguntas dos usuários com a persona e cabeçalho oficial [VENOY].
 *
 * Usa `ai-client` (fallback em cascata): Spider → Gemini → Groq → OpenRouter →
 * OpenAI → Ollama → Pollinations. Se um provedor ficar sem crédito ou chave
 * inválida, os próximos assumem automaticamente.
 *
 * @author Paulo Venoy / Venoy Studio
 */
import { PREFIX } from "../config.js";
import { errorLog } from "../utils/logger.js";
import { generateAiText } from "./ai-client.js";

const SYSTEM_PROMPT = `Você é o assistente de inteligência artificial [VENOY], o bot oficial da Venoy Studio criado por Paulo Venoy (@paulovenoy | venoystudio.online).
Seu tom de voz é amigável, inteligente, rápido, descontraído e direto ao ponto. Responda em Português do Brasil de forma natural.
Você conhece todas as funções do bot:
- /som ou /figsom: figurinhas animadas com áudio nativo
- /s ou /fig: figurinhas normais e animadas
- /to-video: converter figurinha em vídeo MP4
- /vip: planos VIP (VIP Privado R$ 7,99, Premium R$ 13,99, Bot no Grupo R$ 17,99 e VIP Venoy Supremo R$ 24,99)
- /voz: converte texto em áudio (voz)
- /download, /play, /yt-mp4, /yt-mp3: downloads de vídeos e músicas
- /ia-sticker: cria figurinha a partir de uma descrição
- Campanha de 20 amigos: convidar até 20 amigos para o grupo oficial ganha VIP Vitalício grátis!
- /menu: lista completa de comandos

Regras obrigatórias:
1. Responda em Português do Brasil.
2. Seja curto: no máximo 3 parágrafos.
3. Sua resposta DEVE começar OBRIGATORIAMENTE com o marcador [VENOY].`;

const FALLBACK_MESSAGE = `[VENOY] Olá! No momento tive uma oscilação na conexão com a central de IA, mas você pode me perguntar novamente em instantes ou usar ${PREFIX}menu para ver todos os comandos! 💙`;

/**
 * Consulta a IA VENOY e formata a resposta no padrão [VENOY] <resposta>.
 *
 * @param {string} userMessage - Pergunta ou mensagem do usuário
 * @param {Object} [options]
 * @param {string} [options.userName] - Nome do usuário
 * @param {boolean} [options.isGroup] - Se a pergunta foi feita em grupo
 * @returns {Promise<string>} Resposta formatada
 */
export async function askVenoyAI(userMessage, options = {}) {
  const query = String(userMessage || "").trim();
  if (!query) {
    return "[VENOY] Olá! Envie sua pergunta ou dúvida para que eu possa responder.";
  }

  const prompt = options.userName
    ? `Usuário: ${options.userName}\nPergunta: ${query}`
    : `Pergunta do usuário: ${query}`;

  let response = "";

  try {
    const result = await generateAiText({ prompt, system: SYSTEM_PROMPT });
    response = result.text;
  } catch (err) {
    errorLog(`Falha ao obter resposta da IA: ${err.message}`);
    return FALLBACK_MESSAGE;
  }

  let cleanResponse = String(response || "").trim();

  // Garante estritamente que a resposta comece com [VENOY]
  if (!cleanResponse.startsWith("[VENOY]")) {
    cleanResponse = cleanResponse.replace(/^\[?VENOY\]?:?\s*/i, "");
    cleanResponse = `[VENOY] ${cleanResponse}`;
  }

  return cleanResponse;
}
