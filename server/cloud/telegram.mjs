/**
 * AI Vanguard — Mobile Telegram CEO Command Center (`POST /api/telegram`)
 *
 * Lets Samukeliso run the entire cloud business from his phone in Botswana (3G/4G/Wi-Fi, £0/mo):
 *   - Real-time push alerts (preview opens, live AI chats, Studio briefs, paid webhooks, cron sweeps)
 *   - 1-Tap Inline Buttons (`[📧 Send Ltd Email]`, `[🚀 Fulfill Client]`, `[💷 Mark Paid]`, `[🎯 Run Cycle]`)
 *   - Slash commands: `/status`, `/cycle`, `/hunt <city>`, `/outbox`, `/submissions`, `/fulfill <id>`,
 *     `/invoices`, `/paid <inv>`, `/tenants`, `/whoami`
 *   - Free-text Gemini 2.5 Flash AI Chief-of-Staff (queries live CRM & executes structured actions)
 */

import { generateCloudCompletion } from './llm.mjs';
import {
  fulfillClientTenant,
  runAutonomousCycle,
  runLeadScoutAgent,
  runOutreachAgent,
  runPreviewBuilderAgent,
} from './agents.mjs';
import {
  createCloudInvoiceRecord,
  emailInvoiceOrReceipt,
} from './payments.mjs';
import {
  getMailerStatus,
  getRemainingDailyEmailQuota,
  recordEmailSent,
  sendCloudEmail,
} from './mailer.mjs';
import { isSuppressedRecord, pushEvent } from './storage.mjs';

