#!/usr/bin/env node
/**
 * AI Vanguard — Trojan Horse Trade Preview Generator
 *
 * Reads `data/trade-leads.json`, maps each qualified lead to one of the 150 curated
 * Vision Studio templates (`tpl-001`..`tpl-150`), generates a complete `TradePreviewPage`
 * JSON payload in `public/previews/<slug>.json`, and safely merges new slugs into
 * `public/previews/index.json` WITHOUT overwriting existing showcase entries.
 *
 * Usage:
 *   node scripts/preview-generator.mjs
 *   node scripts/preview-generator.mjs --limit=15
 *   node scripts/preview-generator.mjs --use-llm=true
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { emitTelemetryEvent, generateWithFreeRouter } from "./lib/llm-router.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

export const PROTECTED_SHOWCASE_SLUGS = new Set([
  "manchester-boiler-plumbing",
  "dublin-spark-electrical",
  "bristol-apex-roofing",
]);

// Aligns 1-to-1 with src/data/tradeTemplates.js (15 verticals × 10 archetypes = tpl-001..tpl-150)
export const TRADE_VERTICAL_BASE_INDEX = {
  "Plumbing & Heating": 1,
  "Electrical Services": 11,
  "Roofing & Guttering": 21,
  "HVAC & Air Conditioning": 31,
  "Locksmith & Security": 41,
  "Landscaping & Paving": 51,
  "Carpentry & Joinery": 61,
  "Painting & Decorating": 71,
  "Builders & Extensions": 81,
  "Auto Mechanics & MOT": 91,
  "Drainage & Jetting": 101,
  "Solar & EV Chargers": 111,
  "Commercial Cleaning": 121,
  "Pest Control": 131,
  "Handyman & Property Maintenance": 141,
};

const TRADE_SERVICE_CATALOG = {
  "Plumbing & Heating": {
    emergencyFeeGbp: 85,
    defaultAccreditations: ["Gas Safe Registered", "WRAS Approved", "Fully Insured £5M"],
    services: [
      {
        name: "Emergency Boiler Repair",
        priceGbp: 95,
        priceLabel: "From £95",
        description: "Same-day fault diagnosis and repair on Worcester Bosch, Vaillant, Ideal, and Baxi boilers.",
        duration: "60–90 mins",
      },
      {
        name: "Annual Boiler Service & CP12",
        priceGbp: 75,
        priceLabel: "£75 fixed",
        description: "Full safety inspection, flue gas analysis, and landlord Gas Safety certificate.",
        duration: "45 mins",
      },
      {
        name: "Combi Boiler Replacement",
        priceGbp: 1850,
        priceLabel: "From £1,850",
        description: "Supply, flush, and installation with up to 10-year manufacturer warranty.",
        duration: "1 day",
      },
      {
        name: "Burst Pipe & Leak Callout",
        priceGbp: 85,
        priceLabel: "£85 callout",
        description: "Rapid isolation and permanent copper or speedfit repair with zero hidden charges.",
        duration: "1 hour",
      },
    ],
  },
  "Electrical Services": {
    emergencyFeeGbp: 90,
    defaultAccreditations: ["NICEIC Approved Contractor", "Part P Certified", "18th Edition BS 7671"],
    services: [
      {
        name: "Emergency Fault Finding",
        priceGbp: 90,
        priceLabel: "From £90",
        description: "Tripping fuse boards, burning smells, and dead circuits diagnosed and made safe fast.",
        duration: "60 mins",
      },
      {
        name: "Consumer Unit (Fuse Board) Upgrade",
        priceGbp: 550,
        priceLabel: "From £550",
        description: "18th Edition metal RCBO consumer unit with SPD surge protection and full certification.",
        duration: "Half day",
      },
      {
        name: "EICR Landlord Electrical Certificate",
        priceGbp: 140,
        priceLabel: "£140 fixed",
        description: "Comprehensive periodic inspection and digital report for homeowners and landlords.",
        duration: "2 hours",
      },
      {
        name: "Home EV Charger Installation",
        priceGbp: 895,
        priceLabel: "From £895",
        description: "Tidy 7kW smart charger fit (Zappi, Ohme, Pod Point) with DNO notification handled.",
        duration: "Half day",
      },
    ],
  },
  "Roofing & Guttering": {
    emergencyFeeGbp: 110,
    defaultAccreditations: ["NFRC Competent Person", "TrustMark Approved", "Public Liability £5M"],
    services: [
      {
        name: "Emergency Storm & Leak Repair",
        priceGbp: 145,
        priceLabel: "From £145",
        description: "Slipped slates, cracked ridge tiles, and urgent waterproof make-safe repairs.",
        duration: "1–2 hours",
      },
      {
        name: "EPDM & GRP Flat Roof Renewal",
        priceGbp: 1250,
        priceLabel: "From £1,250",
        description: "Seamless 25-year weatherproof flat roofing for extensions, porches, and garages.",
        duration: "1–2 days",
      },
      {
        name: "Chimney Repointing & Lead Flashing",
        priceGbp: 380,
        priceLabel: "From £380",
        description: "Code 4 lead dressing, flaunching, and lime mortar repointing to stop loft damp.",
        duration: "Half day",
      },
      {
        name: "UPVC Fascia, Soffit & Guttering",
        priceGbp: 690,
        priceLabel: "From £690",
        description: "Full roofline replacement with deep-flow guttering and leaf guards.",
        duration: "1 day",
      },
    ],
  },
  "HVAC & Air Conditioning": {
    emergencyFeeGbp: 95,
    defaultAccreditations: ["F-Gas REFCOM Certified", "SafeContractor Approved", "Fully Insured £5M"],
    services: [
      {
        name: "Split AC Supply & Install",
        priceGbp: 1450,
        priceLabel: "From £1,450",
        description: "Whisper-quiet inverter cooling & heating system installed cleanly in homes or offices.",
        duration: "1 day",
      },
      {
        name: "Commercial HVAC Breakdown Callout",
        priceGbp: 95,
        priceLabel: "£95 callout",
        description: "Fast diagnostics for server rooms, retail units, and VRF/VRV commercial chillers.",
        duration: "90 mins",
      },
      {
        name: "Annual F-Gas Service & Sanitise",
        priceGbp: 120,
        priceLabel: "£120 per unit",
        description: "Filter deep clean, coil sanitisation, pressure test, and F-Gas compliance log.",
        duration: "60 mins",
      },
      {
        name: "Air Source Heat Pump Maintenance",
        priceGbp: 165,
        priceLabel: "£165 fixed",
        description: "Glycol check, efficiency tuning, and winter readiness inspection.",
        duration: "90 mins",
      },
    ],
  },
  "Locksmith & Security": {
    emergencyFeeGbp: 75,
    defaultAccreditations: ["MLA Approved Locksmith", "DBS Checked", "No Callout Fee Promise"],
    services: [
      {
        name: "24/7 Non-Destructive Lockout Entry",
        priceGbp: 75,
        priceLabel: "From £75",
        description: "Rapid 30-minute arrival using non-destructive picking wherever possible.",
        duration: "30 mins",
      },
      {
        name: "Anti-Snap Euro Cylinder Upgrade",
        priceGbp: 115,
        priceLabel: "£115 fitted",
        description: "TS007 3-Star British Standard Ultion / ABS anti-snap cylinder supplied and fitted.",
        duration: "30 mins",
      },
      {
        name: "UPVC Door Gearbox & Mechanism Repair",
        priceGbp: 135,
        priceLabel: "From £135",
        description: "Stiff handles, dropped doors, and jammed multipoint locks fixed on the spot.",
        duration: "45 mins",
      },
      {
        name: "Burglary Make-Safe & Lock Change",
        priceGbp: 160,
        priceLabel: "From £160",
        description: "Immediate door boarding, frame reinforcement, and insurance-approved BS3621 locks.",
        duration: "60 mins",
      },
    ],
  },
  "Drainage & Jetting": {
    emergencyFeeGbp: 85,
    defaultAccreditations: ["NADC Certified", "Water Jetting Association", "Fixed Local Rates"],
    services: [
      {
        name: "High-Pressure Drain Unblocking",
        priceGbp: 85,
        priceLabel: "£85 fixed",
        description: "Blocked toilets, sinks, and external gullies cleared with 4,000 PSI jetting.",
        duration: "45 mins",
      },
      {
        name: "HD CCTV Drain Survey & Report",
        priceGbp: 165,
        priceLabel: "£165 fixed",
        description: "Full underground camera inspection with video footage for homebuyers or insurers.",
        duration: "60 mins",
      },
      {
        name: "No-Dig Patch Drain Lining",
        priceGbp: 395,
        priceLabel: "From £395",
        description: "Structural resin repair for cracked clay pipes without digging up driveways.",
        duration: "Half day",
      },
      {
        name: "Root Cutting & Scale Removal",
        priceGbp: 140,
        priceLabel: "From £140",
        description: "Mechanical root milling and full flow restoration for older terraced drainage.",
        duration: "90 mins",
      },
    ],
  },
  "Solar & EV Chargers": {
    emergencyFeeGbp: 95,
    defaultAccreditations: ["MCS Certified", "NICEIC Approved", "RECC Consumer Code"],
    services: [
      {
        name: "4.5kW Solar PV + 5kWh Battery Package",
        priceGbp: 6950,
        priceLabel: "From £6,950",
        description: "10x Tier-1 N-type panels, hybrid inverter, bird proofing, and SEG export paperwork.",
        duration: "1–2 days",
      },
      {
        name: "7kW Smart EV Charger Fit",
        priceGbp: 895,
        priceLabel: "From £895",
        description: "Solar-divert compatible EV charger configured for cheap overnight tariffs.",
        duration: "Half day",
      },
      {
        name: "Solar Inverter Fault & Health Check",
        priceGbp: 125,
        priceLabel: "£125 fixed",
        description: "String testing, inverter diagnostics, and generation recovery.",
        duration: "90 mins",
      },
      {
        name: "Solar Panel Bird-Proof Mesh",
        priceGbp: 420,
        priceLabel: "From £420",
        description: "Non-invasive galvanised mesh skirt to keep pigeons out from under panels.",
        duration: "Half day",
      },
    ],
  },
};

function getTradeProfile(trade) {
  if (TRADE_SERVICE_CATALOG[trade]) return TRADE_SERVICE_CATALOG[trade];
  return TRADE_SERVICE_CATALOG["Plumbing & Heating"];
}

/**
 * Deterministic template ID mapper (`tpl-001`..`tpl-150`) matching trade vertical + best archetype.
 */
