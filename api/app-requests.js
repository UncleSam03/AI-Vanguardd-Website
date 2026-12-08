import fs from 'node:fs/promises';
import path from 'node:path';

const STORE_PATH = path.join('/tmp', 'ai-vanguard-app-requests.json');

const PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.VITE_FIREBASE_PROJECT_ID ||
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
  '';
const API_KEY =
  process.env.FIREBASE_API_KEY ||
  process.env.VITE_FIREBASE_API_KEY ||
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
  '';

function firestoreBaseUrl() {
  if (!PROJECT_ID) return '';
  const suffix = API_KEY ? `?key=${encodeURIComponent(API_KEY)}` : '';
  return `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/app_requests${suffix}`;
}

function toFirestoreFields(item) {
  return {
    fields: {
      id: { stringValue: String(item.id) },
      brandName: { stringValue: String(item.brandName || '') },
      ownerName: { stringValue: String(item.ownerName || '') },
      email: { stringValue: String(item.email || '') },
      phone: { stringValue: String(item.phone || '') },
      currency: { stringValue: String(item.currency || 'ZAR') },
      logoUrl: { stringValue: String(item.logoUrl || '') },
      primaryColor: { stringValue: String(item.primaryColor || '#111111') },
      accentColor: { stringValue: String(item.accentColor || '#6366f1') },
      notes: { stringValue: String(item.notes || '') },
      status: { stringValue: String(item.status || 'new') },
      createdAt: { stringValue: String(item.createdAt || new Date().toISOString()) },
    },
  };
}

function fromFirestoreDoc(doc) {
  const f = doc.fields || {};
  const docId = doc.name?.split('/').pop() || f.id?.stringValue || '';
  return {
    id: docId,
    brandName: f.brandName?.stringValue || '',
    ownerName: f.ownerName?.stringValue || '',
    email: f.email?.stringValue || '',
    phone: f.phone?.stringValue || '',
    currency: f.currency?.stringValue || 'ZAR',
    logoUrl: f.logoUrl?.stringValue || '',
    primaryColor: f.primaryColor?.stringValue || '#111111',
    accentColor: f.accentColor?.stringValue || '#6366f1',
    notes: f.notes?.stringValue || '',
    status: f.status?.stringValue || 'new',
    createdAt: f.createdAt?.stringValue || '',
  };
}

async function readLocalRequests() {
  try {
    return JSON.parse(await fs.readFile(STORE_PATH, 'utf8'));
  } catch {
    return [];
  }
}

async function writeLocalRequests(items) {
  await fs.writeFile(STORE_PATH, JSON.stringify(items, null, 2), 'utf8');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();

  const fbUrl = firestoreBaseUrl();

  if (req.method === 'GET') {
    if (fbUrl) {
      const r = await fetch(fbUrl);
      if (r.ok) {
        const data = await r.json();
        const requests = (data.documents || [])
          .map(fromFirestoreDoc)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        return res.status(200).json({ requests, storage: 'firebase' });
      }
    }
    const requests = await readLocalRequests();
    return res.status(200).json({ requests, storage: 'tmp' });
  }

  if (req.method === 'POST') {
    const { brandName, ownerName, email, phone, currency, logoUrl, primaryColor, accentColor, notes } = req.body || {};
    if (!brandName || !ownerName || !email) {
      return res.status(400).json({ error: 'brandName, ownerName, and email are required' });
    }
    const allowedCurrencies = new Set(['ZAR', 'BWP', 'SZL']);
    const cleanCurrency = String(currency || 'ZAR').trim().toUpperCase();
    const hexRe = /^#[0-9a-fA-F]{6}$/;
    const cleanPrimary = hexRe.test(String(primaryColor || '').trim()) ? String(primaryColor).trim() : '#111111';
    const cleanAccent = hexRe.test(String(accentColor || '').trim()) ? String(accentColor).trim() : '#6366f1';
    const item = {
      id: Date.now().toString(36),
      brandName: String(brandName).trim().slice(0, 120),
      ownerName: String(ownerName).trim().slice(0, 120),
      email: String(email).trim().slice(0, 160),
      phone: String(phone || '').trim().slice(0, 40),
      currency: allowedCurrencies.has(cleanCurrency) ? cleanCurrency : 'ZAR',
      logoUrl: String(logoUrl || '').trim().slice(0, 150000),
      primaryColor: cleanPrimary,
      accentColor: cleanAccent,
      notes: String(notes || '').trim().slice(0, 1000),
      status: 'new',
      createdAt: new Date().toISOString(),
    };

    if (fbUrl) {
      const docUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/app_requests?documentId=${encodeURIComponent(item.id)}${API_KEY ? `&key=${encodeURIComponent(API_KEY)}` : ''}`;
      const r = await fetch(docUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toFirestoreFields(item)),
      });
      if (r.ok) return res.status(201).json({ request: item, storage: 'firebase' });
    }

    const requests = await readLocalRequests();
    requests.unshift(item);
    await writeLocalRequests(requests);
    return res.status(201).json({ request: item, storage: 'tmp' });
  }

  if (req.method === 'PATCH') {
    const { id, status } = req.body || {};
    const allowedStatuses = new Set(['new', 'building', 'live']);
    if (!id || !status || !allowedStatuses.has(String(status))) {
      return res.status(400).json({ error: 'Valid id and status (new, building, live) are required' });
    }

    if (fbUrl) {
      const docUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/app_requests/${encodeURIComponent(id)}?updateMask.fieldPaths=status${API_KEY ? `&key=${encodeURIComponent(API_KEY)}` : ''}`;
      const r = await fetch(docUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { status: { stringValue: String(status) } } }),
      });
      if (r.ok) return res.status(200).json({ ok: true, id, status, storage: 'firebase' });
    }

    const requests = await readLocalRequests();
    const idx = requests.findIndex((r) => r.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Request not found' });
    requests[idx] = { ...requests[idx], status };
    await writeLocalRequests(requests);
    return res.status(200).json({ request: requests[idx], storage: 'tmp' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
