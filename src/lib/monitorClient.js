import Dexie from 'dexie';

function resolveMonitorBaseUrl() {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MONITOR_API_URL) {
    return import.meta.env.VITE_MONITOR_API_URL;
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:4310/api';
    }
    return '/api';
  }
  return 'http://localhost:4310/api';
}

const DEFAULT_BASE_URL = resolveMonitorBaseUrl();

const STUDIO_LS_KEY = 'aiv_studio_submissions';
const PASSCODE_LS_KEY = 'aiv_ops_passcode';
const FETCH_TIMEOUT_MS = 3500;

export function getOpsPasscode() {
  try {
    return localStorage.getItem(PASSCODE_LS_KEY) || '';
  } catch {
    return '';
  }
}

export function setOpsPasscode(code) {
  try {
    const clean = String(code || '').trim();
    if (clean) {
      localStorage.setItem(PASSCODE_LS_KEY, clean);
    } else {
      localStorage.removeItem(PASSCODE_LS_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export const SKRILL_ACCOUNT_EMAIL = 'samukeliso.mayabane@gmail.com';

// --- Offline default dataset: clean production empty state (no fake data) ---
const SEED_DATA = { leads: [], outbox: [], suppression: [], submissions: [], invoices: [], events: [] };

// --- IndexedDB (Dexie) Store for Seamless Static/Offline Fallback ---
const opsDb = new Dexie('AIVanguardOpsDB');
opsDb.version(1).stores({
  leads: 'id, slug, stage',
  outbox: 'id, slug, status',
  suppression: 'id, slug, email',
  submissions: 'id, status',
  invoices: 'id, invoiceNumber, status',
  events: 'id, timestamp',
  meta: 'key',
});

let seededPromise = null;
let currentMode = 'local'; // 'live' | 'local'

function makeLocalId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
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

async function ensureLocalSeeded() {
  if (!seededPromise) {
    seededPromise = (async () => {
      try {
        const seededFlag = await opsDb.meta.get('seeded_v2');
        if (!seededFlag) {
          await opsDb.transaction(
            'rw',
            opsDb.leads,
            opsDb.outbox,
            opsDb.suppression,
            opsDb.submissions,
            opsDb.invoices,
            opsDb.events,
            opsDb.meta,
            async () => {
              // One-time purge of the legacy demo dataset that older builds seeded into IndexedDB.
              await opsDb.leads.bulkDelete(['lead-manchester-boiler', 'lead-dublin-spark', 'lead-bristol-apex', 'lead-leeds-rapid', 'lead-birmingham-coolair']);
              await opsDb.outbox.bulkDelete(['out-manchester-boiler', 'out-dublin-spark', 'out-bristol-apex', 'out-leeds-rapid', 'out-birmingham-coolair']);
              await opsDb.suppression.bulkDelete(['sup-example-01']);
              await opsDb.submissions.bulkDelete(['SUB-2026-0104', 'SUB-2026-0105']);
              await opsDb.invoices.bulkDelete(['inv-trd-0101', 'inv-trd-0102', 'inv-csv-0042']);
              await opsDb.events.bulkDelete(['evt-001', 'evt-002', 'evt-003', 'evt-004']);
              await opsDb.leads.bulkPut(SEED_DATA.leads);
              await opsDb.outbox.bulkPut(SEED_DATA.outbox);
              await opsDb.suppression.bulkPut(SEED_DATA.suppression);
              await opsDb.submissions.bulkPut(SEED_DATA.submissions);
              await opsDb.invoices.bulkPut(SEED_DATA.invoices);
              await opsDb.events.bulkPut(SEED_DATA.events);
              await opsDb.meta.put({
                key: 'seeded_v2',
                seededAt: new Date().toISOString(),
                lastSyncAt: new Date().toISOString(),
                lastAgentRuns: {},
              });
            }
          );
        }
      } catch (err) {
        console.warn('[monitorClient] IndexedDB init warning:', err?.message || err);
      }
    })();
  }
  return seededPromise;
}

function readLocalStorageStudioSubmissions() {
  try {
    const raw = localStorage.getItem(STUDIO_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : [];
    return arr.map((item, idx) => {
      const plan = item.plan === 'growth' ? 'growth' : 'starter';
      const businessName = item.businessName || item.business?.name || `Studio Brief #${idx + 1}`;
      return {
        id: item.id || item.receiptId || `SUB-LS-${idx + 1}`,
        templateId: item.templateId || 'tpl-001',
        templateName: item.templateName || item.templateId || 'Vision Studio Template',
        businessName,
        slug: item.slug || slugify(businessName),
        trade: item.trade || item.category || 'Trades & Local Services',
        city: item.city || 'UK',
        postcodeArea: item.postcodeArea || '',
        ownerName: item.ownerName || item.contactName || '',
        contactEmail: item.contactEmail || item.email || '',
        whatsapp: item.whatsapp || item.phone || '',
        plan,
        monthlyGbp: Number(item.monthlyGbp || (plan === 'growth' ? 249 : 149)),
        status: item.status || 'new',
        customNote: item.customNote || item.notes || '',
        customizations: item.customizations || {},
        aiConfig: item.aiConfig || {},
        source: 'localStorage',
        createdAt: item.createdAt || item.submittedAt || new Date().toISOString(),
        updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}

function mergeStudioSubmissions(baseList) {
  const lsItems = readLocalStorageStudioSubmissions();
  if (lsItems.length === 0) return baseList;
  const seen = new Set(baseList.map((s) => s.id));
  const merged = [...baseList];
  for (const item of lsItems) {
    if (!seen.has(item.id)) {
      merged.unshift(item);
      seen.add(item.id);
    }
  }
  return merged.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

async function apiFetch(endpoint, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || FETCH_TIMEOUT_MS);
  try {
    const passcode = getOpsPasscode();
    const res = await fetch(`${DEFAULT_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(passcode ? { 'X-Ops-Passcode': passcode } : {}),
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && data.error === 'PASSCODE_REQUIRED') {
      currentMode = 'live';
      const authErr = new Error('PASSCODE_REQUIRED');
      authErr.status = 401;
      authErr.code = 'PASSCODE_REQUIRED';
      authErr.isAuthError = true;
      throw authErr;
    }
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    currentMode = 'live';
    return data;
  } catch (err) {
    if (err.isAuthError) {
      throw err;
    }
    if (err.name === 'AbortError' || err instanceof TypeError || /Failed to fetch|NetworkError/i.test(err.message)) {
      currentMode = 'local';
      const offlineErr = new Error('BACKEND_OFFLINE');
      offlineErr.isOffline = true;
      throw offlineErr;
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

async function computeLocalOverview() {
  await ensureLocalSeeded();
  const [leads, outbox, suppression, dbSubmissions, invoices] = await Promise.all([
    opsDb.leads.toArray(),
    opsDb.outbox.toArray(),
    opsDb.suppression.toArray(),
    opsDb.submissions.toArray(),
    opsDb.invoices.toArray(),
  ]);
  const submissions = mergeStudioSubmissions(dbSubmissions);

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
    } else if (inv.status === 'overdue') {
      overdueGbp += amount;
      pendingGbp += amount;
      bucket.pendingGbp += amount;
    } else {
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
    { stage: 'engaged', label: 'Replied / Studio Brief', count: Math.max(outreachReplied, submissions.length) },
    { stage: 'paid', label: 'Paying Clients', count: paidClients },
  ];

  const monthNames = ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'];
  const baseMrr = mrrGbp;
  const pipelineBoost = submissions.length * 149;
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
    studioSubmissions: submissions.length,
    suppressedCount: suppression.length,
    collectedGbp,
    pendingGbp,
    overdueGbp,
    mrrGbp,
    projectedAnnualGbp: mrrGbp * 12,
    activeStandingOrders,
    funnelStages,
    revenueByService: [serviceBuckets.trades, serviceBuckets.csv],
    monthlyForecast,
    lastSyncAt: new Date().toISOString(),
  };
}

async function addLocalEvent({ type = 'telemetry', source = 'browser-ops', severity = 'info', message }) {
  await ensureLocalSeeded();
  const entry = {
    id: makeLocalId('evt'),
    type,
    source,
    severity,
    message,
    timestamp: new Date().toISOString(),
  };
  await opsDb.events.put(entry);
  return entry;
}

export function getMonitorMode() {
  return currentMode;
}

export function getMonitorBaseUrl() {
  return DEFAULT_BASE_URL;
}

export async function checkConnection() {
  try {
    const health = await apiFetch('/health', { timeoutMs: 1800 });
    currentMode = 'live';
    return { mode: 'live', baseUrl: DEFAULT_BASE_URL, health };
  } catch {
    currentMode = 'local';
    await ensureLocalSeeded();
    return { mode: 'local', baseUrl: DEFAULT_BASE_URL, health: null };
  }
}

export async function getOverview() {
  try {
    return await apiFetch('/overview');
  } catch (err) {
    if (!err.isOffline) throw err;
    return computeLocalOverview();
  }
}

export async function getServicesStatus() {
  try {
    return await apiFetch('/services/status', { timeoutMs: 3500 });
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const meta = (await opsDb.meta.get('seeded_v2')) || {};
    return {
      checkedAt: new Date().toISOString(),
      monitorApi: {
        name: 'Monitor API Server',
        online: false,
        port: 4310,
        uptimeSeconds: 0,
        detail: 'Offline — using Local Browser Mode (IndexedDB)',
      },
      receptionistBot: {
        name: 'Python AI Receptionist',
        url: 'http://localhost:8000/health',
        online: false,
        latencyMs: 0,
        detail: 'Start locally or connect backend :4310',
      },
      ollama: {
        name: 'Local Ollama LLM',
        url: 'http://localhost:11434/api/tags',
        online: false,
        latencyMs: 0,
        modelsCount: 0,
        models: [],
        detail: 'Unavailable in static browser mode',
      },
      llmKeys: {
        GEMINI_API_KEY: false,
        GROQ_API_KEY: false,
        OPENROUTER_API_KEY: false,
        HF_TOKEN: false,
        COMPANIES_HOUSE_API_KEY: false,
      },
      configuredProvidersCount: 0,
      lastAgentRuns: meta.lastAgentRuns || {},
    };
  }
}

export async function getLeads() {
  try {
    const res = await apiFetch('/leads');
    return res.items || [];
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    return opsDb.leads.toArray();
  }
}

export async function createLead(payload) {
  try {
    const res = await apiFetch('/leads', { method: 'POST', body: JSON.stringify(payload) });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const slug = payload.slug || slugify(payload.businessName);
    const estimatedAnnualGbp = Number(payload.estimatedAnnualGbp || 110000);
    const entityType = payload.entityType === 'corporate_ltd' ? 'corporate_ltd' : 'sole_trader';
    const item = {
      id: makeLocalId('lead'),
      slug,
      businessName: payload.businessName || 'New Trade Lead',
      trade: payload.trade || 'Plumbing & Heating',
      sicCode: payload.sicCode || '43220',
      city: payload.city || 'Manchester',
      country: payload.country || 'UK',
      postcodeArea: payload.postcodeArea || '',
      entityType,
      companyNumber: payload.companyNumber || null,
      estimatedAnnualGbp,
      revenueBand: estimatedAnnualGbp >= 8000 && estimatedAnnualGbp <= 400000 ? '£8k–£400k' : 'Outside Band',
      inTargetBand: estimatedAnnualGbp >= 8000 && estimatedAnnualGbp <= 400000,
      gapScore: Number(payload.gapScore || 85),
      gapBadge: payload.gapBadge || 'No Website',
      gapReasons: payload.gapReasons || ['no_website', 'no_ai_receptionist'],
      website: payload.website || null,
      phone: payload.phone || '',
      whatsapp: payload.whatsapp || '',
      email: entityType === 'corporate_ltd' ? payload.email || null : null,
      templateId: payload.templateId || 'tpl-001',
      previewUrl: `/sites/${slug}`,
      previewLive: false,
      stage: 'qualified',
      notes: payload.notes || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await opsDb.leads.put(item);
    await addLocalEvent({ type: 'lead', message: `Added lead ${item.businessName} (Local Browser Mode).` });
    return item;
  }
}

export async function updateLead(id, patch) {
  try {
    const res = await apiFetch(`/leads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const existing = await opsDb.leads.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    await opsDb.leads.put(updated);
    await addLocalEvent({ type: 'lead', message: `Updated ${updated.businessName} → ${updated.stage}.` });
    return updated;
  }
}

export async function getOutbox() {
  try {
    const res = await apiFetch('/outbox');
    return res.items || [];
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    return opsDb.outbox.toArray();
  }
}

/**
 * Manually log real outreach (email / DM / WhatsApp) so Emails Sent & Responses KPIs track reality.
 * payload: { businessName, channel: 'b2bEmail'|'facebookDm'|'instagramDm'|'whatsappMsg', contact, notes, status }
 */
export async function logOutreach(payload = {}) {
  const businessName = String(payload.businessName || '').trim() || 'Unnamed Prospect';
  const now = new Date().toISOString();
  const status = ['sent', 'replied', 'booked'].includes(payload.status) ? payload.status : 'sent';
  const unique = Math.random().toString(36).slice(2, 8);
  const slug = `${slugify(businessName) || 'prospect'}-${unique}`;
  const item = {
    id: `out-${slug}`,
    slug,
    businessName,
    city: payload.city || '',
    trade: payload.trade || '',
    entityType: payload.entityType || 'corporate_ltd',
    status,
    preferredChannel: payload.channel || 'b2bEmail',
    manualLog: true,
    contact: payload.contact || '',
    notes: payload.notes || '',
    sentAt: now,
  };
  try {
    const res = await apiFetch('/outbox', { method: 'POST', body: JSON.stringify(item) });
    return res.item || item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const local = { ...item, leadId: `lead-${slug}`, updatedAt: now };
    await opsDb.outbox.put(local);
    await addLocalEvent({ type: 'outreach', message: `Logged ${status === 'sent' ? 'outreach' : status} for ${businessName}.` });
    return local;
  }
}

export async function updateOutboxItem(id, patch) {
  try {
    const res = await apiFetch(`/outbox/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const existing = await opsDb.outbox.get(id);
    if (!existing) return null;
    const updated = {
      ...existing,
      ...patch,
      sentAt: patch.status === 'sent' && !existing.sentAt ? new Date().toISOString() : existing.sentAt,
      updatedAt: new Date().toISOString(),
    };
    await opsDb.outbox.put(updated);
    if (patch.status === 'opted_out') {
      await addSuppression({
        leadId: updated.leadId,
        slug: updated.slug,
        businessName: updated.businessName,
        email: updated.b2bEmail?.to || null,
        reason: 'Marked opted-out from HITL Outbox',
      });
    } else {
      await addLocalEvent({
        type: 'outreach',
        message: `Outbox [${updated.businessName}] → ${updated.status}.`,
      });
    }
    return updated;
  }
}

export async function getSuppression() {
  try {
    const res = await apiFetch('/suppression');
    return res.items || [];
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    return opsDb.suppression.toArray();
  }
}

export async function addSuppression(entry) {
  try {
    const res = await apiFetch('/suppression', {
      method: 'POST',
      body: JSON.stringify(entry),
    });
    return res;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const item = {
      id: makeLocalId('sup'),
      leadId: entry.leadId || null,
      slug: entry.slug || (entry.businessName ? slugify(entry.businessName) : null),
      businessName: entry.businessName || entry.email || entry.slug,
      email: entry.email || null,
      reason: entry.reason || 'GDPR/PECR Global Do-Not-Contact',
      source: 'browser_ops',
      createdAt: new Date().toISOString(),
    };
    await opsDb.suppression.put(item);

    // Auto-suppress matching outbox items in IndexedDB
    const outbox = await opsDb.outbox.toArray();
    let count = 0;
    for (const o of outbox) {
      const match =
        (item.slug && normalizeStr(o.slug) === normalizeStr(item.slug)) ||
        (item.email && normalizeStr(o.b2bEmail?.to) === normalizeStr(item.email)) ||
        (item.businessName && normalizeStr(o.businessName) === normalizeStr(item.businessName));
      if (match && o.status !== 'opted_out') {
        await opsDb.outbox.put({ ...o, status: 'opted_out', updatedAt: new Date().toISOString() });
        count += 1;
      }
    }
    await addLocalEvent({
      type: 'compliance',
      severity: 'warning',
      message: `Suppressed "${item.businessName}" (auto-opted-out ${count} outbox item(s)).`,
    });
    return { ok: true, item, suppressedOutboxCount: count };
  }
}

export async function removeSuppression(id) {
  try {
    return await apiFetch(`/suppression/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    await opsDb.suppression.delete(id);
    await addLocalEvent({ type: 'compliance', message: `Removed suppression entry ${id}.` });
    return { ok: true };
  }
}

export async function getSubmissions() {
  try {
    const res = await apiFetch('/submissions');
    return mergeStudioSubmissions(res.items || []);
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const items = await opsDb.submissions.toArray();
    return mergeStudioSubmissions(items);
  }
}

export async function updateSubmission(id, patch) {
  try {
    const res = await apiFetch(`/submissions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    let existing = await opsDb.submissions.get(id);
    if (!existing) {
      const lsMatch = readLocalStorageStudioSubmissions().find((s) => s.id === id);
      if (lsMatch) existing = lsMatch;
    }
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    await opsDb.submissions.put(updated);
    await addLocalEvent({
      type: 'studio_submission',
      message: `Studio Brief ${updated.id} (${updated.businessName}) → ${updated.status}.`,
    });
    return updated;
  }
}

export async function getInvoices() {
  try {
    const res = await apiFetch('/invoices');
    return res.items || [];
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const list = await opsDb.invoices.toArray();
    return list.sort((a, b) => new Date(b.issuedAt || 0) - new Date(a.issuedAt || 0));
  }
}

export async function createInvoice(payload) {
  try {
    const res = await apiFetch('/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const service = payload.service === 'csv' ? 'csv' : 'trades';
    const plan = service === 'csv' ? 'sprint' : payload.plan === 'growth' ? 'growth' : 'starter';
    const existing = await opsDb.invoices.toArray();
    const prefix = service === 'csv' ? 'AIV-CSV' : 'AIV-TRD';
    const invoiceNumber =
      payload.invoiceNumber ||
      `${prefix}-${new Date().getFullYear()}-${String(existing.length + 105).padStart(4, '0')}`;
    const amountGbp = Number(payload.amountGbp || (service === 'csv' ? 160 : plan === 'growth' ? 249 : 149));
    const recurring = service === 'trades';
    const now = new Date();
    const invoice = {
      id: makeLocalId('inv'),
      invoiceNumber,
      service,
      plan,
      description:
        payload.description ||
        (service === 'csv'
          ? '48-Hour CSV-to-Dashboard Sprint — Executive ECharts Analytics Deployment'
          : plan === 'growth'
            ? 'AI Vanguard Trades — Growth Plan (£249/mo)'
            : 'AI Vanguard Trades — Starter Plan (£149/mo, £0 Setup Promo)'),
      clientName: payload.clientName || 'Trade Client Ltd',
      clientEmail: payload.clientEmail || '',
      amountGbp,
      currency: 'GBP',
      recurring,
      billingCycle: recurring ? 'monthly' : 'one-off',
      paymentMethod: payload.paymentMethod === 'skrill' ? 'skrill' : 'bank_transfer',
      bankDetails: {
        accountName: 'AI Vanguard',
        reference: invoiceNumber,
        rail: recurring ? 'UK Faster Payments / Standing Order' : 'UK Faster Payments / BACS',
      },
      skrillEmail: SKRILL_ACCOUNT_EMAIL,
      skrillRef: service === 'csv' ? 'AIV-SPRINT-160' : plan === 'growth' ? 'AIV-TRD-249' : 'AIV-TRD-149',
      status: payload.status || 'draft',
      standingOrderActive: Boolean(payload.standingOrderActive),
      issuedAt: now.toISOString(),
      dueAt: new Date(now.getTime() + 7 * 86400 * 1000).toISOString(),
      paidAt: payload.status === 'paid' ? now.toISOString() : null,
      nextRenewalDate: recurring ? new Date(now.getTime() + 30 * 86400 * 1000).toISOString().slice(0, 10) : null,
      notes: payload.notes || '',
    };
    await opsDb.invoices.put(invoice);
    await addLocalEvent({
      type: 'invoice',
      message: `Created GBP invoice ${invoice.invoiceNumber} (£${invoice.amountGbp}) for ${invoice.clientName}.`,
    });
    return invoice;
  }
}

export async function updateInvoice(id, patch) {
  try {
    const res = await apiFetch(`/invoices/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const existing = await opsDb.invoices.get(id);
    if (!existing) return null;
    const updated = {
      ...existing,
      ...patch,
      paidAt: patch.status === 'paid' && !existing.paidAt ? new Date().toISOString() : existing.paidAt,
    };
    await opsDb.invoices.put(updated);
    await addLocalEvent({
      type: patch.status === 'paid' ? 'payment' : 'invoice',
      severity: patch.status === 'paid' ? 'success' : 'info',
      message: `Invoice ${updated.invoiceNumber} (£${updated.amountGbp}) → ${updated.status.toUpperCase()}.`,
    });
    return updated;
  }
}

export async function getEvents() {
  try {
    const res = await apiFetch('/events?limit=100');
    return res.items || [];
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const list = await opsDb.events.toArray();
    return list.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)).slice(0, 100);
  }
}

export async function runAgentTask(task, options = {}) {
  try {
    return await apiFetch('/agents/run', {
      method: 'POST',
      body: JSON.stringify({ task, ...options }),
      timeoutMs: 45000,
    });
  } catch (err) {
    if (!err.isOffline) throw err;
    await addLocalEvent({
      type: 'agent_run',
      severity: 'warning',
      message: `Task "${task}" requires Cloud API (/api) or local Monitor API (:4310).`,
    });
    return {
      ok: false,
      offline: true,
      task,
      error: 'Offline Browser Mode — connect to the internet or run `npm run ops:server` locally.',
    };
  }
}

export async function sendOutboxEmail(idOrSlug) {
  return apiFetch(`/outbox/${encodeURIComponent(idOrSlug)}/send`, {
    method: 'POST',
    timeoutMs: 15000,
  });
}

export async function fulfillTenant(payload) {
  return apiFetch('/tenants/fulfill', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 20000,
  });
}

export async function emailInvoiceNow(idOrNumber) {
  return apiFetch(`/invoices/${encodeURIComponent(idOrNumber)}/send`, {
    method: 'POST',
    timeoutMs: 15000,
  });
}

export async function syncCliData() {
  try {
    return await apiFetch('/sync-files', { method: 'POST' });
  } catch (err) {
    if (!err.isOffline) throw err;
    const lsCount = readLocalStorageStudioSubmissions().length;
    await addLocalEvent({
      type: 'sync',
      severity: 'info',
      message: `Refreshed Local Browser Mode store (${lsCount} localStorage Vision Studio brief(s) merged).`,
    });
    return {
      ok: true,
      offline: true,
      message: `Refreshed browser store (${lsCount} local Studio briefs checked).`,
    };
  }
}

export async function exportBackupJson() {
  const [overview, leads, outbox, suppression, submissions, invoices, events] = await Promise.all([
    getOverview(),
    getLeads(),
    getOutbox(),
    getSuppression(),
    getSubmissions(),
    getInvoices(),
    getEvents(),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    mode: currentMode,
    currency: 'GBP',
    overview,
    leads,
    outbox,
    suppression,
    submissions,
    invoices,
    events,
  };
}
