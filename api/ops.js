/**
 * AI Vanguard — £0/mo Vercel Serverless Operations & Telemetry Monitor API
 * ESM handler for /api/* routed via vercel.json -> /api/ops?route=$1
 *
 * Storage:
 * - Upstash Redis / Vercel KV REST API (if UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 *   or KV_REST_API_URL + KV_REST_API_TOKEN are configured)
 * - Graceful warm in-memory store seeded from server/data/store.json otherwise
 *
 * Security:
 * - Optional OPS_PASSCODE env var: requires X-Ops-Passcode header on operator routes
 *   while keeping GET /api/health, POST /api/submissions, and POST /api/events public.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VERSION = '1.1.0';
const STARTED_AT = new Date().toISOString();
const STARTED_MS = Date.now();
const MAX_EVENTS = 200;
const STORE_KEY = 'aivanguard:ops:store:v1';

const VALID_OUTBOX_STATUSES = new Set([
  'queued',
  'sent',
  'follow_up_1',
  'follow_up_2',
  'replied',
  'booked',
  'opted_out',
]);
const VALID_INVOICE_STATUSES = new Set(['draft', 'sent', 'paid', 'overdue']);
const VALID_SUBMISSION_STATUSES = new Set(['new', 'reviewing', 'building', 'live']);

function defaultStore() {
  return {
    meta: {
      version: VERSION,
      currency: 'GBP',
      lastSyncAt: new Date().toISOString(),
      lastAgentRuns: {},
    },
    leads: [],
    outbox: [],
    suppression: [],
    submissions: [],
    invoices: [],
    events: [],
  };
}

function makeId(prefix) {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function normalizeStr(val) {
  return String(val || '').trim().toLowerCase();
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function normalizeStoreShape(parsed) {
  if (!parsed || typeof parsed !== 'object') return defaultStore();
  return {
    meta: {
      version: VERSION,
      currency: 'GBP',
      lastSyncAt: null,
      lastAgentRuns: {},
      ...(parsed.meta || {}),
    },
    leads: Array.isArray(parsed.leads) ? parsed.leads : [],
    outbox: Array.isArray(parsed.outbox) ? parsed.outbox : [],
    suppression: Array.isArray(parsed.suppression) ? parsed.suppression : [],
    submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
    invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
    events: Array.isArray(parsed.events) ? parsed.events.slice(0, MAX_EVENTS) : [],
  };
}

function loadSeedStore() {
  const candidates = [
    path.resolve(process.cwd(), 'server', 'data', 'store.json'),
    path.resolve(__dirname, '..', 'server', 'data', 'store.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
        return normalizeStoreShape(JSON.parse(raw));
      }
    } catch {
      // try next candidate
    }
  }
  return defaultStore();
}

// --- Storage Abstraction (Upstash Redis / Vercel KV REST or Warm Memory) ---
let memoryStore = null;

function getRedisConfig() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

function getStorageMode() {
  return getRedisConfig() ? 'upstash-redis' : 'vercel-memory';
}

async function redisCommand(commandArgs) {
  const cfg = getRedisConfig();
  if (!cfg) return null;
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commandArgs),
  });
  if (!res.ok) {
    throw new Error(`Upstash Redis HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.result;
}

async function loadStore() {
  const cfg = getRedisConfig();
  if (cfg) {
    try {
      const raw = await redisCommand(['GET', STORE_KEY]);
      if (raw) {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        memoryStore = normalizeStoreShape(parsed);
        return memoryStore;
      }
      // First-time seed into Redis
      const seeded = loadSeedStore();
      memoryStore = seeded;
      await redisCommand(['SET', STORE_KEY, JSON.stringify(seeded)]);
      return memoryStore;
    } catch (err) {
      console.error('[api/ops] Redis read failed, falling back to warm memory:', err.message);
    }
  }
  if (!memoryStore) {
    memoryStore = loadSeedStore();
  }
  return memoryStore;
}

async function saveStore(data) {
  memoryStore = data;
  const cfg = getRedisConfig();
  if (cfg) {
    try {
      await redisCommand(['SET', STORE_KEY, JSON.stringify(data)]);
    } catch (err) {
      console.error('[api/ops] Redis write failed:', err.message);
    }
  }
}

// --- Domain Helpers ---
function pushEvent(store, { type = 'system', source = 'vercel-ops', severity = 'info', message, meta = null }) {
  const entry = {
    id: makeId('evt'),
    type,
    source,
    severity,
    message: String(message || '').slice(0, 500),
    ...(meta ? { meta } : {}),
    timestamp: new Date().toISOString(),
  };
  store.events.unshift(entry);
  if (store.events.length > MAX_EVENTS) {
    store.events = store.events.slice(0, MAX_EVENTS);
  }
  return entry;
}

function isSuppressedRecord(store, record) {
  if (!record || store.suppression.length === 0) return false;
  const rSlug = normalizeStr(record.slug);
  const rEmail = normalizeStr(record.email || record.b2bEmail?.to);
  const rName = normalizeStr(record.businessName);
  const rLeadId = normalizeStr(record.leadId || record.id);

  return store.suppression.some((sup) => {
    const sSlug = normalizeStr(sup.slug);
    const sEmail = normalizeStr(sup.email);
    const sName = normalizeStr(sup.businessName);
    const sLeadId = normalizeStr(sup.leadId);
    return (
      (sSlug && rSlug && sSlug === rSlug) ||
      (sEmail && rEmail && sEmail === rEmail) ||
      (sName && rName && sName === rName) ||
      (sLeadId && rLeadId && sLeadId === rLeadId)
    );
  });
}

function enforceSuppressionAcrossOutbox(store) {
  let suppressedCount = 0;
  for (const item of store.outbox) {
    if (isSuppressedRecord(store, item) && item.status !== 'opted_out') {
      item.status = 'opted_out';
      item.updatedAt = new Date().toISOString();
      suppressedCount += 1;
    }
  }
  return suppressedCount;
}

function deriveGapBadge(lead) {
  if (lead.gapBadge) return lead.gapBadge;
  if (lead.primaryGapBadge) return lead.primaryGapBadge;
  const flags = lead.gapFlags || {};
  const reasons = Array.isArray(lead.gapReasons) ? lead.gapReasons : [];
  if (
    flags.no_website ||
    flags.facebook_only ||
    reasons.includes('no_website') ||
    reasons.includes('facebook_only') ||
    !lead.website
  ) {
    return 'No Website';
  }
  if (flags.broken_or_http_only || reasons.includes('broken_or_http_only')) return 'Broken Site';
  return 'No AI Agent';
}

function normalizeLead(raw) {
  const businessName = raw.businessName || raw.name || 'Unnamed Trade Business';
  const slug = raw.slug || slugify(businessName);
  const estimatedAnnualGbp = Number(raw.estimatedAnnualGbp ?? raw.estimatedGbp ?? 120000);
  const inTargetBand =
    typeof raw.inTargetBand === 'boolean'
      ? raw.inTargetBand
      : estimatedAnnualGbp >= 8000 && estimatedAnnualGbp <= 400000;
  const entityType =
    raw.entityType === 'corporate_ltd' || raw.entityType === 'sole_trader'
      ? raw.entityType
      : /\b(ltd|limited|plc|llp)\b/i.test(businessName)
        ? 'corporate_ltd'
        : 'sole_trader';

  return {
    id: raw.id || `lead-${slug || makeId('l')}`,
    slug,
    businessName,
    trade: raw.trade || raw.category || 'Plumbing & Heating',
    sicCode: raw.sicCode || '43220',
    city: raw.city || 'Manchester',
    country: raw.country || 'UK',
    postcodeArea: raw.postcodeArea || raw.postcode || '',
    entityType,
    companyNumber: raw.companyNumber || null,
    estimatedAnnualGbp,
    revenueBand: inTargetBand ? '£8k–£400k' : estimatedAnnualGbp < 8000 ? '<£8k' : '>£400k',
    inTargetBand,
    gapScore: Number(raw.gapScore ?? 75),
    gapBadge: deriveGapBadge(raw),
    gapReasons: Array.isArray(raw.gapReasons) ? raw.gapReasons : [],
    website: raw.website || null,
    facebookHandle: raw.facebookHandle || raw.facebook || null,
    instagramHandle: raw.instagramHandle || raw.instagram || null,
    phone: raw.phone || null,
    whatsapp: raw.whatsapp || null,
    email: entityType === 'corporate_ltd' ? raw.email || null : null,
    reviewCount: Number(raw.reviewCount ?? 0),
    rating: Number(raw.rating ?? 0),
    templateId: raw.templateId || 'tpl-001',
    previewUrl: raw.previewUrl || `/sites/${slug}`,
    previewLive: Boolean(raw.previewLive),
    stage: raw.stage || 'qualified',
    notes: raw.notes || '',
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function normalizeOutboxItem(store, raw) {
  const businessName = raw.businessName || raw.name || 'Unnamed Trade Business';
  const slug = raw.slug || slugify(businessName);
  const entityType =
    raw.entityType === 'corporate_ltd' || raw.entityType === 'sole_trader'
      ? raw.entityType
      : /\b(ltd|limited|plc|llp)\b/i.test(businessName)
        ? 'corporate_ltd'
        : 'sole_trader';
  const isCorp = entityType === 'corporate_ltd';
  const rawEmail = raw.b2bEmail || raw.emailDraft || null;
  const b2bEmail = isCorp ? rawEmail : null;
  const emailBlockedReason = isCorp ? null : raw.emailBlockedReason || 'PECR_SOLE_TRADER_PROTECTION';

  const status = VALID_OUTBOX_STATUSES.has(raw.status) ? raw.status : 'queued';
  const item = {
    id: raw.id || `out-${slug || makeId('o')}`,
    leadId: raw.leadId || `lead-${slug}`,
    slug,
    businessName,
    city: raw.city || '',
    trade: raw.trade || '',
    entityType,
    status,
    preferredChannel: raw.preferredChannel || (isCorp && b2bEmail ? 'b2bEmail' : 'facebookDm'),
    previewUrl: raw.previewUrl || `https://aivanguardd.com/sites/${slug}`,
    studioUrl: raw.studioUrl || `https://aivanguardd.com/studio?slug=${slug}`,
    facebookDm: raw.facebookDm || raw.channels?.facebookDm || '',
    instagramDm: raw.instagramDm || raw.channels?.instagramDm || '',
    whatsappMsg: raw.whatsappMsg || raw.channels?.whatsappMsg || '',
    b2bEmail,
    emailBlockedReason,
    gdprFooter:
      raw.gdprFooter ||
      b2bEmail?.gdprArt14Notice ||
      (isCorp
        ? 'UK GDPR Art. 14 Notice: Corporate subscriber sourced from public business listings. Reply STOP to opt out permanently.'
        : 'PECR Sole Trader Guardrail: Automated cold email disabled. Human-in-the-loop social DM only.'),
    deepLinks: {
      facebook:
        raw.deepLinks?.facebook ||
        raw.facebookDeepLink ||
        raw.facebookLink ||
        (raw.facebookHandle ? `https://m.me/${raw.facebookHandle}` : null),
      instagram:
        raw.deepLinks?.instagram ||
        raw.instagramDeepLink ||
        raw.instagramLink ||
        (raw.instagramHandle ? `https://ig.me/m/${raw.instagramHandle}` : null),
      whatsapp: raw.deepLinks?.whatsapp || raw.whatsappDeepLink || raw.whatsappLink || null,
      mailto: isCorp
        ? raw.deepLinks?.mailto || b2bEmail?.mailtoLink || (b2bEmail?.to ? `mailto:${b2bEmail.to}` : null)
        : null,
    },
    followUps: Array.isArray(raw.followUps)
      ? raw.followUps
      : [
          { day: 0, label: 'Initial Preview Drop', status: status === 'queued' ? 'queued' : 'sent' },
          { day: 3, label: 'Follow-Up 1', status: 'pending' },
          { day: 7, label: 'Follow-Up 2', status: 'pending' },
        ],
    sentAt: raw.sentAt || null,
    updatedAt: new Date().toISOString(),
  };

  if (isSuppressedRecord(store, item)) {
    item.status = 'opted_out';
  }
  return item;
}

function generateInvoiceNumber(store, service) {
  const prefix = service === 'csv' ? 'AIV-CSV' : 'AIV-TRD';
  const year = new Date().getFullYear();
  const existingCount = store.invoices.filter((i) => i.invoiceNumber?.startsWith(prefix)).length;
  const seq = String(existingCount + 101).padStart(4, '0');
  return `${prefix}-${year}-${seq}`;
}

function computeOverview(store) {
  const { leads, outbox, submissions, invoices } = store;

  const totalLeads = leads.length;
  const qualifiedLeads = leads.filter((l) => l.inTargetBand).length;
  const previewsLive = leads.filter((l) => l.previewLive).length;
  const outreachQueued = outbox.filter((o) => o.status === 'queued').length;
  const outreachSent = outbox.filter((o) =>
    ['sent', 'follow_up_1', 'follow_up_2', 'replied', 'booked'].includes(o.status)
  ).length;
  const outreachReplied = outbox.filter((o) => ['replied', 'booked'].includes(o.status)).length;
  const outreachBooked = outbox.filter((o) => o.status === 'booked').length;
  const studioSubmissions = submissions.length;
  const suppressedCount = store.suppression.length;

  let collectedGbp = 0;
  let pendingGbp = 0;
  let overdueGbp = 0;
  let mrrGbp = 0;
  let activeStandingOrders = 0;

  const serviceBuckets = {
    trades: { service: 'trades', label: 'Trades Website + AI (£149–£249/mo)', collectedGbp: 0, pendingGbp: 0, count: 0 },
    csv: { service: 'csv', label: '48h CSV Sprint (£160 flat)', collectedGbp: 0, pendingGbp: 0, count: 0 },
  };

  for (const inv of invoices) {
    const amount = Number(inv.amountGbp || 0);
    const bucket = inv.service === 'csv' ? serviceBuckets.csv : serviceBuckets.trades;
    bucket.count += 1;

    if (inv.status === 'paid') {
      collectedGbp += amount;
      bucket.collectedGbp += amount;
      if (inv.recurring) {
        mrrGbp += amount;
        if (inv.standingOrderActive) activeStandingOrders += 1;
      }
    } else if (inv.status === 'sent' || inv.status === 'draft') {
      pendingGbp += amount;
      bucket.pendingGbp += amount;
    } else if (inv.status === 'overdue') {
      overdueGbp += amount;
      pendingGbp += amount;
      bucket.pendingGbp += amount;
    }
  }

  const paidClients = new Set(
    invoices.filter((i) => i.status === 'paid').map((i) => normalizeStr(i.clientName))
  ).size;

  const funnelStages = [
    { stage: 'discovered', label: 'Discovered Leads', count: totalLeads },
    { stage: 'qualified', label: 'Qualified (£8k–£400k)', count: qualifiedLeads },
    { stage: 'preview_live', label: 'Previews Live', count: previewsLive },
    { stage: 'outreach_sent', label: 'Outreach Sent', count: outreachSent },
    { stage: 'engaged', label: 'Replied / Studio Brief', count: Math.max(outreachReplied, studioSubmissions) },
    { stage: 'paid', label: 'Paying Clients', count: paidClients },
  ];

  const monthNames = ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'];
  const baseMrr = Math.max(mrrGbp, 249);
  const pipelineBoost = Math.max(studioSubmissions * 149, 149);
  const monthlyForecast = monthNames.map((month, idx) => {
    const projectedTradesMrr = Math.round(baseMrr + idx * Math.round(pipelineBoost * 0.65));
    const projectedCsvGbp = idx === 0 ? serviceBuckets.csv.collectedGbp : 160 * (idx % 2 === 0 ? 2 : 1);
    return {
      month,
      tradesMrrGbp: projectedTradesMrr,
      csvSprintGbp: projectedCsvGbp,
      totalGbp: projectedTradesMrr + projectedCsvGbp,
    };
  });

  return {
    currency: 'GBP',
    symbol: '£',
    storageMode: getStorageMode(),
    totalLeads,
    qualifiedLeads,
    previewsLive,
    outreachQueued,
    outreachSent,
    outreachReplied,
    outreachBooked,
    studioSubmissions,
    suppressedCount,
    collectedGbp,
    pendingGbp,
    overdueGbp,
    mrrGbp,
    projectedAnnualGbp: mrrGbp * 12,
    activeStandingOrders,
    funnelStages,
    revenueByService: [serviceBuckets.trades, serviceBuckets.csv],
    monthlyForecast,
    lastSyncAt: store.meta.lastSyncAt,
  };
}

async function probeEndpoint(url, timeoutMs = 1500) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    const latencyMs = Date.now() - started;
    let body = null;
    try {
      body = await res.json();
    } catch {
      // non-json response
    }
    return { online: res.ok, httpStatus: res.status, latencyMs, body };
  } catch (err) {
    return {
      online: false,
      httpStatus: null,
      latencyMs: Date.now() - started,
      error: err.name === 'AbortError' ? 'timeout (1.5s)' : err.code || err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function getServicesStatus(store) {
  const storageMode = getStorageMode();
  const receptionistUrl = process.env.RECEPTIONIST_HEALTH_URL || null;
  const ollamaUrl = process.env.OLLAMA_TAGS_URL || null;

  const [receptionist, ollama] = await Promise.all([
    receptionistUrl ? probeEndpoint(receptionistUrl, 1500) : Promise.resolve({ online: false, latencyMs: 0 }),
    ollamaUrl ? probeEndpoint(ollamaUrl, 1500) : Promise.resolve({ online: false, latencyMs: 0 }),
  ]);

  const ollamaModels = Array.isArray(ollama.body?.models)
    ? ollama.body.models.map((m) => m.name).slice(0, 6)
    : [];

  const llmKeys = {
    GEMINI_API_KEY: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    GROQ_API_KEY: Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim()),
    OPENROUTER_API_KEY: Boolean(process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim()),
    HF_TOKEN: Boolean(process.env.HF_TOKEN && process.env.HF_TOKEN.trim()),
    COMPANIES_HOUSE_API_KEY: Boolean(
      process.env.COMPANIES_HOUSE_API_KEY && process.env.COMPANIES_HOUSE_API_KEY.trim()
    ),
  };

  return {
    checkedAt: new Date().toISOString(),
    storageMode,
    monitorApi: {
      name: 'Vercel Cloud Ops API',
      online: true,
      runtime: 'vercel-serverless',
      storageMode,
      uptimeSeconds: Math.floor((Date.now() - STARTED_MS) / 1000),
      version: VERSION,
      detail:
        storageMode === 'upstash-redis'
          ? 'Online · Upstash Redis persistence active'
          : 'Online · Warm Vercel memory (add UPSTASH_REDIS_REST_URL for persistence)',
    },
    receptionistBot: {
      name: 'Python AI Receptionist',
      url: receptionistUrl || 'unconfigured',
      online: receptionist.online,
      latencyMs: receptionist.latencyMs,
      detail: receptionist.online
        ? 'FastAPI healthy'
        : receptionistUrl
          ? 'Unreachable'
          : 'Standby (set RECEPTIONIST_HEALTH_URL to probe)',
    },
    ollama: {
      name: 'Local Ollama LLM',
      url: ollamaUrl || 'local-only',
      online: ollama.online,
      latencyMs: ollama.latencyMs,
      modelsCount: ollamaModels.length,
      models: ollamaModels,
      detail: ollama.online ? `${ollamaModels.length} model(s) loaded` : 'Local machine only',
    },
    llmKeys,
    configuredProvidersCount: Object.values(llmKeys).filter(Boolean).length,
    lastAgentRuns: store.meta.lastAgentRuns || {},
  };
}

// --- HTTP / CORS / Passcode Helpers ---
function isAllowedOrigin(origin) {
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return true;
    if (host === 'aivanguardd.com' || host === 'www.aivanguardd.com') return true;
    if (host.endsWith('.vercel.app')) return true;
    return false;
  } catch {
    return false;
  }
}

function applyCors(req, res) {
  const origin = req.headers?.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Ops-Passcode');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(body);
}

async function readJsonBody(req, maxBytes = 1024 * 1024) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
      const trimmed = req.body.trim();
      if (!trimmed) return {};
      try {
        return JSON.parse(trimmed);
      } catch {
        throw new Error('Invalid JSON body');
      }
    }
  }
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function resolveRoutePath(req) {
  const parsedUrl = new URL(req.url || '/', `http://${req.headers?.host || 'localhost'}`);
  const routeParam =
    (req.query && typeof req.query.route === 'string' && req.query.route) ||
    parsedUrl.searchParams.get('route');

  let pathname;
  if (routeParam) {
    const clean = routeParam.replace(/^\/+|\/+$/g, '');
    pathname = `/api/${clean}`;
  } else {
    pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/api';
  }
  return { pathname, searchParams: parsedUrl.searchParams };
}

function requiresPasscode(method, pathname) {
  // Always open endpoints
  if (method === 'GET' && pathname === '/api/health') return false;
  if (method === 'POST' && pathname === '/api/submissions') return false;
  if (method === 'POST' && pathname === '/api/events') return false;

  // Protected operator endpoints
  if (pathname === '/api/overview') return true;
  if (pathname === '/api/leads' || pathname.startsWith('/api/leads/')) return true;
  if (pathname === '/api/outbox' || pathname.startsWith('/api/outbox/')) return true;
  if (pathname === '/api/suppression' || pathname.startsWith('/api/suppression/')) return true;
  if (pathname === '/api/invoices' || pathname.startsWith('/api/invoices/')) return true;
  if (method === 'GET' && pathname === '/api/submissions') return true;
  if (method === 'PATCH' && pathname.startsWith('/api/submissions/')) return true;
  return false;
}

export default async function handler(req, res) {
  applyCors(req, res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const { pathname, searchParams } = resolveRoutePath(req);
  const method = (req.method || 'GET').toUpperCase();

  // Optional OPS_PASSCODE check
  const requiredPasscode = (process.env.OPS_PASSCODE || '').trim();
  if (requiredPasscode && requiresPasscode(method, pathname)) {
    const provided = String(req.headers?.['x-ops-passcode'] || '').trim();
    if (provided !== requiredPasscode) {
      return sendJson(res, 401, { ok: false, error: 'PASSCODE_REQUIRED' });
    }
  }

  try {
    const store = await loadStore();

    // GET /api/health
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        status: 'online',
        runtime: 'vercel-serverless',
        storageMode: getStorageMode(),
        passcodeProtected: Boolean(requiredPasscode),
        version: VERSION,
        startedAt: STARTED_AT,
        uptimeSeconds: Math.floor((Date.now() - STARTED_MS) / 1000),
        counts: {
          leads: store.leads.length,
          outbox: store.outbox.length,
          suppression: store.suppression.length,
          submissions: store.submissions.length,
          invoices: store.invoices.length,
          events: store.events.length,
        },
        timestamp: new Date().toISOString(),
      });
    }

    // GET /api/overview
    if (method === 'GET' && pathname === '/api/overview') {
      return sendJson(res, 200, computeOverview(store));
    }

    // GET /api/services/status
    if (method === 'GET' && pathname === '/api/services/status') {
      const status = await getServicesStatus(store);
      return sendJson(res, 200, status);
    }

    // POST /api/sync-files (cloud-safe no-op refresh)
    if (method === 'POST' && pathname === '/api/sync-files') {
      const now = new Date().toISOString();
      store.meta.lastSyncAt = now;
      await saveStore(store);
      return sendJson(res, 200, {
        ok: true,
        storageMode: getStorageMode(),
        totalLeads: store.leads.length,
        totalOutbox: store.outbox.length,
        syncedAt: now,
      });
    }

    // POST /api/agents/run (CLI agents only run locally)
    if (method === 'POST' && pathname === '/api/agents/run') {
      return sendJson(res, 501, {
        ok: false,
        cloudMode: true,
        error: 'CLI agent scripts run on your local machine (`npm run ops:server`). Cloud API handles live CRM, outbox, invoices, and Vision Studio briefs.',
      });
    }

    // --- LEADS ---
    if (pathname === '/api/leads' && method === 'GET') {
      return sendJson(res, 200, { items: store.leads, count: store.leads.length });
    }

    if (pathname === '/api/leads' && method === 'POST') {
      const body = await readJsonBody(req);
      const incoming = Array.isArray(body) ? body : Array.isArray(body.leads) ? body.leads : [body];
      const upserted = [];
      for (const raw of incoming) {
        if (!raw || typeof raw !== 'object') continue;
        const lead = normalizeLead(raw);
        const idx = store.leads.findIndex((l) => l.id === lead.id || l.slug === lead.slug);
        if (idx === -1) {
          store.leads.unshift(lead);
        } else {
          store.leads[idx] = {
            ...store.leads[idx],
            ...lead,
            id: store.leads[idx].id,
            updatedAt: new Date().toISOString(),
          };
        }
        upserted.push(lead);
      }
      pushEvent(store, {
        type: 'lead',
        source: 'api',
        severity: 'info',
        message: `Upserted ${upserted.length} trade lead(s) (${upserted[0]?.businessName || 'batch'}).`,
      });
      await saveStore(store);
      return sendJson(res, 201, { ok: true, count: upserted.length, items: upserted, item: upserted[0] || null });
    }

    if (pathname.startsWith('/api/leads/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/leads/'.length));
      const idx = store.leads.findIndex((l) => l.id === id || l.slug === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Lead not found' });
      const patch = await readJsonBody(req);
      const updated = {
        ...store.leads[idx],
        ...patch,
        id: store.leads[idx].id,
        updatedAt: new Date().toISOString(),
      };
      if (updated.entityType !== 'corporate_ltd') {
        updated.email = null;
      }
      store.leads[idx] = updated;
      pushEvent(store, {
        type: 'lead',
        source: 'operator',
        severity: 'info',
        message: `Updated lead ${updated.businessName} → stage: ${updated.stage}.`,
      });
      await saveStore(store);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- OUTBOX ---
    if (pathname === '/api/outbox' && method === 'GET') {
      return sendJson(res, 200, { items: store.outbox, count: store.outbox.length });
    }

    if (pathname === '/api/outbox' && method === 'POST') {
      const body = await readJsonBody(req);
      const incoming = Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : [body];
      const created = [];
      for (const raw of incoming) {
        if (!raw || typeof raw !== 'object') continue;
        const item = normalizeOutboxItem(store, raw);
        const idx = store.outbox.findIndex((o) => o.id === item.id || o.slug === item.slug);
        if (idx === -1) {
          store.outbox.unshift(item);
        } else {
          store.outbox[idx] = { ...store.outbox[idx], ...item, id: store.outbox[idx].id };
        }
        created.push(item);
      }
      await saveStore(store);
      return sendJson(res, 201, { ok: true, count: created.length, items: created, item: created[0] || null });
    }

    if (pathname.startsWith('/api/outbox/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/outbox/'.length));
      const idx = store.outbox.findIndex((o) => o.id === id || o.slug === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Outbox item not found' });
      const patch = await readJsonBody(req);
      if (patch.status && !VALID_OUTBOX_STATUSES.has(patch.status)) {
        return sendJson(res, 400, {
          ok: false,
          error: `Invalid status '${patch.status}'. Allowed: ${[...VALID_OUTBOX_STATUSES].join(', ')}`,
        });
      }
      const existing = store.outbox[idx];
      const updated = {
        ...existing,
        ...patch,
        id: existing.id,
        updatedAt: new Date().toISOString(),
      };
      if (patch.status === 'sent' && !updated.sentAt) {
        updated.sentAt = new Date().toISOString();
      }
      store.outbox[idx] = updated;

      const lead = store.leads.find((l) => l.id === updated.leadId || l.slug === updated.slug);
      if (lead && patch.status) {
        if (patch.status === 'sent' && lead.stage === 'qualified') lead.stage = 'outreach_sent';
        if (patch.status === 'replied') lead.stage = 'replied';
        if (patch.status === 'booked') lead.stage = 'booked';
        lead.updatedAt = new Date().toISOString();
      }

      if (patch.status === 'opted_out' && !isSuppressedRecord(store, updated)) {
        store.suppression.unshift({
          id: makeId('sup'),
          leadId: updated.leadId,
          slug: updated.slug,
          businessName: updated.businessName,
          email: updated.b2bEmail?.to || null,
          reason: patch.optOutReason || 'Marked opted-out from HITL Outbox',
          source: 'outbox_action',
          createdAt: new Date().toISOString(),
        });
        enforceSuppressionAcrossOutbox(store);
      }

      pushEvent(store, {
        type: 'outreach',
        source: 'operator',
        severity: patch.status === 'opted_out' ? 'warning' : patch.status === 'booked' ? 'success' : 'info',
        message: `Outbox [${updated.businessName}] → status: ${updated.status}.`,
      });
      await saveStore(store);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- SUPPRESSION ---
    if (pathname === '/api/suppression' && method === 'GET') {
      return sendJson(res, 200, { items: store.suppression, count: store.suppression.length });
    }

    if (pathname === '/api/suppression' && method === 'POST') {
      const body = await readJsonBody(req);
      if (!body.email && !body.slug && !body.businessName && !body.leadId) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Provide at least one of: businessName, email, slug, or leadId.',
        });
      }
      const entry = {
        id: makeId('sup'),
        leadId: body.leadId || null,
        slug: body.slug || (body.businessName ? slugify(body.businessName) : null),
        businessName: body.businessName || body.email || body.slug,
        email: body.email || null,
        reason: body.reason || 'GDPR/PECR Global Do-Not-Contact',
        source: body.source || 'operator',
        createdAt: new Date().toISOString(),
      };
      store.suppression.unshift(entry);
      const suppressedOutboxCount = enforceSuppressionAcrossOutbox(store);

      pushEvent(store, {
        type: 'compliance',
        source: 'gdpr-dnc',
        severity: 'warning',
        message: `Added "${entry.businessName}" to GDPR/PECR Suppression List (auto-suppressed ${suppressedOutboxCount} outbox item(s)).`,
      });
      await saveStore(store);
      return sendJson(res, 201, { ok: true, item: entry, suppressedOutboxCount });
    }

    if (pathname.startsWith('/api/suppression/') && method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/suppression/'.length));
      const idx = store.suppression.findIndex((s) => s.id === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Suppression entry not found' });
      const [removed] = store.suppression.splice(idx, 1);
      pushEvent(store, {
        type: 'compliance',
        source: 'gdpr-dnc',
        severity: 'info',
        message: `Removed "${removed.businessName}" from suppression list.`,
      });
      await saveStore(store);
      return sendJson(res, 200, { ok: true, removed });
    }

    // --- STUDIO BUILD SUBMISSIONS ---
    if (pathname === '/api/submissions' && method === 'GET') {
      return sendJson(res, 200, { items: store.submissions, count: store.submissions.length });
    }

    if (pathname === '/api/submissions' && method === 'POST') {
      const body = await readJsonBody(req);
      const plan = body.plan === 'growth' ? 'growth' : 'starter';
      const businessName = body.businessName || body.business?.name || 'New Trade Client';
      const now = new Date().toISOString();
      const seq = String(store.submissions.length + 104).padStart(4, '0');
      const submission = {
        id: body.id || `SUB-${new Date().getFullYear()}-${seq}`,
        templateId: body.templateId || 'tpl-001',
        templateName: body.templateName || body.templateId || 'Custom Vision Studio Template',
        businessName,
        slug: body.slug || slugify(businessName),
        trade: body.trade || body.category || 'Trades & Local Services',
        city: body.city || 'UK',
        postcodeArea: body.postcodeArea || body.postcodes || '',
        ownerName: body.ownerName || body.contactName || '',
        contactEmail: body.contactEmail || body.email || '',
        whatsapp: body.whatsapp || body.phone || '',
        plan,
        monthlyGbp: Number(body.monthlyGbp || (plan === 'growth' ? 249 : 149)),
        status: VALID_SUBMISSION_STATUSES.has(body.status) ? body.status : 'new',
        customNote: body.customNote || body.notes || body.prompt || '',
        customizations: body.customizations || {},
        aiConfig: body.aiConfig || {},
        createdAt: now,
        updatedAt: now,
      };
      store.submissions.unshift(submission);
      pushEvent(store, {
        type: 'studio_submission',
        source: 'vision-studio',
        severity: 'success',
        message: `New Vision Studio brief ${submission.id} from ${submission.businessName} (${submission.templateId} · £${submission.monthlyGbp}/mo).`,
      });
      await saveStore(store);
      return sendJson(res, 201, { ok: true, item: submission, receiptId: submission.id });
    }

    if (pathname.startsWith('/api/submissions/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/submissions/'.length));
      const idx = store.submissions.findIndex((s) => s.id === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Submission not found' });
      const patch = await readJsonBody(req);
      if (patch.status && !VALID_SUBMISSION_STATUSES.has(patch.status)) {
        return sendJson(res, 400, {
          ok: false,
          error: `Invalid status '${patch.status}'. Allowed: ${[...VALID_SUBMISSION_STATUSES].join(', ')}`,
        });
      }
      const updated = {
        ...store.submissions[idx],
        ...patch,
        id: store.submissions[idx].id,
        updatedAt: new Date().toISOString(),
      };
      store.submissions[idx] = updated;
      pushEvent(store, {
        type: 'studio_submission',
        source: 'operator',
        severity: updated.status === 'live' ? 'success' : 'info',
        message: `Studio Brief ${updated.id} (${updated.businessName}) → status: ${updated.status}.`,
      });
      await saveStore(store);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- GBP INVOICES ---
    if (pathname === '/api/invoices' && method === 'GET') {
      return sendJson(res, 200, { items: store.invoices, count: store.invoices.length });
    }

    if (pathname === '/api/invoices' && method === 'POST') {
      const body = await readJsonBody(req);
      const service = body.service === 'csv' ? 'csv' : 'trades';
      const plan =
        service === 'csv'
          ? 'sprint'
          : body.plan === 'growth'
            ? 'growth'
            : 'starter';
      const defaultAmount = service === 'csv' ? 160 : plan === 'growth' ? 249 : 149;
      const amountGbp = Number(body.amountGbp || defaultAmount);
      const invoiceNumber = body.invoiceNumber || generateInvoiceNumber(store, service);
      const recurring = service === 'trades';
      const now = new Date();
      const dueDate = new Date(now.getTime() + 7 * 86400 * 1000);
      const nextRenewal = new Date(now.getTime() + 30 * 86400 * 1000);
      const status = VALID_INVOICE_STATUSES.has(body.status) ? body.status : 'draft';

      const invoice = {
        id: makeId('inv'),
        invoiceNumber,
        service,
        plan,
        description:
          body.description ||
          (service === 'csv'
            ? '48-Hour CSV-to-Dashboard Sprint — Executive ECharts Analytics Deployment (£0/mo Hosting)'
            : plan === 'growth'
              ? 'AI Vanguard Trades — Growth Plan (Live Website + 24/7 AI Receptionist + Calendar Booking + Voice Notes)'
              : 'AI Vanguard Trades — Starter Plan (Live Trade Website + 24/7 Web & WhatsApp AI Receptionist, £0 Setup Promo)'),
        clientName: body.clientName || 'Trade Client Ltd',
        clientEmail: body.clientEmail || '',
        amountGbp,
        currency: 'GBP',
        recurring,
        billingCycle: recurring ? 'monthly' : 'one-off',
        paymentMethod: body.paymentMethod === 'skrill' ? 'skrill' : 'bank_transfer',
        bankDetails: {
          accountName: 'AI Vanguard',
          reference: invoiceNumber,
          rail: recurring ? 'UK Faster Payments / Standing Order' : 'UK Faster Payments / BACS',
        },
        skrillEmail: 'samukeliso.mayabane@gmail.com',
        skrillRef: service === 'csv' ? 'AIV-SPRINT-160' : plan === 'growth' ? 'AIV-TRD-249' : 'AIV-TRD-149',
        status,
        standingOrderActive: Boolean(body.standingOrderActive),
        issuedAt: now.toISOString(),
        dueAt: dueDate.toISOString(),
        paidAt: status === 'paid' ? now.toISOString() : null,
        nextRenewalDate: recurring ? body.nextRenewalDate || nextRenewal.toISOString().slice(0, 10) : null,
        notes: body.notes || '',
      };

      store.invoices.unshift(invoice);
      pushEvent(store, {
        type: 'invoice',
        source: 'billing',
        severity: 'info',
        message: `Created GBP invoice ${invoice.invoiceNumber} (£${invoice.amountGbp} ${invoice.billingCycle}) for ${invoice.clientName}.`,
      });
      await saveStore(store);
      return sendJson(res, 201, { ok: true, item: invoice });
    }

    if (pathname.startsWith('/api/invoices/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/invoices/'.length));
      const idx = store.invoices.findIndex((i) => i.id === id || i.invoiceNumber === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Invoice not found' });
      const patch = await readJsonBody(req);
      if (patch.status && !VALID_INVOICE_STATUSES.has(patch.status)) {
        return sendJson(res, 400, {
          ok: false,
          error: `Invalid invoice status '${patch.status}'. Allowed: ${[...VALID_INVOICE_STATUSES].join(', ')}`,
        });
      }
      const existing = store.invoices[idx];
      const updated = {
        ...existing,
        ...patch,
        id: existing.id,
      };
      if (patch.status === 'paid' && !updated.paidAt) {
        updated.paidAt = new Date().toISOString();
      }
      store.invoices[idx] = updated;
      pushEvent(store, {
        type: patch.status === 'paid' ? 'payment' : 'invoice',
        source: 'billing',
        severity: patch.status === 'paid' ? 'success' : patch.status === 'overdue' ? 'warning' : 'info',
        message: `Invoice ${updated.invoiceNumber} (£${updated.amountGbp} · ${updated.clientName}) → ${updated.status.toUpperCase()}.`,
      });
      await saveStore(store);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- TELEMETRY EVENTS ---
    if (pathname === '/api/events' && method === 'GET') {
      const limit = Math.min(MAX_EVENTS, Math.max(1, Number(searchParams.get('limit') || 100)));
      return sendJson(res, 200, { items: store.events.slice(0, limit), count: store.events.length });
    }

    if (pathname === '/api/events' && method === 'POST') {
      const body = await readJsonBody(req);
      const entry = pushEvent(store, {
        type: body.type || 'telemetry',
        source: body.source || 'client',
        severity: body.severity || 'info',
        message: body.message || body.event || 'Telemetry event recorded',
        meta: body.meta || null,
      });
      await saveStore(store);
      return sendJson(res, 201, { ok: true, item: entry });
    }

    return sendJson(res, 404, { ok: false, error: `Not found: ${method} ${pathname}` });
  } catch (err) {
    const status = err.message === 'Invalid JSON body' || err.message === 'Payload too large' ? 400 : 500;
    return sendJson(res, status, { ok: false, error: err.message || 'Internal Server Error' });
  }
}
