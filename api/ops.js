/**
 * AI Vanguard — v2.0 Autonomous Cloud Operations, Multi-Agent & Webhook API
 * Unified Vercel Fluid Compute Serverless Router (`/api/*` -> `/api/ops?route=$1`)
 *
 * Powers 24/7 Cloud Business Operations with £0/mo fixed server overhead:
 *   - Persistent Cloud CRM, Dynamic Previews, Live Client Tenants & Bookings (`server/cloud/storage.mjs`)
 *   - 5 Autonomous Cloud Agents: Scout, Preview Builder, Sales/Email Sequencer, Billing, Fulfillment (`server/cloud/agents.mjs`)
 *   - Serverless 24/7 Multi-Tenant AI Customer Receptionist + Meta WhatsApp Cloud API (`server/cloud/receptionist.mjs`)
 *   - Botswana-Compatible Payment Rails (Paddle, Dodo, Payoneer GBP, Skrill) + Webhooks (`server/cloud/payments.mjs`)
 *   - Mobile Telegram CEO Command Bot (`server/cloud/telegram.mjs`)
 */

import {
  enforceSuppressionAcrossOutbox,
  getStorageMode,
  isSuppressedRecord,
  loadStore,
  makeId,
  normalizeStr,
  pushEvent,
  saveStore,
  slugify,
} from '../server/cloud/storage.mjs';
import { getCloudLlmStatus, generateCloudCompletion } from '../server/cloud/llm.mjs';
import {
  getMailerStatus,
  getRemainingDailyEmailQuota,
  sendCloudEmail,
} from '../server/cloud/mailer.mjs';
import {
  createCloudInvoiceRecord,
  emailInvoiceOrReceipt,
  getPaymentRailsStatus,
  resolveCheckoutUrl,
  runBillingDunningAgent,
  verifyAndParsePaymentWebhook,
} from '../server/cloud/payments.mjs';
import {
  fulfillClientTenant,
  runAutonomousCycle,
  runLeadScoutAgent,
  runOutreachAgent,
  runPreviewBuilderAgent,
} from '../server/cloud/agents.mjs';
import {
  createDoubleBookingSafeAppointment,
  getOpenSlotsForTenant,
  handleReceptionistTurn,
  sendWhatsAppCloudReply,
  verifyMetaWhatsAppSignature,
} from '../server/cloud/receptionist.mjs';
import {
  getTelegramStatus,
  handleTelegramWebhook,
  markInvoicePaidAndFulfill,
  sendSingleOutboxEmail,
  sendTelegramAlert,
} from '../server/cloud/telegram.mjs';

const VERSION = '2.0.0';
const STARTED_AT = new Date().toISOString();
const STARTED_MS = Date.now();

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

function deriveGapBadge(lead) {
  if (lead.gapBadge) return lead.gapBadge;
  const flags = lead.gapFlags || {};
  const reasons = Array.isArray(lead.gapReasons) ? lead.gapReasons : [];
  if (flags.no_website || flags.facebook_only || reasons.includes('no_website') || !lead.website) {
    return 'No Website';
  }
  if (flags.broken_or_http_only || reasons.includes('broken_or_http_only')) return 'Broken Site';
  return 'No AI Agent';
}

