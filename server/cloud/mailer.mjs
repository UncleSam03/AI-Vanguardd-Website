/**
 * AI Vanguard — $0-Cost Multi-Driver Cloud Email Engine
 *
 * Supports three $0/month cloud delivery rails in priority order:
 *   1. Resend REST API (`RESEND_API_KEY` — 3,000 emails/mo free, custom domain `aivanguardd.com`)
 *   2. Brevo REST API (`BREVO_API_KEY` — 300 emails/day = 9,000/mo free)
 *   3. Google Apps Script Gmail Bridge (`GMAIL_APPS_SCRIPT_URL` + optional `GMAIL_BRIDGE_SECRET`
 *      — 100% free sending directly via your Google account with zero DNS required on Day 0)
 *
 * Includes:
 *   - RFC 8058 One-Click `List-Unsubscribe` headers for UK GDPR / PECR & Gmail/Outlook inbox placement
 *   - Configurable daily warmup cap (`DAILY_EMAIL_CAP`, default 25/day) stored in Cloud Store
 */

import { todayIsoDate } from './storage.mjs';

const DEFAULT_FROM_EMAIL = 'samukeliso.mayabane@gmail.com';
const DEFAULT_FROM_NAME = 'Samukeliso Mayabane · AI Vanguard';
const DEFAULT_SITE_URL = 'https://aivanguardd.com';

export function getMailerStatus(env = process.env) {
  const resend = Boolean(env.RESEND_API_KEY && env.RESEND_API_KEY.trim());
  const brevo = Boolean(env.BREVO_API_KEY && env.BREVO_API_KEY.trim());
  const gmailBridge = Boolean(env.GMAIL_APPS_SCRIPT_URL && env.GMAIL_APPS_SCRIPT_URL.trim());
  const dailyCap = Math.max(1, Number.parseInt(env.DAILY_EMAIL_CAP || '25', 10) || 25);

  const activeDriver = resend
    ? 'resend'
    : brevo
      ? 'brevo'
      : gmailBridge
        ? 'gmail-apps-script'
        : 'unconfigured';

  return {
    configured: activeDriver !== 'unconfigured',
    activeDriver,
    dailyCap,
    fromEmail: (env.EMAIL_FROM_ADDRESS || DEFAULT_FROM_EMAIL).trim(),
    fromName: (env.EMAIL_FROM_NAME || DEFAULT_FROM_NAME).trim(),
    drivers: { resend, brevo, gmailBridge },
  };
}

export function getRemainingDailyEmailQuota(store, env = process.env) {
  const { dailyCap } = getMailerStatus(env);
  const today = todayIsoDate();
  if (!store.meta.dailyEmailLog || store.meta.dailyEmailLog.date !== today) {
    store.meta.dailyEmailLog = { date: today, sentCount: 0 };
  }
  const sentToday = Number(store.meta.dailyEmailLog.sentCount || 0);
  return {
    date: today,
    dailyCap,
    sentToday,
    remaining: Math.max(0, dailyCap - sentToday),
  };
}

export function recordEmailSent(store) {
  const today = todayIsoDate();
  if (!store.meta.dailyEmailLog || store.meta.dailyEmailLog.date !== today) {
    store.meta.dailyEmailLog = { date: today, sentCount: 0 };
  }
  store.meta.dailyEmailLog.sentCount += 1;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function textToCleanHtml(plainText) {
  const escaped = escapeHtml(plainText);
  const linked = escaped.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" style="color:#0d9488;text-decoration:underline;">$1</a>'
  );
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;line-height:1.6;color:#18181b;max-width:600px;">${linked.replace(
    /\n/g,
    '<br/>'
  )}</div>`;
}

export async function sendCloudEmail({
  to,
  subject,
  text,
  html = null,
  replyTo = null,
  unsubscribeSlug = null,
  category = 'transactional',
  env = process.env,
  fetchImpl = fetch,
}) {
  const recipient = String(to || '').trim();
  if (!recipient || !recipient.includes('@')) {
    return { ok: false, error: 'INVALID_RECIPIENT' };
  }

  const fromEmail = (env.EMAIL_FROM_ADDRESS || DEFAULT_FROM_EMAIL).trim();
  const fromName = (env.EMAIL_FROM_NAME || DEFAULT_FROM_NAME).trim();
  const replyAddress = (replyTo || env.EMAIL_REPLY_TO || DEFAULT_FROM_EMAIL).trim();
  const baseUrl = (env.PUBLIC_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, '');
  const htmlBody = html || textToCleanHtml(text);

  const headers = {};
  if (unsubscribeSlug) {
    const oneClickUrl = `${baseUrl}/api/opt-out?slug=${encodeURIComponent(unsubscribeSlug)}`;
    headers['List-Unsubscribe'] = `<${oneClickUrl}>, <mailto:${replyAddress}?subject=STOP>`;
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }

  // 1. Resend REST API
  if (env.RESEND_API_KEY && env.RESEND_API_KEY.trim()) {
    try {
      const res = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${fromName} <${fromEmail}>`,
          to: [recipient],
          reply_to: replyAddress,
          subject,
          text,
          html: htmlBody,
          ...(Object.keys(headers).length > 0 ? { headers } : {}),
          tags: [{ name: 'category', value: category }],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, driver: 'resend', error: data?.message || `Resend HTTP ${res.status}` };
      }
      return { ok: true, driver: 'resend', messageId: data?.id || null };
    } catch (err) {
      return { ok: false, driver: 'resend', error: err?.message || String(err) };
    }
  }

  // 2. Brevo REST API (300/day free)
  if (env.BREVO_API_KEY && env.BREVO_API_KEY.trim()) {
    try {
      const res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': env.BREVO_API_KEY.trim(),
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: recipient }],
          replyTo: { email: replyAddress },
          subject,
          textContent: text,
          htmlContent: htmlBody,
          ...(Object.keys(headers).length > 0 ? { headers } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, driver: 'brevo', error: data?.message || `Brevo HTTP ${res.status}` };
      }
      return { ok: true, driver: 'brevo', messageId: data?.messageId || null };
    } catch (err) {
      return { ok: false, driver: 'brevo', error: err?.message || String(err) };
    }
  }

  // 3. Google Apps Script Free Gmail Bridge ($0/mo, zero DNS setup)
  if (env.GMAIL_APPS_SCRIPT_URL && env.GMAIL_APPS_SCRIPT_URL.trim()) {
    try {
      const res = await fetchImpl(env.GMAIL_APPS_SCRIPT_URL.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret: (env.GMAIL_BRIDGE_SECRET || '').trim(),
          to: recipient,
          subject,
          text,
          html: htmlBody,
          replyTo: replyAddress,
          fromName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        return {
          ok: false,
          driver: 'gmail-apps-script',
          error: data?.error || `Gmail Bridge HTTP ${res.status}`,
        };
      }
      return { ok: true, driver: 'gmail-apps-script', messageId: data?.messageId || 'gas-sent' };
    } catch (err) {
      return { ok: false, driver: 'gmail-apps-script', error: err?.message || String(err) };
    }
  }

  return {
    ok: false,
    driver: 'unconfigured',
    error:
      'No cloud email driver configured yet. Add RESEND_API_KEY, BREVO_API_KEY, or GMAIL_APPS_SCRIPT_URL in Vercel Environment Variables.',
  };
}
