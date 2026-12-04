#!/usr/bin/env node
/**
 * AI Vanguard — $0-Cost Reddit Lead Discovery Agent (v2.0)
 *
 * Scans high-intent ICP subreddits for posts from the last 7 days matching
 * CSV-to-dashboard, BI overkill, client reporting, and spreadsheet export pain.
 *
 * Transport priority:
 *   1. Free Reddit OAuth API (`oauth.reddit.com`) when REDDIT_CLIENT_ID &
 *      REDDIT_CLIENT_SECRET are set (most reliable; 60–100 req/min free).
 *   2. Unauthenticated fallback chain with compliant User-Agent, polite pacing,
 *      429 Retry-After backoff, and circuit breakers:
 *        a) https://www.reddit.com/r/<sub>/search.json
 *        b) https://old.reddit.com/r/<sub>/new.json (with www new.json fallback)
 *        c) https://www.reddit.com/r/<sub>/search.rss & /new.rss
 *
 * Safety rules:
 *   - NEVER modifies or overwrites `leads.csv`.
 *   - Writes `reddit-leads-report.md` ONLY when > 0 real high-intent leads are found
 *     (and omitted when `--dry-run` is passed).
 *   - Every generated public comment draft is strictly ban-safe: pure technical
 *     value, ZERO links, ZERO paid pitches, plus an optional private DM pivot.
 *
 * Usage:
 *   node scripts/reddit-agent.mjs
 *   node --use-system-ca scripts/reddit-agent.mjs         # Windows custom/AV CA store
 *   node scripts/reddit-agent.mjs --dry-run               # Fetch & preview without writing report
 *   node scripts/reddit-agent.mjs --self-test             # Offline parser/scorer/draft sanity check
 *   node scripts/reddit-agent.mjs --subreddits=shopify,smallbusiness --days=7
 *
 * Optional free Reddit OAuth credentials (from https://www.reddit.com/prefs/apps -> "script"):
 *   REDDIT_CLIENT_ID=...
 *   REDDIT_CLIENT_SECRET=...
 *   REDDIT_USER_AGENT="windows:com.aivanguard.lead-agent:v2.0.0 (by /u/your_username)"
 */

import fs from "node:fs";
import path from "node:path";

const DEFAULT_SUBREDDITS = [
  "shopify",
  "smallbusiness",
  "agency",
  "BusinessIntelligence",
  "dataanalysis",
  "ecommerce",
  "Bookkeeping",
  "excel",
  "SaaS",
  "microsaas",
];

// Single concise Lucene query covering all core pain terms (minimizes request count & 429 risk)
const SEARCH_QUERY =
  'CSV OR dashboard OR spreadsheet OR "Power BI" OR Tableau OR "client reporting" OR export';

const CORE_KEYWORDS = [
  { label: "CSV", regex: /\bcsvs?\b/i, weight: 4 },
  { label: "dashboard", regex: /\bdashboards?\b/i, weight: 4 },
  { label: "client reporting", regex: /\bclient\s+report(?:ing|s)?\b/i, weight: 5 },
  { label: "spreadsheet", regex: /\bspreadsheets?\b/i, weight: 3 },
  { label: "Power BI", regex: /\bpower\s*bi\b/i, weight: 3 },
  { label: "Tableau", regex: /\btableau\b/i, weight: 3 },
  { label: "export", regex: /\bexport(?:s|ed|ing)?\b/i, weight: 2 },
  { label: "Looker", regex: /\blooker(?:\s*studio)?\b/i, weight: 3 },
  { label: "pivot table", regex: /\bpivot\s*tables?\b/i, weight: 3 },
  { label: "Excel", regex: /\bexcel\b/i, weight: 2 },
];

const PAIN_BOOSTERS = [
  { label: "overkill", regex: /\boverkill\b/i, weight: 3 },
  { label: "expensive", regex: /\b(?:too\s+)?expensive|overpriced|pricing|per[- ]seat\b/i, weight: 3 },
  { label: "alternative", regex: /\balternatives?|replace|replacing|switch(?:ing)?\s+from\b/i, weight: 3 },
  { label: "help/tool request", regex: /\b(?:recommend|recommendation|looking\s+for|any\s+tool|best\s+way|how\s+do\s+you)\b/i, weight: 2 },
  { label: "manual workflow", regex: /\bmanual(?:ly)?|tedious|hours\s+every|every\s+monday|copy[- ]?past/i, weight: 2 },
  { label: "privacy/NDA", regex: /\bprivacy|sensitive|confidential|nda|gdpr|hipaa|popia|offline|local(?:ly)?\b/i, weight: 3 },
  { label: "ChatGPT upload risk", regex: /\bchatgpt|upload(?:ing)?\s+(?:data|csv|files?)\b/i, weight: 2 },
  { label: "client/agency", regex: /\bclients?|agency|retainer|white[- ]?label\b/i, weight: 2 },
  { label: "commerce/finance stack", regex: /\bshopify|woocommerce|stripe|klaviyo|quickbooks|xero|hubspot\b/i, weight: 2 },
  { label: "recurring cadence", regex: /\bweekly|monthly|quarterly\b/i, weight: 1 },
];

