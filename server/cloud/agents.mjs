/**
 * AI Vanguard — 5-Department Cloud Autonomous Agent Suite
 *
 * Runs 100% serverless in the cloud (Vercel Fluid Compute + GitHub Actions Cron) with zero
 * local filesystem writes:
 *   1. Marketing & Lead Scout Agent (`runLeadScoutAgent`) — OpenStreetMap Overpass + UK Companies House
 *      + Live HTTP Website Gap Audit across 12 rotating UK/IE cities (+ fixture fallback)
 *   2. Production Preview Architect (`runPreviewBuilderAgent`) — Dynamic Cloud Preview manifests
 *      instantly live at `https://aivanguardd.com/sites/<slug>`
 *   3. Sales & Sequencer Agent (`runOutreachAgent`) — PECR-safe multi-channel drafting + automated
 *      Corporate Ltd email sending & Day 3 / Day 7 follow-up cadence via Cloud Mailer
 *   4. Zero-Touch Client Fulfillment Agent (`fulfillClientTenant`) — Auto-provisions live client website
 *      & 24/7 Cloud AI Receptionist upon payment or 1-tap founder approval
 *   5. Master Autonomous Cycle (`runAutonomousCycle`) — Orchestrates all departments end-to-end
 */

import {
  enforceSuppressionAcrossOutbox,
  isSuppressedRecord,
  makeId,
  normalizeStr,
  pushEvent,
  slugify,
} from './storage.mjs';
import { generateCloudCompletion } from './llm.mjs';
import {
  getMailerStatus,
  getRemainingDailyEmailQuota,
  recordEmailSent,
  sendCloudEmail,
} from './mailer.mjs';
import { runBillingDunningAgent } from './payments.mjs';

export const UK_IE_CITY_ROTATION = [
  { key: 'manchester', name: 'Manchester', bbox: [53.38, -2.36, 53.54, -2.14], country: 'UK', postcodeArea: 'M1–M20' },
  { key: 'leeds', name: 'Leeds', bbox: [53.73, -1.67, 53.86, -1.43], country: 'UK', postcodeArea: 'LS1–LS19' },
  { key: 'birmingham', name: 'Birmingham', bbox: [52.40, -2.02, 52.56, -1.78], country: 'UK', postcodeArea: 'B1–B38' },
  { key: 'bristol', name: 'Bristol', bbox: [51.40, -2.68, 51.52, -2.50], country: 'UK', postcodeArea: 'BS1–BS16' },
  { key: 'glasgow', name: 'Glasgow', bbox: [55.80, -4.38, 55.92, -4.14], country: 'UK', postcodeArea: 'G1–G53' },
  { key: 'sheffield', name: 'Sheffield', bbox: [53.32, -1.56, 53.44, -1.36], country: 'UK', postcodeArea: 'S1–S17' },
  { key: 'liverpool', name: 'Liverpool', bbox: [53.35, -3.02, 53.47, -2.85], country: 'UK', postcodeArea: 'L1–L25' },
  { key: 'newcastle', name: 'Newcastle', bbox: [54.93, -1.69, 55.04, -1.53], country: 'UK', postcodeArea: 'NE1–NE20' },
  { key: 'nottingham', name: 'Nottingham', bbox: [52.90, -1.24, 53.01, -1.08], country: 'UK', postcodeArea: 'NG1–NG16' },
  { key: 'cardiff', name: 'Cardiff', bbox: [51.44, -3.26, 51.54, -3.10], country: 'UK', postcodeArea: 'CF10–CF24' },
  { key: 'dublin', name: 'Dublin', bbox: [53.28, -6.38, 53.41, -6.14], country: 'IE', postcodeArea: 'D01–D16' },
  { key: 'cork', name: 'Cork', bbox: [51.85, -8.56, 51.94, -8.38], country: 'IE', postcodeArea: 'T12–T23' },
];

const CORPORATE_SUFFIX_REGEX = /\b(ltd|limited|llp|plc|dac|clg|co\.?\s*ltd)\b/i;
const ENTERPRISE_EXCLUSION_REGEX = /\b(british\s+gas|homeserve|dyno|pimlico|mitie|balfour|national\s+grid)\b/i;

const OSM_CRAFT_TO_TRADE = {
  plumber: { trade: 'Plumbing & Heating', sicCode: '43220', baseGbp: 96000, templateBase: 1 },
  heating_engineer: { trade: 'Plumbing & Heating', sicCode: '43220', baseGbp: 105000, templateBase: 1 },
  electrician: { trade: 'Electrical Services', sicCode: '43210', baseGbp: 98000, templateBase: 11 },
  roofer: { trade: 'Roofing & Guttering', sicCode: '43910', baseGbp: 112000, templateBase: 21 },
  hvac: { trade: 'HVAC & Air Conditioning', sicCode: '43221', baseGbp: 125000, templateBase: 31 },
  locksmith: { trade: 'Locksmith & Security', sicCode: '43290', baseGbp: 74000, templateBase: 41 },
  gardener: { trade: 'Landscaping & Paving', sicCode: '43390', baseGbp: 68000, templateBase: 51 },
  carpenter: { trade: 'Carpentry & Joinery', sicCode: '43320', baseGbp: 78000, templateBase: 61 },
  painter: { trade: 'Painting & Decorating', sicCode: '43341', baseGbp: 65000, templateBase: 71 },
  builder: { trade: 'Builders & Extensions', sicCode: '41202', baseGbp: 145000, templateBase: 81 },
};

