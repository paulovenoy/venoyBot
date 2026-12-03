/**
 * Cliente de IA multi-provedor (gratuito/local) sem APIs pagas.
 * Ordem: Gemini direto -> Groq -> OpenRouter (:free) -> OpenAI (opcional) -> Ollama -> Pollinations
 * @author Paulo Venoy / Venoy Studio
 */
import axios from "axios";

import * as config from "../config.js";
import { warningLog } from "../utils/logger.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const AUTH_DISABLE_MS = 30 * 60 * 1000;
const RATE_DISABLE_MS = 2 * 60 * 1000;

/** @type {Map<string, number>} */
const disabledUntil = new Map();

/** Próximo horário liberado do Pollinations anônimo (1 resposta/45s por IP). */
let POLLINATIONS_NEXT_AT = 0;

function errorText(err) {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  return String(
    data?.message ||
      data?.error?.message ||
      err?.message ||
      err ||
      ""
  );
}

function isAuthError(err) {
  const status = err?.response?.status;
  const msg = errorText(err).toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    msg.includes("invalid api key") ||
    msg.includes("api key") ||
    msg.includes("unauthorized")
  );
}

function isRateError(err) {
  const status = err?.response?.status;
  const msg = errorText(err).toLowerCase();
  return (
    status === 429 ||
    msg.includes("rate limit") ||
    msg.includes("too many") ||
    msg.includes("limit reached") ||
    msg.includes("free limit") ||
    msg.includes("please wait") ||
    msg.includes("retry after")
  );
}

function extractRetryMs(err) {
  const msg = errorText(err);
  const secMatch = msg.match(/(?:retry after|please wait|wait)\s+(\d+)\s*(?:s|sec|seg|seconds?)?/i);
  if (secMatch) return Math.min(Number(secMatch[1]) * 1000, 60000);
  return 0;
}

function disableProvider(name, ms, reason) {
  disabledUntil.set(name, Date.now() + ms);
  warningLog(`[IA] Provedor ${name} desativado por ${Math.round(ms / 60000)} min: ${reason}`);
}

function isAvailable(name) {
  const until = disabledUntil.get(name) || 0;
  if (until && Date.now() >= until) {
    disabledUntil.delete(name);
    return true;
  }
  return !until;
}

function markSuccess(name) {
  disabledUntil.delete(name);
}

function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function openAiCompatible(
  { url, apiKey = "", model, headers = {}, timeout = 25000 },
  prompt,
  system
) {
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: prompt });

  const { data } = await axios.post(
    url,
    { model, messages, temperature: 0.7, max_tokens: 1024 },
    {
      timeout,
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(apiKey),
        ...headers,
      },
    }
  );

  const text = data?.choices?.[0]?.message?.content;
  if (!text || !String(text).trim()) {
    throw new Error("resposta vazia do provedor");
  }
  return String(text);
}

async function geminiDirect(prompt, system) {
  const key = config.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY ausente");
  const model = config.GEMINI_MODEL || "gemini-2.0-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;

  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 1024 },
  };
  if (system) {
    body.systemInstruction = { parts: [{ text: system }] };
  }

  const { data } = await axios.post(url, body, {
    timeout: 25000,
    headers: { "Content-Type": "application/json" },
  });

  if (data?.promptFeedback?.blockReason) {
    throw new Error(`conteúdo bloqueado: ${data.promptFeedback.blockReason}`);
  }

  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p?.text || "")
    .join("")
    .trim();

  if (!text) throw new Error("resposta vazia do Gemini");
  return text;
}

async function ollamaChat(prompt, system) {
  const base = String(config.OLLAMA_BASE_URL || "").replace(/\/+$/, "");
  if (!base) throw new Error("OLLAMA_BASE_URL ausente");
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: prompt });

  const { data } = await axios.post(
    `${base}/api/chat`,
    { model: config.OLLAMA_MODEL || "llama3.1", messages, stream: false },
    { timeout: 60000 }
  );

  const text = data?.message?.content;
  if (!text || !String(text).trim()) throw new Error("resposta vazia do Ollama");
  return String(text);
}