const SELF_PROMO_REGEX = /^\s*\[?(?:for\s+hire|hiring|promo|showoff|self[- ]?promo)\]?|\bi\s+(?:built|made|launched)\s+(?:a|my)\b/i;

const DEFAULT_USER_AGENT =
  process.env.REDDIT_USER_AGENT ||
  "windows:com.aivanguard.reddit-lead-agent:v2.0.0 (by /u/aivanguard_ops)";

const REQUEST_DELAY_MS = Math.max(
  600,
  Number.parseInt(process.env.REDDIT_DELAY_MS || "1400", 10) || 1400
);
const MAX_RETRIES = 2;
const REQUEST_TIMEOUT_MS = 12000;

const MANUAL_SEARCH_URLS = [
  'https://www.reddit.com/search/?q=%22CSV%22+%22dashboard%22+%28help+OR+tool+OR+recommend%29&sort=new',
  'https://www.reddit.com/search/?q=%28%22Power+BI%22+OR+%22Tableau%22%29+%28%22too+expensive%22+OR+%22overkill%22+OR+%22alternative%22%29+dashboard&sort=new',
  'https://www.reddit.com/search/?q=%22client+dashboard%22+%28CSV+OR+spreadsheet+OR+simple+OR+cheap%29&sort=new',
  'https://www.reddit.com/r/smallbusiness/search/?q=dashboard+OR+spreadsheet+OR+CSV&restrict_sr=1&sort=new',
  'https://www.reddit.com/r/shopify/search/?q=CSV+OR+spreadsheet+OR+dashboard+OR+reporting&restrict_sr=1&sort=new',
  'https://www.reddit.com/r/agency/search/?q=reporting+OR+dashboard+OR+client+portal+OR+Looker&restrict_sr=1&sort=new',
];