export const TRADE_CATALOG = {
  'Plumbing & Heating': {
    templateBase: 1,
    accentColor: '#0D9488',
    emergencyFeeGbp: 85,
    accreditations: ['Gas Safe Registered', 'WRAS Approved', 'Fully Insured £5M'],
    services: [
      { name: 'Emergency Boiler Breakdown', priceGbp: 95, priceLabel: 'From £95', duration: '60–90 mins', description: 'Rapid diagnosis & repair on Worcester Bosch, Vaillant, Ideal, and Baxi combi boilers.' },
      { name: 'Annual Boiler Service & CP12', priceGbp: 75, priceLabel: '£75 fixed', duration: '45 mins', description: 'Full flue gas analysis, safety check, and landlord Gas Safety certificate.' },
      { name: 'Combi Boiler Replacement', priceGbp: 1890, priceLabel: 'From £1,890', duration: '1 day', description: 'Supply, chemical flush, magnetic filter, and up to 10-year manufacturer warranty.' },
      { name: 'Burst Pipe & Leak Callout', priceGbp: 85, priceLabel: '£85 callout', duration: '60 mins', description: 'Fast stopcock isolation and permanent copper or speedfit repair.' },
    ],
  },
  'Electrical Services': {
    templateBase: 11,
    accentColor: '#0284C7',
    emergencyFeeGbp: 90,
    accreditations: ['NICEIC Approved Contractor', 'Part P Certified', '18th Edition BS 7671'],
    services: [
      { name: 'Emergency Electrical Fault Finding', priceGbp: 90, priceLabel: 'From £90', duration: '60 mins', description: 'Tripping RCDs, dead circuits, and burning smells isolated and repaired fast.' },
      { name: '18th Edition Fuse Board Upgrade', priceGbp: 550, priceLabel: 'From £550', duration: 'Half day', description: 'Full metal RCBO consumer unit with SPD surge protection and certification.' },
      { name: 'EICR Landlord Safety Certificate', priceGbp: 140, priceLabel: '£140 fixed', duration: '2 hours', description: 'Digital Electrical Installation Condition Report for landlords and homebuyers.' },
      { name: '7kW Home EV Charger Install', priceGbp: 895, priceLabel: 'From £895', duration: 'Half day', description: 'Smart Zappi, Ohme, or Pod Point charger installed with DNO notification.' },
    ],
  },
  'Roofing & Guttering': {
    templateBase: 21,
    accentColor: '#EA580C',
    emergencyFeeGbp: 110,
    accreditations: ['NFRC Competent Person', 'TrustMark Approved', 'Public Liability £5M'],
    services: [
      { name: 'Emergency Storm & Leak Repair', priceGbp: 145, priceLabel: 'From £145', duration: '1–2 hours', description: 'Slipped slates, ridge tiles, and urgent weatherproof repairs.' },
      { name: 'EPDM & GRP Flat Roof Renewal', priceGbp: 1250, priceLabel: 'From £1,250', duration: '1–2 days', description: 'Seamless 25-year guaranteed flat roofing for extensions and garages.' },
      { name: 'Chimney Lead Flashing & Repointing', priceGbp: 380, priceLabel: 'From £380', duration: 'Half day', description: 'Code 4 leadwork and mortar repointing to stop loft damp.' },
      { name: 'UPVC Fascia, Soffit & Guttering', priceGbp: 690, priceLabel: 'From £690', duration: '1 day', description: 'High-capacity roofline replacement with 10-year guarantee.' },
    ],
  },
  'HVAC & Air Conditioning': {
    templateBase: 31,
    accentColor: '#0EA5E9',
    emergencyFeeGbp: 95,
    accreditations: ['F-Gas REFCOM Certified', 'SafeContractor Approved', 'Fully Insured £5M'],
    services: [
      { name: 'Split AC Supply & Installation', priceGbp: 1450, priceLabel: 'From £1,450', duration: '1 day', description: 'A+++ wall-mounted cooling & heating inverter systems for homes and offices.' },
      { name: 'Commercial AC Breakdown Callout', priceGbp: 95, priceLabel: 'From £95', duration: '60–90 mins', description: 'Fault code diagnostics, refrigerant leak checks, and condensate pump repairs.' },
      { name: 'F-Gas Annual Maintenance', priceGbp: 110, priceLabel: '£110 per unit', duration: '60 mins', description: 'Coil sanitization, pressure check, and statutory F-Gas logbook compliance.' },
    ],
  },
  'Locksmith & Security': {
    templateBase: 41,
    accentColor: '#DC2626',
    emergencyFeeGbp: 75,
    accreditations: ['MLA Vetted', 'DBS Checked', 'BS 3621 British Standard Locks'],
    services: [
      { name: '24/7 Emergency Gain Entry', priceGbp: 79, priceLabel: 'From £79', duration: '30–45 mins', description: 'Non-destructive lockout entry for uPVC, composite, and mortice doors.' },
      { name: 'Anti-Snap Euro Cylinder Upgrade', priceGbp: 95, priceLabel: 'From £95', duration: '30 mins', description: 'TS007 3-Star diamond-grade anti-snap lock fitted with 3 keys.' },
      { name: 'uPVC Multipoint Gearbox Repair', priceGbp: 115, priceLabel: 'From £115', duration: '45 mins', description: 'Jammed door mechanisms repaired on the first visit from van stock.' },
    ],
  },
};

function getCatalogForTrade(trade) {
  return TRADE_CATALOG[trade] || TRADE_CATALOG['Plumbing & Heating'];
}

function deterministicTemplateId(slug, trade) {
  const cat = getCatalogForTrade(trade);
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  const idx = cat.templateBase + (hash % 10);
  return `tpl-${String(idx).padStart(3, '0')}`;
}