export function getTelegramStatus(env = process.env) {
  const token = (env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (env.TELEGRAM_ALLOWED_CHAT_ID || '').trim();
  return {
    configured: Boolean(token),
    lockedToFounder: Boolean(token && chatId),
    webhookSecretConfigured: Boolean(env.TELEGRAM_WEBHOOK_SECRET && env.TELEGRAM_WEBHOOK_SECRET.trim()),
  };
}

export async function sendTelegramMessage(
  chatId,
  text,
  { replyMarkup = null, env = process.env, fetchImpl = fetch } = {}
) {
  const token = (env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token || !chatId) return { ok: false, skipped: true };

  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: String(text || '').slice(0, 4000),
        parse_mode: 'Markdown',
        disable_web_page_preview: true,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    if (!res.ok) {
      // Retry without Markdown in case dynamic business names had unmatched underscores/asterisks
      await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: String(text || '').replace(/[*_`]/g, '').slice(0, 4000),
          disable_web_page_preview: true,
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        }),
      });
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export async function sendTelegramAlert(text, { replyMarkup = null, env = process.env, fetchImpl = fetch } = {}) {
  const chatId = (env.TELEGRAM_ALLOWED_CHAT_ID || '').trim();
  if (!chatId) return { ok: false, skipped: true };
  return sendTelegramMessage(chatId, text, { replyMarkup, env, fetchImpl });
}

async function answerCallbackQuery(callbackQueryId, text, { env = process.env, fetchImpl = fetch } = {}) {
  const token = (env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token || !callbackQueryId) return;
  try {
    await fetchImpl(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callback_query_id: callbackQueryId, text: String(text || '').slice(0, 180) }),
    });
  } catch {
    // non-fatal
  }
}

function buildStatusSummary(store, computeOverview, env = process.env) {
  const ov = computeOverview(store);
  const quota = getRemainingDailyEmailQuota(store, env);
  const mailer = getMailerStatus(env);
  const activeTenants = Object.values(store.tenants || {}).filter((t) => t.status === 'active').length;

  return (
    `📊 *AI Vanguard Cloud HQ (GBP £)*\n` +
    `• *MRR:* £${ov.mrrGbp}/mo (Collected: £${ov.collectedGbp} · Pending: £${ov.pendingGbp})\n` +
    `• *Active Live Clients:* ${activeTenants} · *Bookings:* ${store.bookings.length}\n` +
    `• *Pipeline:* ${ov.totalLeads} leads · ${ov.previewsLive} cloud previews · ${ov.studioSubmissions} briefs\n` +
    `• *Outreach:* ${ov.outreachQueued} queued · ${ov.outreachSent} sent · ${ov.outreachReplied} replied\n` +
    `• *Email Engine:* ${mailer.activeDriver} (${quota.sentToday}/${quota.dailyCap} sent today)\n` +
    `• *Storage:* ${ov.storageMode}`
  );
}

const HOME_KEYBOARD = {
  inline_keyboard: [
    [
      { text: '📊 Live Status', callback_data: 'cmd:status' },
      { text: '🎯 Run Cloud Cycle', callback_data: 'cmd:cycle' },
    ],
    [
      { text: '📬 Queued Outbox', callback_data: 'cmd:outbox' },
      { text: '📦 Studio Briefs', callback_data: 'cmd:submissions' },
    ],
    [
      { text: '🧾 Open Invoices', callback_data: 'cmd:invoices' },
      { text: '🏢 Live Clients', callback_data: 'cmd:tenants' },
    ],
  ],
};

export async function sendSingleOutboxEmail(store, slugOrId, { env = process.env, fetchImpl = fetch } = {}) {
  const item = store.outbox.find((o) => o.id === slugOrId || o.slug === slugOrId);
  if (!item) return { ok: false, error: 'Outbox item not found' };
  if (isSuppressedRecord(store, item)) {
    item.status = 'opted_out';
    return { ok: false, error: 'Lead is on GDPR/PECR suppression list' };
  }
  if (item.entityType !== 'corporate_ltd' || !item.b2bEmail?.to) {
    return {
      ok: false,
      error: item.emailBlockedReason || 'PECR Sole Trader Protection — use 1-tap WhatsApp/FB deep link instead',
    };
  }
  const res = await sendCloudEmail({
    to: item.b2bEmail.to,
    subject: item.b2bEmail.subject,
    text: item.b2bEmail.body,
    unsubscribeSlug: item.slug,
    category: 'outreach-manual-approve',
    env,
    fetchImpl,
  });
  if (!res.ok) return res;

  recordEmailSent(store);
  item.status = 'sent';
  item.sentAt = new Date().toISOString();
  item.lastTouchAt = item.sentAt;
  item.updatedAt = item.sentAt;
  const lead = store.leads.find((l) => l.slug === item.slug);
  if (lead && lead.stage === 'qualified') lead.stage = 'outreach_sent';
  pushEvent(store, {
    type: 'outreach',
    source: 'mobile-ceo',
    severity: 'success',
    message: `Dispatched Corporate B2B email to ${item.businessName} (${item.b2bEmail.to}).`,
  });
  return { ok: true, item, driver: res.driver };
}

export async function markInvoicePaidAndFulfill(
  store,
  invoiceIdOrNumber,
  { env = process.env, fetchImpl = fetch } = {}
) {
  const inv = store.invoices.find(
    (i) => i.id === invoiceIdOrNumber || i.invoiceNumber?.toLowerCase() === String(invoiceIdOrNumber).toLowerCase()
  );
  if (!inv) return { ok: false, error: 'Invoice not found' };

  inv.status = 'paid';
  inv.paidAt = inv.paidAt || new Date().toISOString();

  await emailInvoiceOrReceipt(inv, { isReceipt: true, env, fetchImpl });

  let fulfilled = null;
  if (inv.service === 'trades') {
    fulfilled = await fulfillClientTenant(store, {
      invoiceId: inv.id,
      submissionId: inv.submissionId,
      slug: inv.slug,
      businessName: inv.clientName,
      plan: inv.plan,
      contactEmail: inv.clientEmail,
      env,
      fetchImpl,
    });
  }

  pushEvent(store, {
    type: 'payment',
    source: 'billing-agent',
    severity: 'success',
    message: `Invoice ${inv.invoiceNumber} (£${inv.amountGbp} GBP) marked PAID${fulfilled ? ` & live tenant provisioned (${fulfilled.liveUrl})` : ''}.`,
  });

  return { ok: true, invoice: inv, fulfilled };
}

export async function handleTelegramWebhook(
  store,
  update,
  { computeOverview, saveStoreFn, env = process.env, fetchImpl = fetch }
) {
  const callback = update?.callback_query;
  const msg = callback?.message || update?.message || update?.edited_message;
  const chatId = String(msg?.chat?.id || '');
  if (!chatId) return { ok: true, ignored: true };

  const rawText = callback ? callback.data : String(msg?.text || '').trim();
  const allowedChatId = (env.TELEGRAM_ALLOWED_CHAT_ID || '').trim();

  // Safe bootstrap command so Samukeliso can discover his exact chat ID in 5 seconds
  if (rawText === '/whoami') {
    await sendTelegramMessage(
      chatId,
      `🔐 Your Telegram Chat ID is: \`${chatId}\`\nSet \`TELEGRAM_ALLOWED_CHAT_ID=${chatId}\` in Vercel Environment Variables to lock this bot exclusively to your phone.`,
      { env, fetchImpl }
    );
    return { ok: true };
  }

  if (!allowedChatId || chatId !== allowedChatId) {
    await sendTelegramMessage(
      chatId,
      allowedChatId
        ? '⛔ Unauthorized device. This AI Vanguard Command Bot is locked to the founder.'
        : `⚠️ Security Lock Pending: Send /whoami and set \`TELEGRAM_ALLOWED_CHAT_ID\` in Vercel Environment Variables before executing commands.`,
      { env, fetchImpl }
    );
    return { ok: true, unauthorized: true };
  }

  if (callback) {
    await answerCallbackQuery(callback.id, 'Working on it...', { env, fetchImpl });
  }

  // Normalize button callbacks (`cmd:status`, `send:slug`, `fulfill:id`, `paid:inv`) into commands
  let commandText = rawText;
  if (rawText.startsWith('cmd:')) commandText = `/${rawText.slice(4)}`;
  else if (rawText.startsWith('send:')) commandText = `/send ${rawText.slice(5)}`;
  else if (rawText.startsWith('fulfill:')) commandText = `/fulfill ${rawText.slice(8)}`;
  else if (rawText.startsWith('paid:')) commandText = `/paid ${rawText.slice(5)}`;

  const [cmdRaw, ...restArgs] = commandText.split(/\s+/);
  const cmd = cmdRaw.toLowerCase().split('@')[0];
  const argStr = restArgs.join(' ').trim();

  if (cmd === '/start' || cmd === '/help') {
    await sendTelegramMessage(
      chatId,
      `⚡ *AI Vanguard Mobile CEO Terminal*\n` +
        `Control your 24/7 UK/EU autonomous business from anywhere:\n\n` +
        `• \`/status\` — Live £ MRR, pipeline & agent telemetry\n` +
        `• \`/cycle\` — Run full autonomous cloud cycle now\n` +
        `• \`/hunt <city>\` — Scout city leads + build live previews\n` +
        `• \`/outbox\` — Review & 1-tap send outreach\n` +
        `• \`/submissions\` — View orders & 1-tap auto-fulfill\n` +
        `• \`/invoices\` — Open GBP invoices & 1-tap mark paid\n` +
        `• \`/tenants\` — Active £149–£249/mo client sites\n` +
        `• Or type *any instruction in plain English* to your Gemini COO.`,
      { replyMarkup: HOME_KEYBOARD, env, fetchImpl }
    );
    return { ok: true };
  }

  if (cmd === '/status') {
    await sendTelegramMessage(chatId, buildStatusSummary(store, computeOverview, env), {
      replyMarkup: HOME_KEYBOARD,
      env,
      fetchImpl,
    });
    return { ok: true };
  }

  if (cmd === '/cycle') {
    const cycle = await runAutonomousCycle(store, { city: argStr, useLlm: true, env, fetchImpl });
    await saveStoreFn(store);
    await sendTelegramMessage(
      chatId,
      `✅ *Autonomous Cloud Cycle Complete (${cycle.scout.city})*\n` +
        `• New Leads Qualified: *+${cycle.scout.addedCount}* (${cycle.scout.totalLeads} total)\n` +
        `• Live Previews Published: *+${cycle.previews.generatedCount}*\n` +
        `• Sequences Drafted: *+${cycle.outreach.draftedCount}*\n` +
        `• Corporate Emails Dispatched: *${cycle.outreach.day0Sent + cycle.outreach.followUpsSent}*\n` +
        `• Billing Reminders: *${cycle.billing.remindersSent}*`,
      { replyMarkup: HOME_KEYBOARD, env, fetchImpl }
    );
    return { ok: true };
  }

  if (cmd === '/hunt') {
    const city = argStr || '';
    const scout = await runLeadScoutAgent(store, { city, mode: 'overpass', limit: 12, env, fetchImpl });
    const prev = await runPreviewBuilderAgent(store, { limit: 15, useLlm: true, env, fetchImpl });
    const out = await runOutreachAgent(store, { useLlm: true, autoSendEmails: false, env, fetchImpl });
    await saveStoreFn(store);
    await sendTelegramMessage(
      chatId,
      `🎯 *City Sweep Done: ${scout.city}*\n` +
        `• Discovered: +${scout.addedCount} leads\n` +
        `• Live Previews Ready: +${prev.generatedCount}\n` +
        `• Outbox Queued: +${out.draftedCount}\n` +
        `Tap *📬 Queued Outbox* below to send or open 1-tap deep links.`,
      { replyMarkup: HOME_KEYBOARD, env, fetchImpl }
    );
    return { ok: true };
  }

  if (cmd === '/outbox') {
    const queued = store.outbox.filter((o) => o.status === 'queued').slice(0, 5);
    if (queued.length === 0) {
      await sendTelegramMessage(chatId, '📭 Outbox queue is empty. Tap *🎯 Run Cloud Cycle* or `/hunt Leeds` to load fresh UK leads.', {
        replyMarkup: HOME_KEYBOARD,
        env,
        fetchImpl,
      });
      return { ok: true };
    }
    for (const item of queued) {
      const buttons = [];
      if (item.entityType === 'corporate_ltd' && item.b2bEmail?.to) {
        buttons.push({ text: '📧 Send Ltd Email', callback_data: `send:${item.slug.slice(0, 48)}` });
      }
      if (item.previewUrl) {
        buttons.push({ text: '🌐 Preview', url: item.previewUrl });
      }
      const secondRow = [];
      if (item.deepLinks?.whatsapp) secondRow.push({ text: '💬 WhatsApp', url: item.deepLinks.whatsapp });
      if (item.deepLinks?.facebook) secondRow.push({ text: '📘 FB DM', url: item.deepLinks.facebook });

      await sendTelegramMessage(
        chatId,
        `📬 *${item.businessName}* (${item.city} · ${item.entityType === 'corporate_ltd' ? 'Ltd ✅' : 'Sole Trader 🛡️'})\n` +
          `Trade: ${item.trade}\n` +
          (item.b2bEmail?.to ? `Email: \`${item.b2bEmail.to}\`` : `Channel: HITL Social/WA`),
        {
          replyMarkup: {
            inline_keyboard: [buttons, ...(secondRow.length ? [secondRow] : [])].filter((r) => r.length > 0),
          },
          env,
          fetchImpl,
        }
      );
    }
    return { ok: true };
  }

  if (cmd === '/send') {
    const res = await sendSingleOutboxEmail(store, argStr, { env, fetchImpl });
    await saveStoreFn(store);
    await sendTelegramMessage(
      chatId,
      res.ok
        ? `✅ Sent Corporate B2B email to *${res.item.businessName}* (\`${res.item.b2bEmail.to}\`) via ${res.driver}.`
        : `⚠️ Could not send email: ${res.error}`,
      { env, fetchImpl }
    );
    return { ok: true };
  }

  if (cmd === '/submissions') {
    const pending = store.submissions.slice(0, 5);
    if (pending.length === 0) {
      await sendTelegramMessage(chatId, '📦 No Vision Studio or Website order submissions yet.', {
        replyMarkup: HOME_KEYBOARD,
        env,
        fetchImpl,
      });
      return { ok: true };
    }
    for (const sub of pending) {
      await sendTelegramMessage(
        chatId,
        `📦 *${sub.id}* — *${sub.businessName}*\n` +
          `Plan: ${sub.plan.toUpperCase()} (£${sub.monthlyGbp}/mo) · Status: *${sub.status}*\n` +
          `Contact: ${sub.contactEmail || sub.whatsapp || 'N/A'}`,
        {
          replyMarkup: {
            inline_keyboard: [
              [{ text: '🚀 1-Tap Fulfill Live Tenant', callback_data: `fulfill:${sub.id}` }],
            ],
          },
          env,
          fetchImpl,
        }
      );
    }
    return { ok: true };
  }

  if (cmd === '/fulfill') {
    const res = await fulfillClientTenant(store, { submissionId: argStr, slug: argStr, env, fetchImpl });
    await saveStoreFn(store);
    await sendTelegramMessage(
      chatId,
      `🚀 *Client Live!* Provisioned *${res.tenant.businessName}* (${res.tenant.plan.toUpperCase()} · £${res.tenant.monthlyGbp}/mo)\nLive Site & 24/7 AI Desk: ${res.liveUrl}`,
      { replyMarkup: HOME_KEYBOARD, env, fetchImpl }
    );
    return { ok: true };
  }

  if (cmd === '/invoices') {
    const openInvs = store.invoices.filter((i) => i.status !== 'paid').slice(0, 5);
    if (openInvs.length === 0) {
      await sendTelegramMessage(chatId, '🧾 All GBP invoices are settled (no unpaid invoices).', {
        replyMarkup: HOME_KEYBOARD,
        env,
        fetchImpl,
      });
      return { ok: true };
    }
    for (const inv of openInvs) {
      await sendTelegramMessage(
        chatId,
        `🧾 *${inv.invoiceNumber}* — *${inv.clientName}*\nAmount: *£${inv.amountGbp} GBP* (${inv.billingCycle}) · Status: *${inv.status}*`,
        {
          replyMarkup: {
            inline_keyboard: [
              [{ text: '💷 Mark PAID & Auto-Fulfill', callback_data: `paid:${inv.invoiceNumber}` }],
            ],
          },
          env,
          fetchImpl,
        }
      );
    }
    return { ok: true };
  }

  if (cmd === '/paid') {
    const res = await markInvoicePaidAndFulfill(store, argStr, { env, fetchImpl });
    await saveStoreFn(store);
    await sendTelegramMessage(
      chatId,
      res.ok
        ? `💷 *PAID £${res.invoice.amountGbp} GBP!* Receipt sent for *${res.invoice.invoiceNumber}*${
            res.fulfilled ? `\n🚀 Client Live at: ${res.fulfilled.liveUrl}` : ''
          }`
        : `⚠️ ${res.error}`,
      { replyMarkup: HOME_KEYBOARD, env, fetchImpl }
    );
    return { ok: true };
  }

  if (cmd === '/tenants') {
    const tenants = Object.values(store.tenants || {});
    if (tenants.length === 0) {
      await sendTelegramMessage(chatId, '🏢 No live client tenants provisioned yet.', {
        replyMarkup: HOME_KEYBOARD,
        env,
        fetchImpl,
      });
      return { ok: true };
    }
    const summary = tenants
      .slice(0, 10)
      .map((t) => `• *${t.businessName}* (${t.plan} £${t.monthlyGbp}/mo · ${t.status}) → ${t.liveUrl}`)
      .join('\n');
    await sendTelegramMessage(chatId, `🏢 *Active Client Tenants (${tenants.length}):*\n${summary}`, {
      replyMarkup: HOME_KEYBOARD,
      env,
      fetchImpl,
    });
    return { ok: true };
  }

  // Natural-Language Gemini 2.5 Flash AI Chief-of-Staff
  const ov = computeOverview(store);
  const coo = await generateCloudCompletion({
    systemPrompt:
      'You are the AI Chief Operating Officer for AI Vanguard (Samukeliso Mayabane). Return JSON: {"reply":"concise mobile answer","action":"none|run_cycle|hunt_city|create_invoice","actionParams":{}}.\n' +
      'Only trigger an action when the founder clearly asks to run a cycle, scout a city (`{"city":"Leeds"}`), or issue an invoice (`{"clientName":"...","clientEmail":"...","service":"trades|csv","plan":"starter|growth"}`).',
    userPrompt: `Live Business State: MRR £${ov.mrrGbp}, Collected £${ov.collectedGbp}, Pending £${ov.pendingGbp}, Leads ${ov.totalLeads}, Outbox Queued ${ov.outreachQueued}, Submissions ${ov.studioSubmissions}, Active Tenants ${Object.keys(store.tenants || {}).length}.\nFounder message: "${commandText}"`,
    jsonMode: true,
    fallbackFn: () => ({
      reply: buildStatusSummary(store, computeOverview, env),
      action: 'none',
      actionParams: {},
    }),
    env,
    fetchImpl,
  });

  let extraNote = '';
  const act = coo.data?.action;
  const params = coo.data?.actionParams || {};
  if (act === 'run_cycle') {
    const c = await runAutonomousCycle(store, { city: params.city || '', useLlm: true, env, fetchImpl });
    await saveStoreFn(store);
    extraNote = `\n\n✅ Executed Cloud Cycle (${c.scout.city}): +${c.scout.addedCount} leads, +${c.previews.generatedCount} previews.`;
  } else if (act === 'hunt_city' && params.city) {
    const s = await runLeadScoutAgent(store, { city: params.city, mode: 'overpass', limit: 10, env, fetchImpl });
    const p = await runPreviewBuilderAgent(store, { limit: 12, useLlm: true, env, fetchImpl });
    await runOutreachAgent(store, { useLlm: true, autoSendEmails: false, env, fetchImpl });
    await saveStoreFn(store);
    extraNote = `\n\n🎯 Executed ${s.city} Sweep: +${s.addedCount} leads, +${p.generatedCount} live previews.`;
  } else if (act === 'create_invoice' && params.clientName) {
    const inv = createCloudInvoiceRecord(store, params, env);
    await emailInvoiceOrReceipt(inv, { isReceipt: false, env, fetchImpl });
    await saveStoreFn(store);
    extraNote = `\n\n🧾 Issued GBP Invoice ${inv.invoiceNumber} (£${inv.amountGbp}) for ${inv.clientName}.`;
  }

  await sendTelegramMessage(chatId, `${coo.data?.reply || coo.text}${extraNote}`, {
    replyMarkup: HOME_KEYBOARD,
    env,
    fetchImpl,
  });
  return { ok: true };
}