export function selectTemplateIdForLead(lead) {
  const base = TRADE_VERTICAL_BASE_INDEX[lead.trade] || 1;

  // Choose archetype offset 0..9 based on lead characteristics
  let archetypeOffset = 0; // 0 = Emergency Rapid-Response Split
  if (lead.entityType === "corporate_ltd" && (lead.estimatedAnnualGbp || 0) >= 180000) {
    archetypeOffset = 6; // Commercial Contractor Pro
  } else if (lead.trade === "Electrical Services" || lead.trade === "Solar & EV Chargers") {
    archetypeOffset = 2; // Dark Industrial Precision
  } else if (lead.trade === "HVAC & Air Conditioning") {
    archetypeOffset = 3; // Clean Nordic Trust
  } else if (lead.trade === "Roofing & Guttering") {
    archetypeOffset = lead.entityType === "sole_trader" ? 4 : 5; // Local Family Warmth / Quote-First
  } else if (lead.trade === "Locksmith & Security" || lead.trade === "Drainage & Jetting") {
    archetypeOffset = 9; // 24/7 Dispatch Command
  } else if (lead.entityType === "sole_trader") {
    archetypeOffset = 4; // Local Family Warmth
  }

  const num = Math.min(150, Math.max(1, base + archetypeOffset));
  return `tpl-${String(num).padStart(3, "0")}`;
}