const CLOUD_FALLBACK_LEADS = [
  {
    businessName: 'Northern Quarter Heating & Gas Ltd',
    trade: 'Plumbing & Heating',
    sicCode: '43220',
    city: 'Manchester',
    country: 'UK',
    postcodeArea: 'M1–M20',
    entityType: 'corporate_ltd',
    companyNumber: '12489102',
    estimatedAnnualGbp: 145000,
    phone: '+44 161 496 0821',
    whatsapp: '+447700900412',
    email: 'info@nqheatingltd.example.co.uk',
    website: null,
    facebookHandle: 'nqheatingmcr',
    gapReasons: ['no_website', 'facebook_only', 'no_24_7_ai_intake'],
    gapScore: 92,
  },
  {
    businessName: 'Aire Valley Electrical Contractors Ltd',
    trade: 'Electrical Services',
    sicCode: '43210',
    city: 'Leeds',
    country: 'UK',
    postcodeArea: 'LS1–LS19',
    entityType: 'corporate_ltd',
    companyNumber: '11930441',
    estimatedAnnualGbp: 168000,
    phone: '+44 113 496 0319',
    whatsapp: '+447700900518',
    email: 'enquiries@airevalleyelectrical.example.co.uk',
    website: 'http://airevalleyelectrical.example.co.uk',
    facebookHandle: 'airevalleyelectrical',
    gapReasons: ['broken_or_http_only', 'no_24_7_ai_intake'],
    gapScore: 86,
  },
  {
    businessName: 'Midlands Rapid Roofing & Gutters',
    trade: 'Roofing & Guttering',
    sicCode: '43910',
    city: 'Birmingham',
    country: 'UK',
    postcodeArea: 'B1–B38',
    entityType: 'sole_trader',
    companyNumber: null,
    estimatedAnnualGbp: 94000,
    phone: '+44 121 496 0644',
    whatsapp: '+447700900671',
    email: null,
    website: null,
    facebookHandle: 'midlandsrapidroofing',
    instagramHandle: 'midlandsrapidroofing',
    gapReasons: ['no_website', 'no_24_7_ai_intake'],
    gapScore: 90,
  },
];

async function verifyWebsiteGap(websiteUrl, fetchImpl = fetch) {
  if (!websiteUrl) {
    return { gapBadge: 'No Website', gapReasons: ['no_website', 'no_24_7_ai_intake'], gapScore: 92 };
  }
  const clean = String(websiteUrl).trim();
  if (/facebook\.com|instagram\.com|yell\.com|checkatrade\.com/i.test(clean)) {
    return { gapBadge: 'No Website', gapReasons: ['facebook_only', 'no_24_7_ai_intake'], gapScore: 90 };
  }
  const isHttpOnly = clean.startsWith('http://');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);
  try {
    const res = await fetchImpl(clean, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AIVanguardAudit/2.0)' },
    });
    if (!res.ok) {
      return { gapBadge: 'Broken Site', gapReasons: ['broken_or_http_only', 'no_24_7_ai_intake'], gapScore: 88 };
    }
    const html = (await res.text()).slice(0, 40000).toLowerCase();
    const hasChat = /intercom|tawk\.to|tidio|crisp\.chat|drift|livechat|whatsapp|calendly|servicem8|jobber/i.test(html);
    const reasons = [];
    if (isHttpOnly) reasons.push('broken_or_http_only');
    if (!hasChat) reasons.push('no_24_7_ai_intake');
    return {
      gapBadge: isHttpOnly ? 'Broken Site' : 'No AI Agent',
      gapReasons: reasons.length > 0 ? reasons : ['no_instant_quote_calculator'],
      gapScore: isHttpOnly ? 85 : hasChat ? 62 : 79,
    };
  } catch {
    return { gapBadge: 'Broken Site', gapReasons: ['broken_or_http_only', 'no_24_7_ai_intake'], gapScore: 87 };
  } finally {
    clearTimeout(timer);
  }
}

