#!/usr/bin/env node
/**
 * AI Vanguard — Comprehensive Unit & Integration Test Suite for Trade Lead Agents
 *
 * Run with:
 *   node --test scripts/tests/test-agents.mjs
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { generateWithFreeRouter, getRouterStatus } from "../lib/llm-router.mjs";
import {
  TARGET_BAND_MAX_GBP,
  TARGET_BAND_MIN_GBP,
  auditDigitalGaps,
  enrichCompanyEntity,
  escapeCsvCell,
  estimateRevenueProxy,
  processTradeLeads,
  runTradeLeadAgent,
  toCsv,
} from "../trade-lead-agent.mjs";
import {
  PROTECTED_SHOWCASE_SLUGS,
  buildPreviewForLead,
  mergePreviewManifest,
  runPreviewGenerator,
  selectTemplateIdForLead,
} from "../preview-generator.mjs";
import {
  PECR_SOLE_TRADER_BLOCK_REASON,
  draftOutreachForLead,
  runOutreachDrafter,
} from "../outreach-drafter.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..", "..");

function makeTempDir(prefix = "aiv-agent-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// ============================================================================
// 1. Revenue-Proxy Band Inclusion / Exclusion (£8k–£400k GBP)
// ============================================================================

test("Revenue-proxy estimator excludes part-time hobbyists below £8,000 GBP", () => {
  const hobbyist = {
    businessName: "Weekend Odd Jobs by Gary",
    trade: "Handyman & Property Maintenance",
    sicCode: "43390",
    incorporatedYear: 2026,
    reviewCount: 0,
    vanCount: 0,
    entityType: "sole_trader",
    isPartTimeHobbyist: true,
  };

  const result = estimateRevenueProxy(hobbyist, 2026);
  assert.equal(result.inTargetBand, false);
  assert.equal(result.targetBandReason, "below_min_hobbyist");
  assert.ok(result.estimatedAnnualGbp < TARGET_BAND_MIN_GBP);
});

test("Revenue-proxy estimator includes typical 1–3 van UK/IE trade firms within £8k–£400k GBP", () => {
  const qualifiedPlumber = {
    businessName: "Manchester Boiler & Heating Ltd",
    trade: "Plumbing & Heating",
    sicCode: "43220",
    incorporatedYear: 2019,
    reviewCount: 42,
    vanCount: 2,
    entityType: "corporate_ltd",
  };

  const result = estimateRevenueProxy(qualifiedPlumber, 2026);
  assert.equal(result.inTargetBand, true);
  assert.equal(result.targetBandReason, "qualified_smb_band");
  assert.ok(
    result.estimatedAnnualGbp >= TARGET_BAND_MIN_GBP && result.estimatedAnnualGbp <= TARGET_BAND_MAX_GBP,
    `Expected £8k–£400k, got £${result.estimatedAnnualGbp}`
  );
  assert.ok(result.estimatedAnnualUsd >= 10000 && result.estimatedAnnualUsd <= 500000);
});

test("Revenue-proxy estimator excludes national PLC chains above £400,000 GBP", () => {
  const enterprise = {
    businessName: "British National HomeServe Heating Group PLC",
    trade: "Plumbing & Heating",
    sicCode: "43220",
    incorporatedYear: 1994,
    reviewCount: 4200,
    vanCount: 85,
    entityType: "corporate_ltd",
  };

  const result = estimateRevenueProxy(enterprise, 2026);
  assert.equal(result.inTargetBand, false);
  assert.equal(result.targetBandReason, "above_max_enterprise");
  assert.ok(result.estimatedAnnualGbp > TARGET_BAND_MAX_GBP);
});

test("Fixture dataset pipeline filters out hobbyist & enterprise while keeping qualified SMB leads", async () => {
  const fixturePath = path.join(ROOT_DIR, "data", "uk-trade-fixtures.json");
  const raw = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  const { qualified, excluded } = await processTradeLeads(raw, {
    auditHttp: false,
    env: { DISABLE_MONITOR_TELEMETRY: "1" },
  });

  assert.ok(qualified.length >= 10, `Expected at least 10 qualified leads, got ${qualified.length}`);
  assert.equal(excluded.length, 2, "Expected exactly 2 excluded leads (hobbyist + PLC chain)");
  assert.ok(qualified.every((l) => l.inTargetBand === true));
  assert.ok(qualified.every((l) => l.estimatedAnnualGbp >= 8000 && l.estimatedAnnualGbp <= 400000));
});

// ============================================================================
// 2. Digital Gap Scoring & CSV Escaping
// ============================================================================

test("Digital gap audit scores no_website > facebook_only > broken/http > healthy site", async () => {
  const noSite = await auditDigitalGaps({
    website: "",
    hasBookingWidget: false,
    hasAiReceptionist: false,
  });
  const fbOnly = await auditDigitalGaps({
    website: "https://www.facebook.com/manchesterboilerheating",
    hasBookingWidget: false,
    hasAiReceptionist: false,
  });
  const brokenSite = await auditDigitalGaps({
    website: "http://avonapexroofing.co.uk",
    httpStatus: 503,
    httpsEnabled: false,
    hasBookingWidget: false,
    hasAiReceptionist: false,
  });
  const healthySite = await auditDigitalGaps({
    website: "https://modernplumber.co.uk",
    httpStatus: 200,
    httpsEnabled: true,
    hasBookingWidget: true,
    hasAiReceptionist: true,
  });

  assert.equal(noSite.gapFlags.no_website, true);
  assert.equal(fbOnly.gapFlags.facebook_only, true);
  assert.equal(brokenSite.gapFlags.broken_or_http_only, true);
  assert.equal(healthySite.gapScore, 0);

  assert.ok(noSite.gapScore >= fbOnly.gapScore, "No website should score >= Facebook-only");
  assert.ok(fbOnly.gapScore >= brokenSite.gapScore, "Facebook-only should score >= broken HTTP");
  assert.ok(brokenSite.gapScore > healthySite.gapScore, "Broken site must outscore healthy site");
  assert.ok(noSite.gapReasons.length >= 2);
});

test("RFC-4180 CSV exporter escapes commas, quotes, and arrays cleanly", () => {
  assert.equal(escapeCsvCell('Smith, "Bob" & Sons'), '"Smith, ""Bob"" & Sons"');
  const csv = toCsv([
    {
      id: "id-1",
      slug: "test-plumbing",
      businessName: 'North, "Rapid" Plumbing Ltd',
      trade: "Plumbing & Heating",
      gapReasons: ["No website", "No AI receptionist"],
    },
  ]);
  assert.ok(csv.includes('"North, ""Rapid"" Plumbing Ltd"'));
  assert.ok(csv.includes("No website; No AI receptionist"));
});

test("Companies House enricher classifies Ltd vs sole trader accurately", async () => {
  const ltd = await enrichCompanyEntity(
    { businessName: "Manchester Boiler & Heating Ltd", companyNumber: "11842091", companyStatus: "active" },
    { env: {} }
  );
  const sole = await enrichCompanyEntity(
    { businessName: "Leeds Rapid Plumbing & Gas", companyNumber: null },
    { env: {} }
  );

  assert.equal(ltd.entityType, "corporate_ltd");
  assert.equal(ltd.pecrEmailPermitted, true);
  assert.equal(sole.entityType, "sole_trader");
  assert.equal(sole.pecrEmailPermitted, false);
});

// ============================================================================
// 3. UK PECR & GDPR Outreach Compliance
// ============================================================================

test("PECR compliance: sole traders MUST have b2bEmail === null and PECR_SOLE_TRADER_PROTECTION", async () => {
  const soleLead = {
    id: "lead-leeds-rapid",
    slug: "leeds-rapid-plumbing-and-gas",
    businessName: "Leeds Rapid Plumbing & Gas",
    trade: "Plumbing & Heating",
    city: "Leeds",
    entityType: "sole_trader",
    estimatedAnnualGbp: 92000,
    gapScore: 100,
    gapFlags: { no_website: true },
    phone: "+44 113 496 0312",
    whatsapp: "+447700900312",
    email: "callum.leedsplumbing@gmail.com",
    facebookHandle: "leedsrapidplumbing",
    instagramHandle: "leedsrapidplumbing",
  };

  const drafted = await draftOutreachForLead(soleLead, { env: { DISABLE_MONITOR_TELEMETRY: "1" } });

  assert.equal(drafted.b2bEmail, null);
  assert.equal(drafted.emailBlockedReason, PECR_SOLE_TRADER_BLOCK_REASON);
  assert.ok(drafted.facebookDeepLink.startsWith("https://m.me/"));
  assert.ok(drafted.instagramDeepLink.startsWith("https://ig.me/m/"));
  assert.ok(drafted.whatsappDeepLink.startsWith("https://wa.me/447700900312"));
  assert.ok(drafted.facebookDm.includes("https://aivanguardd.com/sites/leeds-rapid-plumbing-and-gas"));
  assert.ok(drafted.facebookDm.includes("https://aivanguardd.com/studio?slug=leeds-rapid-plumbing-and-gas"));
  assert.ok(drafted.facebookDm.includes("£149/mo"));
  assert.equal(drafted.followUpSequence.length, 3);
  assert.deepEqual(
    drafted.followUpSequence.map((s) => s.day),
    [0, 3, 7]
  );
});

test("PECR compliance: corporate_ltd receives B2B email with UK GDPR Art. 14 notice & 1-click opt-out", async () => {
  const ltdLead = {
    id: "lead-manchester-boiler",
    slug: "manchester-boiler-and-heating-ltd",
    businessName: "Manchester Boiler & Heating Ltd",
    trade: "Plumbing & Heating",
    city: "Manchester",
    entityType: "corporate_ltd",
    estimatedAnnualGbp: 185000,
    gapScore: 90,
    gapFlags: { facebook_only: true },
    phone: "+44 161 496 0421",
    whatsapp: "+447700900421",
    email: "bookings@manchesterboilerheating.co.uk",
    facebookHandle: "manchesterboilerheating",
    instagramHandle: "manchesterboilerheating",
  };

  const drafted = await draftOutreachForLead(ltdLead, { env: { DISABLE_MONITOR_TELEMETRY: "1" } });

  assert.notEqual(drafted.b2bEmail, null);
  assert.equal(drafted.emailBlockedReason, null);
  assert.match(drafted.b2bEmail.body, /UK GDPR Article 14 Notice/i);
  assert.match(drafted.b2bEmail.body, /opt-out/i);
  assert.ok(drafted.b2bEmail.body.includes("£149/mo"));
  assert.ok(drafted.b2bEmail.body.includes("https://aivanguardd.com/sites/manchester-boiler-and-heating-ltd"));
  assert.ok(drafted.b2bEmail.body.includes("https://aivanguardd.com/studio?slug=manchester-boiler-and-heating-ltd"));
});

test("Outreach drafter honours data/suppression.json and excludes suppressed emails & slugs", async () => {
  const tmpDir = makeTempDir("aiv-outbox-");
  const leadsPath = path.join(tmpDir, "trade-leads.json");
  const suppressionPath = path.join(tmpDir, "suppression.json");
  const outboxJsonPath = path.join(tmpDir, "outreach-outbox.json");
  const queueMdPath = path.join(tmpDir, "OUTREACH_QUEUE.md");

  fs.writeFileSync(
    leadsPath,
    JSON.stringify([
      {
        id: "l1",
        slug: "suppressed-plumber-ltd",
        businessName: "Suppressed Plumber Ltd",
        trade: "Plumbing & Heating",
        city: "Leeds",
        entityType: "corporate_ltd",
        estimatedAnnualGbp: 120000,
        gapScore: 90,
        email: "stopme@suppressed.co.uk",
      },
      {
        id: "l2",
        slug: "active-spark-ltd",
        businessName: "Active Spark Ltd",
        trade: "Electrical Services",
        city: "Dublin",
        entityType: "corporate_ltd",
        estimatedAnnualGbp: 145000,
        gapScore: 85,
        email: "hello@activespark.ie",
      },
    ])
  );

  fs.writeFileSync(suppressionPath, JSON.stringify([{ email: "stopme@suppressed.co.uk" }]));

  const res = await runOutreachDrafter({
    leadsPath,
    suppressionPath,
    outboxJsonPath,
    queueMdPath,
    env: { DISABLE_MONITOR_TELEMETRY: "1" },
  });

  assert.equal(res.outbox.length, 1);
  assert.equal(res.outbox[0].slug, "active-spark-ltd");
  assert.equal(res.suppressedLeads.length, 1);
  assert.ok(fs.existsSync(outboxJsonPath));
  assert.ok(fs.existsSync(queueMdPath));

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

// ============================================================================
// 4. Preview Generator Schema Validity & Safe Manifest Merging
// ============================================================================

test("Preview generator maps leads to tpl-001..tpl-150 and produces valid TradePreviewPage schema", async () => {
  const lead = {
    slug: "clyde-valley-rewire-and-electrical-ltd",
    businessName: "Clyde Valley Rewire & Electrical Ltd",
    trade: "Electrical Services",
    city: "Glasgow",
    postcodeArea: "G1–G53",
    phone: "+44 141 496 0629",
    whatsapp: "+447700900629",
    email: "enquiries@clydevalleyelectrical.co.uk",
    estimatedAnnualGbp: 165000,
    entityType: "corporate_ltd",
    accreditations: ["SELECT Approved", "NICEIC Domestic Installer"],
  };

  const tplId = selectTemplateIdForLead(lead);
  assert.match(tplId, /^tpl-(0[0-9]{2}|1[0-4][0-9]|150)$/);

  const preview = await buildPreviewForLead(lead, { useLlm: false });
  assert.equal(preview.slug, lead.slug);
  assert.equal(preview.templateId, tplId);
  assert.equal(preview.businessName, lead.businessName);
  assert.equal(preview.trade, lead.trade);
  assert.equal(preview.city, lead.city);
  assert.equal(preview.postcodeArea, lead.postcodeArea);
  assert.equal(preview.phone, lead.phone);
  assert.equal(preview.whatsapp, lead.whatsapp);
  assert.equal(preview.email, lead.email);
  assert.equal(preview.estimatedAnnualGbp, lead.estimatedAnnualGbp);
  assert.equal(preview.entityType, "corporate_ltd");
  assert.ok(Array.isArray(preview.accreditations) && preview.accreditations.length >= 2);
  assert.ok(preview.heroHeadline.length > 10);
  assert.ok(preview.heroSubheadline.length > 20);
  assert.ok(Array.isArray(preview.services) && preview.services.length >= 3);
  assert.ok(preview.services.every((s) => typeof s.priceGbp === "number" && s.priceLabel.includes("£")));
  assert.ok(Array.isArray(preview.reviews) && preview.reviews.length >= 2);
  assert.ok(preview.aiReceptionist.greeting.includes(lead.businessName));
  assert.equal(typeof preview.aiReceptionist.emergencyFeeGbp, "number");
  assert.ok(preview.aiReceptionist.tone.length > 0);
  assert.ok(preview.aiReceptionist.hours.length > 0);
});

test("Preview manifest merge preserves protected showcase entries and never overwrites showcase JSON files", async () => {
  const tmpDir = makeTempDir("aiv-previews-");
  const leadsPath = path.join(tmpDir, "trade-leads.json");
  const previewsDir = path.join(tmpDir, "previews");
  fs.mkdirSync(previewsDir, { recursive: true });

  // Seed 3 protected showcase JSONs & manifest
  const showcaseManifest = {
    previews: [
      { slug: "manchester-boiler-plumbing", businessName: "Showcase Manchester Boiler", showcase: true },
      { slug: "dublin-spark-electrical", businessName: "Showcase Dublin Spark", showcase: true },
      { slug: "bristol-apex-roofing", businessName: "Showcase Bristol Apex", showcase: true },
    ],
  };
  fs.writeFileSync(path.join(previewsDir, "index.json"), JSON.stringify(showcaseManifest, null, 2));
  fs.writeFileSync(
    path.join(previewsDir, "bristol-apex-roofing.json"),
    JSON.stringify({ slug: "bristol-apex-roofing", sentinel: "DO_NOT_OVERWRITE" })
  );

  // Supply leads including one colliding showcase slug and one new lead
  fs.writeFileSync(
    leadsPath,
    JSON.stringify([
      {
        slug: "bristol-apex-roofing",
        businessName: "Attempted Overwrite Roofing",
        trade: "Roofing & Guttering",
        city: "Bristol",
        entityType: "sole_trader",
        estimatedAnnualGbp: 95000,
      },
      {
        slug: "sheffield-slate-roofing-ltd",
        businessName: "Sheffield Slate Roofing Ltd",
        trade: "Roofing & Guttering",
        city: "Sheffield",
        entityType: "corporate_ltd",
        estimatedAnnualGbp: 140000,
      },
    ])
  );

  const res = await runPreviewGenerator({
    leadsPath,
    previewsDir,
    env: { DISABLE_MONITOR_TELEMETRY: "1" },
  });

  // Protected showcase file untouched
  const protectedFile = JSON.parse(fs.readFileSync(path.join(previewsDir, "bristol-apex-roofing.json"), "utf8"));
  assert.equal(protectedFile.sentinel, "DO_NOT_OVERWRITE");
  assert.ok(res.skippedProtected.includes("bristol-apex-roofing"));

  // New preview file written
  const newPreview = JSON.parse(fs.readFileSync(path.join(previewsDir, "sheffield-slate-roofing-ltd.json"), "utf8"));
  assert.equal(newPreview.businessName, "Sheffield Slate Roofing Ltd");

  // Manifest contains all 3 showcase entries untouched + new slug
  const merged = JSON.parse(fs.readFileSync(path.join(previewsDir, "index.json"), "utf8"));
  assert.equal(merged.previews.length, 4);
  for (const protectedSlug of PROTECTED_SHOWCASE_SLUGS) {
    const entry = merged.previews.find((p) => p.slug === protectedSlug);
    assert.ok(entry && entry.showcase === true, `Showcase entry ${protectedSlug} must remain intact`);
  }
  assert.ok(merged.previews.some((p) => p.slug === "sheffield-slate-roofing-ltd"));

  // Also test array-of-objects manifest format merging directly
  const arrayMerged = mergePreviewManifest(
    [{ slug: "manchester-boiler-plumbing", showcase: true }],
    [{ slug: "manchester-boiler-plumbing", businessName: "Bad" }, { slug: "new-lead", businessName: "Good" }]
  );
  assert.equal(arrayMerged.length, 2);
  assert.equal(arrayMerged[0].showcase, true);
  assert.equal(arrayMerged[1].slug, "new-lead");

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

// ============================================================================
// 5. Offline LLM Router Fallback & Multi-Provider Cascade Reliability
// ============================================================================

test("LLM router falls back deterministically offline with zero API keys", async () => {
  const status = getRouterStatus({});
  assert.equal(status.providers.length, 6);
  assert.equal(status.providers[0].id, "gemini");
  assert.equal(status.providers[5].id, "offline-fallback");
  assert.equal(status.configuredCloudProviders.length, 0);

  const result = await generateWithFreeRouter({
    systemPrompt: "Test system",
    userPrompt: "Draft JSON for Leeds plumber",
    jsonMode: true,
    fallbackFn: () => ({ headline: "Fast Leeds Boiler Repair", priceGbp: 95 }),
    env: { DISABLE_OLLAMA: "1", DISABLE_MONITOR_TELEMETRY: "1" },
  });

  assert.equal(result.provider, "offline-fallback");
  assert.equal(result.usedFallback, true);
  assert.deepEqual(result.data, { headline: "Fast Leeds Boiler Repair", priceGbp: 95 });
});

test("LLM router cascades cleanly when primary provider fails and secondary succeeds", async () => {
  const calledUrls = [];
  const mockFetch = async (url) => {
    calledUrls.push(String(url));
    if (String(url).includes("generativelanguage.googleapis.com")) {
      return { ok: false, status: 429, json: async () => ({}) };
    }
    if (String(url).includes("api.groq.com")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: '{"ok":true,"source":"groq-mock"}' } }],
        }),
      };
    }
    throw new Error("Unexpected URL");
  };

  const result = await generateWithFreeRouter({
    systemPrompt: "Return JSON",
    userPrompt: "Ping",
    jsonMode: true,
    fallbackFn: () => ({ ok: false }),
    env: {
      GEMINI_API_KEY: "fake-gemini",
      GROQ_API_KEY: "fake-groq",
      DISABLE_OLLAMA: "1",
      DISABLE_MONITOR_TELEMETRY: "1",
    },
    fetchImpl: mockFetch,
  });

  assert.equal(result.provider, "groq");
  assert.equal(result.usedFallback, false);
  assert.equal(result.attempts.length, 1);
  assert.equal(result.attempts[0].provider, "gemini");
  assert.deepEqual(result.data, { ok: true, source: "groq-mock" });
  assert.equal(calledUrls.length, 2);
});

// ============================================================================
// 6. End-to-End Isolated Pipeline Smoke Test
// ============================================================================

test("End-to-end isolated CLI pipeline runs cleanly with zero network dependencies", async () => {
  const tmpDir = makeTempDir("aiv-e2e-");
  const leadsJson = path.join(tmpDir, "trade-leads.json");
  const leadsCsv = path.join(tmpDir, "trade-leads.csv");
  const previewsDir = path.join(tmpDir, "previews");
  const outboxJson = path.join(tmpDir, "outreach-outbox.json");
  const queueMd = path.join(tmpDir, "OUTREACH_QUEUE.md");

  const leadRes = await runTradeLeadAgent({
    mode: "fixture",
    outputJsonPath: leadsJson,
    outputCsvPath: leadsCsv,
    env: { DISABLE_MONITOR_TELEMETRY: "1" },
  });
  assert.ok(leadRes.qualified.length >= 10);
  assert.ok(fs.existsSync(leadsJson));
  assert.ok(fs.existsSync(leadsCsv));

  const previewRes = await runPreviewGenerator({
    leadsPath: leadsJson,
    previewsDir,
    env: { DISABLE_MONITOR_TELEMETRY: "1" },
  });
  assert.equal(previewRes.generated.length, leadRes.qualified.length);

  const outreachRes = await runOutreachDrafter({
    leadsPath: leadsJson,
    suppressionPath: path.join(tmpDir, "nonexistent-suppression.json"),
    outboxJsonPath: outboxJson,
    queueMdPath: queueMd,
    env: { DISABLE_MONITOR_TELEMETRY: "1" },
  });
  assert.equal(outreachRes.outbox.length, leadRes.qualified.length);

  // Verify every single sole trader in the fixture set has b2bEmail === null
  const soleTraders = outreachRes.outbox.filter((o) => o.entityType === "sole_trader");
  assert.ok(soleTraders.length >= 3);
  for (const st of soleTraders) {
    assert.equal(st.b2bEmail, null, `Sole trader ${st.businessName} must NEVER get automated cold email`);
    assert.equal(st.emailBlockedReason, PECR_SOLE_TRADER_BLOCK_REASON);
  }

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
