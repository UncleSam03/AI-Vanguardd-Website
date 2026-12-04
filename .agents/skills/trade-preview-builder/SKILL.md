---
name: trade-preview-builder
description: >-
  Audits UK and European blue-collar trade businesses, selects the optimal
  template from AI Vanguard's 150-Template Vision Studio (/studio), customizes
  plain-spoken GBP (£) copy and 24/7 AI receptionist personas, generates
  public/previews/<slug>.json, and launches live Trojan Horse preview URLs at
  aivanguardd.com/sites/<slug>. Use when building a custom trade website
  preview, running preview-generator.mjs, or onboarding a new trade prospect.
---

# Trade Preview Builder (Trojan Horse Preview Engine)

Build conversion-ready, personalized trade website + 24/7 AI Customer Receptionist previews for UK, Ireland, and European blue-collar businesses in under 10 minutes at **£0 fixed cost**.

Every preview serves as a live "show, don't tell" asset hosted at `https://aivanguardd.com/sites/<slug>` with a 1-click path into the **150-Template Vision Studio** (`https://aivanguardd.com/studio?slug=<slug>`) and **GBP (£) booking** (**£149/mo Starter** · **£249/mo Growth**).

---

## When to Activate

- Auditing a UK/EU plumber, electrician, roofer, HVAC engineer, locksmith, builder, or local tradesperson before outreach.
- Generating or editing `public/previews/<slug>.json` and updating `public/previews/index.json`.
- Selecting the highest-converting template (`tpl-001` through `tpl-150`) from `src/data/tradeTemplates.js`.
- Preparing a live preview before sending a Facebook DM, Instagram DM, WhatsApp message, or PECR-compliant Ltd email.

---

## Step 1: 3-Minute Trade Prospect Audit

Before generating a preview, verify the prospect sits in AI Vanguard's **sweet-spot ICP**:

| Signal | Target Criterion | Why It Matters |
| :--- | :--- | :--- |
| **Revenue Band** | **£8,000 – £400,000/yr** (1–8 vans/engineers) | Big enough to lose £300–£1,200/job on missed calls; small enough to lack a full-time office receptionist. |
| **Digital Gap** | No website, Facebook-only page, non-HTTPS/broken mobile site, or zero instant chat/booking | Immediate visual "before vs. after" contrast when they open `aivanguardd.com/sites/<slug>`. |
| **Trade Vertical** | Emergency or high-ticket domestic/commercial trades (Boilers/Plumbing, Electrical, Roofing, HVAC, Drainage, Locksmiths, Solar/EV) | Urgent homeowner jobs convert fastest via 24/7 AI triage & WhatsApp booking. |
| **Entity Type (UK)** | Check Companies House (`Ltd` / `LLP` vs. Sole Trader) | Governs outreach channel under UK PECR (see `eu-trade-outreach` skill). |

**Fast CLI Discovery Option:**
```bash
# Run fixture pipeline or live free OpenStreetMap Overpass scan
npm run agent:leads -- --mode=overpass --city=Manchester --limit=25
```
Review scored leads in `data/trade-leads.json` or the `/ops` Lead Pipeline tab (`npm run ops:server`).

---

## Step 2: Select the Optimal Template (150-Template Vision Studio)

`src/data/tradeTemplates.js` maps **15 trade verticals × 10 design archetypes = 150 templates (`tpl-001`..`tpl-150`)**.

### Vertical → Archetype Matching Matrix