async function pollinationsChat(prompt, system) {
  const model = config.POLLINATIONS_MODEL || "openai";
  const apiKey = config.POLLINATIONS_API_KEY || "";
  const hasKey = Boolean(apiKey);

  if (!hasKey) {
    const wait = POLLINATIONS_NEXT_AT - Date.now();
    if (wait > 0) {
      if (wait > 45000) {
        throw new Error(`Pollinations em espera: aguarde ${Math.ceil(wait / 1000)}s`);
      }
      await sleep(wait + 300);
    }
  }

  const finish = () => {
    if (!hasKey) POLLINATIONS_NEXT_AT = Date.now() + 45000;
  };

  try {
    const text = await openAiCompatible(
      {
        url: "https://text.pollinations.ai/openai",
        apiKey,
        model,
        timeout: 60000,
      },
      prompt,
      system
    );
    finish();
    return text;
  } catch (err) {
    finish();
    throw err;
  }
}

function buildProviders() {
  const providers = [];

  if (config.GEMINI_API_KEY) {
    providers.push({ name: "gemini", run: geminiDirect });
  }
  if (config.GROQ_API_KEY) {
    providers.push({
      name: "groq",
      run: (prompt, system) =>
        openAiCompatible(
          {
            url: "https://api.groq.com/openai/v1/chat/completions",
            apiKey: config.GROQ_API_KEY,
            model: config.GROQ_MODEL || "llama-3.3-70b-versatile",
          },
          prompt,
          system
        ),
    });
  }
  if (config.OPENROUTER_API_KEY) {
    providers.push({
      name: "openrouter",
      run: (prompt, system) =>
        openAiCompatible(
          {
            url: "https://openrouter.ai/api/v1/chat/completions",
            apiKey: config.OPENROUTER_API_KEY,
            model: config.OPENROUTER_MODEL || "google/gemini-2.0-flash-exp:free",
            headers: {
              "HTTP-Referer": "https://github.com/venoy-bot",
              "X-Title": "Venoy Bot",
            },
          },
          prompt,
          system
        ),
    });
  }
  if (config.OPENAI_API_KEY) {
    providers.push({
      name: "openai",
      run: (prompt, system) =>
        openAiCompatible(
          {
            url: "https://api.openai.com/v1/chat/completions",
            apiKey: config.OPENAI_API_KEY,
            model: config.OPENAI_MODEL || "gpt-4o-mini",
            timeout: 30000,
          },
          prompt,
          system
        ),
    });
  }
  if (config.OLLAMA_BASE_URL) {
    providers.push({ name: "ollama", run: ollamaChat });
  }
  if (config.POLLINATIONS_ENABLED !== false) {
    providers.push({ name: "pollinations", run: pollinationsChat });
  }

  return providers;
}

export async function generateAiText({ prompt, system = "" } = {}) {
  const cleanPrompt = String(prompt || "").trim();
  if (!cleanPrompt) throw new Error("prompt vazio");

  const providers = buildProviders();
  if (!providers.length) {
    throw new Error("Nenhum provedor de IA configurado");
  }

  const failures = [];

  for (const provider of providers) {
    if (!isAvailable(provider.name)) {
      failures.push(`${provider.name}: desativado temporariamente`);
      continue;
    }

    try {
      let text;
      try {
        text = await provider.run(cleanPrompt, system);
      } catch (err) {
        const retryMs = extractRetryMs(err);
        if (isRateError(err) && retryMs > 0 && retryMs <= 45000) {
          await sleep(retryMs + 500);
          text = await provider.run(cleanPrompt, system);
        } else {
          throw err;
        }
      }

      if (!text || !String(text).trim()) {
        throw new Error("resposta vazia");
      }
      markSuccess(provider.name);
      return { text: String(text).trim(), provider: provider.name };
    } catch (err) {
      const reason = errorText(err).split("\n")[0].slice(0, 180);

      if (isRateError(err)) {
        disableProvider(provider.name, RATE_DISABLE_MS, reason);
      } else if (isAuthError(err)) {
        disableProvider(provider.name, AUTH_DISABLE_MS, reason);
      }

      failures.push(`${provider.name}: ${reason}`);
    }
  }

  const error = new Error(`Todos os provedores de IA falharam: ${failures.join(" | ")}`);
  error.details = failures;
  throw error;
}

export function getAiProvidersStatus() {
  return buildProviders().map((p) => ({
    name: p.name,
    available: isAvailable(p.name),
  }));
}

export async function generateAiImage(prompt) {
  const clean = String(prompt || "").trim();
  if (!clean) throw new Error("descrição vazia");
  const seed = Math.floor(Math.random() * 1_000_000);
  const url =
    `https://image.pollinations.ai/prompt/${encodeURIComponent(clean)}` +
    `?width=512&height=512&nologo=true&seed=${seed}`;
  return { url, provider: "pollinations" };
}