async function enrichCompaniesHouse(name, country, env = process.env, fetchImpl = fetch) {
  const isSuffixCorp = CORPORATE_SUFFIX_REGEX.test(name);
  const apiKey = (env.COMPANIES_HOUSE_API_KEY || '').trim();
  if (!apiKey || country === 'IE') {
    return {
      entityType: isSuffixCorp ? 'corporate_ltd' : 'sole_trader',
      companyNumber: null,
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetchImpl(
      `https://api.company-information.service.gov.uk/search/companies?q=${encodeURIComponent(name)}&items_per_page=2`,
      {
        headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}` },
        signal: controller.signal,
      }
    );
    if (!res.ok) {
      return { entityType: isSuffixCorp ? 'corporate_ltd' : 'sole_trader', companyNumber: null };
    }
    const data = await res.json();
    const top = data?.items?.[0];
    if (top && top.company_status === 'active') {
      return {
        entityType: 'corporate_ltd',
        companyNumber: top.company_number || null,
      };
    }
  } catch {
    // non-fatal
  } finally {
    clearTimeout(timer);
  }
  return {
    entityType: isSuffixCorp ? 'corporate_ltd' : 'sole_trader',
    companyNumber: null,
  };
}

async function queryOverpassCity(cityMeta, limit = 15, fetchImpl = fetch) {
  const [south, west, north, east] = cityMeta.bbox;
  const overpassQuery = `[out:json][timeout:12];(node["craft"~"plumber|heating_engineer|electrician|roofer|hvac|locksmith|carpenter|painter|builder"](${south},${west},${north},${east});way["craft"~"plumber|heating_engineer|electrician|roofer|hvac|locksmith|carpenter|painter|builder"](${south},${west},${north},${east}););out center ${Math.min(limit * 2, 40)};`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9500);
  try {
    const res = await fetchImpl('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(overpassQuery)}`,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
    const json = await res.json();
    return Array.isArray(json?.elements) ? json.elements : [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 1. Marketing & Lead Scout Cloud Agent
 */
export async function runLeadScoutAgent(
  store,
  {
    city = '',
    mode = 'overpass',
    limit = 12,
    auditHttp = true,
    env = process.env,
    fetchImpl = fetch,
  } = {}
) {
  let cityMeta;
  if (city) {
    const normalizedCity = normalizeStr(city);
    cityMeta =
      UK_IE_CITY_ROTATION.find((c) => c.key === normalizedCity || normalizeStr(c.name) === normalizedCity) ||
      UK_IE_CITY_ROTATION[0];
  } else {
    const cursor = Number(store.meta.cityCursor || 0) % UK_IE_CITY_ROTATION.length;
    cityMeta = UK_IE_CITY_ROTATION[cursor];
    store.meta.cityCursor = (cursor + 1) % UK_IE_CITY_ROTATION.length;
  }

  let rawCandidates = [];
  let sourceUsed = mode;

  if (mode !== 'fixture') {
    try {
      const elements = await queryOverpassCity(cityMeta, limit, fetchImpl);
      for (const el of elements) {
        const tags = el.tags || {};
        const name = (tags.name || tags['brand'] || '').trim();
        if (!name || ENTERPRISE_EXCLUSION_REGEX.test(name)) continue;
        const craftInfo = OSM_CRAFT_TO_TRADE[tags.craft] || OSM_CRAFT_TO_TRADE.plumber;
        const phone = (tags['contact:phone'] || tags.phone || '').trim() || null;
        const website = (tags['contact:website'] || tags.website || '').trim() || null;
        const email = (tags['contact:email'] || tags.email || '').trim() || null;
        const fbRaw = (tags['contact:facebook'] || tags.facebook || '').trim();
        const facebookHandle = fbRaw
          ? fbRaw.replace(/^https?:\/\/(www\.)?facebook\.com\//i, '').replace(/\/+$/, '')
          : null;

        if (!phone && !email && !website && !facebookHandle) continue;

        rawCandidates.push({
          businessName: name,
          trade: craftInfo.trade,
          sicCode: craftInfo.sicCode,
          city: tags['addr:city'] || cityMeta.name,
          country: cityMeta.country,
          postcodeArea: tags['addr:postcode'] ? tags['addr:postcode'].split(' ')[0] : cityMeta.postcodeArea,
          estimatedAnnualGbp: craftInfo.baseGbp,
          phone,
          whatsapp: phone && /^\+?44\s?7|^\+?353\s?8/.test(phone) ? phone : null,
          email,
          website,
          facebookHandle,
        });
        if (rawCandidates.length >= limit) break;
      }
    } catch (err) {
      sourceUsed = 'fixture-fallback';
      console.warn('[agents/scout] Overpass live query fell back to verified fixtures:', err.message);
    }
  }

  if (rawCandidates.length === 0) {
    sourceUsed = mode === 'fixture' ? 'fixture' : 'fixture-fallback';
    rawCandidates = CLOUD_FALLBACK_LEADS.slice(0, limit);
  }

  const discovered = [];
  for (const raw of rawCandidates) {
    const slug = slugify(`${raw.businessName}-${raw.city}`);
    if (isSuppressedRecord(store, { ...raw, slug })) continue;

    const entity = raw.entityType
      ? { entityType: raw.entityType, companyNumber: raw.companyNumber || null }
      : await enrichCompaniesHouse(raw.businessName, raw.country, env, fetchImpl);

    const gap =
      raw.gapReasons && !auditHttp
        ? {
            gapBadge: raw.website ? 'No AI Agent' : 'No Website',
            gapReasons: raw.gapReasons,
            gapScore: raw.gapScore || 85,
          }
        : auditHttp
          ? await verifyWebsiteGap(raw.website, fetchImpl)
          : {
              gapBadge: raw.website ? 'No AI Agent' : 'No Website',
              gapReasons: raw.website ? ['no_24_7_ai_intake'] : ['no_website'],
              gapScore: raw.website ? 78 : 91,
            };

    const isCorp = entity.entityType === 'corporate_ltd';
    const leadRecord = {
      id: `lead-${slug}`,
      slug,
      businessName: raw.businessName,
      trade: raw.trade,
      sicCode: raw.sicCode,
      city: raw.city,
      country: raw.country,
      postcodeArea: raw.postcodeArea,
      entityType: entity.entityType,
      companyNumber: entity.companyNumber,
      estimatedAnnualGbp: raw.estimatedAnnualGbp,
      revenueBand: '£8k–£400k',
      inTargetBand: raw.estimatedAnnualGbp >= 8000 && raw.estimatedAnnualGbp <= 400000,
      gapScore: gap.gapScore,
      gapBadge: gap.gapBadge,
      gapReasons: gap.gapReasons,
      website: raw.website || null,
      facebookHandle: raw.facebookHandle || null,
      instagramHandle: raw.instagramHandle || null,
      phone: raw.phone || null,
      whatsapp: raw.whatsapp || null,
      // Strict UK PECR Reg. 22 enforcement: never store/use cold email on sole traders
      email: isCorp ? raw.email || null : null,
      reviewCount: Number(raw.reviewCount ?? 18),
      rating: Number(raw.rating ?? 4.8),
      templateId: deterministicTemplateId(slug, raw.trade),
      previewUrl: `/sites/${slug}`,
      previewLive: Boolean(store.previews[slug]),
      stage: 'qualified',
      notes: `Cloud Scout (${sourceUsed}) · ${cityMeta.name}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const existingIdx = store.leads.findIndex((l) => l.slug === slug || l.id === leadRecord.id);
    if (existingIdx === -1) {
      store.leads.unshift(leadRecord);
      discovered.push(leadRecord);
    } else {
      store.leads[existingIdx] = {
        ...store.leads[existingIdx],
        ...leadRecord,
        stage: store.leads[existingIdx].stage || 'qualified',
        previewLive: Boolean(store.leads[existingIdx].previewLive || store.previews[slug]),
      };
    }
  }

  store.meta.lastAgentRuns['leads-scout'] = {
    ranAt: new Date().toISOString(),
    city: cityMeta.name,
    sourceUsed,
    addedCount: discovered.length,
    totalLeads: store.leads.length,
  };

  pushEvent(store, {
    type: 'agent_run',
    source: 'scout-agent',
    severity: 'success',
    message: `Cloud Lead Scout swept ${cityMeta.name} (${sourceUsed}): +${discovered.length} new trade lead(s) (${store.leads.length} total).`,
  });

  return {
    ok: true,
    city: cityMeta.name,
    sourceUsed,
    addedCount: discovered.length,
    items: discovered,
    totalLeads: store.leads.length,
  };
}

/**
 * 2. Production Preview Architect Agent (Cloud Store — zero disk writes!)
 */
export async function runPreviewBuilderAgent(
  store,
  { limit = 20, useLlm = false, env = process.env, fetchImpl = fetch } = {}
) {
  const candidates = store.leads
    .filter((l) => l.inTargetBand && !isSuppressedRecord(store, l) && !store.previews[l.slug])
    .slice(0, limit);

  const generated = [];

  for (const lead of candidates) {
    const catalog = getCatalogForTrade(lead.trade);
    const templateId = lead.templateId || deterministicTemplateId(lead.slug, lead.trade);
    let heroHeadline = `Trusted ${lead.trade} Across ${lead.city} (${lead.postcodeArea || 'Fast Local Callouts'})`;
    let heroSubheadline = `24/7 emergency triage, upfront GBP (£) guide quotes, and accredited local engineers for ${lead.businessName}.`;

    if (useLlm) {
      const llm = await generateCloudCompletion({
        systemPrompt:
          'Write high-trust, plain-English UK trade website hero copy in JSON: {"heroHeadline":"max 11 words","heroSubheadline":"max 24 words"}. Use £ GBP.',
        userPrompt: `Business: ${lead.businessName}, Trade: ${lead.trade}, City: ${lead.city}, Postcodes: ${lead.postcodeArea}`,
        jsonMode: true,
        fallbackFn: () => ({ heroHeadline, heroSubheadline }),
        env,
        fetchImpl,
      });
      if (llm.data?.heroHeadline) heroHeadline = llm.data.heroHeadline;
      if (llm.data?.heroSubheadline) heroSubheadline = llm.data.heroSubheadline;
    }

    const manifest = {
      slug: lead.slug,
      templateId,
      mode: 'preview',
      businessName: lead.businessName,
      trade: lead.trade,
      city: lead.city,
      country: lead.country || 'UK',
      postcodeArea: lead.postcodeArea || 'Local Area',
      phone: lead.phone || '+44 161 496 0100',
      whatsapp: lead.whatsapp || lead.phone || '',
      email: lead.email || '',
      tagline: `${catalog.accreditations[0]} · ${lead.city} & ${lead.postcodeArea || 'Surrounding Areas'}`,
      yearsInBusiness: 9,
      rating: lead.rating || 4.9,
      reviewCount: lead.reviewCount || 42,
      responseTime: 'Under 4 mins (24/7 AI Desk)',
      accentColor: catalog.accentColor,
      heroHeadline,
      heroSubheadline,
      accreditations: catalog.accreditations,
      services: catalog.services,
      reviews: [
        {
          author: `Homeowner in ${lead.city}`,
          rating: 5,
          text: `Quick response, clear £ quote up front, and spotless work from ${lead.businessName}.`,
        },
        {
          author: `Landlord (${lead.postcodeArea || lead.city})`,
          rating: 5,
          text: 'Booked straight into their diary without playing phone tag all afternoon.',
        },
      ],
      aiReceptionist: {
        enabled: true,
        agentName: `${lead.businessName} 24/7 Desk`,
        tone: 'friendly',
        emergencyFeeGbp: catalog.emergencyFeeGbp,
        greeting: `Hi! Welcome to ${lead.businessName}. Need an urgent callout or £ quote in ${lead.city}? Tell me your postcode and what needs sorting.`,
      },
      generatedAt: new Date().toISOString(),
    };

    store.previews[lead.slug] = manifest;
    lead.previewLive = true;
    lead.previewUrl = `/sites/${lead.slug}`;
    lead.updatedAt = new Date().toISOString();
    generated.push(manifest);
  }

  store.meta.lastAgentRuns['previews-builder'] = {
    ranAt: new Date().toISOString(),
    generatedCount: generated.length,
    totalPreviews: Object.keys(store.previews).length,
  };

  if (generated.length > 0) {
    pushEvent(store, {
      type: 'agent_run',
      source: 'preview-agent',
      severity: 'success',
      message: `Cloud Preview Architect published ${generated.length} live trade preview(s) (/sites/<slug>).`,
    });
  }

  return {
    ok: true,
    generatedCount: generated.length,
    totalPreviews: Object.keys(store.previews).length,
    slugs: generated.map((g) => g.slug),
  };
}

function buildGdprFooter(slug, baseUrl = 'https://aivanguardd.com') {
  const optOutUrl = `${baseUrl}/opt-out?slug=${encodeURIComponent(slug)}`;
  return (
    `\n\n---\n` +
    `Privacy & 1-Click Opt-Out (UK GDPR Art. 14 / PECR Reg. 22):\n` +
    `AI Vanguard (Samukeliso Mayabane · Gaborone, Botswana · samukeliso.mayabane@gmail.com) ` +
    `sourced your public corporate business listing from OpenStreetMap / Companies House under ` +
    `B2B Legitimate Interest to share a bespoke preview for your trade. ` +
    `Unsubscribe instantly with one click: ${optOutUrl} or reply "STOP".`
  );
}

/**
 * 3. Sales, Multi-Channel Outreach Drafter & Automated Corporate Email Sequencer
 */
export async function runOutreachAgent(
  store,
  {
    useLlm = false,
    autoSendEmails = false,
    env = process.env,
    fetchImpl = fetch,
  } = {}
) {
  const baseUrl = (env.PUBLIC_SITE_URL || 'https://aivanguardd.com').replace(/\/+$/, '');
  enforceSuppressionAcrossOutbox(store);

  let draftedCount = 0;
  let day0Sent = 0;
  let followUpsSent = 0;

  // Step A: Draft outreach for qualified leads not yet in outbox
  for (const lead of store.leads) {
    if (!lead.inTargetBand || isSuppressedRecord(store, lead)) continue;
    const alreadyExists = store.outbox.some((o) => o.slug === lead.slug || o.leadId === lead.id);
    if (alreadyExists) continue;

    const previewFullUrl = `${baseUrl}/sites/${lead.slug}`;
    const studioFullUrl = `${baseUrl}/studio?slug=${lead.slug}`;
    const tradeShort = (lead.trade || 'trade').split('&')[0].trim().toLowerCase();
    const gapPhrase =
      lead.gapBadge === 'No Website'
        ? `saw ${lead.businessName} didn't have a standalone website live in ${lead.city} yet`
        : lead.gapBadge === 'Broken Site'
          ? `noticed your current site for ${lead.businessName} wasn't loading securely on mobile`
          : `saw your ${lead.city} site doesn't have a 24/7 missed-call quote & booking assistant yet`;

    let emailSubject = `Built a live ${lead.city} website + 24/7 AI receptionist preview for ${lead.businessName}`;
    let emailCoreBody =
      `Hi ${lead.businessName} team,\n\n` +
      `I ${gapPhrase}, so I put together a working preview tailored to your ${tradeShort} callouts in ${lead.city} (${lead.postcodeArea || 'local postcodes'}):\n\n` +
      `Live Preview: ${previewFullUrl}\n` +
      `150-Template Customizer: ${studioFullUrl}\n\n` +
      `Try sending a test message in the bottom-right AI Receptionist widget — it checks postcodes, gives rough £ guide prices, flags emergencies, and captures missed jobs while your engineers are on the tools.\n\n` +
      `If you want us to put it live on your domain, it is £149/mo (£0 setup, cancel anytime). Worth a 60-second look?\n\n` +
      `Best,\nSamukeliso Mayabane\nAI Vanguard · ${baseUrl}`;

    if (useLlm) {
      const llm = await generateCloudCompletion({
        systemPrompt:
          'Write a concise, plain-spoken UK B2B email to a trade company director. Zero corporate buzzwords, GBP £149/mo (£0 setup), include previewFullUrl and studioFullUrl verbatim. Return JSON {"subject":"...","body":"..."} without GDPR footer.',
        userPrompt: `Company: ${lead.businessName}, City: ${lead.city}, Trade: ${lead.trade}, Gap: ${gapPhrase}, previewFullUrl: ${previewFullUrl}, studioFullUrl: ${studioFullUrl}`,
        jsonMode: true,
        fallbackFn: () => ({ subject: emailSubject, body: emailCoreBody }),
        env,
        fetchImpl,
      });
      if (llm.data?.subject) emailSubject = llm.data.subject;
      if (llm.data?.body) emailCoreBody = llm.data.body;
    }

    const isCorp = lead.entityType === 'corporate_ltd';
    const footer = buildGdprFooter(lead.slug, baseUrl);
    const b2bEmail =
      isCorp && lead.email
        ? {
            to: lead.email,
            subject: emailSubject,
            body: `${emailCoreBody}${footer}`,
            followUpDay3:
              `Hi ${lead.businessName} team — quick bump in case you were out on jobs. Your ${lead.city} live website & 24/7 AI Receptionist preview is still up at ${previewFullUrl} (£149/mo, £0 setup). Happy to tweak services or £ callout rates if useful.${footer}`,
            followUpDay7:
              `Last note from me — I'll archive the temporary ${lead.businessName} preview (${previewFullUrl}) at the end of the week unless you'd like to claim it or customize it in our studio (${studioFullUrl}). Wishing you a busy month ahead.${footer}`,
          }
        : null;

    const waDigits = String(lead.whatsapp || lead.phone || '').replace(/\D+/g, '');
    const whatsappMsg =
      `Hi ${lead.businessName} — ${gapPhrase}, so I built a free live website + 24/7 missed-call AI receptionist preview for your ${lead.city} jobs: ${previewFullUrl} (£149/mo, £0 setup). Reply STOP anytime to opt out.`;

    store.outbox.unshift({
      id: `out-${lead.slug}`,
      leadId: lead.id,
      slug: lead.slug,
      businessName: lead.businessName,
      city: lead.city,
      trade: lead.trade,
      entityType: lead.entityType,
      status: 'queued',
      preferredChannel: b2bEmail ? 'b2bEmail' : 'facebookDm',
      previewUrl: previewFullUrl,
      studioUrl: studioFullUrl,
      facebookDm: `Hi ${lead.businessName} — ${gapPhrase}, so I mocked up a live ${lead.city} website + 24/7 AI receptionist preview for you: ${previewFullUrl} (or test 150 styles in ${studioFullUrl}). £149/mo, £0 setup — worth a quick look?`,
      instagramDm: `Hey ${lead.businessName} — built a quick live demo site + 24/7 missed-call AI helper for your ${lead.city} ${tradeShort} jobs: ${previewFullUrl} (£149/mo, £0 setup).`,
      whatsappMsg,
      b2bEmail,
      emailBlockedReason: isCorp ? (lead.email ? null : 'NO_PUBLIC_CORP_EMAIL') : 'PECR_SOLE_TRADER_PROTECTION',
      deepLinks: {
        facebook: lead.facebookHandle ? `https://m.me/${lead.facebookHandle}` : null,
        instagram: lead.instagramHandle ? `https://ig.me/m/${lead.instagramHandle}` : null,
        whatsapp: waDigits.length >= 10 ? `https://wa.me/${waDigits}?text=${encodeURIComponent(whatsappMsg)}` : null,
        mailto: b2bEmail
          ? `mailto:${b2bEmail.to}?subject=${encodeURIComponent(b2bEmail.subject)}&body=${encodeURIComponent(b2bEmail.body)}`
          : null,
      },
      followUps: [
        { day: 0, label: 'Initial Preview Drop', status: 'queued' },
        { day: 3, label: 'Follow-Up 1', status: 'pending' },
        { day: 7, label: 'Follow-Up 2', status: 'pending' },
      ],
      sentAt: null,
      lastTouchAt: null,
      updatedAt: new Date().toISOString(),
    });
    draftedCount += 1;
  }

  // Step B: Automated Cloud Corporate Email Sending & Day 3 / Day 7 Sequencer
  const mailerStatus = getMailerStatus(env);
  if (autoSendEmails && mailerStatus.configured) {
    const now = Date.now();

    for (const item of store.outbox) {
      const quota = getRemainingDailyEmailQuota(store, env);
      if (quota.remaining <= 0) break;
      if (isSuppressedRecord(store, item)) {
        item.status = 'opted_out';
        continue;
      }
      if (item.entityType !== 'corporate_ltd' || !item.b2bEmail?.to) continue;

      // Day 0 Initial Send
      if (item.status === 'queued') {
        const res = await sendCloudEmail({
          to: item.b2bEmail.to,
          subject: item.b2bEmail.subject,
          text: item.b2bEmail.body,
          unsubscribeSlug: item.slug,
          category: 'outreach-day0',
          env,
          fetchImpl,
        });
        if (res.ok) {
          recordEmailSent(store);
          item.status = 'sent';
          item.sentAt = new Date().toISOString();
          item.lastTouchAt = item.sentAt;
          item.updatedAt = item.sentAt;
          if (item.followUps?.[0]) item.followUps[0].status = 'sent';
          const lead = store.leads.find((l) => l.slug === item.slug);
          if (lead && lead.stage === 'qualified') lead.stage = 'outreach_sent';
          day0Sent += 1;
        }
        continue;
      }

      // Day 3 Follow-Up 1
      if (item.status === 'sent' && item.sentAt && item.b2bEmail.followUpDay3) {
        const daysSinceDay0 = (now - new Date(item.sentAt).getTime()) / (86400 * 1000);
        if (daysSinceDay0 >= 3) {
          const res = await sendCloudEmail({
            to: item.b2bEmail.to,
            subject: `Re: ${item.b2bEmail.subject}`,
            text: item.b2bEmail.followUpDay3,
            unsubscribeSlug: item.slug,
            category: 'outreach-day3',
            env,
            fetchImpl,
          });
          if (res.ok) {
            recordEmailSent(store);
            item.status = 'follow_up_1';
            item.lastTouchAt = new Date().toISOString();
            item.updatedAt = item.lastTouchAt;
            if (item.followUps?.[1]) item.followUps[1].status = 'sent';
            followUpsSent += 1;
          }
        }
        continue;
      }

      // Day 7 Follow-Up 2 (Final Touch — strict 3-touch LIA cap)
      if (item.status === 'follow_up_1' && item.sentAt && item.b2bEmail.followUpDay7) {
        const daysSinceDay0 = (now - new Date(item.sentAt).getTime()) / (86400 * 1000);
        if (daysSinceDay0 >= 7) {
          const res = await sendCloudEmail({
            to: item.b2bEmail.to,
            subject: `Re: ${item.b2bEmail.subject}`,
            text: item.b2bEmail.followUpDay7,
            unsubscribeSlug: item.slug,
            category: 'outreach-day7',
            env,
            fetchImpl,
          });
          if (res.ok) {
            recordEmailSent(store);
            item.status = 'follow_up_2';
            item.lastTouchAt = new Date().toISOString();
            item.updatedAt = item.lastTouchAt;
            if (item.followUps?.[2]) item.followUps[2].status = 'sent';
            followUpsSent += 1;
          }
        }
      }
    }
  }

  store.meta.lastAgentRuns['outreach-sequencer'] = {
    ranAt: new Date().toISOString(),
    draftedCount,
    day0Sent,
    followUpsSent,
    mailerDriver: mailerStatus.activeDriver,
  };

  if (draftedCount > 0 || day0Sent > 0 || followUpsSent > 0) {
    pushEvent(store, {
      type: 'outreach',
      source: 'sales-agent',
      severity: 'success',
      message: `Sales Agent: drafted ${draftedCount} sequence(s), sent ${day0Sent} Day-0 + ${followUpsSent} follow-up corporate email(s).`,
    });
  }

  return {
    ok: true,
    draftedCount,
    day0Sent,
    followUpsSent,
    mailerConfigured: mailerStatus.configured,
    mailerDriver: mailerStatus.activeDriver,
    quota: getRemainingDailyEmailQuota(store, env),
  };
}

/**
 * 4. Zero-Touch Production Fulfillment Agent
 * Converts a Preview or Studio Submission into a Live Production Client Website + 24/7 AI Receptionist Tenant!
 */
export async function fulfillClientTenant(
  store,
  {
    submissionId = null,
    invoiceId = null,
    slug: rawSlug = null,
    businessName: rawName = null,
    plan: rawPlan = null,
    contactEmail: rawEmail = null,
    whatsapp: rawWhatsapp = null,
    env = process.env,
    fetchImpl = fetch,
  } = {}
) {
  const submission = submissionId
    ? store.submissions.find((s) => s.id === submissionId || s.slug === submissionId)
    : rawSlug
      ? store.submissions.find((s) => s.slug === rawSlug)
      : null;

  const invoice = invoiceId
    ? store.invoices.find((i) => i.id === invoiceId || i.invoiceNumber === invoiceId)
    : null;

  const businessName =
    rawName || submission?.businessName || invoice?.clientName || 'AI Vanguard Live Client';
  const slug = rawSlug || submission?.slug || invoice?.slug || slugify(businessName);
  const existingPreview = store.previews[slug] || null;
  const lead = store.leads.find((l) => l.slug === slug) || null;

  const trade = submission?.trade || existingPreview?.trade || lead?.trade || 'Plumbing & Heating';
  const city = submission?.city || existingPreview?.city || lead?.city || 'UK';
  const postcodeArea =
    submission?.postcodeArea || existingPreview?.postcodeArea || lead?.postcodeArea || 'All Local Postcodes';
  const plan = rawPlan || submission?.plan || invoice?.plan || 'starter';
  const contactEmail = rawEmail || submission?.contactEmail || invoice?.clientEmail || lead?.email || '';
  const whatsapp = rawWhatsapp || submission?.whatsapp || existingPreview?.whatsapp || lead?.whatsapp || '';
  const phone = existingPreview?.phone || whatsapp || lead?.phone || '+44 161 496 0100';

  const catalog = getCatalogForTrade(trade);
  const templateId =
    submission?.templateId || existingPreview?.templateId || deterministicTemplateId(slug, trade);

  const baseUrl = (env.PUBLIC_SITE_URL || 'https://aivanguardd.com').replace(/\/+$/, '');
  const liveUrl = `${baseUrl}/sites/${slug}`;

  const tenant = {
    id: store.tenants[slug]?.id || makeId('ten'),
    slug,
    status: 'active',
    mode: 'live_client',
    plan,
    monthlyGbp: plan === 'growth' ? 249 : 149,
    templateId,
    businessName,
    trade,
    city,
    postcodeArea,
    phone,
    whatsapp,
    contactEmail,
    escalationEmail: contactEmail,
    escalationPhone: whatsapp || phone,
    accentColor: submission?.customizations?.accentColor || existingPreview?.accentColor || catalog.accentColor,
    tagline:
      submission?.customizations?.tagline ||
      existingPreview?.tagline ||
      `${catalog.accreditations[0]} · ${city}`,
    heroHeadline:
      submission?.customizations?.heroHeadline ||
      existingPreview?.heroHeadline ||
      `${businessName} — Trusted ${trade} Across ${city}`,
    heroSubheadline:
      submission?.customizations?.heroSubheadline ||
      existingPreview?.heroSubheadline ||
      `24/7 customer response, transparent £ quotes, and rapid callouts across ${postcodeArea}.`,
    accreditations: existingPreview?.accreditations || catalog.accreditations,
    services: submission?.customizations?.services || existingPreview?.services || catalog.services,
    reviews: existingPreview?.reviews || [
      { author: `Verified Customer (${city})`, rating: 5, text: `Brilliant service from ${businessName}. Highly recommended.` },
    ],
    aiReceptionist: {
      enabled: true,
      agentName: `${businessName} Reception`,
      tone: submission?.aiConfig?.tone || existingPreview?.aiReceptionist?.tone || 'friendly',
      emergencyFeeGbp:
        Number(submission?.aiConfig?.emergencyFeeGbp) ||
        existingPreview?.aiReceptionist?.emergencyFeeGbp ||
        catalog.emergencyFeeGbp,
      calendarBookingEnabled: plan === 'growth' || true,
      greeting:
        submission?.aiConfig?.greeting ||
        `Hello! You've reached ${businessName}'s 24/7 booking desk. Tell me your postcode and how we can help today.`,
    },
    liveUrl,
    activatedAt: store.tenants[slug]?.activatedAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  store.tenants[slug] = tenant;
  // Also sync preview entry with `mode: 'live_client'` so `/sites/:slug` renders without any AI Vanguard sales banner!
  store.previews[slug] = {
    ...(existingPreview || {}),
    ...tenant,
    mode: 'live_client',
  };

  if (submission) {
    submission.status = 'live';
    submission.liveUrl = liveUrl;
    submission.updatedAt = new Date().toISOString();
  }
  if (lead) {
    lead.stage = 'paid';
    lead.previewLive = true;
    lead.updatedAt = new Date().toISOString();
  }

  pushEvent(store, {
    type: 'fulfillment',
    source: 'fulfillment-agent',
    severity: 'success',
    message: `Auto-provisioned LIVE client tenant "${businessName}" (${plan.toUpperCase()} · £${tenant.monthlyGbp}/mo) at ${liveUrl}`,
    meta: { slug, plan, liveUrl },
  });

  let welcomeEmailResult = { ok: false, skipped: true };
  if (contactEmail && contactEmail.includes('@')) {
    welcomeEmailResult = await sendCloudEmail({
      to: contactEmail,
      subject: `Your Live Website & 24/7 AI Receptionist Are Ready — ${businessName}`,
      text:
        `Welcome aboard, ${businessName}!\n\n` +
        `Your live website and 24/7 AI Customer Receptionist are now active:\n` +
        `Live URL: ${liveUrl}\n` +
        `Plan: AI Vanguard Trades ${plan === 'growth' ? 'Growth (£249/mo)' : 'Starter (£149/mo)'}\n\n` +
        `What happens automatically 24/7:\n` +
        `1. Customers visiting your site can request instant £ guide quotes, check ${postcodeArea} coverage, and book confirmed callout slots.\n` +
        `2. Urgent emergencies (gas leaks, burst pipes, power faults, active leaks) give immediate safety guidance and alert this inbox right away.\n` +
        `3. Want to point your custom .co.uk / .com domain to this site? Simply reply with your domain name and we will send your 2-minute DNS CNAME record.\n\n` +
        `Best,\nSamukeliso Mayabane\nAI Vanguard · https://aivanguardd.com`,
      category: 'client-welcome',
      env,
      fetchImpl,
    });
  }

  return {
    ok: true,
    tenant,
    liveUrl,
    welcomeEmailSent: Boolean(welcomeEmailResult.ok),
  };
}

/**
 * 5. Master Autonomous Cloud Cycle (Called by GitHub Actions Cron every 4h, Telegram `/cycle`, or `/ops` PWA)
 */
export async function runAutonomousCycle(
  store,
  {
    city = '',
    limit = 10,
    useLlm = true,
    autoSendEmails = null,
    env = process.env,
    fetchImpl = fetch,
  } = {}
) {
  const sendEnabled =
    typeof autoSendEmails === 'boolean'
      ? autoSendEmails
      : env.AUTO_SEND_OUTREACH === '1' || env.AUTO_SEND_OUTREACH === 'true';

  const scout = await runLeadScoutAgent(store, {
    city,
    mode: env.SCOUT_MODE || 'overpass',
    limit,
    auditHttp: true,
    env,
    fetchImpl,
  });

  const previews = await runPreviewBuilderAgent(store, {
    limit: limit + 10,
    useLlm,
    env,
    fetchImpl,
  });

  const outreach = await runOutreachAgent(store, {
    useLlm,
    autoSendEmails: sendEnabled,
    env,
    fetchImpl,
  });

  const billing = await runBillingDunningAgent(store, { env, fetchImpl });

  const completedAt = new Date().toISOString();
  store.meta.lastAutonomousCycleAt = completedAt;
  store.meta.lastAgentRuns['autonomous-cycle'] = {
    ranAt: completedAt,
    city: scout.city,
    leadsAdded: scout.addedCount,
    previewsBuilt: previews.generatedCount,
    outreachDrafted: outreach.draftedCount,
    emailsSent: outreach.day0Sent + outreach.followUpsSent,
    billingReminders: billing.remindersSent,
  };

  return {
    ok: true,
    completedAt,
    scout,
    previews,
    outreach,
    billing,
  };
}
