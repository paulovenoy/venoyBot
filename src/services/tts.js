/**
 * Serviço de Síntese de Voz (Text-to-Speech / TTS).
 * Converte textos em áudio falado natural com suporte a fragmentação inteligente de textos longos.
 *
 * @author Paulo Venoy / Venoy Studio
 */

/**
 * Divide textos longos em pedaços de até maxLength caracteres sem cortar palavras ou sentenças no meio.
 *
 * @param {string} text
 * @param {number} [maxLength=180]
 * @returns {string[]}
 */
export function splitTextIntoChunks(text, maxLength = 180) {
  if (!text || typeof text !== "string") {
    return [];
  }

  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) {
    return [clean];
  }

  const chunks = [];
  // Divide por pontuação forte ou quebras
  const sentences = clean.split(/(?<=[.!?,\n;:])\s+/);

  let currentChunk = "";

  for (const sentence of sentences) {
    if ((currentChunk + " " + sentence).trim().length <= maxLength) {
      currentChunk = currentChunk ? `${currentChunk} ${sentence}` : sentence;
    } else {
      if (currentChunk) {
        chunks.push(currentChunk.trim());
        currentChunk = "";
      }

      // Se a própria sentença for maior que maxLength, divide por palavras
      if (sentence.length > maxLength) {
        const words = sentence.split(" ");
        for (const word of words) {
          if ((currentChunk + " " + word).trim().length <= maxLength) {
            currentChunk = currentChunk ? `${currentChunk} ${word}` : word;
          } else {
            if (currentChunk) {
              chunks.push(currentChunk.trim());
            }
            currentChunk = word;
          }
        }
      } else {
        currentChunk = sentence;
      }
    }
  }

  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }

  return chunks.filter(Boolean);
}

/**
 * Gera o áudio MP3 de um trecho individual usando a API de síntese do Google.
 *
 * @param {string} text - Texto a ser falado
 * @param {string} [lang="pt-BR"] - Código do idioma
 * @returns {Promise<Buffer>}
 */
async function fetchSpeechChunk(text, lang = "pt-BR") {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=${encodeURIComponent(lang)}&client=tw-ob`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Referer: "https://translate.google.com/",
        Accept: "audio/mpeg, audio/*;q=0.9",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Falha no servidor TTS (${response.status} ${response.statusText})`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Sintetiza o texto completo fornecido e retorna um Buffer de áudio unificado.
 *
 * @param {string} text - Texto para conversão em voz
 * @param {Object} [options]
 * @param {string} [options.lang="pt-BR"] - Idioma da fala
 * @returns {Promise<Buffer>}
 */
export async function generateSpeechAudio(text, { lang = "pt-BR" } = {}) {
  const cleanText = (text || "").trim();
  if (!cleanText) {
    throw new Error("O texto para síntese de voz não pode estar vazio.");
  }

  // Limite razoável para evitar travamento ou abuso
  const truncatedText = cleanText.slice(0, 1500);
  const chunks = splitTextIntoChunks(truncatedText, 180);

  if (!chunks.length) {
    throw new Error("Não foi possível processar o texto informado.");
  }

  // Faz download sequencial ou em lotes controlados para manter a ordem do áudio
  const audioBuffers = [];
  for (const chunk of chunks) {
    const chunkBuffer = await fetchSpeechChunk(chunk, lang);
    if (chunkBuffer && chunkBuffer.length > 0) {
      audioBuffers.push(chunkBuffer);
    }
  }

  if (!audioBuffers.length) {
    throw new Error("Erro ao sintetizar os fragmentos de áudio.");
  }

  return Buffer.concat(audioBuffers);
}
