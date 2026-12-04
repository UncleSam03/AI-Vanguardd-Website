#!/usr/bin/env node
/**
 * AI Vanguard — $0-Cost UK & Ireland Trade Lead Discovery, Companies House Enricher,
 * Revenue-Proxy Estimator (£8k–£400k GBP / $10k–$500k USD), and Digital Gap Auditor.
 *
 * Usage:
 *   node scripts/trade-lead-agent.mjs --mode=fixture
 *   node scripts/trade-lead-agent.mjs --mode=fixture --city=Manchester --limit=25
 *   node scripts/trade-lead-agent.mjs --mode=overpass --city=Manchester --limit=20 --audit-http=true
 *
 * Environment variables (all optional — runs 100% free & offline in fixture mode):
 *   COMPANIES_HOUSE_API_KEY  Free UK Companies House REST API key
 *   MONITOR_API_URL          Optional backend monitor URL (default http://localhost:4310)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { emitTelemetryEvent } from "./lib/llm-router.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

export const TARGET_BAND_MIN_GBP = 8000;
export const TARGET_BAND_MAX_GBP = 400000;
export const GBP_TO_USD_RATE = 1.25;

// ONS / UK trade median annual turnover baselines (single-van / micro-trade benchmark in GBP)
export const SIC_MEDIAN_TURNOVER_GBP = {
  "43220": { label: "Plumbing, heat and air-conditioning installation", baseGbp: 82000 },
  "43210": { label: "Electrical installation", baseGbp: 88000 },
  "43910": { label: "Roofing activities", baseGbp: 92000 },
  "43221": { label: "HVAC & air conditioning installation", baseGbp: 108000 },
  "43290": { label: "Other construction installation (Locksmith/Security)", baseGbp: 64000 },
  "43390": { label: "Other building completion & handyman", baseGbp: 42000 },
};

const TRADE_TO_SIC = {
  "Plumbing & Heating": "43220",
  "Electrical Services": "43210",
  "Roofing & Guttering": "43910",
  "HVAC & Air Conditioning": "43221",
  "Locksmith & Security": "43290",
  "Drainage & Jetting": "43220",
  "Solar & EV Chargers": "43210",
  "Handyman & Property Maintenance": "43390",
};

// Free city bounding boxes for OpenStreetMap Overpass API queries
const CITY_BBOX = {
  manchester: { bbox: [53.38, -2.36, 53.54, -2.14], country: "UK", postcodeArea: "M1–M20" },
  london: { bbox: [51.42, -0.25, 51.58, 0.05], country: "UK", postcodeArea: "E1–SW20" },
  birmingham: { bbox: [52.40, -2.02, 52.56, -1.78], country: "UK", postcodeArea: "B1–B38" },
  leeds: { bbox: [53.73, -1.67, 53.86, -1.43], country: "UK", postcodeArea: "LS1–LS19" },
  bristol: { bbox: [51.40, -2.68, 51.52, -2.50], country: "UK", postcodeArea: "BS1–BS16" },
  glasgow: { bbox: [55.80, -4.38, 55.92, -4.14], country: "UK", postcodeArea: "G1–G53" },
  sheffield: { bbox: [53.32, -1.56, 53.44, -1.36], country: "UK", postcodeArea: "S1–S17" },
  liverpool: { bbox: [53.35, -3.02, 53.47, -2.85], country: "UK", postcodeArea: "L1–L25" },
  dublin: { bbox: [53.28, -6.38, 53.41, -6.14], country: "IE", postcodeArea: "D01–D16" },
  cork: { bbox: [51.85, -8.56, 51.94, -8.38], country: "IE", postcodeArea: "T12–T23" },
};

const CORPORATE_SUFFIX_REGEX = /\b(ltd|limited|llp|plc|dac|clg|inc|gmbh|sarl|bv|co\.?\s*ltd)\b/i;
const ENTERPRISE_NAME_REGEX = /\b(plc|group|national|holdings|worldwide|british\s+gas|homeserve|dyno)\b/i;

export function slugify(text = "") {
  return String(text)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

export function parseCliArgs(argv = process.argv.slice(2)) {
  const args = {
    mode: "fixture",
    city: "",
    limit: 25,
    auditHttp: false,
  };
  for (const raw of argv) {
    if (!raw.startsWith("--")) continue;
    const [key, value = "true"] = raw.slice(2).split("=");
    if (key === "mode") args.mode = value.toLowerCase();
    else if (key === "city") args.city = value.trim();
    else if (key === "limit") args.limit = Math.max(1, Number.parseInt(value, 10) || 25);
    else if (key === "audit-http") args.auditHttp = value !== "false" && value !== "0";
  }
  return args;
}

/**
 * RFC-4180 CSV field escaper.
 */
