#!/usr/bin/env node
/**
 * AI Vanguard — PECR & UK GDPR Compliant Multi-Channel Trade Outreach Drafter
 *
 * Reads `data/trade-leads.json`, respects `data/suppression.json` (if present),
 * and drafts plain-spoken UK/IE tradesman messages (zero corporate jargon, GBP £ pricing):
 *   - Facebook DM + https://m.me/<handle>
 *   - Instagram DM + https://ig.me/m/<handle>
 *   - WhatsApp Msg + https://wa.me/<digits>?text=...
 *   - B2B Email ONLY for `corporate_ltd` (auto-attaches UK GDPR Art. 14 notice + 1-click opt-out)
 *     For `sole_trader`: `b2bEmail: null` and `emailBlockedReason: 'PECR_SOLE_TRADER_PROTECTION'`
 *   - 3-touch follow-up sequence (Day 0, Day 3, Day 7)
 *
 * Outputs:
 *   - `data/outreach-outbox.json`
 *   - `docs/OUTREACH_QUEUE.md`
 *
 * Usage:
 *   node scripts/outreach-drafter.mjs
 *   node scripts/outreach-drafter.mjs --use-llm=true
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { emitTelemetryEvent, generateWithFreeRouter } from "./lib/llm-router.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

export const PECR_SOLE_TRADER_BLOCK_REASON = "PECR_SOLE_TRADER_PROTECTION";
const SENDER_CONTACT_EMAIL = "samukeliso.mayabane@gmail.com";
const SENDER_WEBSITE = "https://aivanguardd.com";

/**
 * Loads global Do-Not-Contact suppression entries from `data/suppression.json` if present.
 */
export function loadSuppressionSet(suppressionPath = path.join(ROOT_DIR, "data", "suppression.json")) {
  const emails = new Set();
  const slugs = new Set();
  const businessNames = new Set();

  if (!fs.existsSync(suppressionPath)) {
    return { emails, slugs, businessNames, count: 0 };
  }

  try {
    const raw = JSON.parse(fs.readFileSync(suppressionPath, "utf8"));
    const items = Array.isArray(raw) ? raw : raw.items || raw.suppressed || [];

    for (const entry of items) {
      if (typeof entry === "string") {
        const clean = entry.trim().toLowerCase();
        if (!clean) continue;
        if (clean.includes("@")) emails.add(clean);
        else slugs.add(clean);
      } else if (entry && typeof entry === "object") {
        if (entry.email) emails.add(String(entry.email).trim().toLowerCase());
        if (entry.slug) slugs.add(String(entry.slug).trim().toLowerCase());
        if (entry.businessName) businessNames.add(String(entry.businessName).trim().toLowerCase());
      }
    }
  } catch {
    // Ignore malformed optional suppression file rather than crashing
  }

  return {
    emails,
    slugs,
    businessNames,
    count: emails.size + slugs.size + businessNames.size,
  };
}

export function isLeadSuppressed(lead, suppressionSet) {
  if (!suppressionSet) return false;
  const email = (lead.email || "").trim().toLowerCase();
  const slug = (lead.slug || "").trim().toLowerCase();
  const name = (lead.businessName || "").trim().toLowerCase();

  return (
    (email && suppressionSet.emails.has(email)) ||
    (slug && suppressionSet.slugs.has(slug)) ||
    (name && suppressionSet.businessNames.has(name))
  );
}

function normalizeWhatsAppDigits(raw = "") {
  return String(raw || "").replace(/\D+/g, "");
}

function summarizeGapPlainly(lead) {
  const flags = lead.gapFlags || {};
  if (flags.no_website) {
    return `noticed you've got strong local reviews in ${lead.city} but no standalone website yet`;
  }
  if (flags.facebook_only) {
    return `saw you're running everything off your Facebook page in ${lead.city} without your own site`;
  }
  if (flags.broken_or_http_only) {
    return `tried opening your website for ${lead.businessName} and saw it was throwing an error / showing as Not Secure`;
  }
  return `saw your site doesn't have an instant quote box or 24/7 missed-call WhatsApp catcher yet`;
}

