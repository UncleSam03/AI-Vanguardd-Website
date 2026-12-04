#!/usr/bin/env node
/**
 * AI Vanguard — $0-Cost Operations & Telemetry Monitor API
 * Zero external npm dependencies (Node.js built-ins only).
 * Default port: process.env.MONITOR_PORT || 4310
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const CLI_LEADS_PATH = path.join(ROOT_DIR, 'data', 'trade-leads.json');
const CLI_OUTBOX_PATH = path.join(ROOT_DIR, 'data', 'outreach-outbox.json');
const CLI_SUPPRESSION_PATH = path.join(ROOT_DIR, 'data', 'suppression.json');
const PREVIEWS_INDEX_PATH = path.join(ROOT_DIR, 'public', 'previews', 'index.json');

const PORT = Number(process.env.MONITOR_PORT || 4310);
const HOST = process.env.MONITOR_HOST || '0.0.0.0';
const VERSION = '1.0.0';
const STARTED_AT = new Date().toISOString();
const STARTED_MS = Date.now();
const MAX_EVENTS = 200;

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

const WHITELISTED_AGENT_TASKS = {
  'leads-fixture': {
    label: 'Trade Lead Agent (Fixture)',
    script: path.join(ROOT_DIR, 'scripts', 'trade-lead-agent.mjs'),
    args: ['--mode=fixture'],
  },
  previews: {
    label: 'Preview Generator',
    script: path.join(ROOT_DIR, 'scripts', 'preview-generator.mjs'),
    args: [],
  },
  outreach: {
    label: 'Outreach Drafter (PECR/GDPR)',
    script: path.join(ROOT_DIR, 'scripts', 'outreach-drafter.mjs'),
    args: [],
  },
  'sync-files': {
    label: 'Sync CLI Files',
    script: null,
    args: [],
  },
};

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

function loadStoreFromDisk() {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const fresh = defaultStore();
      saveStoreToDisk(fresh);
      return fresh;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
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
  } catch (err) {
    console.error('[monitor-api] Failed to load store.json, starting fresh:', err.message);
    return defaultStore();
  }
}

function saveStoreToDisk(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const serialized = JSON.stringify(data, null, 2);
  const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, serialized, 'utf8');
  try {
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Windows fallback if file lock briefly holds destination
    fs.writeFileSync(STORE_PATH, serialized, 'utf8');
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
  }
}

let store = loadStoreFromDisk();

function pushEvent({ type = 'system', source = 'monitor-api', severity = 'info', message, meta = null }) {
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

function isSuppressedRecord(record) {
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

function enforceSuppressionAcrossOutbox() {
  let suppressedCount = 0;
  for (const item of store.outbox) {
    if (isSuppressedRecord(item) && item.status !== 'opted_out') {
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
  if (flags.no_website || flags.facebook_only || reasons.includes('no_website') || reasons.includes('facebook_only') || !lead.website) {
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

function normalizeOutboxItem(raw) {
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

  let status = VALID_OUTBOX_STATUSES.has(raw.status) ? raw.status : 'queued';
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
      : Array.isArray(raw.followUpSequence)
        ? raw.followUpSequence.map((step) => ({
            day: step.day,
            label: step.label,
            status: step.day === 0 && status !== 'queued' ? 'sent' : 'pending',
          }))
        : [
            { day: 0, label: 'Initial Preview Drop', status: status === 'queued' ? 'queued' : 'sent' },
            { day: 3, label: 'Follow-Up 1', status: 'pending' },
            { day: 7, label: 'Follow-Up 2', status: 'pending' },
          ],
    sentAt: raw.sentAt || null,
    updatedAt: new Date().toISOString(),
  };

  if (isSuppressedRecord(item)) {
    item.status = 'opted_out';
  }
  return item;
}

function readJsonIfExists(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const content = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function syncFilesFromDisk({ silent = false } = {}) {
  let leadsImported = 0;
  let outboxImported = 0;
  let previewsMatched = 0;

  // 1. Optional disk suppression list
  const diskSup = readJsonIfExists(CLI_SUPPRESSION_PATH);
  const supArray = Array.isArray(diskSup) ? diskSup : Array.isArray(diskSup?.items) ? diskSup.items : [];
  for (const s of supArray) {
    const email = normalizeStr(s.email);
    const slug = normalizeStr(s.slug);
    const exists = store.suppression.some(
      (ex) => (email && normalizeStr(ex.email) === email) || (slug && normalizeStr(ex.slug) === slug)
    );
    if (!exists && (s.email || s.slug || s.businessName)) {
      store.suppression.unshift({
        id: s.id || makeId('sup'),
        businessName: s.businessName || s.slug || s.email,
        slug: s.slug || null,
        email: s.email || null,
        leadId: s.leadId || null,
        reason: s.reason || 'Imported from data/suppression.json',
        source: 'cli_sync',
        createdAt: s.createdAt || new Date().toISOString(),
      });
    }
  }

  // 2. Preview index (public/previews/index.json)
  const previewIndex = readJsonIfExists(PREVIEWS_INDEX_PATH);
  const liveSlugs = new Set();
  if (Array.isArray(previewIndex)) {
    for (const entry of previewIndex) {
      if (typeof entry === 'string') liveSlugs.add(entry);
      else if (entry?.slug) liveSlugs.add(entry.slug);
    }
  } else if (previewIndex && Array.isArray(previewIndex.previews)) {
    for (const entry of previewIndex.previews) {
      if (typeof entry === 'string') liveSlugs.add(entry);
      else if (entry?.slug) liveSlugs.add(entry.slug);
    }
  }

  // 3. CLI Leads (data/trade-leads.json)
  const diskLeads = readJsonIfExists(CLI_LEADS_PATH);
  const leadRows = Array.isArray(diskLeads)
    ? diskLeads
    : Array.isArray(diskLeads?.leads)
      ? diskLeads.leads
      : [];

  for (const row of leadRows) {
    const normalized = normalizeLead(row);
    if (liveSlugs.has(normalized.slug)) {
      normalized.previewLive = true;
    }
    const idx = store.leads.findIndex(
      (l) => l.slug === normalized.slug || l.id === normalized.id
    );
    if (idx === -1) {
      store.leads.push(normalized);
      leadsImported += 1;
    } else {
      // Preserve operator-managed stage & notes if already advanced
      const existing = store.leads[idx];
      store.leads[idx] = {
        ...normalized,
        id: existing.id,
        stage: existing.stage || normalized.stage,
        notes: existing.notes || normalized.notes,
        previewLive: existing.previewLive || normalized.previewLive || liveSlugs.has(existing.slug),
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      };
    }
  }

  // Update previewLive for any existing leads present in public/previews/index.json
  for (const lead of store.leads) {
    if (liveSlugs.has(lead.slug) && !lead.previewLive) {
      lead.previewLive = true;
      previewsMatched += 1;
    }
  }

  // 4. CLI Outbox (data/outreach-outbox.json)
  const diskOutbox = readJsonIfExists(CLI_OUTBOX_PATH);
  const outboxRows = Array.isArray(diskOutbox)
    ? diskOutbox
    : Array.isArray(diskOutbox?.items)
      ? diskOutbox.items
      : Array.isArray(diskOutbox?.outbox)
        ? diskOutbox.outbox
        : [];

  for (const row of outboxRows) {
    const normalized = normalizeOutboxItem(row);
    const idx = store.outbox.findIndex(
      (o) => o.slug === normalized.slug || o.id === normalized.id
    );
    if (idx === -1) {
      store.outbox.push(normalized);
      outboxImported += 1;
    } else {
      const existing = store.outbox[idx];
      store.outbox[idx] = {
        ...normalized,
        id: existing.id,
        status: existing.status === 'opted_out' ? 'opted_out' : existing.status || normalized.status,
        sentAt: existing.sentAt || normalized.sentAt,
        updatedAt: new Date().toISOString(),
      };
    }
  }

  const autoSuppressed = enforceSuppressionAcrossOutbox();
  const now = new Date().toISOString();
  store.meta.lastSyncAt = now;
  store.meta.lastAgentRuns['sync-files'] = now;

  if (!silent && (leadsImported > 0 || outboxImported > 0 || previewsMatched > 0 || autoSuppressed > 0)) {
    pushEvent({
      type: 'sync',
      source: 'monitor-api',
      severity: 'info',
      message: `Synced CLI files: +${leadsImported} leads, +${outboxImported} outbox drafts, ${previewsMatched} live previews matched, ${autoSuppressed} suppressed.`,
    });
  }

  saveStoreToDisk(store);
  return {
    leadsImported,
    outboxImported,
    previewsMatched,
    autoSuppressed,
    totalLeads: store.leads.length,
    totalOutbox: store.outbox.length,
    syncedAt: now,
  };
}

// Production-clean startup: CLI fixture/data files are imported ONLY when the operator clicks "Sync CLI Data".

function computeOverview() {
  const leads = store.leads;
  const outbox = store.outbox;
  const submissions = store.submissions;
  const invoices = store.invoices;

  const totalLeads = leads.length;
  const qualifiedLeads = leads.filter((l) => l.inTargetBand).length;
  const previewsLive = leads.filter((l) => l.previewLive).length;
  const outreachQueued = outbox.filter((o) => o.status === 'queued').length;
  const outreachSent = outbox.filter((o) =>
    ['sent', 'follow_up_1', 'follow_up_2', 'replied', 'booked'].includes(o.status)
  ).length;
  const outreachReplied = outbox.filter((o) => ['replied', 'booked'].includes(o.status)).length;
  const outreachBooked = outbox.filter((o) => o.status === 'booked').length;
  const emailsSent = outbox.filter((o) => o.status !== 'queued' && o.status !== 'opted_out').length;
  const replyRatePct = emailsSent > 0 ? Math.round((outreachReplied / emailsSent) * 1000) / 10 : 0;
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

  // Build 6-month GBP MRR + CSV Sprint forecast grounded in current pipeline
  const monthNames = ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'];
  const baseMrr = mrrGbp;
  const pipelineBoost = studioSubmissions * 149;
  const monthlyForecast = monthNames.map((month, idx) => {
    const projectedTradesMrr = Math.round(baseMrr + idx * Math.round(pipelineBoost * 0.65));
    const projectedCsvGbp = idx === 0 ? serviceBuckets.csv.collectedGbp : 0;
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
    totalLeads,
    qualifiedLeads,
    previewsLive,
    outreachQueued,
    outreachSent,
    outreachReplied,
    emailsSent,
    responsesReceived: outreachReplied,
    replyRatePct,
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
      // non-json response is still informative
    }
    return {
      online: res.ok,
      httpStatus: res.status,
      latencyMs,
      body,
    };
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

async function getServicesStatus() {
  const [receptionist, ollama] = await Promise.all([
    probeEndpoint(process.env.RECEPTIONIST_HEALTH_URL || 'http://localhost:8000/health', 1500),
    probeEndpoint(process.env.OLLAMA_TAGS_URL || 'http://localhost:11434/api/tags', 1500),
  ]);

  const ollamaModels = Array.isArray(ollama.body?.models)
    ? ollama.body.models.map((m) => m.name).slice(0, 6)
    : [];

  // STRICTLY booleans — never expose raw secret values!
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
    monitorApi: {
      name: 'Monitor API Server',
      online: true,
      port: PORT,
      uptimeSeconds: Math.floor((Date.now() - STARTED_MS) / 1000),
      version: VERSION,
    },
    receptionistBot: {
      name: 'Python AI Receptionist',
      url: 'http://localhost:8000/health',
      online: receptionist.online,
      latencyMs: receptionist.latencyMs,
      detail: receptionist.online ? 'FastAPI healthy' : 'Standby (offline locally)',
    },
    ollama: {
      name: 'Local Ollama LLM',
      url: 'http://localhost:11434/api/tags',
      online: ollama.online,
      latencyMs: ollama.latencyMs,
      modelsCount: ollamaModels.length,
      models: ollamaModels,
      detail: ollama.online ? `${ollamaModels.length} local model(s) loaded` : 'Not running locally',
    },
    llmKeys,
    configuredProvidersCount: Object.values(llmKeys).filter(Boolean).length,
    lastAgentRuns: store.meta.lastAgentRuns || {},
  };
}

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
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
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

function generateInvoiceNumber(service) {
  const prefix = service === 'csv' ? 'AIV-CSV' : 'AIV-TRD';
  const year = new Date().getFullYear();
  const existingCount = store.invoices.filter((i) => i.invoiceNumber?.startsWith(prefix)).length;
  const seq = String(existingCount + 101).padStart(4, '0');
  return `${prefix}-${year}-${seq}`;
}

function runWhitelistedAgent(taskKey) {
  return new Promise((resolve) => {
    const spec = WHITELISTED_AGENT_TASKS[taskKey];
    if (!spec) {
      return resolve({ ok: false, error: `Unknown or disallowed task: ${taskKey}` });
    }
    if (taskKey === 'sync-files') {
      const syncResult = syncFilesFromDisk();
      return resolve({
        ok: true,
        task: taskKey,
        label: spec.label,
        durationMs: 0,
        stdoutSummary: `Synced ${syncResult.totalLeads} leads & ${syncResult.totalOutbox} outbox drafts from disk.`,
        syncResult,
      });
    }

    if (!fs.existsSync(spec.script)) {
      const msg = `Script not found yet: ${path.relative(ROOT_DIR, spec.script)}`;
      pushEvent({ type: 'agent_run', source: taskKey, severity: 'warning', message: msg });
      saveStoreToDisk(store);
      return resolve({ ok: false, task: taskKey, label: spec.label, error: msg });
    }

    const started = Date.now();
    execFile(
      process.execPath,
      [spec.script, ...spec.args],
      { cwd: ROOT_DIR, timeout: 25000, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        const durationMs = Date.now() - started;
        const cleanOut = String(stdout || '').trim();
        const cleanErr = String(stderr || '').trim();
        const summaryLines = cleanOut
          .split(/\r?\n/)
          .filter(Boolean)
          .slice(-4)
          .join(' | ');

        const now = new Date().toISOString();
        store.meta.lastAgentRuns[taskKey] = now;

        if (err) {
          const errSummary = cleanErr.split(/\r?\n/).slice(-3).join(' | ') || err.message;
          pushEvent({
            type: 'agent_run',
            source: taskKey,
            severity: 'error',
            message: `${spec.label} failed (${durationMs}ms): ${errSummary.slice(0, 220)}`,
          });
          saveStoreToDisk(store);
          return resolve({
            ok: false,
            task: taskKey,
            label: spec.label,
            durationMs,
            error: errSummary,
            stdoutSummary: summaryLines,
          });
        }

        const syncResult = syncFilesFromDisk({ silent: true });
        pushEvent({
          type: 'agent_run',
          source: taskKey,
          severity: 'success',
          message: `${spec.label} completed in ${durationMs}ms — ${summaryLines.slice(0, 220) || 'OK'}`,
        });
        saveStoreToDisk(store);

        return resolve({
          ok: true,
          task: taskKey,
          label: spec.label,
          durationMs,
          stdoutSummary: summaryLines || 'Completed with exit code 0',
          syncResult,
        });
      }
    );
  });
}

async function handleRequest(req, res) {
  applyCors(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

  try {
    // GET /api/health
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        status: 'online',
        version: VERSION,
        port: PORT,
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
    if (req.method === 'GET' && pathname === '/api/overview') {
      return sendJson(res, 200, computeOverview());
    }

    // GET /api/services/status
    if (req.method === 'GET' && pathname === '/api/services/status') {
      const status = await getServicesStatus();
      return sendJson(res, 200, status);
    }

    // POST /api/sync-files
    if (req.method === 'POST' && pathname === '/api/sync-files') {
      const result = syncFilesFromDisk();
      return sendJson(res, 200, { ok: true, ...result });
    }

    // POST /api/agents/run
    if (req.method === 'POST' && pathname === '/api/agents/run') {
      const body = await readJsonBody(req);
      const task = String(body.task || '').trim();
      if (!Object.prototype.hasOwnProperty.call(WHITELISTED_AGENT_TASKS, task)) {
        return sendJson(res, 400, {
          ok: false,
          error: `Disallowed task '${task}'. Allowed: ${Object.keys(WHITELISTED_AGENT_TASKS).join(', ')}`,
        });
      }
      const result = await runWhitelistedAgent(task);
      return sendJson(res, result.ok ? 200 : 500, result);
    }

    // --- LEADS ---
    if (pathname === '/api/leads' && req.method === 'GET') {
      return sendJson(res, 200, { items: store.leads, count: store.leads.length });
    }

    if (pathname === '/api/leads' && req.method === 'POST') {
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
          store.leads[idx] = { ...store.leads[idx], ...lead, id: store.leads[idx].id, updatedAt: new Date().toISOString() };
        }
        upserted.push(lead);
      }
      pushEvent({
        type: 'lead',
        source: 'api',
        severity: 'info',
        message: `Upserted ${upserted.length} trade lead(s) (${upserted[0]?.businessName || 'batch'}).`,
      });
      saveStoreToDisk(store);
      return sendJson(res, 201, { ok: true, count: upserted.length, items: upserted, item: upserted[0] || null });
    }

    if (pathname.startsWith('/api/leads/') && req.method === 'PATCH') {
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
      pushEvent({
        type: 'lead',
        source: 'operator',
        severity: 'info',
        message: `Updated lead ${updated.businessName} → stage: ${updated.stage}.`,
      });
      saveStoreToDisk(store);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- OUTBOX ---
    if (pathname === '/api/outbox' && req.method === 'GET') {
      return sendJson(res, 200, { items: store.outbox, count: store.outbox.length });
    }

    if (pathname === '/api/outbox' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const incoming = Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : [body];
      const created = [];
      for (const raw of incoming) {
        if (!raw || typeof raw !== 'object') continue;
        const item = normalizeOutboxItem(raw);
        const idx = store.outbox.findIndex((o) => o.id === item.id || o.slug === item.slug);
        if (idx === -1) {
          store.outbox.unshift(item);
        } else {
          store.outbox[idx] = { ...store.outbox[idx], ...item, id: store.outbox[idx].id };
        }
        created.push(item);
      }
      saveStoreToDisk(store);
      return sendJson(res, 201, { ok: true, count: created.length, items: created, item: created[0] || null });
    }

    if (pathname.startsWith('/api/outbox/') && req.method === 'PATCH') {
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

      // Keep lead stage aligned when status progresses
      const lead = store.leads.find((l) => l.id === updated.leadId || l.slug === updated.slug);
      if (lead && patch.status) {
        if (patch.status === 'sent' && lead.stage === 'qualified') lead.stage = 'outreach_sent';
        if (patch.status === 'replied') lead.stage = 'replied';
        if (patch.status === 'booked') lead.stage = 'booked';
        lead.updatedAt = new Date().toISOString();
      }

      // If marked opted_out, automatically add to global GDPR/PECR suppression list!
      if (patch.status === 'opted_out' && !isSuppressedRecord(updated)) {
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
        enforceSuppressionAcrossOutbox();
      }

      pushEvent({
        type: 'outreach',
        source: 'operator',
        severity: patch.status === 'opted_out' ? 'warning' : patch.status === 'booked' ? 'success' : 'info',
        message: `Outbox [${updated.businessName}] → status: ${updated.status}.`,
      });
      saveStoreToDisk(store);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- SUPPRESSION (GDPR / PECR DNC) ---
    if (pathname === '/api/suppression' && req.method === 'GET') {
      return sendJson(res, 200, { items: store.suppression, count: store.suppression.length });
    }

    if (pathname === '/api/suppression' && req.method === 'POST') {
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
      const suppressedOutboxCount = enforceSuppressionAcrossOutbox();

      pushEvent({
        type: 'compliance',
        source: 'gdpr-dnc',
        severity: 'warning',
        message: `Added "${entry.businessName}" to GDPR/PECR Suppression List (auto-suppressed ${suppressedOutboxCount} outbox item(s)).`,
      });
      saveStoreToDisk(store);
      return sendJson(res, 201, { ok: true, item: entry, suppressedOutboxCount });
    }

    if (pathname.startsWith('/api/suppression/') && req.method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/suppression/'.length));
      const idx = store.suppression.findIndex((s) => s.id === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Suppression entry not found' });
      const [removed] = store.suppression.splice(idx, 1);
      pushEvent({
        type: 'compliance',
        source: 'gdpr-dnc',
        severity: 'info',
        message: `Removed "${removed.businessName}" from suppression list.`,
      });
      saveStoreToDisk(store);
      return sendJson(res, 200, { ok: true, removed });
    }

    // --- STUDIO BUILD SUBMISSIONS ---
    if (pathname === '/api/submissions' && req.method === 'GET') {
      return sendJson(res, 200, { items: store.submissions, count: store.submissions.length });
    }

    if (pathname === '/api/submissions' && req.method === 'POST') {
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
      pushEvent({
        type: 'studio_submission',
        source: 'vision-studio',
        severity: 'success',
        message: `New Vision Studio brief ${submission.id} from ${submission.businessName} (${submission.templateId} · £${submission.monthlyGbp}/mo).`,
      });
      saveStoreToDisk(store);
      return sendJson(res, 201, { ok: true, item: submission, receiptId: submission.id });
    }

    if (pathname.startsWith('/api/submissions/') && req.method === 'PATCH') {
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
      pushEvent({
        type: 'studio_submission',
        source: 'operator',
        severity: updated.status === 'live' ? 'success' : 'info',
        message: `Studio Brief ${updated.id} (${updated.businessName}) → status: ${updated.status}.`,
      });
      saveStoreToDisk(store);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- GBP INVOICES ---
    if (pathname === '/api/invoices' && req.method === 'GET') {
      return sendJson(res, 200, { items: store.invoices, count: store.invoices.length });
    }

    if (pathname === '/api/invoices' && req.method === 'POST') {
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
      const invoiceNumber = body.invoiceNumber || generateInvoiceNumber(service);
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
      pushEvent({
        type: 'invoice',
        source: 'billing',
        severity: 'info',
        message: `Created GBP invoice ${invoice.invoiceNumber} (£${invoice.amountGbp} ${invoice.billingCycle}) for ${invoice.clientName}.`,
      });
      saveStoreToDisk(store);
      return sendJson(res, 201, { ok: true, item: invoice });
    }

    if (pathname.startsWith('/api/invoices/') && req.method === 'PATCH') {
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
      pushEvent({
        type: patch.status === 'paid' ? 'payment' : 'invoice',
        source: 'billing',
        severity: patch.status === 'paid' ? 'success' : patch.status === 'overdue' ? 'warning' : 'info',
        message: `Invoice ${updated.invoiceNumber} (£${updated.amountGbp} · ${updated.clientName}) → ${updated.status.toUpperCase()}.`,
      });
      saveStoreToDisk(store);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- TELEMETRY EVENTS ---
    if (pathname === '/api/events' && req.method === 'GET') {
      const limit = Math.min(MAX_EVENTS, Math.max(1, Number(parsedUrl.searchParams.get('limit') || 100)));
      return sendJson(res, 200, { items: store.events.slice(0, limit), count: store.events.length });
    }

    if (pathname === '/api/events' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const entry = pushEvent({
        type: body.type || 'telemetry',
        source: body.source || 'client',
        severity: body.severity || 'info',
        message: body.message || body.event || 'Telemetry event recorded',
        meta: body.meta || null,
      });
      saveStoreToDisk(store);
      return sendJson(res, 201, { ok: true, item: entry });
    }

    return sendJson(res, 404, { ok: false, error: `Not found: ${req.method} ${pathname}` });
  } catch (err) {
    const status = err.message === 'Invalid JSON body' || err.message === 'Payload too large' ? 400 : 500;
    return sendJson(res, status, { ok: false, error: err.message || 'Internal Server Error' });
  }
}

export function createMonitorServer() {
  return http.createServer((req, res) => {
    handleRequest(req, res);
  });
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const server = createMonitorServer();
  server.listen(PORT, HOST, () => {
    console.log(`[AI Vanguard Monitor API] v${VERSION} listening on http://localhost:${PORT}/api`);
    console.log(
      `[AI Vanguard Monitor API] Store: ${STORE_PATH} (${store.leads.length} leads, ${store.outbox.length} outbox, ${store.submissions.length} briefs, ${store.invoices.length} invoices)`
    );
  });
}
