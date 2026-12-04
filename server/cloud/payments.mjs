/**
 * AI Vanguard — Botswana-Compatible Global Payment, Checkout & GBP Billing Engine
 *
 * Solves cross-border GBP (£) payment collection from Gaborone, Botswana:
 *   1. Paddle (Merchant of Record — BW supported seller country, handles UK/EU VAT, Apple Pay,
 *      Google Pay, Visa/Mastercard & recurring monthly subscriptions; pays out to Payoneer/SWIFT)
 *   2. Dodo Payments (Merchant of Record — BW supported, instant hosted checkout links & webhooks)
 *   3. Payoneer Receiving Account (UK GBP Sort Code + Account Number for instant UK Faster Payments
 *      & monthly Standing Orders + Payoneer "Request a Payment" card link -> local BW bank withdrawal)
 *   4. Skrill Instant GBP Wallet (`samukeliso.mayabane@gmail.com`)
 */

import crypto from 'node:crypto';
import { makeId, normalizeStr, pushEvent } from './storage.mjs';
import { sendCloudEmail } from './mailer.mjs';

export const DEFAULT_SKRILL_EMAIL = 'samukeliso.mayabane@gmail.com';

export function getPaymentRailsStatus(env = process.env) {
  const paddleConfigured = Boolean(
    (env.PADDLE_CHECKOUT_STARTER_URL || env.PADDLE_CHECKOUT_CSV_URL || env.VITE_CARD_CHECKOUT_URL || '').trim()
  );
  const dodoConfigured = Boolean(
    (env.DODO_CHECKOUT_STARTER_URL || env.DODO_CHECKOUT_CSV_URL || '').trim()
  );
  const payoneerConfigured = Boolean(
    (env.PAYONEER_GBP_SORT_CODE || env.PAYONEER_PAYMENT_REQUEST_URL || '').trim()
  );

  return {
    currency: 'GBP',
    paddle: {
      configured: paddleConfigured,
      webhookSecretConfigured: Boolean(env.PADDLE_WEBHOOK_SECRET && env.PADDLE_WEBHOOK_SECRET.trim()),
      starterUrl: (env.PADDLE_CHECKOUT_STARTER_URL || '').trim() || null,
      growthUrl: (env.PADDLE_CHECKOUT_GROWTH_URL || '').trim() || null,
      csvUrl: (env.PADDLE_CHECKOUT_CSV_URL || env.VITE_CARD_CHECKOUT_URL || '').trim() || null,
    },
    dodo: {
      configured: dodoConfigured,
      webhookSecretConfigured: Boolean(env.DODO_WEBHOOK_SECRET && env.DODO_WEBHOOK_SECRET.trim()),
      starterUrl: (env.DODO_CHECKOUT_STARTER_URL || '').trim() || null,
      growthUrl: (env.DODO_CHECKOUT_GROWTH_URL || '').trim() || null,
      csvUrl: (env.DODO_CHECKOUT_CSV_URL || '').trim() || null,
    },
    payoneer: {
      configured: payoneerConfigured,
      ukSortCodeConfigured: Boolean(env.PAYONEER_GBP_SORT_CODE && env.PAYONEER_GBP_ACCOUNT_NUMBER),
      paymentLink: (env.PAYONEER_PAYMENT_REQUEST_URL || '').trim() || null,
    },
    skrill: {
      configured: true,
      email: (env.SKRILL_EMAIL || DEFAULT_SKRILL_EMAIL).trim(),
    },
  };
}