function buildRealisticReviews(lead) {
  const city = lead.city || "Local";
  const tradeWord = (lead.trade || "trade").split("&")[0].trim().toLowerCase();
  return [
    {
      author: "Sarah T.",
      area: `${city} (${(lead.postcodeArea || "Local").split("–")[0]})`,
      rating: 5,
      text: `Phoned ${lead.businessName} on a rainy Tuesday morning when we had an urgent ${tradeWord} issue. Clear £ price upfront, turned up on time, and left everything spotless.`,
      date: "2 weeks ago",
    },
    {
      author: "Mark H.",
      area: city,
      rating: 5,
      text: `Proper local firm—no pushy sales talk, fair quote, and sent our certificate the same evening. Already recommended them to my brother.`,
      date: "1 month ago",
    },
    {
      author: "Claire D.",
      area: city,
      rating: 5,
      text: `Used ${lead.businessName} twice now. Quick replies on WhatsApp and showed up exactly when they said they would.`,
      date: "2 months ago",
    },
  ];
}

function buildDeterministicCopy(lead, profile) {
  const city = lead.city || "your area";
  const tradeShort = (lead.trade || "Trade Services").split("&")[0].trim();
  const postcode = lead.postcodeArea ? ` across ${lead.postcodeArea}` : "";
  const heroHeadline = `Trusted ${tradeShort} Experts in ${city} — Fast Callouts, Upfront £ Pricing`;
  const heroSubheadline = `${lead.businessName} delivers reliable local ${lead.trade.toLowerCase()}${postcode}. Message our 24/7 AI receptionist below for an instant ballpark quote or callback slot.`;
  const aiGreeting = `Hi! You've reached ${lead.businessName}'s 24/7 assistant for ${city}${postcode}. Tell me what you need help with and your postcode—I can give a rough £ guide price or book you straight in.`;

  return {
    heroHeadline,
    heroSubheadline,
    aiGreeting,
    emergencyFeeGbp: profile.emergencyFeeGbp,
  };
}