function parseCliArgs(argv) {
  const args = {
    dryRun: false,
    selfTest: false,
    days: 7,
    minScore: 5,
    subreddits: [...DEFAULT_SUBREDDITS],
  };

  for (const token of argv) {
    if (token === "--dry-run") {
      args.dryRun = true;
    } else if (token === "--self-test") {
      args.selfTest = true;
    } else if (token.startsWith("--days=")) {
      const val = Number.parseInt(token.slice("--days=".length), 10);
      if (Number.isFinite(val) && val > 0 && val <= 365) args.days = val;
    } else if (token.startsWith("--min-score=")) {
      const val = Number.parseInt(token.slice("--min-score=".length), 10);
      if (Number.isFinite(val) && val >= 1) args.minScore = val;
    } else if (token.startsWith("--subreddits=")) {
      const list = token
        .slice("--subreddits=".length)
        .split(",")
        .map((s) => s.trim().replace(/^r\//i, ""))
        .filter(Boolean);
      if (list.length > 0) args.subreddits = list;
    }
  }
  return args;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function decodeHtml(str = "") {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scorePost(title = "", body = "") {
  const combined = `${title}\n${body}`;
  let score = 0;
  let coreHits = 0;
  const matchedCore = [];
  const matchedBoosters = [];

  for (const kw of CORE_KEYWORDS) {
    if (kw.regex.test(combined)) {
      score += kw.weight;
      coreHits += 1;
      matchedCore.push(kw.label);
    }
  }

  for (const kw of PAIN_BOOSTERS) {
    if (kw.regex.test(combined)) {
      score += kw.weight;
      matchedBoosters.push(kw.label);
    }
  }

  // Slight title bonus when a core keyword appears directly in the headline
  for (const kw of CORE_KEYWORDS) {
    if (kw.regex.test(title)) {
      score += 1;
      break;
    }
  }

  // Deprioritize self-promotion / showcase posts so we focus on real buyers
  if (SELF_PROMO_REGEX.test(title)) {
    score -= 4;
  }

  return {
    score,
    coreHits,
    matched: [...matchedCore, ...matchedBoosters],
    matchedCore,
  };
}

function classifyPainAngle(lead) {
  const text = `${lead.title} ${lead.snippet} ${lead.subreddit}`.toLowerCase();
  if (/\b(privacy|sensitive|confidential|nda|gdpr|hipaa|popia|chatgpt|offline|local)\b/.test(text)) {
    return "privacy";
  }
  if (/\b(agency|client\s+report|client\s+dashboard|white[- ]?label|retainer|looker)\b/.test(text) || lead.subreddit.toLowerCase() === "agency") {
    return "agency_reporting";
  }
  if (/\b(power\s*bi|tableau|overkill|expensive|per[- ]seat|license)\b/.test(text)) {
    return "bi_overkill";
  }
  return "csv_ritual";
}

function assertBanSafeComment(comment) {
  // Public Reddit comments MUST contain ZERO links, ZERO domains, and ZERO paid pitches
  if (/https?:\/\/|www\.|aivanguardd\.com|\$200|£160/i.test(comment)) {
    throw new Error("Ban-safety violation detected in generated public comment draft.");
  }
  return comment;
}

function buildBanSafeDrafts(lead) {
  const angle = classifyPainAngle(lead);
  const shortTitle = lead.title.length > 78 ? `${lead.title.slice(0, 75)}...` : lead.title;

  let commentDraft = "";

  if (angle === "privacy") {
    commentDraft =
      `You're totally right to avoid uploading sensitive financial or client CSVs to third-party cloud tools or AI chats — once a file leaves your machine, you inherit unnecessary NDA/compliance risk just to render a few charts.\n\n` +
      `Two clean zero-upload options that avoid that completely:\n` +
      `1. Fully offline desktop workflows (Power BI Desktop without publishing to the cloud, or local Python/DuckDB on localhost).\n` +
      `2. A 100% client-side browser app (PapaParse for CSV parsing + Apache ECharts for charts + local IndexedDB with a 1-click clear button). Because everything runs inside browser RAM, you can open Chrome DevTools -> Network tab (or toggle Airplane Mode) and confirm 0 bytes ever leave your laptop.\n\n` +
      `Happy to share the exact client-side pattern (or DM a free browser-only sandbox you can test in your own DevTools Network tab) if helpful — just let me know.`;
  } else if (angle === "agency_reporting") {
    commentDraft =
      `Paying $50–$150/month per client reporting portal (or fighting broken Looker Studio connectors right before a client call) eats margin fast when clients really just want clean spend, leads, and ROI trends.\n\n` +
      `One lean pattern that works really well for small agencies: standardize one clean CSV export per client (date, channel/campaign, spend, conversions, revenue) and pair it with a lightweight static browser dashboard hosted on Vercel or Cloudflare Pages ($0/mo hosting). Refreshing at month-end is literally dragging the new CSV onto the page, cross-filtering live on the call, or exporting a crisp PNG/PDF snapshot for Slack.\n\n` +
      `If you want to see how the browser-only cross-filtering and PNG/PDF export workflow feels on a sample CSV, happy to DM you a free zero-login example.`;
  } else if (angle === "bi_overkill") {
    commentDraft =
      `For teams working mainly off weekly or monthly CSV exports (under ~25 MB), standing up Power BI Pro seats or Tableau Server is usually massive overkill — you end up spending more time debugging gateways and DAX formulas than reading the numbers.\n\n` +
      `If you don't need live SQL warehouse joins, a much leaner architecture is a static client-side web app (React + PapaParse for messy CSV parsing + Apache ECharts for interactive charts + TanStack Table for fast sorting/filtering). Since the browser parses the CSV in local memory, there is no backend database to maintain, static hosting is $0/month, and weekly refreshes take 2 seconds by dropping the new file onto the page.\n\n` +
      `Happy to break down the column-mapping setup here — or DM a free browser-only demo if you want to test that workflow with a dummy CSV first.`;
  } else {
    commentDraft =
      `The real time-sink with recurring CSV exports isn't building the chart once — it's cleaning quoted currency strings, accounting negatives, and mixed date formats every Monday before pivot tables stop throwing errors.\n\n` +
      `Two practical ways to eliminate the weekly cleanup:\n` +
      `1. Staying in Excel: build a reusable Power Query transformation once, point it at a fixed folder, and drop each new export there + hit Refresh All.\n` +
      `2. Moving to a shareable interactive view: use a client-side CSV parser (like PapaParse) + charting library (Apache ECharts) that auto-normalizes currency/percentage strings into KPIs, sparklines, and clickable cross-filtered charts right in the browser — zero database setup and clean PNG/PDF snapshots instead of messy spreadsheet screenshots.\n\n` +
      `If you want to test how option #2 handles your columns with a dummy export, happy to DM you a free zero-upload browser sandbox.`;
  }

  assertBanSafeComment(commentDraft);

  const dmPivotDraft =
    `Hey u/${lead.author} — saw your thread in r/${lead.subreddit} ("${shortTitle}"). ` +
    `If you still want to test that browser-only CSV workflow I mentioned, here's the free sandbox (no login needed): https://aivanguardd.com/demo\n\n` +
    `Everything parses strictly inside your browser tab (you can open Chrome DevTools -> Network tab before dropping a CSV to verify 0 bytes are uploaded). ` +
    `If it clicks for your workflow and you ever want a custom version locked to your exact CSV columns and branding, happy to mock up a free 3-chart preview from a 15-row dummy CSV first — no strings attached.`;

  return { angle, commentDraft, dmPivotDraft };
}

function normalizeRedditJsonChildren(children, fallbackSubreddit, cutoffMs) {
  const entries = [];
  for (const child of children || []) {
    const d = child?.data;
    if (!d) continue;
    const createdMs = (d.created_utc || 0) * 1000;
    const author = d.author || "";
    if (
      !author ||
      author === "[deleted]" ||
      author === "[removed]" ||
      author === "AutoModerator" ||
      d.stickied ||
      createdMs < cutoffMs
    ) {
      continue;
    }

    const permalink = d.permalink ? `https://www.reddit.com${d.permalink}` : d.url || "";
    if (!permalink) continue;

    entries.push({
      id: d.id || permalink,
      author,
      subreddit: d.subreddit || fallbackSubreddit,
      title: decodeHtml(d.title || ""),
      url: permalink,
      createdMs,
      createdIso: new Date(createdMs).toISOString().slice(0, 10),
      numComments: d.num_comments ?? 0,
      ups: d.ups ?? 0,
      snippet: decodeHtml((d.selftext || "").replace(/\s+/g, " ").trim()).slice(0, 280),
    });
  }
  return entries;
}

function parseRssEntries(xml, fallbackSubreddit, cutoffMs) {
  const entries = [];
  if (!xml || (!xml.includes("<entry") && !xml.includes("<item"))) return entries;

  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;
  while ((match = entryRegex.exec(xml)) !== null) {
    const block = match[1];
    const title = decodeHtml((block.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1] || "");
    const link = (block.match(/<link[^>]*href="([^"]+)"/) || [])[1] || "";
    const rawAuthor = decodeHtml(
      (block.match(/<author>[\s\S]*?<name>([^<]+)<\/name>[\s\S]*?<\/author>/) || [])[1] || ""
    );
    const author = rawAuthor.replace(/^\/?u\//i, "").trim();
    const published =
      (block.match(/<published>([^<]+)<\/published>/) || [])[1] ||
      (block.match(/<updated>([^<]+)<\/updated>/) || [])[1] ||
      "";
    const content = decodeHtml((block.match(/<content[^>]*>([\s\S]*?)<\/content>/) || [])[1] || "");
    const categorySub =
      (block.match(/<category[^>]*term="([^"]+)"/) || [])[1] || fallbackSubreddit;

    const createdMs = published ? Date.parse(published) : 0;
    if (
      !author ||
      author === "[deleted]" ||
      author === "AutoModerator" ||
      !link ||
      !Number.isFinite(createdMs) ||
      createdMs < cutoffMs
    ) {
      continue;
    }

    entries.push({
      id: link,
      author,
      subreddit: categorySub,
      title,
      url: link,
      createdMs,
      createdIso: new Date(createdMs).toISOString().slice(0, 10),
      numComments: null,
      ups: null,
      snippet: content.slice(0, 280),
    });
  }
  return entries;
}

function createDiagnostics() {
  return {
    mode: "unauthenticated",
    requests: 0,
    okJson: 0,
    okRss: 0,
    rateLimited429: 0,
    blocked403: 0,
    blockedHtml: 0,
    notFound404: 0,
    tlsErrors: 0,
    otherErrors: 0,
    notes: [],
  };
}

async function politeFetch(url, options, expectType, stats) {
  let attempt = 0;

  while (attempt <= MAX_RETRIES) {
    stats.requests += 1;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 429) {
        stats.rateLimited429 += 1;
        const retryAfterSec = Number.parseFloat(res.headers.get("retry-after") || "0");
        const backoffMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(retryAfterSec * 1000, 5000)
            : Math.min(2000 * (attempt + 1), 5000);
        if (attempt < MAX_RETRIES) {
          await sleep(backoffMs);
          attempt += 1;
          continue;
        }
        return { ok: false, kind: "rate_limited", status: 429 };
      }

      if (res.status === 403) {
        stats.blocked403 += 1;
        return { ok: false, kind: "blocked_403", status: 403 };
      }

      if (res.status === 404) {
        stats.notFound404 += 1;
        return { ok: false, kind: "not_found", status: 404 };
      }

      if (!res.ok) {
        stats.otherErrors += 1;
        return { ok: false, kind: "http_error", status: res.status };
      }

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      const bodyText = await res.text();

      if (expectType === "json") {
        if (!contentType.includes("json") && bodyText.trim().startsWith("<")) {
          stats.blockedHtml += 1;
          return { ok: false, kind: "blocked_html", status: res.status };
        }
        try {
          const json = JSON.parse(bodyText);
          stats.okJson += 1;
          return { ok: true, data: json, status: res.status };
        } catch {
          stats.blockedHtml += 1;
          return { ok: false, kind: "invalid_json", status: res.status };
        }
      }

      // expectType === "rss"
      if (bodyText.includes("<feed") || bodyText.includes("<entry")) {
        stats.okRss += 1;
        return { ok: true, data: bodyText, status: res.status };
      }
      stats.blockedHtml += 1;
      return { ok: false, kind: "invalid_rss", status: res.status };
    } catch (err) {
      clearTimeout(timer);
      const causeCode = err?.cause?.code || err?.code || "";
      if (
        causeCode === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
        causeCode === "SELF_SIGNED_CERT_IN_CHAIN" ||
        /unable to verify the first certificate/i.test(String(err?.cause?.message || err?.message))
      ) {
        stats.tlsErrors += 1;
        return { ok: false, kind: "tls_ca_error", status: 0, error: causeCode || err.message };
      }
      stats.otherErrors += 1;
      if (attempt < MAX_RETRIES) {
        await sleep(1500 * (attempt + 1));
        attempt += 1;
        continue;
      }
      return { ok: false, kind: "network_error", status: 0, error: err?.message || "fetch failed" };
    }
  }

  return { ok: false, kind: "exhausted", status: 0 };
}

async function getOAuthToken(clientId, clientSecret, stats) {
  const creds = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const result = await politeFetch(
    "https://www.reddit.com/api/v1/access_token",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${creds}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": DEFAULT_USER_AGENT,
        Accept: "application/json",
      },
      body: "grant_type=client_credentials",
    },
    "json",
    stats
  );

  if (!result.ok || !result.data?.access_token) {
    throw new Error(
      `Reddit OAuth token request failed (${result.kind}, HTTP ${result.status || "n/a"})`
    );
  }
  return result.data.access_token;
}

async function fetchViaOAuth(token, subreddits, cutoffMs, stats) {
  const all = [];
  const headers = {
    Authorization: `Bearer ${token}`,
    "User-Agent": DEFAULT_USER_AGENT,
    Accept: "application/json",
  };

  for (const sub of subreddits) {
    // 1. Targeted search in subreddit
    const searchUrl =
      `https://oauth.reddit.com/r/${encodeURIComponent(sub)}/search` +
      `?q=${encodeURIComponent(SEARCH_QUERY)}&restrict_sr=1&sort=new&t=week&limit=25&raw_json=1`;

    const searchRes = await politeFetch(searchUrl, { headers }, "json", stats);
    if (searchRes.ok) {
      all.push(...normalizeRedditJsonChildren(searchRes.data?.data?.children, sub, cutoffMs));
    } else if (searchRes.kind === "tls_ca_error") {
      break;
    }

    await sleep(Math.min(REQUEST_DELAY_MS, 900));

    // 2. Also pull newest 50 posts directly so recent unindexed posts are never missed
    const newUrl = `https://oauth.reddit.com/r/${encodeURIComponent(sub)}/new?limit=50&raw_json=1`;
    const newRes = await politeFetch(newUrl, { headers }, "json", stats);
    if (newRes.ok) {
      all.push(...normalizeRedditJsonChildren(newRes.data?.data?.children, sub, cutoffMs));
    } else if (newRes.kind === "tls_ca_error") {
      break;
    }

    await sleep(Math.min(REQUEST_DELAY_MS, 900));
  }

  return all;
}

async function fetchViaUnauthenticatedFallbacks(subreddits, cutoffMs, stats) {
  const all = [];

  // Circuit breakers per transport so we never hammer blocked endpoints
  const breakers = {
    wwwSearchJsonFails: 0,
    oldNewJsonFails: 0,
    rssFails: 0,
  };
  const MAX_CONSECUTIVE_FAILS = 2;

  const jsonHeaders = {
    "User-Agent": DEFAULT_USER_AGENT,
    Accept: "application/json",
  };
  const rssHeaders = {
    "User-Agent": DEFAULT_USER_AGENT,
    Accept: "application/atom+xml, application/xml, text/xml",
  };

  for (const sub of subreddits) {
    if (stats.tlsErrors > 0) break;

    let subCaptured = false;

    // Fallback 1: www.reddit.com/r/<sub>/search.json
    if (breakers.wwwSearchJsonFails < MAX_CONSECUTIVE_FAILS) {
      const url =
        `https://www.reddit.com/r/${encodeURIComponent(sub)}/search.json` +
        `?q=${encodeURIComponent(SEARCH_QUERY)}&restrict_sr=1&sort=new&t=week&limit=25&raw_json=1`;
      const res = await politeFetch(url, { headers: jsonHeaders }, "json", stats);
      if (res.ok) {
        breakers.wwwSearchJsonFails = 0;
        all.push(...normalizeRedditJsonChildren(res.data?.data?.children, sub, cutoffMs));
        subCaptured = true;
      } else if (res.kind === "tls_ca_error") {
        break;
      } else if (
        res.kind === "blocked_403" ||
        res.kind === "blocked_html" ||
        res.kind === "rate_limited"
      ) {
        breakers.wwwSearchJsonFails += 1;
      }
      await sleep(REQUEST_DELAY_MS);
    }

    if (stats.tlsErrors > 0) break;

    // Fallback 2: old.reddit.com/r/<sub>/new.json (also complements search.json when healthy)
    if (breakers.oldNewJsonFails < MAX_CONSECUTIVE_FAILS) {
      const oldUrl = `https://old.reddit.com/r/${encodeURIComponent(sub)}/new.json?limit=50&raw_json=1`;
      const res = await politeFetch(oldUrl, { headers: jsonHeaders }, "json", stats);
      if (res.ok) {
        breakers.oldNewJsonFails = 0;
        all.push(...normalizeRedditJsonChildren(res.data?.data?.children, sub, cutoffMs));
        subCaptured = true;
      } else if (res.kind === "tls_ca_error") {
        break;
      } else if (
        res.kind === "blocked_403" ||
        res.kind === "blocked_html" ||
        res.kind === "rate_limited" ||
        res.kind === "not_found"
      ) {
        breakers.oldNewJsonFails += 1;
      }
      await sleep(REQUEST_DELAY_MS);
    }

    if (stats.tlsErrors > 0) break;

    // Fallback 3: RSS feed (search.rss -> new.rss) when JSON endpoints failed for this sub
    if (!subCaptured && breakers.rssFails < MAX_CONSECUTIVE_FAILS) {
      const searchRssUrl =
        `https://www.reddit.com/r/${encodeURIComponent(sub)}/search.rss` +
        `?q=${encodeURIComponent(SEARCH_QUERY)}&restrict_sr=1&sort=new&t=week`;
      const res = await politeFetch(searchRssUrl, { headers: rssHeaders }, "rss", stats);
      if (res.ok) {
        breakers.rssFails = 0;
        all.push(...parseRssEntries(res.data, sub, cutoffMs));
        subCaptured = true;
      } else if (res.kind === "tls_ca_error") {
        break;
      } else {
        await sleep(REQUEST_DELAY_MS);
        const newRssUrl = `https://www.reddit.com/r/${encodeURIComponent(sub)}/new.rss`;
        const newRes = await politeFetch(newRssUrl, { headers: rssHeaders }, "rss", stats);
        if (newRes.ok) {
          breakers.rssFails = 0;
          all.push(...parseRssEntries(newRes.data, sub, cutoffMs));
        } else if (newRes.kind === "tls_ca_error") {
          break;
        } else {
          breakers.rssFails += 1;
        }
      }
      await sleep(REQUEST_DELAY_MS);
    }

    // Stop early if ALL three unauthenticated transports have tripped their circuit breakers
    if (
      breakers.wwwSearchJsonFails >= MAX_CONSECUTIVE_FAILS &&
      breakers.oldNewJsonFails >= MAX_CONSECUTIVE_FAILS &&
      breakers.rssFails >= MAX_CONSECUTIVE_FAILS
    ) {
      stats.notes.push(
        "Circuit breaker triggered: Reddit blocked or rate-limited all unauthenticated transports from this IP."
      );
      break;
    }
  }

  return all;
}

function deduplicateAndScore(rawLeads, minScore) {
  const seen = new Set();
  const scored = [];

  for (const item of rawLeads) {
    const key = (item.url || "").replace(/\/+$/, "").toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const { score, coreHits, matched } = scorePost(item.title, item.snippet);
    if (coreHits >= 1 && score >= minScore) {
      scored.push({ ...item, score, matched });
    }
  }

  scored.sort((a, b) => b.score - a.score || (b.createdMs || 0) - (a.createdMs || 0));
  return scored;
}

function buildReportMarkdown(scored, subreddits, days, mode) {
  const lines = [
    `# Reddit Leads Report (Last ${days} Days)`,
    `Generated: ${new Date().toISOString()}`,
    `Mode: \`${mode}\` | Subreddits Scanned: \`${subreddits.length}\` | High-Intent Leads Found: **${scored.length}**`,
    ``,
    `> **Human-in-the-loop & Ban-Safety Rules:**`,
    `> 1. **Public Comments:** ZERO links and ZERO paid pitches — rewrite slightly in your own voice, then verify visibility in an Incognito window.`,
    `> 2. **DM Pivot:** Send only after OP replies or engages (never mass-DM cold threads).`,
    ``,
  ];

  for (const lead of scored.slice(0, 25)) {
    const { angle, commentDraft, dmPivotDraft } = buildBanSafeDrafts(lead);
    lines.push(`---`);
    lines.push(
      `### u/${lead.author} — r/${lead.subreddit} (${lead.createdIso}) | Score: ${lead.score} | Angle: \`${angle}\``
    );
    lines.push(`- **User Profile:** https://www.reddit.com/user/${lead.author}`);
    lines.push(`- **Post:** [${lead.title}](${lead.url})`);
    lines.push(`- **Matched Signals:** \`${lead.matched.join("`, `")}\``);
    if (lead.snippet) {
      lines.push(`- **Excerpt:** "${lead.snippet}..."`);
    }
    lines.push(``);
    lines.push(`**Ban-Safe Public Comment Draft (ZERO links):**`);
    lines.push(`> ${commentDraft.replace(/\n\n/g, "\n> \n> ").replace(/\n/g, "\n> ")}`);
    lines.push(``);
    lines.push(`**Optional Private DM Pivot (Send only if OP replies/engages):**`);
    lines.push(`> ${dmPivotDraft.replace(/\n\n/g, "\n> \n> ")}`);
    lines.push(``);
  }

  return `${lines.join("\n")}\n`;
}

function runSelfTest() {
  const nowSec = Math.floor(Date.now() / 1000);
  const cutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const mockJsonChildren = [
    {
      data: {
        id: "t1",
        author: "shopify_founder_uk",
        subreddit: "shopify",
        title: "Looking for a simple dashboard alternative to Power BI for weekly Shopify CSV exports",
        selftext:
          "Every Monday I manually export orders to a spreadsheet and rebuild pivot tables. Power BI feels way too expensive and overkill for our 4-person store.",
        permalink: "/r/shopify/comments/abc123/simple_dashboard_csv/",
        created_utc: nowSec - 3600,
        num_comments: 4,
        ups: 9,
      },
    },
    {
      data: {
        id: "t2",
        author: "boutique_agency_ops",
        subreddit: "agency",
        title: "Best way to handle monthly client reporting without $99/mo Looker portals?",
        selftext:
          "We export campaign CSVs for 6 clients and need a clean white-label dashboard we can share.",
        permalink: "/r/agency/comments/def456/client_reporting_csv/",
        created_utc: nowSec - 7200,
        num_comments: 7,
        ups: 14,
      },
    },
    {
      data: {
        id: "t3",
        author: "AutoModerator",
        subreddit: "smallbusiness",
        title: "Weekly CSV dashboard thread",
        selftext: "AutoMod sticky",
        permalink: "/r/smallbusiness/comments/mod001/sticky/",
        created_utc: nowSec - 1000,
        stickied: true,
      },
    },
  ];

  const mockRss = `<?xml version="1.0" encoding="UTF-8"?>
  <feed xmlns="http://www.w3.org/2005/Atom">
    <entry>
      <title>Refuse to upload sensitive payroll CSV to ChatGPT - local dashboard options?</title>
      <link href="https://www.reddit.com/r/Bookkeeping/comments/ghi789/sensitive_payroll_csv/" />
      <author><name>/u/cautious_bookkeeper</name></author>
      <updated>${new Date(Date.now() - 1800 * 1000).toISOString()}</updated>
      <content type="html">Need a confidential offline spreadsheet dashboard under strict client NDA.</content>
    </entry>
  </feed>`;

  const parsedJson = normalizeRedditJsonChildren(mockJsonChildren, "shopify", cutoffMs);
  const parsedRss = parseRssEntries(mockRss, "Bookkeeping", cutoffMs);
  const scored = deduplicateAndScore([...parsedJson, ...parsedRss], 5);

  if (scored.length !== 3) {
    throw new Error(`Self-test failed: expected 3 scored leads, got ${scored.length}`);
  }

  for (const lead of scored) {
    const { angle, commentDraft, dmPivotDraft } = buildBanSafeDrafts(lead);
    assertBanSafeComment(commentDraft);
    if (!dmPivotDraft.includes("https://aivanguardd.com/demo")) {
      throw new Error(`Self-test failed: DM pivot missing demo URL for ${lead.author}`);
    }
    console.log(
      `  [OK] u/${lead.author} (r/${lead.subreddit}) | score=${lead.score} | angle=${angle} | ban-safe comment verified (0 links)`
    );
  }

  console.log("Self-test PASSED: JSON parser, RSS parser, AutoMod filter, scorer, and ban-safe drafts verified.");
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));

  if (args.selfTest) {
    runSelfTest();
    return;
  }

  const cutoffMs = Date.now() - args.days * 24 * 60 * 60 * 1000;
  const stats = createDiagnostics();

  const clientId = (process.env.REDDIT_CLIENT_ID || "").trim();
  const clientSecret = (process.env.REDDIT_CLIENT_SECRET || "").trim();

  console.log(
    `AI Vanguard Reddit Lead Agent v2.0 — scanning ${args.subreddits.length} subreddits (last ${args.days}d, minScore=${args.minScore}${args.dryRun ? ", dry-run" : ""})`
  );

  let rawLeads = [];

  if (clientId && clientSecret) {
    stats.mode = "oauth";
    console.log("Auth mode: Free Reddit OAuth API (oauth.reddit.com)");
    try {
      const token = await getOAuthToken(clientId, clientSecret, stats);
      rawLeads = await fetchViaOAuth(token, args.subreddits, cutoffMs, stats);
    } catch (err) {
      stats.notes.push(`${err.message} — falling back to unauthenticated endpoints.`);
      console.warn(`Warning: ${err.message}. Falling back to unauthenticated endpoints...`);
      stats.mode = "unauthenticated-fallback";
      rawLeads = await fetchViaUnauthenticatedFallbacks(args.subreddits, cutoffMs, stats);
    }
  } else {
    stats.mode = "unauthenticated-fallback";
    console.log(
      "Auth mode: Unauthenticated fallback (www search.json -> old new.json -> RSS). Tip: set REDDIT_CLIENT_ID & REDDIT_CLIENT_SECRET for 100% reliable OAuth."
    );
    rawLeads = await fetchViaUnauthenticatedFallbacks(args.subreddits, cutoffMs, stats);
  }

  const scored = deduplicateAndScore(rawLeads, args.minScore);

  console.log("");
  console.log("=== Run Summary ===");
  console.log(
    `Mode: ${stats.mode} | Requests: ${stats.requests} | JSON 200: ${stats.okJson} | RSS 200: ${stats.okRss} | 429s: ${stats.rateLimited429} | 403/HTML blocks: ${stats.blocked403 + stats.blockedHtml} | TLS errors: ${stats.tlsErrors}`
  );
  console.log(`Raw recent posts inspected: ${rawLeads.length} | High-intent leads matched: ${scored.length}`);

  for (const note of stats.notes) {
    console.log(`Note: ${note}`);
  }

  if (stats.tlsErrors > 0) {
    console.log(
      "\nTLS Certificate Tip (Windows): Node's bundled CA store could not verify the local TLS chain.\n" +
        "Re-run using Windows' system certificate store:\n" +
        "  node --use-system-ca scripts/reddit-agent.mjs"
    );
  }

  if (scored.length === 0) {
    console.log(
      "\n0 high-intent leads captured in this run. Existing `reddit-leads-report.md` and `leads.csv` were NOT overwritten."
    );
    if (stats.blocked403 + stats.blockedHtml + stats.rateLimited429 > 0 && !clientId) {
      console.log(
        "\nWhy: Reddit actively blocks/rate-limits unauthenticated API/RSS requests from many IPs.\n" +
          "Fastest $0 fixes:\n" +
          "  1. Create a free 'script' app at https://www.reddit.com/prefs/apps and set:\n" +
          "       $env:REDDIT_CLIENT_ID='your_id'\n" +
          "       $env:REDDIT_CLIENT_SECRET='your_secret'\n" +
          "     then re-run `node scripts/reddit-agent.mjs`.\n" +
          "  2. Or run the 3-minute manual sort=new browser sweep directly:\n" +
          MANUAL_SEARCH_URLS.map((u) => `       - ${u}`).join("\n")
      );
    }
    return;
  }

  if (args.dryRun) {
    console.log("\nDry-run preview (top 5 leads — report file not written):");
    for (const lead of scored.slice(0, 5)) {
      console.log(
        `  - [Score ${lead.score}] r/${lead.subreddit} u/${lead.author}: ${lead.title} (${lead.url})`
      );
    }
    return;
  }

  const outPath = path.resolve(process.cwd(), "reddit-leads-report.md");
  const report = buildReportMarkdown(scored, args.subreddits, args.days, stats.mode);
  fs.writeFileSync(outPath, report, "utf8");
  console.log(`\nSaved ${scored.length} verified high-intent leads to ${outPath}`);
}

main().catch((err) => {
  console.error("Unexpected error in reddit-agent.mjs:", err?.message || err);
  process.exit(1);
});