| Trade Vertical | Recommended Primary Archetype | Alternate Archetype | Key UK/EU Accreditations to Feature |
| :--- | :--- | :--- | :--- |
| **Plumbing & Heating** | Emergency Rapid-Response Split | Local Family Warmth | Gas Safe Register, CIPHE, Worcester Bosch / Vaillant Accredited |
| **Electrical Services** | Dark Industrial Precision | Commercial Contractor Pro | NICEIC, NAPIT, Part P Certified, Safe Electric (IE) |
| **Roofing & Guttering** | Bold Hi-Vis Tradesman | High-Conversion Quote-First | NFRC, CompetentRoofer, TrustMark, £5M Public Liability |
| **HVAC & Air Conditioning** | Clean Nordic Trust | Commercial Contractor Pro | F-Gas Certified, REFCOM, Daikin / Mitsubishi Approved |
| **Locksmith & Security** | 24/7 Dispatch Command | Emergency Rapid-Response Split | MLA (Master Locksmiths Association), DBS Checked, No Callout Fee |
| **Drainage & Jetting** | 24/7 Dispatch Command | Bold Hi-Vis Tradesman | NADC, WaterSafe, 24/7 CCTV Drain Survey |
| **Solar & EV Chargers** | Clean Nordic Trust | Minimalist Luxury Finish | MCS Certified, OZEV Approved, RECC, NICEIC |
| **Builders, Carpentry, Landscaping, Painting** | Editorial Craft Heritage | Minimalist Luxury Finish | FMB (Federation of Master Builders), Checkatrade, TrustMark |
| **Auto Mechanics & MOT / Cleaning / Pest / Handyman** | High-Conversion Quote-First | Local Family Warmth | IMI / DVSA Approved, BPCA (Pest), BICSc (Cleaning) |

**Selection Rule:**
- If the tradesperson advertises **24/7 callouts or emergency repairs**, default to **Emergency Rapid-Response Split** or **24/7 Dispatch Command** (prominent emergency banner + rapid triage CTA).
- If the business trades on **reputation, bespoke craftsmanship, or family heritage**, pick **Editorial Craft Heritage** or **Local Family Warmth**.

---

## Step 3: Write Plain-Spoken Trade Copy & GBP (£) Pricing

Tradespeople hate marketing fluff. Write every preview like a straight-talking, trustworthy local firm:

- **Hero Headline Formula:** `[Trade Service] in [City / Area] — [Speed or Guarantee]`
  - *Good:* `24/7 Boiler Repairs & Emergency Plumbing Across Manchester`
  - *Bad:* `Revolutionizing Thermal Comfort Solutions With Next-Gen Synergy`
- **GBP (£) Guide Pricing:** Always display transparent starting prices or callout guides in **GBP (£)** (never USD `$`).
  - Plumbing/Heating: Boiler Service `£75`, Emergency Callout `£85`, Combi Boiler Replacement `from £1,850`
  - Electrical: EICR Safety Certificate `£140`, Consumer Unit Upgrade `from £550`, EV Charger Install `from £899`
  - Roofing: Emergency Leak Repair `from £180`, Flat Roof EPDM/GRP `from £1,250`, Full Re-Roof `Free Survey`
  - HVAC: Split AC Install `from £1,350`, Annual F-Gas Service `£95`
- **AI Receptionist Persona Prompt Config:**
  - Warm, local, direct tone (`friendly-local` or `urgent-dispatch`).
  - Always asks **3 qualifying questions**: (1) What is the issue? (2) What is your postcode? (3) Is it an active emergency (leak, no heating, sparks, gas smell)?
  - **Safety Rule:** For gas smells, active sparks/burning smells, or burst mains pipes, instruct the homeowner immediately (e.g., turn off stopcock / isolate fuse board / call UK National Gas Emergency `0800 111 999`) and trigger instant WhatsApp escalation to the trade owner.

---

## Step 4: Generate `public/previews/<slug>.json`

Use **lowercase-hyphenated slugs** combining city + business/trade (e.g., `leeds-rapid-plumbing`, `manchester-boiler-plumbing`).

### Required JSON Schema (`public/previews/<slug>.json`)