function normalizeLead(raw, store) {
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
      : /\b(ltd|limited|plc|llp|dac)\b/i.test(businessName)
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
    previewLive: Boolean(raw.previewLive || store?.previews?.[slug]),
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
      : /\b(ltd|limited|plc|llp|dac)\b/i.test(businessName)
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
      (isCorp
        ? 'UK GDPR Art. 14 Notice: Corporate subscriber sourced from public business listings. Reply STOP or use 1-click opt-out link to suppress permanently.'
        : 'PECR Sole Trader Guardrail: Automated cold email disabled. Human-in-the-loop social DM only.'),
    deepLinks: {
      facebook:
        raw.deepLinks?.facebook || (raw.facebookHandle ? `https://m.me/${raw.facebookHandle}` : null),
      instagram:
        raw.deepLinks?.instagram || (raw.instagramHandle ? `https://ig.me/m/${raw.instagramHandle}` : null),
      whatsapp: raw.deepLinks?.whatsapp || null,
      mailto: isCorp
        ? raw.deepLinks?.mailto || (b2bEmail?.to ? `mailto:${b2bEmail.to}` : null)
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

export function computeOverview(store, env = process.env) {
  const { leads, outbox, submissions, invoices } = store;
  const activeTenantsCount = Object.values(store.tenants || {}).filter((t) => t.status === 'active').length;
  const cloudPreviewsCount = Object.keys(store.previews || {}).length;

  const totalLeads = leads.length;
  const qualifiedLeads = leads.filter((l) => l.inTargetBand).length;
  const previewsLive = Math.max(leads.filter((l) => l.previewLive).length, cloudPreviewsCount);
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

  // Include active provisioned tenants in MRR if invoice was external
  const tenantMrrFloor = Object.values(store.tenants || {})
    .filter((t) => t.status === 'active')
    .reduce((sum, t) => sum + Number(t.monthlyGbp || 149), 0);
  if (tenantMrrFloor > mrrGbp && collectedGbp > 0) {
    mrrGbp = tenantMrrFloor;
  }

  const paidClients = Math.max(
    activeTenantsCount,
    new Set(invoices.filter((i) => i.status === 'paid').map((i) => normalizeStr(i.clientName))).size
  );

  const funnelStages = [
    { stage: 'discovered', label: 'Discovered Leads', count: totalLeads },
    { stage: 'qualified', label: 'Qualified (£8k–£400k)', count: qualifiedLeads },
    { stage: 'preview_live', label: 'Previews Live', count: previewsLive },
    { stage: 'outreach_sent', label: 'Outreach Sent', count: outreachSent },
    { stage: 'engaged', label: 'Replied / Studio Brief', count: Math.max(outreachReplied, studioSubmissions) },
    { stage: 'paid', label: 'Paying Clients', count: paidClients },
  ];

  const monthNames = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'];
  const pipelineBoost = Math.max(studioSubmissions, outreachReplied) * 149;
  const monthlyForecast = monthNames.map((month, idx) => {
    const projectedTradesMrr = Math.round(mrrGbp + idx * Math.round(pipelineBoost * 0.65));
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
    storageMode: getStorageMode(env),
    totalLeads,
    qualifiedLeads,
    previewsLive,
    cloudPreviewsCount,
    activeTenantsCount,
    totalBookings: (store.bookings || []).length,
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
    emailQuota: getRemainingDailyEmailQuota(store, env),
    funnelStages,
    revenueByService: [serviceBuckets.trades, serviceBuckets.csv],
    monthlyForecast,
    lastAutonomousCycleAt: store.meta.lastAutonomousCycleAt || null,
    lastSyncAt: store.meta.lastSyncAt,
  };
}

function getServicesStatus(store, env = process.env) {
  const storageMode = getStorageMode(env);
  const llm = getCloudLlmStatus(env);
  const mailer = getMailerStatus(env);
  const payments = getPaymentRailsStatus(env);
  const telegram = getTelegramStatus(env);

  const llmKeys = {
    GEMINI_API_KEY: Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim()),
    GROQ_API_KEY: Boolean(env.GROQ_API_KEY && env.GROQ_API_KEY.trim()),
    OPENROUTER_API_KEY: Boolean(env.OPENROUTER_API_KEY && env.OPENROUTER_API_KEY.trim()),
    HF_TOKEN: Boolean(env.HF_TOKEN && env.HF_TOKEN.trim()),
    COMPANIES_HOUSE_API_KEY: Boolean(env.COMPANIES_HOUSE_API_KEY && env.COMPANIES_HOUSE_API_KEY.trim()),
  };

  return {
    checkedAt: new Date().toISOString(),
    storageMode,
    monitorApi: {
      name: 'AI Vanguard Autonomous Cloud API',
      online: true,
      runtime: 'vercel-fluid-compute',
      storageMode,
      uptimeSeconds: Math.floor((Date.now() - STARTED_MS) / 1000),
      version: VERSION,
      detail:
        storageMode === 'upstash-redis'
          ? 'Online · Upstash Redis 24/7 Cloud Persistence Active'
          : storageMode === 'supabase-postgres'
            ? 'Online · Supabase Postgres Persistence Active'
            : storageMode === 'local-disk'
              ? 'Online · Local Disk Persistence Active'
              : 'Online · Warm Memory (Connect free Upstash Redis for permanent 24/7 persistence)',
    },
    receptionistBot: {
      name: '24/7 Cloud Multi-Tenant AI Receptionist',
      url: '/api/receptionist/chat',
      online: true,
      latencyMs: 12,
      detail: `Serverless Active (${llm.activePrimary}) · ${Object.keys(store.tenants || {}).length} live client(s), ${(store.bookings || []).length} booking(s)`,
    },
    mailerService: {
      name: 'Autonomous Email & Sequencer',
      online: mailer.configured,
      driver: mailer.activeDriver,
      detail: mailer.configured
        ? `Active via ${mailer.activeDriver} (${mailer.dailyCap}/day warmup cap)`
        : 'Add RESEND_API_KEY, BREVO_API_KEY, or GMAIL_APPS_SCRIPT_URL',
    },
    telegramBot: {
      name: 'Mobile CEO Command Bot',
      online: telegram.configured,
      lockedToFounder: telegram.lockedToFounder,
      detail: telegram.lockedToFounder
        ? 'Connected & locked to founder phone'
        : telegram.configured
          ? 'Token set — send /whoami to set TELEGRAM_ALLOWED_CHAT_ID'
          : 'Add TELEGRAM_BOT_TOKEN for phone alerts & commands',
    },
    paymentRails: payments,
    llmKeys,
    configuredProvidersCount: Object.values(llmKeys).filter(Boolean).length,
    lastAutonomousCycleAt: store.meta.lastAutonomousCycleAt || null,
    lastAgentRuns: store.meta.lastAgentRuns || {},
  };
}

// --- HTTP Helpers ---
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
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Ops-Passcode, X-Webhook-Secret');
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, text, contentType = 'text/plain; charset=utf-8') {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', contentType);
  res.end(String(text));
}

async function readRawAndJsonBody(req, maxBytes = 1024 * 1024) {
  if (typeof req.rawBody === 'string') {
    const rawBody = req.rawBody;
    return { rawBody, body: rawBody ? JSON.parse(rawBody) : {} };
  }
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      const trimmed = req.body.trim();
      return { rawBody: req.body, body: trimmed ? JSON.parse(trimmed) : {} };
    }
    if (Buffer.isBuffer(req.body)) {
      const rawBody = req.body.toString('utf8');
      return { rawBody, body: rawBody.trim() ? JSON.parse(rawBody) : {} };
    }
    if (typeof req.body === 'object') {
      const rawBody = JSON.stringify(req.body);
      return { rawBody, body: req.body };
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
      const rawBody = Buffer.concat(chunks).toString('utf8');
      const trimmed = rawBody.trim();
      if (!trimmed) return resolve({ rawBody: '', body: {} });
      try {
        resolve({ rawBody, body: JSON.parse(trimmed) });
      } catch {
        // Support form-urlencoded RFC 8058 List-Unsubscribe=One-Click POSTs
        const params = Object.fromEntries(new URLSearchParams(trimmed));
        resolve({ rawBody, body: params });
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
  if (method === 'GET' && pathname === '/api/health') return false;
  if (method === 'GET' && pathname === '/api/android/download') return false;
  if (method === 'GET' && pathname.startsWith('/api/previews/')) return false;
  if (method === 'POST' && pathname === '/api/orders') return false;
  if (method === 'POST' && pathname === '/api/submissions') return false;
  if (method === 'POST' && pathname === '/api/events') return false;
  if (pathname === '/api/opt-out') return false;
  if (pathname.startsWith('/api/receptionist/')) return false;
  if (pathname.startsWith('/api/webhooks/')) return false;
  if (pathname === '/api/telegram') return false;
  if (pathname === '/api/cron/cycle') return false; // Uses CRON_SECRET or OPS_PASSCODE check inside route

  // All operator CRM / billing / agent endpoints require OPS_PASSCODE when set
  return true;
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

  const requiredPasscode = (process.env.OPS_PASSCODE || '').trim();
  if (requiredPasscode && requiresPasscode(method, pathname)) {
    const provided = String(req.headers?.['x-ops-passcode'] || '').trim();
    if (provided !== requiredPasscode) {
      return sendJson(res, 401, { ok: false, error: 'PASSCODE_REQUIRED' });
    }
  }

  try {
    const store = await loadStore(process.env);

    // 1. GET /api/health
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        status: 'online',
        runtime: 'vercel-fluid-compute',
        storageMode: getStorageMode(process.env),
        passcodeProtected: Boolean(requiredPasscode),
        version: VERSION,
        startedAt: STARTED_AT,
        uptimeSeconds: Math.floor((Date.now() - STARTED_MS) / 1000),
        counts: {
          leads: store.leads.length,
          previews: Object.keys(store.previews || {}).length,
          tenants: Object.keys(store.tenants || {}).length,
          bookings: (store.bookings || []).length,
          outbox: store.outbox.length,
          suppression: store.suppression.length,
          submissions: store.submissions.length,
          invoices: store.invoices.length,
          events: store.events.length,
        },
        timestamp: new Date().toISOString(),
      });
    }

    // 1b. GET /api/android/download (Direct 1-tap APK download redirect)
    if (method === 'GET' && pathname === '/api/android/download') {
      res.statusCode = 302;
      res.setHeader(
        'Location',
        'https://github.com/UncleSam03/AI-Vanguardd-Website/releases/download/android-latest/AI-Vanguard-Ops.apk'
      );
      res.setHeader('Cache-Control', 'no-cache');
      res.end();
      return;
    }

    // 2. GET /api/overview & GET /api/services/status
    if (method === 'GET' && pathname === '/api/overview') {
      return sendJson(res, 200, computeOverview(store, process.env));
    }
    if (method === 'GET' && pathname === '/api/services/status') {
      return sendJson(res, 200, getServicesStatus(store, process.env));
    }

    // 3. GET /api/previews/:slug (Dynamic Cloud Preview & Live Client Tenant Manifest!)
    if (method === 'GET' && pathname.startsWith('/api/previews/')) {
      const slug = slugify(decodeURIComponent(pathname.slice('/api/previews/'.length)));
      const tenant = store.tenants?.[slug];
      const preview = store.previews?.[slug];
      const item = tenant && tenant.status === 'active' ? { ...preview, ...tenant, mode: 'live_client' } : preview;

      if (!item) {
        return sendJson(res, 404, { ok: false, error: 'PREVIEW_NOT_FOUND', slug });
      }

      if (item.mode !== 'live_client') {
        pushEvent(store, {
          type: 'preview_page_viewed',
          source: 'cloud-preview',
          severity: 'info',
          message: `Prospect opened live preview: ${item.businessName} (/sites/${slug})`,
          meta: { slug },
        });
        await saveStore(store, process.env);
        void sendTelegramAlert(
          `🔥 *Prospect Viewing Live Preview!* *${item.businessName}* (\`/sites/${slug}\`) was just opened!`,
          { env: process.env }
        );
      }

      return sendJson(res, 200, { ok: true, item });
    }

    // 4. GET & POST /api/opt-out (GDPR Art. 21 & RFC 8058 One-Click Unsubscribe)
    if (pathname === '/api/opt-out' && (method === 'GET' || method === 'POST')) {
      const { body } = method === 'POST' ? await readRawAndJsonBody(req) : { body: {} };
      const slug = slugify(body.slug || searchParams.get('slug') || '');
      const email = String(body.email || searchParams.get('email') || '').trim();
      const businessName = String(body.businessName || searchParams.get('business') || slug || email).trim();
      const reason = String(body.reason || '1-Click GDPR/PECR Opt-Out').trim();

      if (!slug && !email && !businessName) {
        return sendJson(res, 400, { ok: false, error: 'Provide slug, email, or businessName to opt out.' });
      }

      if (!isSuppressedRecord(store, { slug, email, businessName })) {
        store.suppression.unshift({
          id: makeId('sup'),
          slug: slug || null,
          email: email || null,
          businessName,
          reason,
          source: 'public_opt_out',
          createdAt: new Date().toISOString(),
        });
      }
      const suppressedCount = enforceSuppressionAcrossOutbox(store);
      if (slug && store.previews?.[slug] && store.tenants?.[slug]?.status !== 'active') {
        delete store.previews[slug];
      }

      pushEvent(store, {
        type: 'compliance',
        source: 'opt-out-endpoint',
        severity: 'warning',
        message: `Processed instant GDPR/PECR opt-out for "${businessName}" (${suppressedCount} outbox item(s) halted).`,
      });
      await saveStore(store, process.env);

      return sendJson(res, 200, {
        ok: true,
        suppressed: true,
        slug: slug || null,
        email: email || null,
        message: 'Your details and temporary preview have been permanently suppressed. You will receive zero further outreach.',
      });
    }

    // 5. POST /api/orders (1-Click Storefront Order, Instant Preview Builder & Auto-Invoice!)
    if (pathname === '/api/orders' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
      const mode = body.mode === 'preview' ? 'preview' : 'invoice';
      const service = body.service === 'csv' ? 'csv' : 'trades';
      const plan = service === 'csv' ? 'sprint' : body.plan === 'growth' ? 'growth' : 'starter';
      const businessName = String(body.businessName || body.company || body.name || 'New Client').trim();
      const contactEmail = String(body.email || body.contactEmail || '').trim();
      const contactName = String(body.name || body.ownerName || '').trim();
      const city = String(body.city || 'UK').trim();
      const trade = String(body.trade || 'Plumbing & Heating').trim();
      const notes = String(body.notes || body.goal || '').trim();
      const slug = slugify(body.slug || `${businessName}-${city !== 'UK' ? city : ''}`);
      const now = new Date().toISOString();

      // Always record submission in Cloud Store
      const seq = String(store.submissions.length + 105).padStart(4, '0');
      const submission = {
        id: `SUB-${new Date().getFullYear()}-${seq}`,
        mode,
        service,
        plan: plan === 'growth' ? 'growth' : 'starter',
        templateId: body.templateId || 'tpl-001',
        businessName,
        slug,
        trade,
        city,
        ownerName: contactName,
        contactEmail,
        whatsapp: String(body.whatsapp || body.phone || '').trim(),
        monthlyGbp: service === 'csv' ? 160 : plan === 'growth' ? 249 : 149,
        status: 'new',
        customNote: notes,
        createdAt: now,
        updatedAt: now,
      };
      store.submissions.unshift(submission);

      // If Trades Free Preview OR Paid Trades Order -> Build instant live preview `/sites/<slug>` on the spot!
      let instantPreviewUrl = null;
      if (service === 'trades') {
        const existsLead = store.leads.find((l) => l.slug === slug);
        if (!existsLead) {
          store.leads.unshift(
            normalizeLead(
              {
                businessName,
                slug,
                trade,
                city,
                email: contactEmail,
                stage: mode === 'preview' ? 'replied' : 'booked',
                notes: `Inbound storefront ${mode} request`,
              },
              store
            )
          );
        }
        await runPreviewBuilderAgent(store, { limit: 5, useLlm: Boolean(process.env.GEMINI_API_KEY), env: process.env });
        if (store.previews[slug]) {
          instantPreviewUrl = `/sites/${slug}`;
        }
      }

      // If Paid Booking -> Auto-create GBP Invoice + Checkout URL + Email Invoice
      let invoice = null;
      let checkoutUrl = null;
      if (mode !== 'preview') {
        invoice = createCloudInvoiceRecord(
          store,
          {
            submissionId: submission.id,
            slug,
            service,
            plan,
            clientName: businessName,
            clientEmail: contactEmail,
            notes,
          },
          process.env
        );
        checkoutUrl =
          invoice.checkoutUrl ||
          resolveCheckoutUrl({ service, plan, invoiceNumber: invoice.invoiceNumber, clientEmail: contactEmail, slug, env: process.env });
        await emailInvoiceOrReceipt(invoice, { isReceipt: false, env: process.env });
      } else if (contactEmail && contactEmail.includes('@') && instantPreviewUrl) {
        const fullPreview = `${(process.env.PUBLIC_SITE_URL || 'https://aivanguardd.com').replace(/\/+$/, '')}${instantPreviewUrl}`;
        void sendCloudEmail({
          to: contactEmail,
          subject: `Your Live Trade Website + 24/7 AI Receptionist Preview Is Ready — ${businessName}`,
          text:
            `Hi ${contactName || businessName},\n\n` +
            `Our autonomous build engine just generated your custom live preview:\n` +
            `${fullPreview}\n\n` +
            `Test the 24/7 AI Receptionist chat box in the bottom-right corner, or reply with any service/price tweaks you'd like.\n\n` +
            `Best,\nSamukeliso Mayabane · AI Vanguard`,
          category: 'instant-preview',
          env: process.env,
        });
      }

      pushEvent(store, {
        type: mode === 'preview' ? 'preview_requested' : 'order_created',
        source: 'storefront-checkout',
        severity: 'success',
        message:
          mode === 'preview'
            ? `Inbound Free Preview built for ${businessName} (${contactEmail || 'no email'}) -> ${instantPreviewUrl || 'queued'}`
            : `New Order ${invoice?.invoiceNumber} (£${invoice?.amountGbp} GBP) from ${businessName} (${contactEmail})`,
      });

      await saveStore(store, process.env);

      void sendTelegramAlert(
        mode === 'preview'
          ? `✨ *New Inbound Preview Request!* *${businessName}*\nEmail: \`${contactEmail}\`\nService: ${service.toUpperCase()}${instantPreviewUrl ? `\nAuto-built Preview: https://aivanguardd.com${instantPreviewUrl}` : ''}`
          : `💰 *NEW ORDER & GBP INVOICE ISSUED!*\nClient: *${businessName}* (\`${contactEmail}\`)\nInvoice: *${invoice.invoiceNumber}* (£${invoice.amountGbp} GBP · ${service}/${plan})`,
        {
          replyMarkup:
            mode !== 'preview' && invoice
              ? {
                  inline_keyboard: [
                    [
                      { text: '💷 Mark PAID & Auto-Fulfill', callback_data: `paid:${invoice.invoiceNumber}` },
                      { text: '🚀 Fulfill Now', callback_data: `fulfill:${submission.id}` },
                    ],
                  ],
                }
              : undefined,
          env: process.env,
        }
      );

      return sendJson(res, 201, {
        ok: true,
        mode,
        submission,
        invoice,
        checkoutUrl,
        instantPreviewUrl,
      });
    }

    // 6. Serverless 24/7 Multi-Tenant AI Customer Receptionist (`/api/receptionist/*`)
    if (pathname === '/api/receptionist/chat' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
      const turn = await handleReceptionistTurn(store, {
        slug: body.slug || '',
        business: body.business || null,
        senderId: body.senderId || body.sender_id || 'web-visitor',
        customerName: body.customerName || body.customer_name || '',
        message: body.message || '',
        history: Array.isArray(body.history) ? body.history : [],
        channel: 'web',
        env: process.env,
        onAlert: (msg) => sendTelegramAlert(msg, { env: process.env }),
      });
      await saveStore(store, process.env);
      return sendJson(res, turn.ok ? 200 : 400, turn);
    }

    if (pathname === '/api/receptionist/slots' && method === 'GET') {
      const slug = slugify(searchParams.get('slug') || 'default');
      return sendJson(res, 200, { ok: true, slug, slots: getOpenSlotsForTenant(store, slug, 4) });
    }

    if (pathname === '/api/receptionist/bookings' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
      const result = createDoubleBookingSafeAppointment(store, body);
      if (result.ok) {
        await saveStore(store, process.env);
        void sendTelegramAlert(
          `📅 *Direct Web Slot Booked (${result.booking.bookingRef})*\nBusiness: *${result.booking.businessName}*\nSlot: ${result.booking.slotDate} ${result.booking.slotTime}\nPhone: ${result.booking.customerPhone}`,
          { env: process.env }
        );
      }
      return sendJson(res, result.ok ? 201 : 409, result);
    }

    // 7. Meta WhatsApp Cloud API Webhook (`/api/webhooks/whatsapp`)
    if (pathname === '/api/webhooks/whatsapp') {
      if (method === 'GET') {
        const hubMode = searchParams.get('hub.mode');
        const verifyToken = searchParams.get('hub.verify_token');
        const challenge = searchParams.get('hub.challenge');
        const expected = (process.env.WHATSAPP_VERIFY_TOKEN || 'aivanguard-verify-token').trim();
        if (hubMode === 'subscribe' && verifyToken === expected) {
          return sendText(res, 200, challenge || 'OK');
        }
        return sendJson(res, 403, { ok: false, error: 'WHATSAPP_VERIFY_FAILED' });
      }

      if (method === 'POST') {
        const { rawBody, body } = await readRawAndJsonBody(req);
        const sig = req.headers?.['x-hub-signature-256'];
        if (!verifyMetaWhatsAppSignature(rawBody, sig, process.env.META_APP_SECRET)) {
          return sendJson(res, 401, { ok: false, error: 'INVALID_META_SIGNATURE' });
        }

        const entry = body?.entry?.[0]?.changes?.[0]?.value;
        const incomingMsg = entry?.messages?.[0];
        const phoneNumberId = entry?.metadata?.phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID;

        if (incomingMsg && incomingMsg.type === 'text') {
          const fromPhone = incomingMsg.from;
          const customerName = entry?.contacts?.[0]?.profile?.name || fromPhone;
          const textBody = incomingMsg.text?.body || '';
          const defaultTenantSlug = process.env.DEFAULT_WHATSAPP_TENANT_SLUG || Object.keys(store.tenants || {})[0] || 'ai-vanguard';

          const turn = await handleReceptionistTurn(store, {
            slug: defaultTenantSlug,
            senderId: fromPhone,
            customerName,
            message: textBody,
            channel: 'whatsapp',
            env: process.env,
            onAlert: (msg) => sendTelegramAlert(msg, { env: process.env }),
          });
          await saveStore(store, process.env);

          if (turn.ok && turn.reply && process.env.WHATSAPP_ACCESS_TOKEN) {
            await sendWhatsAppCloudReply({
              toPhone: fromPhone,
              bodyText: turn.reply,
              phoneNumberId,
              accessToken: process.env.WHATSAPP_ACCESS_TOKEN,
            });
          }
        }
        return sendJson(res, 200, { ok: true });
      }
    }

    // 8. Signed Global Payment Webhook (`/api/webhooks/payment` — Paddle / Dodo / Card Checkout)
    if (pathname === '/api/webhooks/payment' && method === 'POST') {
      const { rawBody, body } = await readRawAndJsonBody(req);
      const parsed = verifyAndParsePaymentWebhook({
        rawBody,
        headers: req.headers || {},
        body,
        env: process.env,
      });

      if (!parsed.ok) {
        return sendJson(res, 401, parsed);
      }

      if (parsed.paid) {
        let invoice = parsed.invoiceNumber
          ? store.invoices.find((i) => i.invoiceNumber === parsed.invoiceNumber)
          : null;

        if (!invoice) {
          invoice = createCloudInvoiceRecord(
            store,
            {
              slug: parsed.slug,
              submissionId: parsed.submissionId,
              service: parsed.service,
              plan: parsed.plan,
              clientName: parsed.clientName,
              clientEmail: parsed.clientEmail,
              amountGbp: parsed.amountGbp,
              paymentMethod: parsed.provider,
              status: 'paid',
            },
            process.env
          );
        }

        const settled = await markInvoicePaidAndFulfill(store, invoice.invoiceNumber, { env: process.env });
        await saveStore(store, process.env);

        void sendTelegramAlert(
          `💷 *AUTONOMOUS PAYMENT COLLECTED (£${invoice.amountGbp} GBP)*\n` +
            `Provider: ${parsed.provider} · Invoice: *${invoice.invoiceNumber}*\n` +
            `Client: *${invoice.clientName}* (\`${invoice.clientEmail}\`)\n` +
            (settled.fulfilled ? `🚀 Auto-deployed Live Tenant: ${settled.fulfilled.liveUrl}` : '✅ Paid receipt emailed!'),
          { env: process.env }
        );

        return sendJson(res, 200, { ok: true, settled });
      }

      return sendJson(res, 200, { ok: true, ignoredEvent: parsed.eventType });
    }

    // 9. Inbound Prospect Email Reply Triage Webhook (`/api/webhooks/inbound-email`)
    if (pathname === '/api/webhooks/inbound-email' && method === 'POST') {
      const expectedSecret = (process.env.INBOUND_EMAIL_SECRET || '').trim();
      if (expectedSecret && String(req.headers?.['x-webhook-secret'] || '').trim() !== expectedSecret) {
        return sendJson(res, 401, { ok: false, error: 'INVALID_INBOUND_SECRET' });
      }

      const { body } = await readRawAndJsonBody(req);
      const fromEmail = normalizeStr(body.from || body.sender || body.data?.from || '');
      const subject = String(body.subject || body.data?.subject || '').trim();
      const text = String(body.text || body.body || body.data?.text || '').trim();

      const outboxItem = store.outbox.find((o) => normalizeStr(o.b2bEmail?.to) === fromEmail);
      const isOptOut = /\b(stop|unsubscribe|opt\s*out|remove|not\s+interested)\b/i.test(text);

      if (isOptOut) {
        store.suppression.unshift({
          id: makeId('sup'),
          slug: outboxItem?.slug || null,
          email: fromEmail,
          businessName: outboxItem?.businessName || fromEmail,
          reason: 'Inbound email reply opt-out',
          source: 'inbound_email_webhook',
          createdAt: new Date().toISOString(),
        });
        enforceSuppressionAcrossOutbox(store);
        await saveStore(store, process.env);
        return sendJson(res, 200, { ok: true, classification: 'opt_out' });
      }

      if (outboxItem) {
        outboxItem.status = 'replied';
        outboxItem.updatedAt = new Date().toISOString();
        const lead = store.leads.find((l) => l.slug === outboxItem.slug);
        if (lead) lead.stage = 'replied';
      }

      const triage = await generateCloudCompletion({
        systemPrompt:
          'Classify this UK tradesman reply in JSON: {"intent":"interested|question|later","suggestedReply":"friendly 3-sentence GBP £149/mo reply with booking/activation link"}.',
        userPrompt: `From: ${fromEmail}\nSubject: ${subject}\nMessage: ${text}`,
        jsonMode: true,
        fallbackFn: () => ({
          intent: 'interested',
          suggestedReply: `Thanks for getting back to me! Happy to put your site and 24/7 AI Receptionist live on your domain at £149/mo (£0 setup). Would you like me to send over your activation link?`,
        }),
        env: process.env,
      });

      pushEvent(store, {
        type: 'inbound_reply',
        source: 'sales-triage',
        severity: 'success',
        message: `Inbound reply from ${outboxItem?.businessName || fromEmail} (${triage.data?.intent || 'replied'}).`,
      });
      await saveStore(store, process.env);

      void sendTelegramAlert(
        `🎉 *PROSPECT REPLIED!* (${triage.data?.intent?.toUpperCase() || 'REPLY'})\n` +
          `From: *${outboxItem?.businessName || fromEmail}* (\`${fromEmail}\`)\n` +
          `Message: "${text.slice(0, 240)}"\n\n` +
          `💡 *Suggested Reply:*\n${triage.data?.suggestedReply || ''}`,
        { env: process.env }
      );

      return sendJson(res, 200, { ok: true, triage: triage.data });
    }

    // 10. Telegram Mobile CEO Bot Webhook (`/api/telegram`)
    if (pathname === '/api/telegram' && method === 'POST') {
      const secretHeader = String(req.headers?.['x-telegram-bot-api-secret-token'] || '').trim();
      const expectedTgSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
      if (expectedTgSecret && secretHeader !== expectedTgSecret) {
        return sendJson(res, 401, { ok: false, error: 'INVALID_TELEGRAM_SECRET' });
      }
      const { body } = await readRawAndJsonBody(req);
      const out = await handleTelegramWebhook(store, body, {
        computeOverview: (s) => computeOverview(s, process.env),
        saveStoreFn: (s) => saveStore(s, process.env),
        env: process.env,
      });
      return sendJson(res, 200, out);
    }

    // 11. 24/7 Scheduled Autonomous Cloud Cycle (`/api/cron/cycle`)
    if (pathname === '/api/cron/cycle' && (method === 'GET' || method === 'POST')) {
      const cronSecret = (process.env.CRON_SECRET || '').trim();
      const authHeader = String(req.headers?.authorization || '').trim();
      const passcodeHeader = String(req.headers?.['x-ops-passcode'] || '').trim();

      const authorizedByCron = cronSecret && authHeader === `Bearer ${cronSecret}`;
      const authorizedByPasscode = requiredPasscode && passcodeHeader === requiredPasscode;
      const openDevMode = !cronSecret && !requiredPasscode;

      if (!authorizedByCron && !authorizedByPasscode && !openDevMode) {
        return sendJson(res, 401, { ok: false, error: 'UNAUTHORIZED_CRON' });
      }

      const { body } = method === 'POST' ? await readRawAndJsonBody(req) : { body: {} };
      const cycle = await runAutonomousCycle(store, {
        city: body.city || searchParams.get('city') || '',
        limit: Number(body.limit || searchParams.get('limit') || 10),
        useLlm: true,
        env: process.env,
      });
      await saveStore(store, process.env);

      void sendTelegramAlert(
        `🤖 *24/7 Cloud Cycle Completed (${cycle.scout.city})*\n` +
          `• Leads Qualified: +${cycle.scout.addedCount} (${cycle.scout.totalLeads} total)\n` +
          `• Previews Built: +${cycle.previews.generatedCount}\n` +
          `• Outreach Drafted: +${cycle.outreach.draftedCount}\n` +
          `• Emails Dispatched: ${cycle.outreach.day0Sent + cycle.outreach.followUpsSent}`,
        { env: process.env }
      );

      return sendJson(res, 200, cycle);
    }

    // 12. POST /api/agents/run (NOW 100% CLOUD-NATIVE — Works from Mobile PWA & Desktop!)
    if (pathname === '/api/agents/run' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
      const task = String(body.task || '').trim();
      let result;

      if (task === 'autonomous-cycle') {
        result = await runAutonomousCycle(store, {
          city: body.city || '',
          limit: Number(body.limit || 10),
          useLlm: true,
          autoSendEmails: Boolean(body.autoSendEmails),
          env: process.env,
        });
      } else if (task === 'leads-scout' || task === 'leads-overpass') {
        result = await runLeadScoutAgent(store, {
          city: body.city || '',
          mode: 'overpass',
          limit: Number(body.limit || 12),
          env: process.env,
        });
      } else if (task === 'leads-fixture') {
        result = await runLeadScoutAgent(store, {
          city: body.city || '',
          mode: 'fixture',
          limit: Number(body.limit || 10),
          auditHttp: false,
          env: process.env,
        });
      } else if (task === 'previews') {
        result = await runPreviewBuilderAgent(store, {
          limit: Number(body.limit || 20),
          useLlm: Boolean(process.env.GEMINI_API_KEY),
          env: process.env,
        });
      } else if (task === 'outreach') {
        result = await runOutreachAgent(store, {
          useLlm: Boolean(process.env.GEMINI_API_KEY),
          autoSendEmails: false,
          env: process.env,
        });
      } else if (task === 'send-emails') {
        result = await runOutreachAgent(store, {
          useLlm: false,
          autoSendEmails: true,
          env: process.env,
        });
      } else if (task === 'billing-dunning') {
        result = await runBillingDunningAgent(store, { env: process.env });
      } else if (task === 'fulfill-tenant') {
        result = await fulfillClientTenant(store, { ...body, env: process.env });
      } else {
        return sendJson(res, 400, {
          ok: false,
          error: `Unknown cloud agent task '${task}'. Supported: autonomous-cycle, leads-scout, leads-fixture, previews, outreach, send-emails, billing-dunning, fulfill-tenant.`,
        });
      }

      await saveStore(store, process.env);
      return sendJson(res, 200, { ok: true, task, result });
    }

    // 13. POST /api/sync-files
    if (pathname === '/api/sync-files' && method === 'POST') {
      const now = new Date().toISOString();
      store.meta.lastSyncAt = now;
      await saveStore(store, process.env);
      return sendJson(res, 200, {
        ok: true,
        storageMode: getStorageMode(process.env),
        totalLeads: store.leads.length,
        totalOutbox: store.outbox.length,
        totalPreviews: Object.keys(store.previews || {}).length,
        totalTenants: Object.keys(store.tenants || {}).length,
        syncedAt: now,
      });
    }

    // --- TENANTS (Live Production Client Websites & AI Receptionists) ---
    if (pathname === '/api/tenants' && method === 'GET') {
      const items = Object.values(store.tenants || {});
      return sendJson(res, 200, { items, count: items.length });
    }

    if (pathname === '/api/tenants/fulfill' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
      const fulfilled = await fulfillClientTenant(store, { ...body, env: process.env });
      await saveStore(store, process.env);
      return sendJson(res, 201, fulfilled);
    }

    // --- LEADS ---
    if (pathname === '/api/leads' && method === 'GET') {
      return sendJson(res, 200, { items: store.leads, count: store.leads.length });
    }

    if (pathname === '/api/leads' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
      const incoming = Array.isArray(body) ? body : Array.isArray(body.leads) ? body.leads : [body];
      const upserted = [];
      for (const raw of incoming) {
        if (!raw || typeof raw !== 'object') continue;
        const lead = normalizeLead(raw, store);
        const idx = store.leads.findIndex((l) => l.id === lead.id || l.slug === lead.slug);
        if (idx === -1) store.leads.unshift(lead);
        else store.leads[idx] = { ...store.leads[idx], ...lead, id: store.leads[idx].id };
        upserted.push(lead);
      }
      pushEvent(store, {
        type: 'lead',
        source: 'api',
        severity: 'info',
        message: `Upserted ${upserted.length} trade lead(s) (${upserted[0]?.businessName || 'batch'}).`,
      });
      await saveStore(store, process.env);
      return sendJson(res, 201, { ok: true, count: upserted.length, items: upserted, item: upserted[0] || null });
    }

    if (pathname.startsWith('/api/leads/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/leads/'.length));
      const idx = store.leads.findIndex((l) => l.id === id || l.slug === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Lead not found' });
      const { body: patch } = await readRawAndJsonBody(req);
      const updated = {
        ...store.leads[idx],
        ...patch,
        id: store.leads[idx].id,
        updatedAt: new Date().toISOString(),
      };
      if (updated.entityType !== 'corporate_ltd') updated.email = null;
      store.leads[idx] = updated;
      await saveStore(store, process.env);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- OUTBOX ---
    if (pathname === '/api/outbox' && method === 'GET') {
      return sendJson(res, 200, { items: store.outbox, count: store.outbox.length });
    }

    if (pathname === '/api/outbox' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
      const incoming = Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : [body];
      const created = [];
      for (const raw of incoming) {
        if (!raw || typeof raw !== 'object') continue;
        const item = normalizeOutboxItem(store, raw);
        const idx = store.outbox.findIndex((o) => o.id === item.id || o.slug === item.slug);
        if (idx === -1) store.outbox.unshift(item);
        else store.outbox[idx] = { ...store.outbox[idx], ...item, id: store.outbox[idx].id };
        created.push(item);
      }
      await saveStore(store, process.env);
      return sendJson(res, 201, { ok: true, count: created.length, items: created, item: created[0] || null });
    }

    if (pathname.endsWith('/send') && pathname.startsWith('/api/outbox/') && method === 'POST') {
      const id = decodeURIComponent(pathname.slice('/api/outbox/'.length, -'/send'.length));
      const sent = await sendSingleOutboxEmail(store, id, { env: process.env });
      await saveStore(store, process.env);
      return sendJson(res, sent.ok ? 200 : 400, sent);
    }

    if (pathname.startsWith('/api/outbox/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/outbox/'.length));
      const idx = store.outbox.findIndex((o) => o.id === id || o.slug === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Outbox item not found' });
      const { body: patch } = await readRawAndJsonBody(req);
      if (patch.status && !VALID_OUTBOX_STATUSES.has(patch.status)) {
        return sendJson(res, 400, { ok: false, error: `Invalid status '${patch.status}'.` });
      }
      const existing = store.outbox[idx];
      const updated = { ...existing, ...patch, id: existing.id, updatedAt: new Date().toISOString() };
      if (patch.status === 'sent' && !updated.sentAt) updated.sentAt = new Date().toISOString();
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
          reason: patch.optOutReason || 'Marked opted-out from Outbox',
          source: 'outbox_action',
          createdAt: new Date().toISOString(),
        });
        enforceSuppressionAcrossOutbox(store);
      }

      await saveStore(store, process.env);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- SUPPRESSION ---
    if (pathname === '/api/suppression' && method === 'GET') {
      return sendJson(res, 200, { items: store.suppression, count: store.suppression.length });
    }

    if (pathname === '/api/suppression' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
      if (!body.email && !body.slug && !body.businessName && !body.leadId) {
        return sendJson(res, 400, { ok: false, error: 'Provide businessName, email, slug, or leadId.' });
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
      await saveStore(store, process.env);
      return sendJson(res, 201, { ok: true, item: entry, suppressedOutboxCount });
    }

    if (pathname.startsWith('/api/suppression/') && method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/suppression/'.length));
      const idx = store.suppression.findIndex((s) => s.id === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Suppression entry not found' });
      const [removed] = store.suppression.splice(idx, 1);
      await saveStore(store, process.env);
      return sendJson(res, 200, { ok: true, removed });
    }

    // --- STUDIO BUILD SUBMISSIONS ---
    if (pathname === '/api/submissions' && method === 'GET') {
      return sendJson(res, 200, { items: store.submissions, count: store.submissions.length });
    }

    if (pathname === '/api/submissions' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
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
        trade: body.trade || body.category || 'Plumbing & Heating',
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
      await saveStore(store, process.env);

      void sendTelegramAlert(
        `🎨 *New Vision Studio Build Brief (${submission.id})*\n` +
          `Business: *${submission.businessName}* (${submission.city})\n` +
          `Plan: ${submission.plan.toUpperCase()} (£${submission.monthlyGbp}/mo) · Template: \`${submission.templateId}\`\n` +
          `Contact: \`${submission.contactEmail || submission.whatsapp || 'N/A'}\``,
        {
          replyMarkup: {
            inline_keyboard: [[{ text: '🚀 1-Tap Fulfill Live Site', callback_data: `fulfill:${submission.id}` }]],
          },
          env: process.env,
        }
      );

      return sendJson(res, 201, { ok: true, item: submission, receiptId: submission.id });
    }

    if (pathname.startsWith('/api/submissions/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/submissions/'.length));
      const idx = store.submissions.findIndex((s) => s.id === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Submission not found' });
      const { body: patch } = await readRawAndJsonBody(req);
      if (patch.status && !VALID_SUBMISSION_STATUSES.has(patch.status)) {
        return sendJson(res, 400, { ok: false, error: `Invalid status '${patch.status}'.` });
      }
      const updated = {
        ...store.submissions[idx],
        ...patch,
        id: store.submissions[idx].id,
        updatedAt: new Date().toISOString(),
      };
      store.submissions[idx] = updated;

      if (patch.status === 'live') {
        await fulfillClientTenant(store, { submissionId: updated.id, env: process.env });
      }

      await saveStore(store, process.env);
      return sendJson(res, 200, { ok: true, item: updated });
    }

    // --- GBP INVOICES ---
    if (pathname === '/api/invoices' && method === 'GET') {
      return sendJson(res, 200, { items: store.invoices, count: store.invoices.length });
    }

    if (pathname === '/api/invoices' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
      const invoice = createCloudInvoiceRecord(store, body, process.env);
      if (body.sendEmailNow && invoice.clientEmail) {
        await emailInvoiceOrReceipt(invoice, { isReceipt: invoice.status === 'paid', env: process.env });
      }
      await saveStore(store, process.env);
      return sendJson(res, 201, { ok: true, item: invoice });
    }

    if (pathname.endsWith('/send') && pathname.startsWith('/api/invoices/') && method === 'POST') {
      const id = decodeURIComponent(pathname.slice('/api/invoices/'.length, -'/send'.length));
      const inv = store.invoices.find((i) => i.id === id || i.invoiceNumber === id);
      if (!inv) return sendJson(res, 404, { ok: false, error: 'Invoice not found' });
      const sent = await emailInvoiceOrReceipt(inv, { isReceipt: inv.status === 'paid', env: process.env });
      if (sent.ok && inv.status === 'draft') inv.status = 'sent';
      await saveStore(store, process.env);
      return sendJson(res, sent.ok ? 200 : 400, { ok: sent.ok, item: inv, delivery: sent });
    }

    if (pathname.startsWith('/api/invoices/') && method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/invoices/'.length));
      const idx = store.invoices.findIndex((i) => i.id === id || i.invoiceNumber === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, error: 'Invoice not found' });
      const { body: patch } = await readRawAndJsonBody(req);
      if (patch.status && !VALID_INVOICE_STATUSES.has(patch.status)) {
        return sendJson(res, 400, { ok: false, error: `Invalid invoice status '${patch.status}'.` });
      }

      if (patch.status === 'paid' && store.invoices[idx].status !== 'paid') {
        Object.assign(store.invoices[idx], patch);
        const settled = await markInvoicePaidAndFulfill(store, store.invoices[idx].id, { env: process.env });
        await saveStore(store, process.env);
        return sendJson(res, 200, { ok: true, item: settled.invoice, fulfilled: settled.fulfilled });
      }

      store.invoices[idx] = { ...store.invoices[idx], ...patch, id: store.invoices[idx].id };
      await saveStore(store, process.env);
      return sendJson(res, 200, { ok: true, item: store.invoices[idx] });
    }

    // --- EVENTS ---
    if (pathname === '/api/events' && method === 'GET') {
      const limit = Math.min(250, Math.max(1, Number(searchParams.get('limit') || 100)));
      return sendJson(res, 200, { items: store.events.slice(0, limit), count: store.events.length });
    }

    if (pathname === '/api/events' && method === 'POST') {
      const { body } = await readRawAndJsonBody(req);
      const entry = pushEvent(store, {
        type: body.type || 'telemetry',
        source: body.source || 'web-client',
        severity: body.severity || body.level || 'info',
        message: body.message || `${body.type || 'event'} (${body.slug || body.businessName || 'client'})`,
        meta: body.meta || null,
      });
      await saveStore(store, process.env);
      return sendJson(res, 201, { ok: true, item: entry });
    }

    return sendJson(res, 404, { ok: false, error: `Route not found: ${method} ${pathname}` });
  } catch (err) {
    console.error('[api/ops] Unhandled cloud handler error:', err);
    return sendJson(res, 500, { ok: false, error: err?.message || 'Internal Cloud Server Error' });
  }
}