export function buildGdprArt14Notice(lead) {
  const optOutUrl = `${SENDER_WEBSITE}/opt-out?slug=${encodeURIComponent(lead.slug)}`;
  return {
    optOutUrl,
    optOutLine: `One-click opt-out: Reply "STOP" or visit ${optOutUrl} and we will permanently suppress your details immediately.`,
    notice:
      `UK GDPR Article 14 Notice: AI Vanguard (${SENDER_WEBSITE}, contact: ${SENDER_CONTACT_EMAIL}) ` +
      `collected your corporate business contact details from public UK/IE trade listings and Companies House ` +
      `records under Legitimate Interests (UK GDPR Art. 6(1)(f) & UK PECR Reg. 22 corporate subscriber rules) ` +
      `to share a relevant B2B website demo for ${lead.businessName}. You have the right to object, request erasure, ` +
      `or opt out at any time with zero follow-up.`,
  };
}

/**
 * Drafts complete multi-channel, PECR-compliant outreach messages for a single lead.
 */
export async function draftOutreachForLead(lead, { useLlm = false, env = process.env, fetchImpl = fetch } = {}) {
  const previewUrl = lead.previewUrl || `${SENDER_WEBSITE}/sites/${lead.slug}`;
  const studioUrl = lead.studioUrl || `${SENDER_WEBSITE}/studio?slug=${lead.slug}`;
  const tradeShort = (lead.trade || "trade").split("&")[0].trim().toLowerCase();
  const gapHook = summarizeGapPlainly(lead);

  const defaultFacebookDm =
    `Hi ${lead.businessName} team — ${gapHook}. ` +
    `I mocked up a working trade website + 24/7 AI receptionist preview for you so you stop losing £300–£900 ${tradeShort} jobs while you're on the tools:\n` +
    `${previewUrl}\n\n` +
    `You can even tweak colours/layouts across 150 trade templates here: ${studioUrl}\n` +
    `Live setup is £149/mo (£0 setup, no long contract). Worth a quick look?`;

  const defaultInstagramDm =
    `Hey ${lead.businessName} — put together a quick live demo site + 24/7 missed-call AI helper for your ${lead.city} ${tradeShort} jobs: ${previewUrl} ` +
    `(you can test-drive 150 styles in our studio too: ${studioUrl}). Built for trades at £149/mo — happy to tweak anything if you like it.`;

  const defaultWhatsappMsg =
    `Hi ${lead.businessName}, quick one — ${gapHook}, so I built a free live preview website + 24/7 AI receptionist for your ${lead.city} jobs: ${previewUrl}\n` +
    `Try the chat box on the page — it quotes rough £ prices and catches leads when you can't answer the phone.\n` +
    `Want to change the style? Pick from 150 templates here: ${studioUrl}\n` +
    `If you'd like it live on your own domain, it's £149/mo (£0 setup). No worries if not — just reply STOP and I won't message again.`;

  let facebookDm = defaultFacebookDm;
  let instagramDm = defaultInstagramDm;
  let whatsappMsg = defaultWhatsappMsg;

  if (useLlm) {
    const routed = await generateWithFreeRouter({
      systemPrompt:
        "Write short, plain-spoken UK/IE tradesman DMs with GBP £149/mo pricing, zero corporate jargon, and include both the previewUrl and studioUrl verbatim. Return JSON with keys facebookDm, instagramDm, whatsappMsg.",
      userPrompt: `Business: ${lead.businessName}, City: ${lead.city}, Trade: ${lead.trade}, Gap: ${gapHook}, previewUrl: ${previewUrl}, studioUrl: ${studioUrl}`,
      jsonMode: true,
      fallbackFn: () => ({
        facebookDm: defaultFacebookDm,
        instagramDm: defaultInstagramDm,
        whatsappMsg: defaultWhatsappMsg,
      }),
      env,
      fetchImpl,
    });
    if (routed?.data?.facebookDm && routed?.data?.whatsappMsg) {
      facebookDm = String(routed.data.facebookDm);
      instagramDm = String(routed.data.instagramDm || defaultInstagramDm);
      whatsappMsg = String(routed.data.whatsappMsg);
    }
  }

  const fbHandle = (lead.facebookHandle || lead.slug).replace(/^@/, "");
  const igHandle = (lead.instagramHandle || lead.slug).replace(/^@/, "");
  const waDigits = normalizeWhatsAppDigits(lead.whatsapp || lead.phone);

  const facebookDeepLink = `https://m.me/${encodeURIComponent(fbHandle)}`;
  const instagramDeepLink = `https://ig.me/m/${encodeURIComponent(igHandle)}`;
  const whatsappDeepLink = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(whatsappMsg)}`
    : null;

  // STRICT UK PECR COMPLIANCE GATE
  const isCorporateLtd = lead.entityType === "corporate_ltd";
  let b2bEmail = null;
  let emailBlockedReason = null;

  if (isCorporateLtd) {
    const gdpr = buildGdprArt14Notice(lead);
    const subject = `Built a free live site + 24/7 AI receptionist preview for ${lead.businessName}`;
    const body =
      `Hi team at ${lead.businessName},\n\n` +
      `I ${gapHook}. Most busy ${lead.city} ${tradeShort} firms miss 4–6 calls a week while on a job — each one worth £250–£900.\n\n` +
      `Rather than send a sales pitch, I built a live working preview for ${lead.businessName} so you can test it yourself:\n` +
      `• Live Preview: ${previewUrl}\n` +
      `• Customize across 150 Trade Templates: ${studioUrl}\n\n` +
      `Try typing an emergency job into the chat widget on the preview page — that's the 24/7 AI receptionist that answers customers, checks postcodes, gives rough £ guide prices, and texts you the booking.\n\n` +
      `If you want us to put it live on your own domain:\n` +
      `• Starter: £149/mo (£0 setup) — Live trade website + 24/7 web & WhatsApp AI receptionist\n` +
      `• Growth: £249/mo — Adds automated calendar booking, voice-note replies & Google review booster\n` +
      `Simple monthly GBP bank transfer invoice or Skrill — no long lock-in.\n\n` +
      `Worth 5 minutes on WhatsApp, or shall I tweak anything on the preview?\n\n` +
      `Best,\n` +
      `Sam — AI Vanguard (${SENDER_WEBSITE})\n\n` +
      `---\n` +
      `${gdpr.optOutLine}\n` +
      `${gdpr.notice}`;

    const mailtoLink = lead.email
      ? `mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
      : null;

    b2bEmail = {
      to: lead.email || null,
      subject,
      body,
      mailtoLink,
      gdprArt14Notice: gdpr.notice,
      optOutLine: gdpr.optOutLine,
      optOutUrl: gdpr.optOutUrl,
      lawfulBasis: "UK_PECR_CORPORATE_SUBSCRIBER_LEGITIMATE_INTEREST",
    };
  } else {
    b2bEmail = null;
    emailBlockedReason = PECR_SOLE_TRADER_BLOCK_REASON;
  }

  const followUpSequence = [
    {
      day: 0,
      label: "Day 0 — Live Preview Drop",
      channel: isCorporateLtd ? "b2b_email_or_facebook_dm" : "facebook_dm_hitl",
      message: facebookDm,
    },
    {
      day: 3,
      label: "Day 3 — Quick Check-In",
      channel: "whatsapp_or_instagram_dm",
      message:
        `Hey ${lead.businessName}, just bumping the live preview I made for your ${lead.city} ${tradeShort} jobs in case you were flat out on site: ${previewUrl} ` +
        `Takes 30 seconds to tap through on your phone. Want me to swap any services or £ prices on it?`,
    },
    {
      day: 7,
      label: "Day 7 — Final Friendly Close",
      channel: "facebook_dm_hitl",
      message:
        `Last message from me on this one — I'll keep your ${lead.businessName} preview link live here (${previewUrl}) and the 150-template studio here (${studioUrl}) if you ever get tired of missing calls while on the tools. All the best with the jobs this week!`,
    },
  ];

  return {
    id: `outbox-${lead.slug}`,
    leadId: lead.id,
    slug: lead.slug,
    businessName: lead.businessName,
    trade: lead.trade,
    city: lead.city,
    entityType: lead.entityType,
    pecrEmailPermitted: isCorporateLtd,
    estimatedAnnualGbp: lead.estimatedAnnualGbp,
    gapScore: lead.gapScore,
    previewUrl,
    studioUrl,
    status: "queued",
    facebookDm,
    facebookDeepLink,
    instagramDm,
    instagramDeepLink,
    whatsappMsg,
    whatsappDeepLink,
    b2bEmail,
    emailBlockedReason,
    followUpSequence,
    draftedAt: new Date().toISOString(),
  };
}

