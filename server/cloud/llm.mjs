/**
 * AI Vanguard — Cloud Multi-Provider LLM Router (Google AI Pro / Gemini 2.5 First)
 *
 * Priority waterfall (100% cloud-native, zero local Ollama latency stalls on serverless):
 *   1. Google Gemini 2.5 Flash / 2.0 Flash (`GEMINI_API_KEY` — leverages Google AI Pro $10/mo
 *      Developer Program credits OR Google AI Studio Free Tier at $0.00)
 *   2. Groq Free Cloud Tier (`GROQ_API_KEY`, `llama-3.3-70b-versatile`)
 *   3. OpenRouter Free Tier (`OPENROUTER_API_KEY`, `meta-llama/llama-3.3-70b-instruct:free`)
 *   4. Hugging Face Inference Router (`HF_TOKEN`, `mistralai/Mistral-Small-24B-Instruct-2501`)
 *   5. Deterministic UK Trade / COO Fallback (`fallbackFn`) — guarantees 100% uptime
 */

const DEFAULT_GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];
const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_OPENROUTER_MODEL = 'meta-llama/llama-3.3-70b-instruct:free';
const DEFAULT_HF_MODEL = 'mistralai/Mistral-Small-24B-Instruct-2501';

async function fetchWithTimeout(url, options, timeoutMs = 12000, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function stripJsonFence(text) {
  if (typeof text !== 'string') return '';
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

export function getCloudLlmStatus(env = process.env) {
  const providers = [
    {
      id: 'gemini',
      name: 'Google Gemini 2.5 Flash (AI Pro / AI Studio)',
      configured: Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim()),
      model: env.GEMINI_MODEL || DEFAULT_GEMINI_MODELS[0],
    },
    {
      id: 'groq',
      name: 'Groq Cloud Free Tier',
      configured: Boolean(env.GROQ_API_KEY && env.GROQ_API_KEY.trim()),
      model: env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
    },
    {
      id: 'openrouter',
      name: 'OpenRouter Free Tier',
      configured: Boolean(env.OPENROUTER_API_KEY && env.OPENROUTER_API_KEY.trim()),
      model: env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
    },
    {
      id: 'huggingface',
      name: 'Hugging Face Inference Router',
      configured: Boolean(env.HF_TOKEN && env.HF_TOKEN.trim()),
      model: env.HF_MODEL || DEFAULT_HF_MODEL,
    },
  ];
  return {
    providers,
    configuredCount: providers.filter((p) => p.configured).length,
    activePrimary: providers.find((p) => p.configured)?.id || 'deterministic-fallback',
  };
}

async function callGemini({
  systemPrompt,
  messages,
  userPrompt,
  jsonMode,
  temperature = 0.35,
  env,
  fetchImpl,
  timeoutMs,
}) {
  const apiKey = (env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const candidateModels = env.GEMINI_MODEL
    ? [env.GEMINI_MODEL.trim(), ...DEFAULT_GEMINI_MODELS.filter((m) => m !== env.GEMINI_MODEL.trim())]
    : DEFAULT_GEMINI_MODELS;

  const contents =
    Array.isArray(messages) && messages.length > 0
      ? messages.map((m) => ({
          role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(m.content || '') }],
        }))
      : [{ role: 'user', parts: [{ text: String(userPrompt || '') }] }];

  let lastErr = null;
  for (const model of candidateModels) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const payload = {
        ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
        contents,
        generationConfig: {
          temperature,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      };

      const res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        timeoutMs,
        fetchImpl
      );

      if (!res.ok) {
        lastErr = new Error(`Gemini (${model}) HTTP ${res.status}`);
        continue;
      }

      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        ?.trim();
      if (!text) {
        lastErr = new Error(`Gemini (${model}) empty output`);
        continue;
      }
      const parsed = parseMaybeJson(text, jsonMode);
      return { provider: 'gemini', model, ...parsed };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Gemini unavailable');
}