```json
{
  "slug": "leeds-rapid-plumbing",
  "templateId": "tpl-001",
  "businessName": "Leeds Rapid Plumbing & Heating Ltd",
  "trade": "Plumbing & Heating",
  "city": "Leeds",
  "postcodeArea": "LS1–LS19 & West Yorkshire",
  "phone": "0113 496 0214",
  "whatsapp": "447700900214",
  "email": "bookings@leedsrapidplumbing.example",
  "estimatedAnnualGbp": 145000,
  "entityType": "corporate_ltd",
  "accreditations": [
    "Gas Safe Registered",
    "Worcester Bosch Accredited",
    "£5M Public Liability"
  ],
  "heroHeadline": "Fast Boiler Repairs & 24/7 Plumbing Across Leeds",
  "heroSubheadline": "Gas Safe engineers covering LS1–LS19 with transparent GBP pricing, same-day breakdown response, and instant 24/7 WhatsApp booking.",
  "services": [
    { "name": "Emergency Callout & Leak Repair", "priceGbp": "£85", "description": "60-minute target response across Leeds for burst pipes and heating failures." },
    { "name": "Annual Boiler Service & CP12", "priceGbp": "£75", "description": "Full safety inspection and digital Gas Safe certificate for homeowners and landlords." },
    { "name": "New Combi Boiler Installation", "priceGbp": "From £1,850", "description": "A-rated boilers with up to 10-year manufacturer warranty." }
  ],
  "reviews": [
    { "author": "Claire H., Headingley (LS6)", "rating": 5, "text": "Boiler died on a Sunday evening. Booked via the chat in two minutes and an engineer was here first thing Monday." }
  ],
  "aiReceptionist": {
    "greeting": "Hi! You've reached Leeds Rapid Plumbing & Heating. Tell me what's gone wrong and your postcode (LS1–LS19) and I'll get you a guide price or earliest engineer slot right now.",
    "tone": "friendly-local",
    "emergencyFeeGbp": 85,
    "hours": "24/7 Emergency · Mon–Sat 07:30–19:00 Standard"
  }
}
```

### Automated Batch Generation (Preferred for 5+ Leads)

```bash
npm run agent:previews
```
This maps qualified leads from `data/trade-leads.json` to `tpl-001`..`tpl-150`, writes `public/previews/<slug>.json`, and merges entries into `public/previews/index.json` **without overwriting** existing showcase JSONs (`manchester-boiler-plumbing`, `dublin-spark-electrical`, `bristol-apex-roofing`).

### Manual Single-Prospect Prompt Template

When crafting a VIP preview manually, prompt with:
> Audit `[Business Name]` (`[Trade]`, `[City]`, `[Facebook/Maps snippet]`). Select the best template ID from `src/data/tradeTemplates.js` (`tpl-001`..`tpl-150`), write zero-jargon local copy with realistic GBP (`£`) guide pricing and trade accreditations, configure `aiReceptionist` with postcode checks and emergency safety rules, and output valid JSON matching the `public/previews/<slug>.json` schema.

---

## Step 5: Launch, Verify & Handoff

1. **Register in Manifest:** Confirm `<slug>` appears in `public/previews/index.json` without removing showcase slugs.
2. **Verify Locally:**
   - Start dev server (`npm run dev`) and inspect `http://localhost:5173/sites/<slug>`.
   - Check mobile viewport (390px) — 80%+ of tradespeople open DM links on their phone between jobs.
   - Test `TradeChatWidget` with an emergency message (e.g., `"Boiler leaking water in LS6"`), verifying GBP pricing and triage response.
   - Click **"Customize in Vision Studio"** and confirm `/studio?slug=<slug>` preloads the business data cleanly.
3. **Check Currency Hygiene:** Confirm zero `$` USD prices leaked into services, emergency fees, or AI greetings.
4. **Publish & Hand Off to Outreach:** Once deployed to Vercel (`https://aivanguardd.com/sites/<slug>`), switch to the `eu-trade-outreach` skill to draft the compliant DM/email containing both `/sites/<slug>` and `/studio?slug=<slug>`.

---

## Reference Playbooks

- Full GTM strategy & unit economics: `docs/GO_TO_MARKET_PLAYBOOK.md`
- Outreach copy & PECR compliance: `.agents/skills/eu-trade-outreach/SKILL.md`
- Billing & GBP invoicing once claimed: `.agents/skills/trade-billing-ops/SKILL.md`
