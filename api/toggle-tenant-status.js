export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'PATCH') return res.status(405).json({ error: 'Method not allowed' });

  const masterKey = (process.env.STORE_MASTER_KEY || process.env.OWNER_KEY || '').trim();
  if (!masterKey) return res.status(500).json({ error: 'Server missing STORE_MASTER_KEY' });

  const { brandName, status } = req.body || {};
  const tenantId = String(brandName || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!tenantId) return res.status(400).json({ error: 'brandName is required' });

  const nextStatus = status === 'paused' ? 'paused' : 'active';
  const apiUrl = (process.env.STORE_API_URL || 'https://apparel-shop-api.samukeliso.workers.dev').replace(/\/+$/, '');

  try {
    const workerRes = await fetch(`${apiUrl}/api/tenants/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Key': masterKey,
      },
      body: JSON.stringify({ tenantId, status: nextStatus }),
    });
    const data = await workerRes.json().catch(() => ({}));
    if (!workerRes.ok) return res.status(workerRes.status).json({ error: data.error || 'Failed to update store status' });
    return res.status(200).json({ ok: true, tenantId, status: nextStatus });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Status update failed' });
  }
}