async function callOpenAiCompatible({
  providerId,
  endpoint,
  apiKey,
  model,
  extraHeaders = {},
  systemPrompt,
  messages,
  userPrompt,
  jsonMode,
  temperature = 0.35,
  fetchImpl,
  timeoutMs,
}) {
  if (!apiKey) return null;

  const chatMessages = [];
  if (systemPrompt) chatMessages.push({ role: 'system', content: systemPrompt });
  if (Array.isArray(messages) && messages.length > 0) {
    for (const m of messages) {
      chatMessages.push({
        role: m.role === 'model' ? 'assistant' : m.role || 'user',
        content: String(m.content || ''),
      });
    }
  } else {
    chatMessages.push({ role: 'user', content: String(userPrompt || '') });
  }

  const res = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        ...extraHeaders,
      },
      body: JSON.stringify({
        model,
        messages: chatMessages,
        temperature,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    },
    timeoutMs,
    fetchImpl
  );

  if (!res.ok) throw new Error(`${providerId} HTTP ${res.status}`);
  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`${providerId} empty response`);
  const parsed = parseMaybeJson(text, jsonMode);
  return { provider: providerId, model, ...parsed };
}

export async function generateCloudCompletion({
  systemPrompt = '',
  userPrompt = '',
  messages = null,
  jsonMode = false,
  temperature = 0.35,
  fallbackFn = null,
  env = process.env,
  fetchImpl = fetch,
  timeoutMs = 11000,
} = {}) {
  const startedAt = Date.now();
  const attempts = [];
  const forceOffline = env.LLM_ROUTER_OFFLINE === '1' || env.LLM_ROUTER_OFFLINE === 'true';

  const runners = forceOffline
    ? []
    : [
        {
          id: 'gemini',
          enabled: Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim()),
          run: () =>
            callGemini({
              systemPrompt,
              messages,
              userPrompt,
              jsonMode,
              temperature,
              env,
              fetchImpl,
              timeoutMs,
            }),
        },
        {
          id: 'groq',
          enabled: Boolean(env.GROQ_API_KEY && env.GROQ_API_KEY.trim()),
          run: () =>
            callOpenAiCompatible({
              providerId: 'groq',
              endpoint: 'https://api.groq.com/openai/v1/chat/completions',
              apiKey: env.GROQ_API_KEY.trim(),
              model: env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
              systemPrompt,
              messages,
              userPrompt,
              jsonMode,
              temperature,
              fetchImpl,
              timeoutMs,
            }),
        },
        {
          id: 'openrouter',
          enabled: Boolean(env.OPENROUTER_API_KEY && env.OPENROUTER_API_KEY.trim()),
          run: () =>
            callOpenAiCompatible({
              providerId: 'openrouter',
              endpoint: 'https://openrouter.ai/api/v1/chat/completions',
              apiKey: env.OPENROUTER_API_KEY.trim(),
              model: env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
              extraHeaders: {
                'HTTP-Referer': 'https://aivanguardd.com',
                'X-Title': 'AI Vanguard Autonomous Cloud',
              },
              systemPrompt,
              messages,
              userPrompt,
              jsonMode,
              temperature,
              fetchImpl,
              timeoutMs,
            }),
        },
        {
          id: 'huggingface',
          enabled: Boolean(env.HF_TOKEN && env.HF_TOKEN.trim()),
          run: () =>
            callOpenAiCompatible({
              providerId: 'huggingface',
              endpoint: 'https://router.huggingface.co/v1/chat/completions',
              apiKey: env.HF_TOKEN.trim(),
              model: env.HF_MODEL || DEFAULT_HF_MODEL,
              systemPrompt,
              messages,
              userPrompt,
              jsonMode,
              temperature,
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
        return {
          ...result,
          usedFallback: false,
          attempts,
          latencyMs: Date.now() - startedAt,
        };
      }
    } catch (err) {
      attempts.push({ provider: runner.id, error: err?.message || String(err) });
    }
  }

  let fallbackOutput =
    typeof fallbackFn === 'function'
      ? await fallbackFn({ systemPrompt, userPrompt, messages, jsonMode, attempts })
      : jsonMode
        ? { ok: true, message: String(userPrompt || '').slice(0, 240) }
        : String(userPrompt || '').slice(0, 240);

  let text = '';
  let data = null;
  if (typeof fallbackOutput === 'string') {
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

  return {
    provider: 'deterministic-fallback',
    model: 'uk-trade-rules-v2',
    text,
    data,
    usedFallback: true,
    attempts,
    latencyMs: Date.now() - startedAt,
  };
}
