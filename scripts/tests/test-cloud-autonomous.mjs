#!/usr/bin/env node
/**
 * AI Vanguard — End-to-End Integration Test Suite for v2.0 Autonomous Cloud Infrastructure
 *
 * Verifies:
 *   1. Cloud Autonomous Cycle (Scout -> Cloud Previews -> PECR Corporate Sequencer -> Billing)
 *   2. Storefront 1-Click Instant Preview & GBP Invoice Creation (`POST /api/orders`)
 *   3. Signed Paddle/Webhook Payment Verification -> Zero-Touch Live Tenant Auto-Provisioning
 *   4. 24/7 Cloud Multi-Tenant AI Receptionist (0800 111 999 Safety, Double-Booking Lock, Word-Safe STOP)
 *   5. 1-Click UK GDPR Art. 21 Opt-Out (`POST /api/opt-out`)
 *   6. Telegram Mobile CEO Bot Security Lock & Remote Command Execution (`POST /api/telegram`)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import opsHandler from '../../api/ops.js';
import { resetMemoryStoreForTests, defaultStore } from '../../server/cloud/storage.mjs';
import { runAutonomousCycle } from '../../server/cloud/agents.mjs';

function invokeApi({ method = 'GET', url = '/api/health', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const rawBody = body === null ? '' : typeof body === 'string' ? body : JSON.stringify(body);
    const req = {
      method,
      url,
      headers: {
        host: 'aivanguardd.com',
        'content-type': 'application/json',
        ...headers,
      },
      rawBody,
      body: body ?? undefined,
    };

    const resHeaders = {};
    const res = {
      statusCode: 200,
      setHeader(k, v) {
        resHeaders[k.toLowerCase()] = v;
      },
      end(chunk = '') {
        let json = null;
        try {
          json = chunk ? JSON.parse(chunk) : null;
        } catch {
          json = null;
        }
        resolve({ status: this.statusCode, headers: resHeaders, text: chunk, json });
      },
    };

    opsHandler(req, res).catch(reject);
  });
}

test('1. Autonomous Cloud Cycle discovers leads, builds cloud previews, and enforces UK PECR sole-trader rules', async () => {
  resetMemoryStoreForTests();
  const store = defaultStore();
  const sentEmails = [];

  const mockFetch = async (url, opts) => {
    if (String(url).includes('api.resend.com/emails')) {
      sentEmails.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ id: `re_${sentEmails.length}` }), { status: 200 });
    }
    throw new Error('Offline fixture test');
  };

  const cycle = await runAutonomousCycle(store, {
    city: 'Manchester',
    limit: 5,
    useLlm: false,
    autoSendEmails: true,
    env: {
      LLM_ROUTER_OFFLINE: '1',
      SCOUT_MODE: 'fixture',
      RESEND_API_KEY: 're_test_key',
      DAILY_EMAIL_CAP: '10',
      PUBLIC_SITE_URL: 'https://aivanguardd.com',
    },
    fetchImpl: mockFetch,
  });

  assert.equal(cycle.ok, true);
  assert.ok(store.leads.length >= 3, 'Should populate leads in Cloud Store');
  assert.ok(Object.keys(store.previews).length >= 3, 'Should generate dynamic cloud preview manifests');

  const soleTraderOutbox = store.outbox.find((o) => o.entityType === 'sole_trader');
  assert.ok(soleTraderOutbox, 'Should include sole trader in HITL outbox');
  assert.equal(soleTraderOutbox.b2bEmail, null, 'Sole trader cold email MUST be null under UK PECR');
  assert.equal(soleTraderOutbox.emailBlockedReason, 'PECR_SOLE_TRADER_PROTECTION');

  assert.ok(sentEmails.length >= 2, 'Should automatically dispatch Corporate Ltd Day-0 emails');
  assert.ok(
    sentEmails.every((mail) => mail.headers?.['List-Unsubscribe']?.includes('/api/opt-out?slug=')),
    'Every corporate email must carry RFC 8058 One-Click Unsubscribe header'
  );
});

test('2. Storefront POST /api/orders builds instant live preview & issues GBP invoice', async () => {
  resetMemoryStoreForTests();
  delete process.env.OPS_PASSCODE;
  process.env.LLM_ROUTER_OFFLINE = '1';
  process.env.PADDLE_CHECKOUT_STARTER_URL = 'https://pay.paddle.io/hsc_starter_149';

  // A. Free Preview Request -> Instant Live Preview built on the spot!
  const prevRes = await invokeApi({
    method: 'POST',
    url: '/api/orders',
    body: {
      mode: 'preview',
      service: 'trades',
      plan: 'starter',
      name: 'Dave Hughes',
      email: 'dave@sheffieldheatingltd.co.uk',
      businessName: 'Sheffield Heating & Boilers Ltd',
      city: 'Sheffield',
      notes: 'Gas Safe combi repairs across S1–S17',
    },
  });

  assert.equal(prevRes.status, 201);
  assert.equal(prevRes.json.ok, true);
  assert.ok(prevRes.json.instantPreviewUrl?.startsWith('/sites/'), 'Should return instant live preview URL');

  // Verify the cloud preview is immediately resolvable by GET /api/previews/:slug
  const slug = prevRes.json.instantPreviewUrl.replace('/sites/', '');
  const fetchPreview = await invokeApi({
    method: 'GET',
    url: `/api/previews/${slug}`,
  });
  assert.equal(fetchPreview.status, 200);
  assert.equal(fetchPreview.json.item.businessName, 'Sheffield Heating & Boilers Ltd');
  assert.equal(fetchPreview.json.item.mode, 'preview');

  // B. Paid Order Request -> Issues formal GBP Invoice + Dynamic Checkout Link
  const orderRes = await invokeApi({
    method: 'POST',
    url: '/api/orders',
    body: {
      mode: 'invoice',
      service: 'trades',
      plan: 'starter',
      slug,
      name: 'Dave Hughes',
      email: 'dave@sheffieldheatingltd.co.uk',
      businessName: 'Sheffield Heating & Boilers Ltd',
    },
  });

  assert.equal(orderRes.status, 201);
  assert.ok(orderRes.json.invoice?.invoiceNumber?.startsWith('AIV-TRD-'));
  assert.equal(orderRes.json.invoice?.amountGbp, 149);
  assert.ok(orderRes.json.checkoutUrl?.includes('custom_invoice='));
});

test('3. Signed Paddle Payment Webhook marks GBP invoice PAID and auto-provisions Live Client Tenant', async () => {
  process.env.PADDLE_WEBHOOK_SECRET = 'pdl_ntfset_test_secret_2026';

  // Grab existing invoice from previous test
  const invList = await invokeApi({ method: 'GET', url: '/api/invoices' });
  const targetInvoice = invList.json.items[0];
  assert.ok(targetInvoice, 'Invoice should exist');

  const webhookPayload = {
    event_type: 'transaction.completed',
    data: {
      customer: { email: targetInvoice.clientEmail, name: targetInvoice.clientName },
      details: { totals: { total: '14900' } },
      custom_data: {
        invoiceNumber: targetInvoice.invoiceNumber,
        slug: targetInvoice.slug,
      },
    },
  };
  const rawBody = JSON.stringify(webhookPayload);
  const ts = Math.floor(Date.now() / 1000);
  const h1 = crypto
    .createHmac('sha256', process.env.PADDLE_WEBHOOK_SECRET)
    .update(`${ts}:${rawBody}`)
    .digest('hex');

  const hookRes = await invokeApi({
    method: 'POST',
    url: '/api/webhooks/payment',
    headers: {
      'paddle-signature': `ts=${ts};h1=${h1}`,
    },
    body: rawBody,
  });

  assert.equal(hookRes.status, 200);
  assert.equal(hookRes.json.ok, true);
  assert.equal(hookRes.json.settled.invoice.status, 'paid');
  assert.ok(hookRes.json.settled.fulfilled?.liveUrl?.includes(`/sites/${targetInvoice.slug}`));

  // Verify `/api/previews/:slug` now returns `mode: 'live_client'` (white-label mode, preview bar hidden!)
  const liveCheck = await invokeApi({
    method: 'GET',
    url: `/api/previews/${targetInvoice.slug}`,
  });
  assert.equal(liveCheck.status, 200);
  assert.equal(liveCheck.json.item.mode, 'live_client');
});

test('4. Serverless 24/7 AI Receptionist handles UK gas emergencies, word-safe stopcock vs STOP, and slot bookings', async () => {
  // 1) "stopcock" must NOT trigger GDPR opt-out, while burst pipe triggers water isolation advice
  const waterTurn = await invokeApi({
    method: 'POST',
    url: '/api/receptionist/chat',
    body: {
      slug: 'manchester-boiler-plumbing',
      senderId: 'cust-101',
      message: 'We have a burst pipe and cannot find the stopcock in M14!',
    },
  });
  assert.equal(waterTurn.status, 200);
  assert.equal(Boolean(waterTurn.json.optedOut), false);
  assert.equal(waterTurn.json.safetyAlert, 'water_burst');

  // 2) Gas leak triggers 0800 111 999
  const gasTurn = await invokeApi({
    method: 'POST',
    url: '/api/receptionist/chat',
    body: {
      slug: 'manchester-boiler-plumbing',
      senderId: 'cust-102',
      message: 'I smell gas near the combi boiler',
    },
  });
  assert.equal(gasTurn.status, 200);
  assert.ok(gasTurn.json.reply.includes('0800 111 999'));

  // 3) Providing postcode + UK mobile phone locks in a double-booking-safe JOB-XXXX appointment
  const bookTurn = await invokeApi({
    method: 'POST',
    url: '/api/receptionist/chat',
    body: {
      slug: 'manchester-boiler-plumbing',
      senderId: 'cust-103',
      customerName: 'Sarah',
      message: 'Annual boiler service needed in M20 4BW, my number is 07700 900123',
    },
  });
  assert.equal(bookTurn.status, 200);
  assert.ok(bookTurn.json.booking?.bookingRef?.startsWith('JOB-'));

  // 4) Exact "STOP" triggers permanent opt-out
  const stopTurn = await invokeApi({
    method: 'POST',
    url: '/api/receptionist/chat',
    body: {
      slug: 'manchester-boiler-plumbing',
      senderId: 'cust-104',
      message: 'STOP',
    },
  });
  assert.equal(stopTurn.status, 200);
  assert.equal(stopTurn.json.optedOut, true);
});

test('5. Public 1-Click Opt-Out endpoint (/api/opt-out) suppresses prospects immediately', async () => {
  const res = await invokeApi({
    method: 'POST',
    url: '/api/opt-out',
    body: {
      slug: 'some-prospect-ltd',
      email: 'director@someprospect.co.uk',
    },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.suppressed, true);
});

test('6. Mobile Telegram CEO Bot blocks unauthorized phones and serves authorized founder', async () => {
  process.env.TELEGRAM_ALLOWED_CHAT_ID = '99887766';
  delete process.env.TELEGRAM_BOT_TOKEN; // dry-run mode without network call

  // Stranger phone blocked
  const unauthorized = await invokeApi({
    method: 'POST',
    url: '/api/telegram',
    body: {
      message: { chat: { id: 111111 }, text: '/status' },
    },
  });
  assert.equal(unauthorized.status, 200);
  assert.equal(unauthorized.json.unauthorized, true);

  // Founder phone authorized
  const authorized = await invokeApi({
    method: 'POST',
    url: '/api/telegram',
    body: {
      message: { chat: { id: 99887766 }, text: '/status' },
    },
  });
  assert.equal(authorized.status, 200);
  assert.equal(Boolean(authorized.json.unauthorized), false);
});
