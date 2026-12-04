#!/usr/bin/env node
/**
 * AI Vanguard — $0-Cost Free-Tier LLM Router
 *
 * Cascades through zero-cost LLM providers in priority order:
 *   1. Google Gemini Free Tier     (GEMINI_API_KEY, gemini-2.0-flash)
 *   2. Groq Free Tier              (GROQ_API_KEY, llama-3.3-70b-versatile)
 *   3. OpenRouter Free Tier        (OPENROUTER_API_KEY, meta-llama/llama-3.3-70b-instruct:free)
 *   4. Local Ollama                (OLLAMA_URL || http://localhost:11434/v1, OLLAMA_MODEL || mistral)
 *   5. Hugging Face Inference      (HF_TOKEN, mistralai/Mistral-Small-24B-Instruct-2501)
 *   6. Deterministic Offline Fallback (fallbackFn) — guarantees 100% uptime with zero API keys.
 *
 * Optionally posts non-blocking telemetry events to MONITOR_API_URL (default http://localhost:4310/api/events).
 */

const DEFAULT_MONITOR_BASE = "http://localhost:4310";
const DEFAULT_OLLAMA_URL = "http://localhost:11434/v1";
const DEFAULT_OLLAMA_MODEL = "mistral";
const DEFAULT_HF_MODEL = "mistralai/Mistral-Small-24B-Instruct-2501";
const DEFAULT_GEMINI_MODEL = "gemini-2.0-flash";
const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";
const DEFAULT_OPENROUTER_MODEL = "meta-llama/llama-3.3-70b-instruct:free";

/**
 * Resolve the monitor events endpoint cleanly whether MONITOR_API_URL
 * is passed as a base URL (http://localhost:4310) or full events URL.
 */
export function resolveMonitorEventsUrl(env = process.env) {
  const raw = (env.MONITOR_API_URL || `${DEFAULT_MONITOR_BASE}/api/events`).trim();
  if (!raw) return `${DEFAULT_MONITOR_BASE}/api/events`;
  if (raw.endsWith("/api/events")) return raw;
  return `${raw.replace(/\/+$/, "")}/api/events`;
}

/**
 * Fire-and-forget telemetry poster with an 800ms abort timeout.
 * Never throws or blocks CLI workflows if the monitor server is offline.
 */
export async function emitTelemetryEvent(event, { env = process.env, fetchImpl = fetch, timeoutMs = 800 } = {}) {
  if (env.DISABLE_MONITOR_TELEMETRY === "1" || env.DISABLE_MONITOR_TELEMETRY === "true") {
    return false;
  }
  const url = resolveMonitorEventsUrl(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: event.source || "llm-router",
        type: event.type || "info",
        level: event.level || "info",
        message: event.message || "",
        meta: event.meta || {},
        timestamp: new Date().toISOString(),
      }),
      signal: controller.signal,
    });
    return Boolean(res && res.ok);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns non-secret availability status of all configured providers in priority order.
 */
export function getRouterStatus(env = process.env) {
  const ollamaUrl = (env.OLLAMA_URL || DEFAULT_OLLAMA_URL).replace(/\/+$/, "");
  const ollamaModel = env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL;
  const providers = [
    {
      id: "gemini",
      name: "Google Gemini Free Tier",
      priority: 1,
      configured: Boolean(env.GEMINI_API_KEY),
      model: env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
      costTier: "$0-free-tier",
    },
    {
      id: "groq",
      name: "Groq Free Tier",
      priority: 2,
      configured: Boolean(env.GROQ_API_KEY),
      model: env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
      costTier: "$0-free-tier",
    },
    {
      id: "openrouter",
      name: "OpenRouter Free Tier",
      priority: 3,
      configured: Boolean(env.OPENROUTER_API_KEY),
      model: env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
      costTier: "$0-free-tier",
    },
    {
      id: "ollama",
      name: "Local Ollama",
      priority: 4,
      configured: env.DISABLE_OLLAMA !== "1" && env.DISABLE_OLLAMA !== "true",
      endpoint: ollamaUrl,
      model: ollamaModel,
      costTier: "$0-local",
    },
    {
      id: "huggingface",
      name: "Hugging Face Inference Providers",
      priority: 5,
      configured: Boolean(env.HF_TOKEN),
      model: env.HF_MODEL || DEFAULT_HF_MODEL,
      costTier: "$0-free-tier",
    },
    {
      id: "offline-fallback",
      name: "Deterministic Offline Fallback",
      priority: 6,
      configured: true,
      model: "deterministic-template-v1",
      costTier: "$0-offline",
    },
  ];

  return {
    providers,
    configuredCloudProviders: providers.filter((p) => p.priority <= 5 && p.id !== "ollama" && p.configured).map((p) => p.id),
    monitorEventsUrl: resolveMonitorEventsUrl(env),
  };
}