export function escapeCsvCell(value) {
  if (value === null || value === undefined) return "";
  const str = Array.isArray(value) ? value.join("; ") : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(leads) {
  const headers = [
    "id",
    "slug",
    "businessName",
    "trade",
    "sicCode",
    "city",
    "country",
    "postcodeArea",
    "entityType",
    "pecrEmailPermitted",
    "companyNumber",
    "estimatedAnnualGbp",
    "estimatedAnnualUsd",
    "inTargetBand",
    "gapScore",
    "gapReasons",
    "phone",
    "whatsapp",
    "email",
    "website",
    "facebookHandle",
    "instagramHandle",
    "previewUrl",
    "studioUrl",
  ];

  const rows = [headers.join(",")];
  for (const lead of leads) {
    const line = headers.map((col) => escapeCsvCell(lead[col])).join(",");
    rows.push(line);
  }
  return rows.join("\r\n") + "\r\n";
}

/**
 * Classifies corporate subscriber vs sole trader via UK Companies House API (when key is set)
 * or deterministic heuristic matching for offline/zero-key runs.
 *
 * UK PECR rule:
 *   - corporate_ltd (Ltd, LLP, PLC, DAC): B2B email permitted with GDPR Art. 14 notice & opt-out
 *   - sole_trader: Automated cold email strictly blocked — HITL social / inbound only
 */
export async function enrichCompanyEntity(lead, { env = process.env, fetchImpl = fetch } = {}) {
  const apiKey = env.COMPANIES_HOUSE_API_KEY;
  const name = lead.businessName || "";

  if (apiKey && lead.country !== "IE") {
    try {
      const url = `https://api.company-information.service.gov.uk/search/companies?q=${encodeURIComponent(name)}&items_per_page=3`;
      const auth = Buffer.from(`${apiKey}:`).toString("base64");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetchImpl(url, {
          headers: { Authorization: `Basic ${auth}`, Accept: "application/json" },
          signal: controller.signal,
        });
        if (res.ok) {
          const json = await res.json();
          const normalizedTarget = name.toLowerCase().replace(/[^a-z0-9]/g, "");
          const match = (json.items || []).find((item) => {
            const titleNorm = (item.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
            return (
              item.company_status === "active" &&
              (titleNorm === normalizedTarget ||
                titleNorm.includes(normalizedTarget) ||
                normalizedTarget.includes(titleNorm))
            );
          });
          if (match) {
            const isCorporate =
              ["ltd", "plc", "llp", "limited-partnership", "private-limited-guarant-nsc"].includes(
                match.company_type
              ) || CORPORATE_SUFFIX_REGEX.test(match.title || "");
            const incYear = match.date_of_creation
              ? Number.parseInt(match.date_of_creation.slice(0, 4), 10)
              : lead.incorporatedYear || null;

            return {
              entityType: isCorporate ? "corporate_ltd" : "sole_trader",
              pecrEmailPermitted: isCorporate,
              companyNumber: match.company_number || lead.companyNumber || null,
              companyStatus: match.company_status || "active",
              incorporatedYear: incYear,
              enrichmentSource: "companies-house-live",
            };
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Fall back cleanly to deterministic heuristic matching
    }
  }

  // Deterministic heuristic / fixture corporate matching
  const hasCorpSuffix = CORPORATE_SUFFIX_REGEX.test(name);
  const hasActiveReg = Boolean(lead.companyNumber) && (lead.companyStatus || "active") === "active";
  const isCorporate = hasCorpSuffix || hasActiveReg;

  return {
    entityType: isCorporate ? "corporate_ltd" : "sole_trader",
    pecrEmailPermitted: isCorporate,
    companyNumber: isCorporate ? lead.companyNumber || null : null,
    companyStatus: isCorporate ? lead.companyStatus || "active" : "unincorporated_sole_trader",
    incorporatedYear: lead.incorporatedYear || null,
    enrichmentSource: apiKey ? "heuristic-fallback" : "fixture-heuristic",
  };
}

/**
 * Deterministic Revenue-Proxy Estimator (£8k–£400k GBP / $10k–$500k USD).
 * Combines SIC/trade median turnover, review count/velocity, company age, and van/team size.
 */
export function estimateRevenueProxy(lead, referenceYear = new Date().getUTCFullYear()) {
  const sicCode = lead.sicCode || TRADE_TO_SIC[lead.trade] || "43220";
  const sicMeta = SIC_MEDIAN_TURNOVER_GBP[sicCode] || { label: "General trade", baseGbp: 75000 };

  const yearsActive = lead.incorporatedYear
    ? Math.max(0.5, referenceYear - Number(lead.incorporatedYear))
    : 2;
  const reviewCount = Math.max(0, Number(lead.reviewCount || 0));
  const vanCount = Number.isFinite(Number(lead.vanCount)) ? Number(lead.vanCount) : 1;
  const entityType = lead.entityType || (CORPORATE_SUFFIX_REGEX.test(lead.businessName || "") ? "corporate_ltd" : "sole_trader");

  // Explicit hobbyist / part-time detector (0 vans, 0 reviews, flagged hobbyist or new micro side-hustle)
  if (lead.isPartTimeHobbyist || (vanCount === 0 && reviewCount <= 1 && entityType === "sole_trader")) {
    const estimatedAnnualGbp = 5500;
    return {
      sicCode,
      sicLabel: sicMeta.label,
      estimatedAnnualGbp,
      estimatedAnnualUsd: Math.round(estimatedAnnualGbp * GBP_TO_USD_RATE),
      inTargetBand: false,
      targetBandReason: "below_min_hobbyist",
      revenueBreakdown: {
        sicBaseGbp: sicMeta.baseGbp,
        vanFactor: 0.08,
        reviewContributionGbp: reviewCount * 400,
        ageMultiplier: 0.8,
        entityMultiplier: 0.85,
        yearsActive,
      },
    };
  }

  // Enterprise / national chain guard (PLC, 10+ vans, or massive review scale)
  const isEnterpriseName = ENTERPRISE_NAME_REGEX.test(lead.businessName || "");
  const effectiveVans = Math.max(1, vanCount);
  const vanFactor = 1 + (effectiveVans - 1) * 0.62;
  const reviewsPerYear = reviewCount / Math.max(1, yearsActive);
  const reviewContributionGbp = Math.round(reviewCount * 650 + reviewsPerYear * 1200);
  const ageMultiplier = Math.min(1.35, 0.85 + Math.min(yearsActive, 10) * 0.05);
  const entityMultiplier = entityType === "corporate_ltd" ? 1.15 : 0.85;
  const enterpriseMultiplier = isEnterpriseName ? 2.5 : 1.0;

  const rawEstimate =
    (sicMeta.baseGbp * vanFactor + reviewContributionGbp) *
    ageMultiplier *
    entityMultiplier *
    enterpriseMultiplier;

  const estimatedAnnualGbp = Math.round(rawEstimate / 500) * 500;
  const estimatedAnnualUsd = Math.round(estimatedAnnualGbp * GBP_TO_USD_RATE);

  let inTargetBand = true;
  let targetBandReason = "qualified_smb_band";
  if (estimatedAnnualGbp < TARGET_BAND_MIN_GBP) {
    inTargetBand = false;
    targetBandReason = "below_min_hobbyist";
  } else if (estimatedAnnualGbp > TARGET_BAND_MAX_GBP) {
    inTargetBand = false;
    targetBandReason = "above_max_enterprise";
  }

  return {
    sicCode,
    sicLabel: sicMeta.label,
    estimatedAnnualGbp,
    estimatedAnnualUsd,
    inTargetBand,
    targetBandReason,
    revenueBreakdown: {
      sicBaseGbp: sicMeta.baseGbp,
      vanFactor: Number(vanFactor.toFixed(2)),
      reviewContributionGbp,
      ageMultiplier: Number(ageMultiplier.toFixed(2)),
      entityMultiplier,
      enterpriseMultiplier,
      yearsActive: Number(yearsActive.toFixed(1)),
    },
  };
}

function isFacebookOrSocialUrl(url = "") {
  return /(?:facebook\.com|fb\.com|m\.facebook\.com|instagram\.com|yell\.com|checkatrade\.com)/i.test(url);
}

/**
 * Optionally probes the lead's website over HTTP (short timeout) when --audit-http=true.
 */
async function probeWebsiteHttp(url, { fetchImpl = fetch, timeoutMs = 4000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      redirect: "follow",
      headers: { "User-Agent": "AIVanguardDigitalGapAuditor/1.0" },
      signal: controller.signal,
    });
    const finalUrl = res.url || url;
    const html = res.ok ? (await res.text()).slice(0, 25000).toLowerCase() : "";
    const hasBookingWidget = /(calendly|acuity|booksy|setmore|servicem8|tradify|book\s+online|book\s+a\s+slot)/.test(html);
    const hasAiReceptionist = /(intercom|tidio|drift|crisp|chatbot|ai\s+receptionist|whatsapp\s+assistant)/.test(html);
    return {
      httpStatus: res.status,
      httpsEnabled: finalUrl.startsWith("https://"),
      hasBookingWidget,
      hasAiReceptionist,
    };
  } catch {
    return {
      httpStatus: 0,
      httpsEnabled: url.startsWith("https://"),
      hasBookingWidget: false,
      hasAiReceptionist: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Digital Gap Audit (0–100 score).
 * Evaluates:
 *   - no_website (+45)
 *   - facebook_only (+35)
 *   - broken_or_http_only (+30 for broken HTTP/timeout or +20 for HTTP-only non-SSL)
 *   - no_booking_widget (+25)
 *   - no_ai_receptionist (+30)
 */
export async function auditDigitalGaps(lead, { auditHttp = false, fetchImpl = fetch } = {}) {
  const website = (lead.website || "").trim();
  const flags = {
    no_website: false,
    facebook_only: false,
    broken_or_http_only: false,
    no_booking_widget: false,
    no_ai_receptionist: false,
  };
  const gapReasons = [];
  let gapScore = 0;

  let httpStatus = lead.httpStatus ?? null;
  let httpsEnabled = Boolean(lead.httpsEnabled);
  let hasBookingWidget = Boolean(lead.hasBookingWidget);
  let hasAiReceptionist = Boolean(lead.hasAiReceptionist);

  if (!website) {
    flags.no_website = true;
    gapScore += 45;
    gapReasons.push("No standalone business website");
  } else if (isFacebookOrSocialUrl(website)) {
    flags.facebook_only = true;
    gapScore += 35;
    gapReasons.push("Relies on Facebook/directory page instead of owned website");
  } else {
    if (auditHttp) {
      const live = await probeWebsiteHttp(website, { fetchImpl });
      httpStatus = live.httpStatus;
      httpsEnabled = live.httpsEnabled;
      hasBookingWidget = hasBookingWidget || live.hasBookingWidget;
      hasAiReceptionist = hasAiReceptionist || live.hasAiReceptionist;
    } else if (httpStatus === null) {
      httpsEnabled = website.startsWith("https://");
      httpStatus = 200;
    }

    const isBroken = httpStatus === 0 || (typeof httpStatus === "number" && httpStatus >= 400);
    const isHttpOnly = !httpsEnabled || website.startsWith("http://");

    if (isBroken) {
      flags.broken_or_http_only = true;
      gapScore += 30;
      gapReasons.push(`Website unreachable or returning HTTP ${httpStatus || "error"}`);
    } else if (isHttpOnly) {
      flags.broken_or_http_only = true;
      gapScore += 20;
      gapReasons.push("Website lacks HTTPS security (HTTP-only)");
    }
  }

  if (!hasBookingWidget) {
    flags.no_booking_widget = true;
    gapScore += 25;
    gapReasons.push("No online quote or calendar booking widget");
  }

  if (!hasAiReceptionist) {
    flags.no_ai_receptionist = true;
    gapScore += 30;
    gapReasons.push("No 24/7 AI receptionist or missed-call WhatsApp capture");
  }

  gapScore = Math.min(100, gapScore);

  let primaryGapBadge = "Optimised Site";
  if (flags.no_website) primaryGapBadge = "No Website";
  else if (flags.facebook_only) primaryGapBadge = "Facebook Only";
  else if (flags.broken_or_http_only) primaryGapBadge = "Broken / HTTP Site";
  else if (flags.no_ai_receptionist) primaryGapBadge = "No AI Receptionist";

  return {
    gapScore,
    gapFlags: flags,
    gapReasons,
    primaryGapBadge,
    httpStatus,
    httpsEnabled,
    hasBookingWidget,
    hasAiReceptionist,
  };
}

function mapOverpassCraftToTrade(craft = "") {
  const c = craft.toLowerCase();
  if (c.includes("plumb") || c.includes("heat")) return { trade: "Plumbing & Heating", sicCode: "43220" };
  if (c.includes("electr")) return { trade: "Electrical Services", sicCode: "43210" };
  if (c.includes("roof")) return { trade: "Roofing & Guttering", sicCode: "43910" };
  if (c.includes("hvac") || c.includes("air")) return { trade: "HVAC & Air Conditioning", sicCode: "43221" };
  if (c.includes("lock")) return { trade: "Locksmith & Security", sicCode: "43290" };
  return { trade: "Plumbing & Heating", sicCode: "43220" };
}

/**
 * Live $0-cost OpenStreetMap Overpass API discovery for UK/Ireland trades.
 */
export async function fetchOverpassLeads({ city = "Manchester", limit = 25, fetchImpl = fetch } = {}) {
  const key = (city || "Manchester").toLowerCase();
  const meta = CITY_BBOX[key] || CITY_BBOX.manchester;
  const [south, west, north, east] = meta.bbox;

  const query = `
[out:json][timeout:25];
(
  node["craft"~"plumber|electrician|roofer|hvac|heating_engineer|locksmith",i](${south},${west},${north},${east});
  way["craft"~"plumber|electrician|roofer|hvac|heating_engineer|locksmith",i](${south},${west},${north},${east});
);
out center ${Math.min(limit * 3, 100)};
`.trim();

  const res = await fetchImpl("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "AIVanguardTradeLeadAgent/1.0 (https://aivanguardd.com)",
    },
    body: `data=${encodeURIComponent(query)}`,
  });

  if (!res.ok) {
    throw new Error(`Overpass API returned HTTP ${res.status}`);
  }

  const json = await res.json();
  const leads = [];
  const seen = new Set();

  for (const el of json.elements || []) {
    const tags = el.tags || {};
    const businessName = (tags.name || "").trim();
    if (!businessName) continue;
    const norm = businessName.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);

    const { trade, sicCode } = mapOverpassCraftToTrade(tags.craft || "");
    const phone = tags.phone || tags["contact:phone"] || tags["contact:mobile"] || "";
    const website = tags.website || tags["contact:website"] || "";
    const email = tags.email || tags["contact:email"] || "";
    const fb = tags["contact:facebook"] || "";
    const ig = tags["contact:instagram"] || "";

    leads.push({
      id: `osm-${el.type}-${el.id}`,
      businessName,
      trade,
      sicCode,
      city: tags["addr:city"] || city || "Manchester",
      country: meta.country,
      postcodeArea: tags["addr:postcode"] || meta.postcodeArea,
      phone,
      whatsapp: phone ? phone.replace(/[^+\d]/g, "") : "",
      email,
      website,
      facebookHandle: fb ? fb.replace(/^https?:\/\/(www\.)?facebook\.com\//i, "").replace(/\/.*$/, "") : "",
      instagramHandle: ig ? ig.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@|\/.*$/g, "") : "",
      companyNumber: null,
      companyStatus: null,
      incorporatedYear: 2021,
      reviewCount: 18,
      rating: 4.7,
      vanCount: 1,
      hasBookingWidget: false,
      hasAiReceptionist: false,
      accreditations: [],
      source: "osm-overpass",
    });

    if (leads.length >= limit) break;
  }

  return leads;
}

/**
 * Runs the full lead qualification pipeline on an array of raw prospect records.
 */
export async function processTradeLeads(rawLeads, { auditHttp = false, env = process.env, fetchImpl = fetch } = {}) {
  const qualified = [];
  const excluded = [];

  for (const raw of rawLeads) {
    const entity = await enrichCompanyEntity(raw, { env, fetchImpl });
    const mergedForRevenue = { ...raw, ...entity };
    const revenue = estimateRevenueProxy(mergedForRevenue);
    const gap = await auditDigitalGaps(raw, { auditHttp, fetchImpl });
    const slug = raw.slug || slugify(raw.businessName);

    const enriched = {
      id: raw.id || `lead-${slug}`,
      slug,
      businessName: raw.businessName,
      trade: raw.trade,
      sicCode: revenue.sicCode,
      sicLabel: revenue.sicLabel,
      city: raw.city,
      country: raw.country || "UK",
      postcodeArea: raw.postcodeArea || "",
      phone: raw.phone || "",
      whatsapp: raw.whatsapp || "",
      email: raw.email || "",
      website: raw.website || "",
      facebookHandle: raw.facebookHandle || "",
      instagramHandle: raw.instagramHandle || "",
      accreditations: Array.isArray(raw.accreditations) ? raw.accreditations : [],
      reviewCount: Number(raw.reviewCount || 0),
      rating: Number(raw.rating || 4.8),
      vanCount: Number(raw.vanCount || 1),
      ...entity,
      estimatedAnnualGbp: revenue.estimatedAnnualGbp,
      estimatedAnnualUsd: revenue.estimatedAnnualUsd,
      inTargetBand: revenue.inTargetBand,
      targetBandReason: revenue.targetBandReason,
      revenueBreakdown: revenue.revenueBreakdown,
      gapScore: gap.gapScore,
      gapFlags: gap.gapFlags,
      gapReasons: gap.gapReasons,
      primaryGapBadge: gap.primaryGapBadge,
      httpStatus: gap.httpStatus,
      httpsEnabled: gap.httpsEnabled,
      hasBookingWidget: gap.hasBookingWidget,
      hasAiReceptionist: gap.hasAiReceptionist,
      previewUrl: `https://aivanguardd.com/sites/${slug}`,
      studioUrl: `https://aivanguardd.com/studio?slug=${slug}`,
      status: "qualified",
      source: raw.source || "uk-trade-fixture",
      discoveredAt: new Date().toISOString(),
    };

    if (enriched.inTargetBand) {
      qualified.push(enriched);
    } else {
      excluded.push({ ...enriched, status: "excluded_out_of_band" });
    }
  }

  // Sort qualified leads by highest digital gap score first, then review credibility
  qualified.sort((a, b) => b.gapScore - a.gapScore || b.reviewCount - a.reviewCount);

  return { qualified, excluded };
}

/**
 * Optionally syncs qualified leads to the local Monitor API (`POST /api/leads`), non-blocking.
 */
async function syncLeadsToMonitor(leads, { env = process.env, fetchImpl = fetch } = {}) {
  if (env.DISABLE_MONITOR_TELEMETRY === "1") return 0;
  const base = (env.MONITOR_API_URL || "http://localhost:4310").replace(/\/api\/events$/, "").replace(/\/+$/, "");
  let synced = 0;

  for (const lead of leads) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    try {
      const res = await fetchImpl(`${base}/api/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lead),
        signal: controller.signal,
      });
      if (res.ok) synced += 1;
      else break;
    } catch {
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  return synced;
}

export async function runTradeLeadAgent({
  mode = "fixture",
  city = "",
  limit = 25,
  auditHttp = false,
  fixturePath = path.join(ROOT_DIR, "data", "uk-trade-fixtures.json"),
  outputJsonPath = path.join(ROOT_DIR, "data", "trade-leads.json"),
  outputCsvPath = path.join(ROOT_DIR, "data", "trade-leads.csv"),
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  let rawLeads = [];

  if (mode === "overpass") {
    const targetCity = city || "Manchester";
    rawLeads = await fetchOverpassLeads({ city: targetCity, limit, fetchImpl });
  } else {
    const fixtureContent = fs.readFileSync(fixturePath, "utf8");
    rawLeads = JSON.parse(fixtureContent);
    if (city) {
      const needle = city.toLowerCase();
      rawLeads = rawLeads.filter((l) => (l.city || "").toLowerCase().includes(needle));
    }
    rawLeads = rawLeads.slice(0, limit);
  }

  const { qualified, excluded } = await processTradeLeads(rawLeads, { auditHttp, env, fetchImpl });

  fs.mkdirSync(path.dirname(outputJsonPath), { recursive: true });
  fs.writeFileSync(outputJsonPath, JSON.stringify(qualified, null, 2) + "\n", "utf8");
  fs.writeFileSync(outputCsvPath, toCsv(qualified), "utf8");

  const syncedCount = await syncLeadsToMonitor(qualified, { env, fetchImpl });
  await emitTelemetryEvent(
    {
      source: "trade-lead-agent",
      type: "lead_discovery_complete",
      level: "info",
      message: `Discovered ${rawLeads.length} leads (${qualified.length} qualified in £8k–£400k band, ${excluded.length} excluded)`,
      meta: { mode, city: city || "all", qualifiedCount: qualified.length, excludedCount: excluded.length, syncedCount },
    },
    { env, fetchImpl }
  );

  return {
    mode,
    totalScanned: rawLeads.length,
    qualified,
    excluded,
    outputJsonPath,
    outputCsvPath,
    syncedCount,
  };
}

// Execute when invoked directly via CLI
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseCliArgs();
  runTradeLeadAgent(args)
    .then((res) => {
      const ltdCount = res.qualified.filter((l) => l.entityType === "corporate_ltd").length;
      const soleCount = res.qualified.filter((l) => l.entityType === "sole_trader").length;
      console.log(
        `[trade-lead-agent] Mode=${res.mode} | Scanned=${res.totalScanned} | Qualified (£8k–£400k)=${res.qualified.length} (Ltd=${ltdCount}, SoleTrader=${soleCount}) | Excluded=${res.excluded.length}`
      );
      console.log(`  JSON: ${res.outputJsonPath}`);
      console.log(`  CSV:  ${res.outputCsvPath}`);
      if (res.syncedCount > 0) {
        console.log(`  Monitor synced: ${res.syncedCount} leads`);
      }
    })
    .catch((err) => {
      console.error("[trade-lead-agent] Failed:", err.message || err);
      process.exit(1);
    });
}