function renderOutreachQueueMarkdown(items, suppressedLeads) {
  const ltdCount = items.filter((i) => i.b2bEmail !== null).length;
  const soleCount = items.filter((i) => i.b2bEmail === null).length;

  const lines = [
    `# AI Vanguard — HITL Trade Outreach Queue (UK & Ireland)`,
    ``,
    `- **Generated:** ${new Date().toISOString()}`,
    `- **Queued Prospects:** **${items.length}** (${ltdCount} Corporate Ltd · B2B Email + Social | ${soleCount} Sole Trader · HITL Social Only)`,
    `- **Suppressed (GDPR Do-Not-Contact):** **${suppressedLeads.length}**`,
    `- **Pricing:** Starter **£149/mo** (£0 setup) | Growth **£249/mo**`,
    ``,
    `> **UK PECR & Meta Anti-Ban Guardrails:**`,
    `> 1. Never auto-email sole traders — every sole trader below has \`emailBlockedReason: PECR_SOLE_TRADER_PROTECTION\`. Use the manual HITL Facebook / Instagram / WhatsApp deep links only.`,
    `> 2. Every Corporate Ltd email includes the mandatory UK GDPR Article 14 notice and 1-click opt-out.`,
    `> 3. Keep manual Meta DM volume natural (15–25 thoughtful sends/day max) and honour every \`STOP\` reply immediately via \`data/suppression.json\`.`,
    ``,
  ];

  for (const item of items) {
    const badge = item.b2bEmail
      ? `Corporate Ltd (B2B Email OK + GDPR Art. 14)`
      : `Sole Trader (HITL Social Only — Cold Email Blocked)`;

    lines.push(`---`);
    lines.push(`## ${item.businessName} — ${item.trade} (${item.city})`);
    lines.push(
      `- **PECR Classification:** ${badge} | **Est. Turnover:** £${Number(item.estimatedAnnualGbp || 0).toLocaleString("en-GB")}/yr | **Gap Score:** ${item.gapScore}/100`
    );
    lines.push(`- **Live Preview:** ${item.previewUrl}`);
    lines.push(`- **Vision Studio (150 Templates):** ${item.studioUrl}`);
    lines.push(
      `- **Quick Deep Links:** [Facebook m.me](${item.facebookDeepLink}) | [Instagram ig.me](${item.instagramDeepLink})${
        item.whatsappDeepLink ? ` | [WhatsApp wa.me](${item.whatsappDeepLink})` : ""
      }`
    );
    lines.push(``);
    lines.push(`### Facebook DM (\`${item.facebookDeepLink}\`)`);
    lines.push(`> ${item.facebookDm.replace(/\n/g, "\n> ")}`);
    lines.push(``);
    lines.push(`### Instagram DM (\`${item.instagramDeepLink}\`)`);
    lines.push(`> ${item.instagramDm.replace(/\n/g, "\n> ")}`);
    lines.push(``);
    lines.push(`### WhatsApp Message`);
    lines.push(`> ${item.whatsappMsg.replace(/\n/g, "\n> ")}`);
    lines.push(``);

    if (item.b2bEmail) {
      lines.push(`### B2B Corporate Email (\`${item.b2bEmail.to || "add corporate email"}\`)`);
      lines.push(`- **Subject:** ${item.b2bEmail.subject}`);
      lines.push(``);
      lines.push("```text");
      lines.push(item.b2bEmail.body);
      lines.push("```");
      lines.push(``);
    } else {
      lines.push(`### B2B Email: BLOCKED (\`${item.emailBlockedReason}\`)`);
      lines.push(`> Automated cold email is disabled for sole traders under UK PECR. Use manual social DM / inbound links above.`);
      lines.push(``);
    }

    lines.push(`### 3-Touch Follow-Up Cadence`);
    for (const step of item.followUpSequence) {
      lines.push(`- **Day ${step.day} (${step.label}):** ${step.message.replace(/\n+/g, " ")}`);
    }
    lines.push(``);
  }

  return lines.join("\n");
}

