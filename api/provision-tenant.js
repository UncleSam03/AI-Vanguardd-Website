export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const masterKey = (process.env.STORE_MASTER_KEY || process.env.OWNER_KEY || '').trim();
  if (!masterKey) {
    return res.status(500).json({
      error: 'Server missing STORE_MASTER_KEY env var in Vercel. Add it in Vercel Project Settings -> Environment Variables.',
    });
  }

  const { brandName, ownerName, email, currency, logoUrl, primaryColor, accentColor } = req.body || {};
  const tenantId = String(brandName || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!tenantId || !brandName || !email) {
    return res.status(400).json({ error: 'brandName and email are required' });
  }

  const base = String(ownerName || brandName || 'Owner')
    .trim()
    .split(/\s+/)[0]
    .replace(/[^a-zA-Z0-9]/g, '');
  const prefix = base ? base.charAt(0).toUpperCase() + base.slice(1).toLowerCase() : 'Owner';
  const tempPassword = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}!`;

  const apiUrl = (process.env.STORE_API_URL || 'https://apparel-shop-api.samukeliso.workers.dev').replace(/\/+$/, '');
  const webUrl = (process.env.STORE_WEB_URL || 'https://apparel-shop-web.samukeliso.workers.dev').replace(/\/+$/, '');

  try {
    const workerRes = await fetch(`${apiUrl}/api/tenants`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Key': masterKey,
      },
      body: JSON.stringify({
        tenantId,
        shopName: String(brandName).trim(),
        currency: String(currency || 'ZAR').trim().toUpperCase(),
        logoUrl: String(logoUrl || '').trim(),
        primaryColor: String(primaryColor || '#111111').trim(),
        accentColor: String(accentColor || '#6366f1').trim(),
        ownerEmail: String(email).trim().toLowerCase(),
        ownerPassword: tempPassword,
      }),
    });

    const data = await workerRes.json().catch(() => ({}));
    if (!workerRes.ok) {
      return res.status(workerRes.status).json({ error: data.error || 'Failed to create store' });
    }

    const liveUrl = `${webUrl}/?tenant=${tenantId}`;
    const androidApkUrl = `https://github.com/UncleSam03/AI-Vanguardd-Website/releases/download/store-${tenantId}-latest/${tenantId}.apk`;

    // Trigger automated Android APK build via GitHub Actions if GITHUB_TOKEN is configured
    let apkBuildTriggered = false;
    let apkBuildError = '';
    const ghToken = (process.env.GitHub || process.env.GITHUB || process.env.GITHUB_TOKEN || '').trim();
    if (!ghToken) {
      apkBuildError = 'GitHub / GITHUB / GITHUB_TOKEN is not set in Vercel env vars';
    } else {
      try {
        const ghRes = await fetch(
          'https://api.github.com/repos/UncleSam03/AI-Vanguardd-Website/actions/workflows/build-whitelabel-apk.yml/dispatches',
          {
            method: 'POST',
            headers: {
              Accept: 'application/vnd.github+json',
              Authorization: `Bearer ${ghToken}`,
              'Content-Type': 'application/json',
              'User-Agent': 'AI-Vanguard-Ops',
              'X-GitHub-Api-Version': '2022-11-28',
            },
            body: JSON.stringify({
              ref: 'main',
              inputs: {
                tenant_id: tenantId,
                shop_name: String(brandName).trim(),
              },
            }),
          }
        );
        apkBuildTriggered = ghRes.ok;
        if (!ghRes.ok) {
          const errText = await ghRes.text().catch(() => '');
          apkBuildError = `GitHub HTTP ${ghRes.status}: ${errText.slice(0, 180)}`;
        }
      } catch (e) {
        apkBuildError = e.message || 'GitHub dispatch request failed';
      }
    }

    return res.status(200).json({
      ok: true,
      tenantId,
      shopName: String(brandName).trim(),
      liveUrl,
      androidApkUrl,
      apkBuildTriggered,
      apkBuildError,
      ownerEmail: String(email).trim().toLowerCase(),
      tempPassword,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Provisioning failed' });
  }
}
