export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { apiUrl, masterKey, ownerEmail, ownerPassword, brandName } = req.body || {};
  if (!apiUrl || !masterKey || !ownerEmail || !ownerPassword) {
    return res.status(400).json({ error: 'apiUrl, masterKey, ownerEmail, and ownerPassword are required' });
  }

  try {
    const cleanUrl = String(apiUrl).trim().replace(/\/+$/, '');
    let parsedUrl;
    try {
      parsedUrl = new URL(cleanUrl);
    } catch {
      return res.status(400).json({ error: 'Invalid apiUrl' });
    }
    const host = parsedUrl.hostname.toLowerCase();
    const isAllowedHost =
      parsedUrl.protocol === 'https:' &&
      (host.endsWith('.samukeliso.workers.dev') || host === 'aivanguardd.com' || host.endsWith('.aivanguardd.com'));
    if (!isAllowedHost) {
      return res.status(400).json({ error: 'apiUrl must be an HTTPS Cloudflare Worker (*.samukeliso.workers.dev) or aivanguardd.com endpoint' });
    }
    const workerRes = await fetch(`${cleanUrl}/api/owner/credentials`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Key': String(masterKey).trim(),
      },
      body: JSON.stringify({
        email: String(ownerEmail).trim(),
        password: String(ownerPassword),
      }),
    });

    const workerData = await workerRes.json().catch(() => ({}));
    if (!workerRes.ok) {
      return res.status(workerRes.status).json({ error: workerData.error || 'Failed to update store credentials' });
    }

    const shopLabel = brandName || 'Your Storefront App';
    const subject = `${shopLabel} — Your Owner Login Credentials`;
    const bodyText =
      `Hi,\n\nYour ${shopLabel} owner dashboard is ready!\n\n` +
      `Owner Email: ${ownerEmail}\n` +
      `Temporary Password: ${ownerPassword}\n\n` +
      `Open your app, tap Account -> Owner, and sign in. You can change your password anytime inside the Owner Dashboard.\n\n` +
      `— AI Vanguard`;

    let emailed = false;
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || 'AI Vanguard <onboarding@resend.dev>',
          to: [String(ownerEmail).trim()],
          subject,
          text: bodyText,
        }),
      });
      emailed = emailRes.ok;
    }

    const mailtoUrl = `mailto:${encodeURIComponent(String(ownerEmail).trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
    return res.status(200).json({
      ok: true,
      ownerEmail: workerData.ownerEmail,
      emailed,
      mailtoUrl,
      copyText: bodyText,
      emailNote: emailed ? 'Sent via Resend' : 'RESEND_API_KEY not set on Vercel — use mailto or Copy Credentials.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
}
