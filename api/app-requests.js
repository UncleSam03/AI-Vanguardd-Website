import fs from 'node:fs/promises';
import path from 'node:path';

const STORE_PATH = path.join('/tmp', 'ai-vanguard-app-requests.json');

async function readRequests() {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function writeRequests(items) {
  await fs.writeFile(STORE_PATH, JSON.stringify(items, null, 2), 'utf8');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method === 'GET') {
    const requests = await readRequests();
    return res.status(200).json({ requests });
  }

  if (req.method === 'POST') {
    const { brandName, ownerName, email, phone, currency, notes } = req.body || {};
    if (!brandName || !ownerName || !email) {
      return res.status(400).json({ error: 'brandName, ownerName, and email are required' });
    }
    const requests = await readRequests();
    const item = {
      id: Date.now().toString(36),
      brandName: String(brandName).trim(),
      ownerName: String(ownerName).trim(),
      email: String(email).trim(),
      phone: String(phone || '').trim(),
      currency: String(currency || 'ZAR').trim(),
      notes: String(notes || '').trim(),
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    requests.unshift(item);
    await writeRequests(requests);
    return res.status(201).json({ request: item });
  }

  if (req.method === 'PATCH') {
    const { id, status, apiUrl, ownerEmail } = req.body || {};
    const requests = await readRequests();
    const idx = requests.findIndex((r) => r.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Request not found' });
    requests[idx] = {
      ...requests[idx],
      ...(status ? { status } : {}),
      ...(apiUrl ? { apiUrl } : {}),
      ...(ownerEmail ? { ownerEmail } : {}),
    };
    await writeRequests(requests);
    return res.status(200).json({ request: requests[idx] });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