export async function runOutreachDrafter({
  leadsPath = path.join(ROOT_DIR, "data", "trade-leads.json"),
  suppressionPath = path.join(ROOT_DIR, "data", "suppression.json"),
  outboxJsonPath = path.join(ROOT_DIR, "data", "outreach-outbox.json"),
  queueMdPath = path.join(ROOT_DIR, "docs", "OUTREACH_QUEUE.md"),
  useLlm = false,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  if (!fs.existsSync(leadsPath)) {
    throw new Error(`Leads file not found at ${leadsPath}. Run trade-lead-agent.mjs first.`);
  }

  const rawParsed = JSON.parse(fs.readFileSync(leadsPath, "utf8"));
  const leads = (Array.isArray(rawParsed) ? rawParsed : rawParsed.leads || []).filter(
    (l) => l.inTargetBand !== false
  );

  const suppressionSet = loadSuppressionSet(suppressionPath);
  const outbox = [];
  const suppressedLeads = [];

  for (const lead of leads) {
    if (isLeadSuppressed(lead, suppressionSet)) {
      suppressedLeads.push({ slug: lead.slug, businessName: lead.businessName, email: lead.email || null });
      continue;
    }
    const drafted = await draftOutreachForLead(lead, { useLlm, env, fetchImpl });
    outbox.push(drafted);
  }

  fs.mkdirSync(path.dirname(outboxJsonPath), { recursive: true });
  fs.writeFileSync(outboxJsonPath, JSON.stringify(outbox, null, 2) + "\n", "utf8");

  fs.mkdirSync(path.dirname(queueMdPath), { recursive: true });
  fs.writeFileSync(queueMdPath, renderOutreachQueueMarkdown(outbox, suppressedLeads), "utf8");

  await emitTelemetryEvent(
    {
      source: "outreach-drafter",
      type: "outbox_drafted",
      level: "info",
      message: `Drafted ${outbox.length} PECR-compliant outreach bundles (${suppressedLeads.length} suppressed)`,
      meta: {
        draftedCount: outbox.length,
        corporateEmailCount: outbox.filter((i) => i.b2bEmail !== null).length,
        soleTraderBlockedCount: outbox.filter((i) => i.b2bEmail === null).length,
        suppressedCount: suppressedLeads.length,
      },
    },
    { env, fetchImpl }
  );

  return {
    outbox,
    suppressedLeads,
    outboxJsonPath,
    queueMdPath,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const useLlm = process.argv.slice(2).some((a) => a === "--use-llm=true" || a === "--use-llm=1");
  runOutreachDrafter({ useLlm })
    .then((res) => {
      const ltd = res.outbox.filter((i) => i.b2bEmail !== null).length;
      const sole = res.outbox.filter((i) => i.b2bEmail === null).length;
      console.log(
        `[outreach-drafter] Drafted ${res.outbox.length} leads (Ltd B2B email=${ltd}, Sole Trader blocked=${sole}, Suppressed=${res.suppressedLeads.length})`
      );
      console.log(`  Outbox JSON: ${res.outboxJsonPath}`);
      console.log(`  Queue MD:    ${res.queueMdPath}`);
    })
    .catch((err) => {
      console.error("[outreach-drafter] Failed:", err.message || err);
      process.exit(1);
    });
}