async function fetchWithTimeout(url, options, timeoutMs, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function stripJsonFence(text) {
  if (typeof text !== "string") return "";
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function parseMaybeJson(text, jsonMode) {
  if (!jsonMode) return { text, data: null };
  const cleaned = stripJsonFence(text);
  const parsed = JSON.parse(cleaned);
  return { text: cleaned, data: parsed };
}

async function callGemini({ systemPrompt, userPrompt, jsonMode, env, fetchImpl, timeoutMs }) {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const model = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.4,
      ...(jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  };

  const res = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    timeoutMs,
    fetchImpl
  );

  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}`);
  }
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("")?.trim();
  if (!text) throw new Error("Gemini returned empty text");
  const parsed = parseMaybeJson(text, jsonMode);
  return { provider: "gemini", model, ...parsed };
}

async function callOpenAiCompatible({
  providerId,
  endpoint,
  apiKey,
  model,
  extraHeaders = {},
  systemPrompt,
  userPrompt,
  jsonMode,
  fetchImpl,
  timeoutMs,
}) {
  const messages = [];
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  messages.push({ role: "user", content: userPrompt });

  const body = {
    model,
    messages,
    temperature: 0.4,
    ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
  };

  const headers = {
    "Content-Type": "application/json",
    ...extraHeaders,
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const res = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    },
    timeoutMs,
    fetchImpl
  );

  if (!res.ok) {
    throw new Error(`${providerId} HTTP ${res.status}`);
  }
  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`${providerId} returned empty content`);
  const parsed = parseMaybeJson(text, jsonMode);
  return { provider: providerId, model, ...parsed };
}

/**
 * Generates text or structured JSON via the $0-cost provider waterfall.
 * Always succeeds when `fallbackFn` is supplied (or returns a clean fallback string).
 *
 * @param {object} params
 * @param {string} [params.systemPrompt]
 * @param {string} params.userPrompt
 * @param {boolean} [params.jsonMode=false]
 * @param {Function} [params.fallbackFn] - Deterministic zero-cost fallback: ({ systemPrompt, userPrompt, jsonMode }) => string | object
 * @param {object} [params.env=process.env]
 * @param {Function} [params.fetchImpl=fetch]
 * @param {number} [params.timeoutMs=12000]
 * @param {boolean} [params.skipOllama=false]
 */
export async function generateWithFreeRouter({
  systemPrompt = "",
  userPrompt = "",
  jsonMode = false,
  fallbackFn = null,
  env = process.env,
  fetchImpl = fetch,
  timeoutMs = 12000,
  skipOllama = false,
} = {}) {
  const startedAt = Date.now();
  const attempts = [];

  const ollamaDisabled =
    skipOllama ||
    env.DISABLE_OLLAMA === "1" ||
    env.DISABLE_OLLAMA === "true" ||
    env.LLM_ROUTER_OFFLINE === "1";

  const forceOffline = env.LLM_ROUTER_OFFLINE === "1" || env.LLM_ROUTER_OFFLINE === "true";

  const runners = forceOffline
    ? []
    : [
        {
          id: "gemini",
          enabled: Boolean(env.GEMINI_API_KEY),
          run: () => callGemini({ systemPrompt, userPrompt, jsonMode, env, fetchImpl, timeoutMs }),
        },
        {
          id: "groq",
          enabled: Boolean(env.GROQ_API_KEY),
          run: () =>
            callOpenAiCompatible({
              providerId: "groq",
              endpoint: "https://api.groq.com/openai/v1/chat/completions",
              apiKey: env.GROQ_API_KEY,
              model: env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
              systemPrompt,
              userPrompt,
              jsonMode,
              fetchImpl,
              timeoutMs,
            }),
        },
        {
          id: "openrouter",
          enabled: Boolean(env.OPENROUTER_API_KEY),
          run: () =>
            callOpenAiCompatible({
              providerId: "openrouter",
              endpoint: "https://openrouter.ai/api/v1/chat/completions",
              apiKey: env.OPENROUTER_API_KEY,
              model: env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
              extraHeaders: {
                "HTTP-Referer": "https://aivanguardd.com",
                "X-Title": "AI Vanguard Trade Agents",
              },
              systemPrompt,
              userPrompt,
              jsonMode,
              fetchImpl,
              timeoutMs,
            }),
        },
        {
          id: "ollama",
          enabled: !ollamaDisabled,
          run: () => {
            const base = (env.OLLAMA_URL || DEFAULT_OLLAMA_URL).replace(/\/+$/, "");
            return callOpenAiCompatible({
              providerId: "ollama",
              endpoint: `${base}/chat/completions`,
              apiKey: env.OLLAMA_API_KEY || "",
              model: env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL,
              systemPrompt,
              userPrompt,
              jsonMode,
              fetchImpl,
              timeoutMs: Math.min(timeoutMs, 1500),
            });
          },
        },
        {
          id: "huggingface",
          enabled: Boolean(env.HF_TOKEN),
          run: () =>
            callOpenAiCompatible({
              providerId: "huggingface",
              endpoint: "https://router.huggingface.co/v1/chat/completions",
              apiKey: env.HF_TOKEN,
              model: env.HF_MODEL || DEFAULT_HF_MODEL,
              systemPrompt,
              userPrompt,
              jsonMode,
              fetchImpl,
              timeoutMs,
            }),
        },
      ];

  for (const runner of runners) {
    if (!runner.enabled) continue;
    try {
      const result = await runner.run();
      if (result) {
        const latencyMs = Date.now() - startedAt;
        void emitTelemetryEvent(
          {
            source: "llm-router",
            type: "llm_generation",
            level: "info",
            message: `Generated response via ${result.provider} (${result.model}) in ${latencyMs}ms`,
            meta: { provider: result.provider, model: result.model, jsonMode, latencyMs },
          },
          { env, fetchImpl }
        );
        return {
          ...result,
          usedFallback: false,
          attempts,
          latencyMs,
        };
      }
    } catch (err) {
      attempts.push({ provider: runner.id, error: err?.message || String(err) });
    }
  }

  // Deterministic zero-cost offline fallback
  let fallbackOutput;
  if (typeof fallbackFn === "function") {
    fallbackOutput = await fallbackFn({ systemPrompt, userPrompt, jsonMode, attempts });
  } else {
    fallbackOutput = jsonMode ? { message: userPrompt.slice(0, 200) } : userPrompt.slice(0, 200);
  }

  let text = "";
  let data = null;
  if (typeof fallbackOutput === "string") {
    text = fallbackOutput;
    if (jsonMode) {
      try {
        data = JSON.parse(stripJsonFence(fallbackOutput));
      } catch {
        data = { raw: fallbackOutput };
      }
    }
  } else {
    data = fallbackOutput;
    text = JSON.stringify(fallbackOutput);
  }

  const latencyMs = Date.now() - startedAt;
  void emitTelemetryEvent(
    {
      source: "llm-router",
      type: "llm_fallback",
      level: "info",
      message: `Used deterministic offline fallback (${attempts.length} provider attempt(s))`,
      meta: { provider: "offline-fallback", attemptsCount: attempts.length, jsonMode, latencyMs },
    },
    { env, fetchImpl }
  );

  return {
    provider: "offline-fallback",
    model: "deterministic-template-v1",
    text,
    data,
    usedFallback: true,
    attempts,
    latencyMs,
  };
}