export function resolveCheckoutUrl({
  service = 'trades',
  plan = 'starter',
  invoiceNumber = '',
  clientEmail = '',
  slug = '',
  env = process.env,
}) {
  const key = service === 'csv' ? 'csv' : plan === 'growth' ? 'growth' : 'starter';
  const candidates = {
    csv:
      env.PADDLE_CHECKOUT_CSV_URL ||
      env.DODO_CHECKOUT_CSV_URL ||
      env.PAYONEER_PAYMENT_REQUEST_URL ||
      env.VITE_CARD_CHECKOUT_URL ||
      '',
    starter:
      env.PADDLE_CHECKOUT_STARTER_URL ||
      env.DODO_CHECKOUT_STARTER_URL ||
      env.PAYONEER_PAYMENT_REQUEST_URL ||
      env.VITE_CARD_CHECKOUT_URL ||
      '',
    growth:
      env.PADDLE_CHECKOUT_GROWTH_URL ||
      env.DODO_CHECKOUT_GROWTH_URL ||
      env.PAYONEER_PAYMENT_REQUEST_URL ||
      env.VITE_CARD_CHECKOUT_URL ||
      '',
  };

  const rawUrl = String(candidates[key] || '').trim();
  if (!rawUrl) return null;

  try {
    const parsed = new URL(rawUrl);
    if (invoiceNumber) parsed.searchParams.set('custom_invoice', invoiceNumber);
    if (slug) parsed.searchParams.set('custom_slug', slug);
    if (clientEmail) parsed.searchParams.set('customer_email', clientEmail);
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function generateInvoiceNumber(store, service) {
  const prefix = service === 'csv' ? 'AIV-CSV' : 'AIV-TRD';
  const year = new Date().getFullYear();
  const existingCount = store.invoices.filter((i) => i.invoiceNumber?.startsWith(prefix)).length;
  const seq = String(existingCount + 101).padStart(4, '0');
  return `${prefix}-${year}-${seq}`;
}

export function createCloudInvoiceRecord(store, body = {}, env = process.env) {
  const service = body.service === 'csv' ? 'csv' : 'trades';
  const plan = service === 'csv' ? 'sprint' : body.plan === 'growth' ? 'growth' : 'starter';
  const defaultAmount = service === 'csv' ? 160 : plan === 'growth' ? 249 : 149;
  const amountGbp = Number(body.amountGbp || defaultAmount);
  const invoiceNumber = body.invoiceNumber || generateInvoiceNumber(store, service);
  const recurring = service === 'trades';
  const now = new Date();
  const dueDate = new Date(now.getTime() + 7 * 86400 * 1000);
  const nextRenewal = new Date(now.getTime() + 30 * 86400 * 1000);
  const validStatuses = new Set(['draft', 'sent', 'paid', 'overdue']);
  const status = validStatuses.has(body.status) ? body.status : 'sent';
  const skrillEmail = (env.SKRILL_EMAIL || DEFAULT_SKRILL_EMAIL).trim();
  const checkoutUrl =
    body.checkoutUrl ||
    resolveCheckoutUrl({
      service,
      plan,
      invoiceNumber,
      clientEmail: body.clientEmail || '',
      slug: body.slug || '',
      env,
    });

  const ukSortCode = (env.PAYONEER_GBP_SORT_CODE || '').trim();
  const ukAccountNumber = (env.PAYONEER_GBP_ACCOUNT_NUMBER || '').trim();
  const bankBeneficiary = (env.BANK_BENEFICIARY_NAME || 'Samukeliso Mayabane (AI Vanguard)').trim();
  const swiftBic = (env.BANK_SWIFT_BIC || '').trim();
  const ibanOrAcc = (env.BANK_ACCOUNT_IBAN || '').trim();

  const invoice = {
    id: body.id || makeId('inv'),
    invoiceNumber,
    submissionId: body.submissionId || null,
    slug: body.slug || null,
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
    companyNumber: body.companyNumber || '',
    vatId: body.vatId || '',
    amountGbp,
    currency: 'GBP',
    recurring,
    billingCycle: recurring ? 'monthly' : 'one-off',
    paymentMethod: body.paymentMethod || (checkoutUrl ? 'card_checkout' : 'bank_transfer'),
    checkoutUrl,
    bankDetails: {
      accountName: bankBeneficiary,
      reference: invoiceNumber,
      rail: ukSortCode
        ? 'UK Faster Payments / Standing Order (GBP Receiving Account)'
        : recurring
          ? 'UK Faster Payments / International Bank Wire / Standing Order'
          : 'UK Faster Payments / BACS / SWIFT',
      ...(ukSortCode ? { ukSortCode, ukAccountNumber } : {}),
      ...(swiftBic ? { swiftBic, accountOrIban: ibanOrAcc } : {}),
    },
    skrillEmail,
    skrillRef: service === 'csv' ? 'AIV-SPRINT-160' : plan === 'growth' ? 'AIV-TRD-249' : 'AIV-TRD-149',
    taxNotice:
      '0% VAT charged — Zero-rated B2B export of digital services from Gaborone, Botswana. Reverse Charge applies for UK/EU VAT-registered businesses (UK VAT Notice 741A / EU VAT Directive Art. 44 & 196).',
    status,
    dunningStage: 0,
    standingOrderActive: Boolean(body.standingOrderActive),
    issuedAt: now.toISOString(),
    dueAt: dueDate.toISOString(),
    paidAt: status === 'paid' ? now.toISOString() : null,
    nextRenewalDate: recurring ? body.nextRenewalDate || nextRenewal.toISOString().slice(0, 10) : null,
    notes: body.notes || '',
  };

  store.invoices.unshift(invoice);
  pushEvent(store, {
    type: 'invoice',
    source: 'billing-agent',
    severity: 'info',
    message: `Issued GBP invoice ${invoice.invoiceNumber} (£${invoice.amountGbp} ${invoice.billingCycle}) for ${invoice.clientName}.`,
    meta: { invoiceNumber: invoice.invoiceNumber, amountGbp: invoice.amountGbp },
  });
  return invoice;
}

export function formatInvoiceEmailText(invoice, { isReceipt = false } = {}) {
  const lines = [
    isReceipt
      ? `PAID RECEIPT — ${invoice.invoiceNumber} (£${invoice.amountGbp}.00 GBP)`
      : `FORMAL GBP INVOICE — ${invoice.invoiceNumber} (£${invoice.amountGbp}.00 GBP)`,
    '------------------------------------------------------------',
    `Supplier: AI Vanguard (Samukeliso Mayabane · Gaborone, Botswana)`,
    `Website: https://aivanguardd.com · Billing: samukeliso.mayabane@gmail.com`,
    `Billed To: ${invoice.clientName}${invoice.companyNumber ? ` (Co. No: ${invoice.companyNumber})` : ''}`,
    `Date Issued: ${invoice.issuedAt.slice(0, 10)}`,
    isReceipt
      ? `Status: PAID IN FULL (${(invoice.paidAt || new Date().toISOString()).slice(0, 10)})`
      : `Due Date: ${invoice.dueAt.slice(0, 10)}`,
    '',
    `Item: ${invoice.description}`,
    `Total Amount: £${invoice.amountGbp}.00 GBP (${invoice.billingCycle === 'monthly' ? 'Monthly Subscription · £0 Setup' : 'One-Time Flat Fee'})`,
    `VAT: £0.00 (${invoice.taxNotice})`,
    '------------------------------------------------------------',
  ];

  if (!isReceipt) {
    lines.push('HOW TO COMPLETE PAYMENT (CHOOSE EASIEST OPTION):');
    let optIdx = 1;
    if (invoice.checkoutUrl) {
      lines.push(`${optIdx}. Instant Card / Apple Pay / Google Pay Checkout:`);
      lines.push(`   ${invoice.checkoutUrl}`);
      optIdx += 1;
    }
    if (invoice.bankDetails?.ukSortCode && invoice.bankDetails?.ukAccountNumber) {
      lines.push(`${optIdx}. UK Faster Payments / Monthly Standing Order (GBP):`);
      lines.push(`   Beneficiary: ${invoice.bankDetails.accountName}`);
      lines.push(`   UK Sort Code: ${invoice.bankDetails.ukSortCode}`);
      lines.push(`   UK Account No: ${invoice.bankDetails.ukAccountNumber}`);
      lines.push(`   Payment Reference: ${invoice.invoiceNumber}`);
      optIdx += 1;
    } else if (invoice.bankDetails?.swiftBic && invoice.bankDetails?.accountOrIban) {
      lines.push(`${optIdx}. Bank Wire Transfer (SWIFT):`);
      lines.push(`   Beneficiary: ${invoice.bankDetails.accountName}`);
      lines.push(`   SWIFT/BIC: ${invoice.bankDetails.swiftBic}`);
      lines.push(`   Account/IBAN: ${invoice.bankDetails.accountOrIban}`);
      lines.push(`   Payment Reference: ${invoice.invoiceNumber}`);
      optIdx += 1;
    }
    lines.push(`${optIdx}. Instant Skrill GBP Transfer:`);
    lines.push(`   Send £${invoice.amountGbp}.00 GBP to: ${invoice.skrillEmail}`);
    lines.push(`   Reference: ${invoice.invoiceNumber} (or ${invoice.skrillRef})`);
    lines.push('');
    lines.push('Once paid, your live site & 24/7 AI Receptionist activate automatically.');
  } else {
    lines.push('Thank you for your business. Keep this receipt for your UK/EU business expense records.');
  }

  return lines.join('\n');
}

export async function emailInvoiceOrReceipt(invoice, { isReceipt = false, env = process.env, fetchImpl = fetch } = {}) {
  if (!invoice?.clientEmail || !invoice.clientEmail.includes('@')) {
    return { ok: false, skipped: true, reason: 'NO_CLIENT_EMAIL' };
  }
  const subject = isReceipt
    ? `PAID Receipt ${invoice.invoiceNumber} — £${invoice.amountGbp} GBP · AI Vanguard`
    : `Invoice ${invoice.invoiceNumber} (£${invoice.amountGbp} GBP) — ${invoice.clientName} · AI Vanguard`;
  const text = formatInvoiceEmailText(invoice, { isReceipt });
  return sendCloudEmail({
    to: invoice.clientEmail,
    subject,
    text,
    category: isReceipt ? 'receipt' : 'invoice',
    env,
    fetchImpl,
  });
}

function timingSafeHexEqual(a, b) {
  try {
    const bufA = Buffer.from(String(a || ''), 'hex');
    const bufB = Buffer.from(String(b || ''), 'hex');
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Verifies Paddle Billing (`Paddle-Signature: ts=...;h1=...`) OR generic/Dodo HMAC secret
 * and normalizes payment webhook events into `{ verified, provider, eventType, paid, invoiceNumber, slug, clientEmail, clientName, amountGbp, plan, service }`.
 */
export function verifyAndParsePaymentWebhook({ rawBody, headers = {}, body = {}, env = process.env }) {
  const paddleSig = headers['paddle-signature'] || headers['Paddle-Signature'] || '';
  const paddleSecret = (env.PADDLE_WEBHOOK_SECRET || '').trim();

  if (paddleSig) {
    if (!paddleSecret) {
      return { ok: false, error: 'PADDLE_WEBHOOK_SECRET_NOT_CONFIGURED' };
    }
    const parts = Object.fromEntries(
      String(paddleSig)
        .split(';')
        .map((kv) => kv.trim().split('='))
        .filter((pair) => pair.length === 2)
    );
    const signedPayload = `${parts.ts}:${rawBody}`;
    const expectedH1 = crypto.createHmac('sha256', paddleSecret).update(signedPayload).digest('hex');
    if (!timingSafeHexEqual(expectedH1, parts.h1)) {
      return { ok: false, error: 'INVALID_PADDLE_SIGNATURE' };
    }

    const eventType = body.event_type || '';
    const data = body.data || {};
    const custom = data.custom_data || {};
    const totalMinor = Number(data.details?.totals?.total || data.totals?.total || 0);
    const amountGbp = totalMinor > 0 ? Math.round(totalMinor / 100) : Number(custom.amountGbp || 149);
    const paid = ['transaction.completed', 'transaction.paid', 'subscription.activated'].includes(eventType);

    return {
      ok: true,
      verified: true,
      provider: 'paddle',
      eventType,
      paid,
      invoiceNumber: custom.invoiceNumber || custom.custom_invoice || null,
      submissionId: custom.submissionId || null,
      slug: custom.slug || custom.custom_slug || null,
      clientEmail: data.customer?.email || custom.customer_email || '',
      clientName: data.customer?.name || custom.businessName || 'Paddle Customer',
      amountGbp,
      service: amountGbp === 160 ? 'csv' : 'trades',
      plan: amountGbp >= 240 ? 'growth' : 'starter',
    };
  }

  // Generic / Dodo / Payoneer Automation Webhook (`X-Webhook-Secret` or HMAC SHA256)
  const sharedSecret = (env.PAYMENT_WEBHOOK_SECRET || env.DODO_WEBHOOK_SECRET || '').trim();
  if (!sharedSecret) {
    return { ok: false, error: 'PAYMENT_WEBHOOK_SECRET_NOT_CONFIGURED' };
  }

  const headerSecret = String(headers['x-webhook-secret'] || '').trim();
  const hmacHeader = String(headers['x-webhook-signature'] || headers['webhook-signature'] || '').trim();

  let verified = false;
  if (headerSecret && headerSecret.length === sharedSecret.length) {
    verified = crypto.timingSafeEqual(Buffer.from(headerSecret), Buffer.from(sharedSecret));
  } else if (hmacHeader) {
    const cleanHex = hmacHeader.replace(/^sha256=/i, '');
    const digest = crypto.createHmac('sha256', sharedSecret).update(rawBody).digest('hex');
    verified = timingSafeHexEqual(digest, cleanHex);
  }

  if (!verified) {
    return { ok: false, error: 'INVALID_PAYMENT_WEBHOOK_AUTH' };
  }

  const data = body.data || body;
  const meta = data.metadata || data.custom_data || {};
  const eventType = body.type || body.event_type || 'payment.succeeded';
  const paid = /succeeded|completed|paid|active/i.test(eventType);
  const rawAmt = Number(data.total_amount || data.amount || meta.amountGbp || 149);
  const amountGbp = rawAmt > 1000 ? Math.round(rawAmt / 100) : rawAmt;

  return {
    ok: true,
    verified: true,
    provider: body.provider || 'dodo-or-webhook',
    eventType,
    paid,
    invoiceNumber: meta.invoiceNumber || meta.custom_invoice || data.invoiceNumber || null,
    submissionId: meta.submissionId || data.submissionId || null,
    slug: meta.slug || meta.custom_slug || data.slug || null,
    clientEmail: data.customer?.email || data.clientEmail || meta.customer_email || '',
    clientName: data.customer?.name || data.clientName || meta.businessName || 'Verified Card Client',
    amountGbp,
    service: meta.service || (amountGbp === 160 ? 'csv' : 'trades'),
    plan: meta.plan || (amountGbp >= 240 ? 'growth' : 'starter'),
  };
}

/**
 * Autonomous Billing, Renewal & Overdue Dunning Agent
 */
export async function runBillingDunningAgent(store, { env = process.env, fetchImpl = fetch } = {}) {
  const now = Date.now();
  let markedOverdue = 0;
  let remindersSent = 0;
  let renewalsCreated = 0;
  let pausedTenants = 0;

  for (const inv of store.invoices) {
    if (inv.status === 'sent' || inv.status === 'overdue') {
      const dueMs = new Date(inv.dueAt || inv.issuedAt).getTime();
      const daysPastDue = (now - dueMs) / (86400 * 1000);

      if (daysPastDue > 0 && inv.status === 'sent') {
        inv.status = 'overdue';
        markedOverdue += 1;
      }

      if (daysPastDue >= 3 && (inv.dunningStage || 0) < 1 && inv.clientEmail) {
        const res = await sendCloudEmail({
          to: inv.clientEmail,
          subject: `Friendly check-in: Invoice ${inv.invoiceNumber} (£${inv.amountGbp} GBP)`,
          text:
            `Hi ${inv.clientName},\n\n` +
            `Quick note in case this slipped past while you were out on jobs — invoice ${inv.invoiceNumber} (£${inv.amountGbp} GBP) is now past due.\n\n` +
            `${formatInvoiceEmailText(inv)}\n`,
          category: 'dunning-day3',
          env,
          fetchImpl,
        });
        if (res.ok) {
          inv.dunningStage = 1;
          remindersSent += 1;
        }
      } else if (daysPastDue >= 7 && (inv.dunningStage || 0) < 2 && inv.clientEmail) {
        const res = await sendCloudEmail({
          to: inv.clientEmail,
          subject: `Second Notice: Invoice ${inv.invoiceNumber} (£${inv.amountGbp} GBP) — Keep 24/7 AI Receptionist Active`,
          text:
            `Hi ${inv.clientName},\n\n` +
            `Your £${inv.amountGbp} GBP balance on ${inv.invoiceNumber} is 7 days overdue. Please settle within 7 days so your 24/7 AI Receptionist remains active without interruption.\n\n` +
            `${formatInvoiceEmailText(inv)}\n`,
          category: 'dunning-day7',
          env,
          fetchImpl,
        });
        if (res.ok) {
          inv.dunningStage = 2;
          remindersSent += 1;
        }
      } else if (daysPastDue >= 14 && (inv.dunningStage || 0) < 3) {
        inv.dunningStage = 3;
        if (inv.slug && store.tenants[inv.slug] && store.tenants[inv.slug].status === 'active') {
          store.tenants[inv.slug].status = 'paused_overdue';
          pausedTenants += 1;
        }
      }
    }

    // Day 25 Monthly Renewal Generation for Paid Recurring Clients
    if (inv.status === 'paid' && inv.recurring && inv.nextRenewalDate && !inv.renewalGenerated) {
      const renewalMs = new Date(`${inv.nextRenewalDate}T09:00:00Z`).getTime();
      const daysUntilRenewal = (renewalMs - now) / (86400 * 1000);
      if (daysUntilRenewal <= 5) {
        inv.renewalGenerated = true;
        const tenantBookings = store.bookings.filter(
          (b) => normalizeStr(b.tenantSlug) === normalizeStr(inv.slug)
        ).length;

        const nextInv = createCloudInvoiceRecord(
          store,
          {
            service: 'trades',
            plan: inv.plan,
            slug: inv.slug,
            clientName: inv.clientName,
            clientEmail: inv.clientEmail,
            companyNumber: inv.companyNumber,
            amountGbp: inv.amountGbp,
            standingOrderActive: inv.standingOrderActive,
            status: inv.standingOrderActive ? 'sent' : 'sent',
            notes: `Monthly renewal (${tenantBookings} bookings captured to date).`,
          },
          env
        );
        renewalsCreated += 1;
        await emailInvoiceOrReceipt(nextInv, { isReceipt: false, env, fetchImpl });
      }
    }
  }

  return {
    ok: true,
    markedOverdue,
    remindersSent,
    renewalsCreated,
    pausedTenants,
  };
}
