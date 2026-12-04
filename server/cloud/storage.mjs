/**
 * AI Vanguard — Persistent Cloud Storage Engine (v2.0)
 *
 * Zero-cost to scale-ready storage drivers:
 *   1. Upstash Redis / Vercel KV REST (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`
 *      or `KV_REST_API_URL` + `KV_REST_API_TOKEN`) — £0/mo persistent serverless state
 *   2. Supabase Postgres REST (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`) — £0/mo relational scale tier
 *   3. Local JSON File (`server/data/store.json` when `USE_LOCAL_DISK_STORE=1`)
 *   4. Ephemeral Warm Memory fallback (safe on read-only Vercel Lambda filesystems when unconfigured)
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const STORE_VERSION = '2.0.0';
export const STORE_KEY = 'aivanguard:ops:store:v2';
const LEGACY_STORE_KEY = 'aivanguard:ops:store:v1';
export const MAX_EVENTS = 250;

let memoryStore = null;

export function makeId(prefix = 'id') {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function normalizeStr(val) {
  return String(val || '').trim().toLowerCase();
}

export function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 64);
}

export function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

export function defaultStore() {
  return {
    meta: {
      version: STORE_VERSION,
      currency: 'GBP',
      autonomyEnabled: true,
      cityCursor: 0,
      dailyEmailLog: {
        date: todayIsoDate(),
        sentCount: 0,
      },
      lastSyncAt: new Date().toISOString(),
      lastAutonomousCycleAt: null,
      lastAgentRuns: {},
    },
    leads: [],
    previews: {},
    tenants: {},
    bookings: [],
    outbox: [],
    suppression: [],
    submissions: [],
    invoices: [],
    events: [],
  };
}

export function normalizeStoreShape(parsed) {
  if (!parsed || typeof parsed !== 'object') return defaultStore();
  const base = defaultStore();
  const rawMeta = parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {};
  const today = todayIsoDate();
  const rawDaily = rawMeta.dailyEmailLog && typeof rawMeta.dailyEmailLog === 'object'
    ? rawMeta.dailyEmailLog
    : { date: today, sentCount: 0 };

  return {
    meta: {
      ...base.meta,
      ...rawMeta,
      version: STORE_VERSION,
      currency: 'GBP',
      dailyEmailLog:
        rawDaily.date === today
          ? { date: today, sentCount: Number(rawDaily.sentCount || 0) }
          : { date: today, sentCount: 0 },
      lastAgentRuns: rawMeta.lastAgentRuns && typeof rawMeta.lastAgentRuns === 'object'
        ? rawMeta.lastAgentRuns
        : {},
    },
    leads: Array.isArray(parsed.leads) ? parsed.leads : [],
    previews: parsed.previews && typeof parsed.previews === 'object' && !Array.isArray(parsed.previews)
      ? parsed.previews
      : {},
    tenants: parsed.tenants && typeof parsed.tenants === 'object' && !Array.isArray(parsed.tenants)
      ? parsed.tenants
      : {},
    bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
    outbox: Array.isArray(parsed.outbox) ? parsed.outbox : [],
    suppression: Array.isArray(parsed.suppression) ? parsed.suppression : [],
    submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
    invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
    events: Array.isArray(parsed.events) ? parsed.events.slice(0, MAX_EVENTS) : [],
  };
}

export function getRedisConfig(env = process.env) {
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '').trim();
  const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '').trim();
  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

export function getSupabaseConfig(env = process.env) {
  const url = (env.SUPABASE_URL || '').trim();
  const key = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (url && key) {
    return { url: url.replace(/\/+$/, ''), key };
  }
  return null;
}

export function getDiskStorePath(env = process.env) {
  if (env.USE_LOCAL_DISK_STORE === '1' || env.LOCAL_STORE_PATH) {
    return env.LOCAL_STORE_PATH || path.resolve(process.cwd(), 'server', 'data', 'store.json');
  }
  return null;
}

export function getStorageMode(env = process.env) {
  if (getRedisConfig(env)) return 'upstash-redis';
  if (getSupabaseConfig(env)) return 'supabase-postgres';
  if (getDiskStorePath(env)) return 'local-disk';
  return 'vercel-memory';
}

async function redisCommand(commandArgs, env = process.env) {
  const cfg = getRedisConfig(env);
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

async function supabaseLoad(env = process.env) {
  const cfg = getSupabaseConfig(env);
  if (!cfg) return null;
  const res = await fetch(
    `${cfg.url}/rest/v1/aiv_kv_store?key=eq.${encodeURIComponent(STORE_KEY)}&select=value&limit=1`,
    {
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
      },
    }
  );
  if (!res.ok) throw new Error(`Supabase HTTP ${res.status}`);
  const rows = await res.json();
  if (Array.isArray(rows) && rows[0]?.value) {
    return typeof rows[0].value === 'string' ? JSON.parse(rows[0].value) : rows[0].value;
  }
  return null;
}

async function supabaseSave(data, env = process.env) {
  const cfg = getSupabaseConfig(env);
  if (!cfg) return;
  const res = await fetch(`${cfg.url}/rest/v1/aiv_kv_store`, {
    method: 'POST',
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({
      key: STORE_KEY,
      value: data,
      updated_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) throw new Error(`Supabase write HTTP ${res.status}`);
}

export async function loadStore(env = process.env) {
  // 1. Upstash Redis / Vercel KV
  if (getRedisConfig(env)) {
    try {
      let raw = await redisCommand(['GET', STORE_KEY], env);
      if (!raw) {
        // Seamless automatic migration from v1 store key if present
        raw = await redisCommand(['GET', LEGACY_STORE_KEY], env);
      }
      if (raw) {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        memoryStore = normalizeStoreShape(parsed);
        return memoryStore;
      }
      const fresh = defaultStore();
      memoryStore = fresh;
      await redisCommand(['SET', STORE_KEY, JSON.stringify(fresh)], env);
      return memoryStore;
    } catch (err) {
      console.error('[cloud/storage] Redis read failed, falling back to warm memory:', err.message);
    }
  }

  // 2. Supabase Postgres REST
  if (getSupabaseConfig(env)) {
    try {
      const existing = await supabaseLoad(env);
      if (existing) {
        memoryStore = normalizeStoreShape(existing);
        return memoryStore;
      }
      const fresh = defaultStore();
      memoryStore = fresh;
      await supabaseSave(fresh, env);
      return memoryStore;
    } catch (err) {
      console.error('[cloud/storage] Supabase read failed, falling back to warm memory:', err.message);
    }
  }

  // 3. Local Disk Store (local monitor server or tests)
  const diskPath = getDiskStorePath(env);
  if (diskPath) {
    try {
      if (fs.existsSync(diskPath)) {
        const raw = fs.readFileSync(diskPath, 'utf8').replace(/^\uFEFF/, '');
        memoryStore = normalizeStoreShape(JSON.parse(raw));
        return memoryStore;
      }
      const fresh = defaultStore();
      saveDiskStoreSync(diskPath, fresh);
      memoryStore = fresh;
      return memoryStore;
    } catch (err) {
      console.error('[cloud/storage] Disk read failed:', err.message);
    }
  }

  // 4. Warm In-Memory Fallback
  if (!memoryStore) {
    memoryStore = defaultStore();
  }
  return normalizeStoreShape(memoryStore);
}

function saveDiskStoreSync(diskPath, data) {
  const dir = path.dirname(diskPath);
  fs.mkdirSync(dir, { recursive: true });
  const serialized = JSON.stringify(data, null, 2);
  const tmp = `${diskPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, serialized, 'utf8');
  try {
    fs.renameSync(tmp, diskPath);
  } catch {
    fs.writeFileSync(diskPath, serialized, 'utf8');
    try {
      fs.unlinkSync(tmp);
    } catch {
      // ignore
    }
  }
}

export async function saveStore(data, env = process.env) {
  const normalized = normalizeStoreShape(data);
  normalized.meta.lastSyncAt = new Date().toISOString();
  memoryStore = normalized;

  if (getRedisConfig(env)) {
    try {
      await redisCommand(['SET', STORE_KEY, JSON.stringify(normalized)], env);
      return;
    } catch (err) {
      console.error('[cloud/storage] Redis write failed:', err.message);
    }
  }

  if (getSupabaseConfig(env)) {
    try {
      await supabaseSave(normalized, env);
      return;
    } catch (err) {
      console.error('[cloud/storage] Supabase write failed:', err.message);
    }
  }

  const diskPath = getDiskStorePath(env);
  if (diskPath) {
    try {
      saveDiskStoreSync(diskPath, normalized);
    } catch (err) {
      console.error('[cloud/storage] Disk write failed:', err.message);
    }
  }
}

export function resetMemoryStoreForTests() {
  memoryStore = null;
}

export function pushEvent(
  store,
  { type = 'system', source = 'cloud-ops', severity = 'info', message, meta = null }
) {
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

export function isSuppressedRecord(store, record) {
  if (!record || !Array.isArray(store.suppression) || store.suppression.length === 0) return false;
  const rSlug = normalizeStr(record.slug);
  const rEmail = normalizeStr(record.email || record.contactEmail || record.b2bEmail?.to);
  const rName = normalizeStr(record.businessName);
  const rLeadId = normalizeStr(record.leadId || record.id);
  const rPhone = String(record.phone || record.whatsapp || '').replace(/\D+/g, '');

  return store.suppression.some((sup) => {
    const sSlug = normalizeStr(sup.slug);
    const sEmail = normalizeStr(sup.email);
    const sName = normalizeStr(sup.businessName);
    const sLeadId = normalizeStr(sup.leadId);
    const sPhone = String(sup.phone || '').replace(/\D+/g, '');
    return (
      (sSlug && rSlug && sSlug === rSlug) ||
      (sEmail && rEmail && sEmail === rEmail) ||
      (sName && rName && sName === rName) ||
      (sLeadId && rLeadId && sLeadId === rLeadId) ||
      (sPhone && sPhone.length >= 7 && rPhone && sPhone === rPhone)
    );
  });
}

export function enforceSuppressionAcrossOutbox(store) {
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