/**
 * Generates a single `TradePreviewPage` JSON object for a qualified lead.
 */
export async function buildPreviewForLead(lead, { useLlm = false, env = process.env, fetchImpl = fetch } = {}) {
  const templateId = selectTemplateIdForLead(lead);
  const profile = getTradeProfile(lead.trade);
  const fallbackCopy = buildDeterministicCopy(lead, profile);

  let copy = fallbackCopy;
  if (useLlm) {
    const routed = await generateWithFreeRouter({
      systemPrompt:
        "You write plain-spoken UK & Ireland tradesman website copy in British English with GBP £ prices. Return valid JSON with keys heroHeadline, heroSubheadline, aiGreeting.",
      userPrompt: `Business: ${lead.businessName}, Trade: ${lead.trade}, City: ${lead.city}, Postcodes: ${lead.postcodeArea}. Keep it grounded, zero corporate buzzwords.`,
      jsonMode: true,
      fallbackFn: () => fallbackCopy,
      env,
      fetchImpl,
    });
    if (routed?.data && routed.data.heroHeadline && routed.data.heroSubheadline) {
      copy = {
        heroHeadline: String(routed.data.heroHeadline),
        heroSubheadline: String(routed.data.heroSubheadline),
        aiGreeting: String(routed.data.aiGreeting || fallbackCopy.aiGreeting),
        emergencyFeeGbp: profile.emergencyFeeGbp,
      };
    }
  }

  const accreditations =
    Array.isArray(lead.accreditations) && lead.accreditations.length > 0
      ? lead.accreditations
      : profile.defaultAccreditations;

  return {
    slug: lead.slug,
    templateId,
    businessName: lead.businessName,
    trade: lead.trade,
    city: lead.city,
    country: lead.country || "UK",
    postcodeArea: lead.postcodeArea || lead.city,
    phone: lead.phone || "+44 161 496 0000",
    whatsapp: lead.whatsapp || lead.phone || "+447700900000",
    email: lead.email || `hello@${lead.slug}.co.uk`,
    estimatedAnnualGbp: Number(lead.estimatedAnnualGbp || 95000),
    entityType: lead.entityType || "sole_trader",
    accreditations,
    heroHeadline: copy.heroHeadline,
    heroSubheadline: copy.heroSubheadline,
    services: profile.services,
    reviews: buildRealisticReviews(lead),
    aiReceptionist: {
      greeting: copy.aiGreeting,
      tone: lead.entityType === "corporate_ltd" ? "professional-friendly-uk" : "warm-local-tradesman",
      emergencyFeeGbp: profile.emergencyFeeGbp,
      hours: "Mon–Sat 07:30–19:00 (24/7 AI emergency triage & callback booking)",
    },
    generatedBy: "preview-generator",
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Safely merges generated preview entries into an existing `index.json` payload
 * without overwriting or deleting protected showcase entries.
 * Supports top-level arrays (of strings or objects) and `{ previews: [...] }` objects.
 */
export function mergePreviewManifest(existingManifest, generatedPreviews) {
  const toSummary = (p) => ({
    slug: p.slug,
    businessName: p.businessName,
    trade: p.trade,
    city: p.city,
    templateId: p.templateId,
    entityType: p.entityType,
    estimatedAnnualGbp: p.estimatedAnnualGbp,
    showcase: false,
  });

  // Case 1: Array of strings ["manchester-boiler-plumbing", ...]
  if (Array.isArray(existingManifest) && existingManifest.every((item) => typeof item === "string")) {
    const out = [...existingManifest];
    const seen = new Set(out);
    for (const p of generatedPreviews) {
      if (!seen.has(p.slug)) {
        out.push(p.slug);
        seen.add(p.slug);
      }
    }
    return out;
  }

  // Case 2: Array of preview objects [{ slug, ... }, ...]
  if (Array.isArray(existingManifest)) {
    const out = existingManifest.map((item) => ({ ...item }));
    const indexBySlug = new Map(out.map((item, idx) => [item.slug, idx]));
    for (const p of generatedPreviews) {
      if (PROTECTED_SHOWCASE_SLUGS.has(p.slug) && indexBySlug.has(p.slug)) {
        continue; // Never overwrite showcase entry
      }
      const summary = toSummary(p);
      if (indexBySlug.has(p.slug)) {
        out[indexBySlug.get(p.slug)] = { ...out[indexBySlug.get(p.slug)], ...summary };
      } else {
        out.push(summary);
        indexBySlug.set(p.slug, out.length - 1);
      }
    }
    return out;
  }

  // Case 3: Object with `previews` array (or fresh manifest)
  const baseObj = existingManifest && typeof existingManifest === "object" ? { ...existingManifest } : {};
  const existingList = Array.isArray(baseObj.previews) ? baseObj.previews.map((item) => ({ ...item })) : [];
  const indexBySlug = new Map(existingList.map((item, idx) => [item.slug, idx]));

  for (const p of generatedPreviews) {
    if (PROTECTED_SHOWCASE_SLUGS.has(p.slug) && indexBySlug.has(p.slug)) {
      continue; // Never overwrite showcase entry
    }
    const summary = toSummary(p);
    if (indexBySlug.has(p.slug)) {
      existingList[indexBySlug.get(p.slug)] = { ...existingList[indexBySlug.get(p.slug)], ...summary };
    } else {
      existingList.push(summary);
      indexBySlug.set(p.slug, existingList.length - 1);
    }
  }

  return {
    ...baseObj,
    updatedAt: new Date().toISOString(),
    previews: existingList,
  };
}

export async function runPreviewGenerator({
  leadsPath = path.join(ROOT_DIR, "data", "trade-leads.json"),
  previewsDir = path.join(ROOT_DIR, "public", "previews"),
  limit = 50,
  useLlm = false,
  updateManifest = true,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  if (!fs.existsSync(leadsPath)) {
    throw new Error(`Leads file not found at ${leadsPath}. Run trade-lead-agent.mjs first.`);
  }

  const rawParsed = JSON.parse(fs.readFileSync(leadsPath, "utf8"));
  const leads = (Array.isArray(rawParsed) ? rawParsed : rawParsed.leads || [])
    .filter((l) => l.inTargetBand !== false)
    .slice(0, limit);

  fs.mkdirSync(previewsDir, { recursive: true });

  const generated = [];
  const skippedProtected = [];

  for (const lead of leads) {
    const targetFile = path.join(previewsDir, `${lead.slug}.json`);
    if (PROTECTED_SHOWCASE_SLUGS.has(lead.slug) && fs.existsSync(targetFile)) {
      skippedProtected.push(lead.slug);
      continue;
    }

    const preview = await buildPreviewForLead(lead, { useLlm, env, fetchImpl });
    fs.writeFileSync(targetFile, JSON.stringify(preview, null, 2) + "\n", "utf8");
    generated.push(preview);
  }

  const indexPath = path.join(previewsDir, "index.json");
  let manifestUpdated = false;
  if (updateManifest) {
    let existingManifest = null;
    if (fs.existsSync(indexPath)) {
      try {
        existingManifest = JSON.parse(fs.readFileSync(indexPath, "utf8"));
      } catch {
        existingManifest = null;
      }
    }
    const merged = mergePreviewManifest(existingManifest, generated);
    fs.writeFileSync(indexPath, JSON.stringify(merged, null, 2) + "\n", "utf8");
    manifestUpdated = true;
  }

  await emitTelemetryEvent(
    {
      source: "preview-generator",
      type: "previews_generated",
      level: "info",
      message: `Generated ${generated.length} live trade previews in public/previews/`,
      meta: { generatedCount: generated.length, skippedProtected, manifestUpdated },
    },
    { env, fetchImpl }
  );

  return {
    generated,
    skippedProtected,
    previewsDir,
    indexPath,
    manifestUpdated,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const argv = process.argv.slice(2);
  let limit = 50;
  let useLlm = false;
  let updateManifest = true;

  for (const raw of argv) {
    if (!raw.startsWith("--")) continue;
    const [key, value = "true"] = raw.slice(2).split("=");
    if (key === "limit") limit = Math.max(1, Number.parseInt(value, 10) || 50);
    else if (key === "use-llm") useLlm = value === "true" || value === "1";
    else if (key === "skip-manifest") updateManifest = !(value === "true" || value === "1");
  }

  runPreviewGenerator({ limit, useLlm, updateManifest })
    .then((res) => {
      console.log(
        `[preview-generator] Generated ${res.generated.length} preview JSONs in ${res.previewsDir} (skipped protected: ${res.skippedProtected.length})`
      );
      if (res.manifestUpdated) {
        console.log(`  Manifest safely merged: ${res.indexPath}`);
      }
    })
    .catch((err) => {
      console.error("[preview-generator] Failed:", err.message || err);
      process.exit(1);
    });
}
