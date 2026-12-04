# AI Vanguard — UK/EU Outreach Compliance, Meta Policy & GBP Payment Operations

**Controller / Supplier:** AI Vanguard (Samukeliso Mayabane)  
**Principal Place of Business:** Gaborone, Botswana — Serving UK, Ireland & European SMEs Worldwide  
**Data Protection & Billing Contact:** `samukeliso.mayabane@gmail.com` · WhatsApp `+267 7591 1908` · `https://aivanguardd.com`  
**Billing Currency:** **British Pounds Sterling (GBP £)**  

> *Operational Disclaimer:* This document is an operational compliance & billing handbook designed to embed privacy-by-design into AI Vanguard's tooling (`scripts/trade-lead-agent.mjs`, `scripts/outreach-drafter.mjs`, `server/monitor-api.mjs`, `agents/receptionist/`). It is not formal legal or tax representation; review periodically with a qualified UK/EU privacy solicitor and local Botswana/UK accountant as MRR scales.

---

## Section 1: UK GDPR & PECR Legitimate Interest Assessment (LIA)

Under **UK GDPR Article 6(1)(f)** and **PECR Regulation 22** (Corporate Subscriber Exemption), AI Vanguard relies on **Legitimate Interest** exclusively for targeted B2B outreach to verified corporate entities (`Ltd`, `PLC`, `LLP`) regarding directly relevant commercial website and customer-enquiry software.

### 1.1 Part 1 — Purpose Test (Identify the Legitimate Interest)
- **Commercial Objective:** Inform UK/EU blue-collar trade companies (`corporate_ltd`) with measurable digital gaps (no website, broken mobile site, or no after-hours enquiry capture) about a tailored live preview website and 24/7 AI customer receptionist (`£149/£249/mo`).
- **Mutual Benefit:** Local trade businesses frequently lose £300–£1,200 per missed call while on-site; receiving a free, pre-built preview (`aivanguardd.com/sites/<slug>`) lets directors evaluate a directly relevant commercial solution with zero upfront cost.
- **Strict Scope Limitation:** Outreach is strictly B2B, strictly tied to the recipient's published trade category (e.g., SIC `43220` Plumbing/Heating, `43210` Electrical, `43910` Roofing, `43221` HVAC), and capped at **3 total touches (Day 0, Day 3, Day 7)**.

### 1.2 Part 2 — Necessity Test
- **Why Minimal Public Business Data Is Necessary:** Publicly listed business trading names, corporate office/service areas, and published corporate contact addresses (from **OpenStreetMap** and **UK Companies House**) are the least intrusive means to identify businesses that genuinely lack an online enquiry channel.
- **Data Minimization:** AI Vanguard collects **only** public business attributes (company name, trade vertical, city/postcode area, website status, corporate entity status, public business contact). Zero special-category personal data (Art. 9), zero private home addresses, and zero personal consumer profiles are collected or processed.
- **Technical Enforcement:** `scripts/trade-lead-agent.mjs` verifies entity type (`corporate_ltd` vs. `sole_trader`), and `scripts/outreach-drafter.mjs` **hard-blocks automated cold email (`b2bEmail: null`, `PECR_SOLE_TRADER_PROTECTION`)** for any sole trader, unincorporated partnership, or unverified individual inbox.

### 1.3 Part 3 — Balancing Test & Mandatory Safeguards
| Risk Factor | Mitigation & Technical Safeguard Implemented |
| :--- | :--- |
| **Sole Trader / Consumer Intrusion (PECR Reg. 22)** | Sole traders and non-corporate partnerships are legally treated as individual subscribers under UK PECR. Automated cold email is **disabled in code**; outreach is limited to manual 1-to-1 HITL social inquiries or inbound opt-in funnels. |
| **Transparency (UK/EU GDPR Art. 14)** | Every first corporate B2B email automatically appends the mandatory **Article 14 Privacy & Source Notice** naming the data controller, data source (Companies House / OpenStreetMap), lawful basis, and instant opt-out rights. |
| **Right to Object / Suppression (GDPR Art. 21)** | Any reply containing `"STOP"`, `"UNSUBSCRIBE"`, `"OPT OUT"`, or `"NOT INTERESTED"` triggers immediate permanent suppression in `data/suppression.json`, `/ops` Global Suppression List, and `agents/receptionist/app/booking.py`. |
| **Data Retention Cap** | Non-responsive prospect records are purged or anonymized after **90 days** (only the minimal hashed/suppressed identifier is retained on the Do-Not-Contact list so we never accidentally re-contact an opted-out lead). |
| **Preview Takedown Right** | Any business requesting removal of its preview page (`aivanguardd.com/sites/<slug>`) has its `public/previews/<slug>.json` deleted within **24 hours**. |

**LIA Determination:** *Approved for UK/IE Corporate B2B (`corporate_ltd`) with mandatory Art. 14 notice, 3-touch cap, and zero-exception sole trader email blocking. Reviewed quarterly.*

---

## Section 2: GDPR Article 14 First-Contact Notice Templates

Because business contact data is sourced from public registries rather than directly from the data subject, **GDPR Article 14** requires clear disclosure on the **very first communication** (and within 30 days of collection).

### 2.1 Full Corporate B2B Email Footer (Auto-Appended by `outreach-drafter.mjs`)
```text
---
Privacy & Opt-Out Notice (UK GDPR Art. 14 / PECR):
AI Vanguard (Samukeliso Mayabane, Gaborone, Botswana · samukeliso.mayabane@gmail.com)
obtained your publicly listed corporate contact details from UK Companies House and/or
OpenStreetMap public business directories under Legitimate Interest (UK GDPR Art. 6(1)(f))
to share a B2B website and customer-enquiry preview relevant to your trade. We never sell
your data, retain non-responding records for max 90 days, and will remove your preview or
contact details immediately upon request. Reply "STOP" or "OPT OUT" at any time to opt out
permanently, or contact samukeliso.mayabane@gmail.com to exercise your access/erasure rights.
```

### 2.2 Compact Footer for Follow-Up Emails (Day 3 & Day 7)
```text
---
Not relevant? Reply "STOP" for instant permanent removal & preview takedown.
AI Vanguard · aivanguardd.com · Privacy contact: samukeliso.mayabane@gmail.com
```

### 2.3 Inbound Receptionist / WhatsApp First-Interaction Privacy Disclosure
Configure inside `agents/receptionist/tenant_config.example.json` (shown once at session start or on request):
```text
Reply STOP at any time to opt out of messages. Your job details are used solely by
[Client Business Name] to quote and book your requested service.
```

---

## Section 3: Country-by-Country UK & EU Outreach Compliance Matrix

**Never run one-size-fits-all outreach across Europe.** National ePrivacy transpositions vary sharply from the UK:

| Country / Region | Legal Regime | Corporate B2B Cold Email (`Ltd` / `SARL` / `BV`) | Sole Trader Cold Email | Social DM (HITL Manual 1-to-1) | Cold WhatsApp Blast | Recommended AI Vanguard Entry Motion |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **United Kingdom** *(Wave 1)* | UK GDPR + **PECR Reg. 22** | **ALLOWED** to corporate subscribers (`Ltd`/`LLP`) with Art. 14 notice + opt-out | **BLOCKED** (Individual subscriber under PECR) | **ALLOWED** (Manual HITL, 15–20/day max) | **BLOCKED** (Inbound / published inquiry only) | `agent:leads` + Companies House check → Ltd Email + HITL FB/IG DMs + Reels Comment-to-DM |
| **Ireland** *(Wave 1)* | EU GDPR + **S.I. No. 336/2011** | **ALLOWED** to corporate/business addresses with clear opt-out + Art. 14 | **BLOCKED** | **ALLOWED** (Manual HITL) | **BLOCKED** | Same as UK Wave 1 (English, Dublin/Cork trade blitz) |
| **France** *(Wave 3)* | EU GDPR + **CNIL B2B Guidelines** | **ALLOWED** to professional addresses ONLY if strictly relevant to recipient's job role + transparent Art. 14 & opt-out | **RESTRICTED** (Avoid cold email; verify *entreprise individuelle* risk) | **ALLOWED** (Manual HITL in French) | **BLOCKED** | French Reels/TikTok + CNIL-compliant B2B email to SARL/SAS firms |
| **Netherlands** *(Wave 2)* | EU GDPR + **Telecommunicatiewet Art. 11.7** | **ALLOWED** ONLY to generic/role-based corporate addresses (`info@`, `planning@`) explicitly published for business inquiries; avoid personal-name addresses without consent | **BLOCKED** | **ALLOWED** (Manual HITL) | **BLOCKED** | Inbound Reels/Meta Comment-to-DM + generic `info@` B2B preview drops |
| **Belgium** *(Wave 2)* | EU GDPR + **Belgian Economic Law Code** | **ALLOWED** ONLY to impersonal/generic corporate addresses (`info@`, `contact@`) — named employee emails require prior opt-in | **BLOCKED** | **ALLOWED** (Manual HITL) | **BLOCKED** | Generic `info@` corporate previews + Dutch/French Reels |
| **Germany (DACH: DE / AT / CH)** *(Wave 4)* | EU GDPR + **UWG §7** (DE) / **TKG §174** (AT) | **STRICTLY PROHIBITED** (Prior explicit double opt-in required even for B2B cold email & cold calls; high *Abmahnung* legal warning risk) | **STRICTLY PROHIBITED** | **CAUTION** (Avoid unsolicited cold sales DMs; engage inbound commenters only) | **STRICTLY PROHIBITED** | **100% Inbound Only:** German Reels/TikTok/YT Shorts, Meta Lead Ads, Handwerk referrals |
| **Poland** *(Wave 4)* | EU GDPR + **PKE / UŚUDE** | **STRICTLY PROHIBITED** (Prior opt-in required for B2B commercial electronic mail) | **STRICTLY PROHIBITED** | **Inbound Only** | **STRICTLY PROHIBITED** | **100% Inbound Only:** Organic video, Facebook Groups, referrals |

---

## Section 4: Meta Graph API, WhatsApp Cloud API & Anti-Ban Compliance Checklist

### 4.1 Outbound Social DM Anti-Ban Rules (Founder Prospecting)
- [ ] **Zero Browser Automation / Scraping Bots:** Never run headless Puppeteer/Playwright auto-DM scripts against `facebook.com` or `instagram.com`. Use `/ops` **HITL Social Outbox** 1-click Copy + `m.me/` / `ig.me/` deep links.
- [ ] **Daily Warm Velocity Limits:**
  - Days 1–7 (new/cold profile): max **8–10 manual DMs/day**, spaced 5+ minutes apart.
  - Days 8+ (warm profile): max **15–20 manual DMs/day** across Facebook and Instagram combined.
- [ ] **Unique Personalization:** Every DM includes the prospect's real business name, city, and unique preview slug (`aivanguardd.com/sites/<slug>`) so Meta's duplicate-text spam filter never flags repeated copy-paste strings.
- [ ] **Comment-to-DM Preference:** Prioritize **Comment-to-DM** (where the prospect comments `"TRADES"` or `"CSV"` first) — user-initiated threads have near-zero restriction risk and 3x higher reply rates.

### 4.2 Client Production WhatsApp Cloud API Checklist (`agents/receptionist/`)
When deploying the 24/7 AI Customer Receptionist for a paying trade client (£149/£249/mo):
- [ ] **Official Meta WhatsApp Cloud API Only:** Never use unofficial `whatsapp-web.js` / Baileys QR-code hacks for paying clients (high ban risk on their main business number). Provision a dedicated Meta Business App + verified WhatsApp Business Phone Number ID.
- [ ] **Webhook Verification (`GET /webhook`):** Validate `hub.verify_token` against `WHATSAPP_VERIFY_TOKEN` and verify `X-Hub-Signature-256` HMAC on `POST /webhook` in production.
- [ ] **Free 24-Hour Customer Service Window:** All replies to homeowner-initiated enquiries within 24 hours are **unlimited and £0** under Meta's pricing rules.
- [ ] **Outside 24h Window (Reminders / Review Boosters):** For Growth (£249/mo) appointment reminders or Google review follow-ups sent >24 hours after last customer message, use **Meta-approved Utility Template Messages** only (requires recorded customer opt-in).
- [ ] **Mandatory Instant Opt-Out (`STOP`):** Confirm `agents/receptionist/app/booking.py` logs `STOP` / `UNSUBSCRIBE` into the SQLite suppression table and immediately halts all automated outbound follow-ups to that phone number.
- [ ] **Emergency Human Escalation:** Confirm gas-leak, burst-pipe, active-sparks, and flood keywords bypass routine booking, deliver clear safety instructions, and alert the trade owner's mobile directly.

---

## Section 5: Cross-Border GBP (£) Billing, Tax & Reconciliation SOP

### 5.1 Active Day-1 Payment Rails (Unified GBP £)
1. **Primary — Direct Bank Transfer on Formal Itemized GBP Invoice:**
   - Generated inside `/ops` → **GBP Invoices & Payments** (`AIV-TRD-2026-XXXX` for Trades AI; `AIV-CSV-2026-XXXX` for CSV Sprints).
   - Banking / SWIFT coordinates are **never** published publicly on the website — they are embedded solely on the private PDF invoice delivered to the confirmed buyer.
   - Standard fees note on invoice: *"Please instruct your bank to use payment reference `[INV-REF]` so we reconcile your account the same day."*
2. **Secondary — Skrill Quick Transfer (Instant GBP Settlement):**
   - Recipient: `samukeliso.mayabane@gmail.com`
   - Currency: **GBP (`£`)**
   - Required Reference: `AIV-SPRINT-160` (£160 CSV), `AIV-TRD-149` (£149/mo Starter), or `AIV-TRD-249` (£249/mo Growth).

### 5.2 Botswana → UK/EU B2B Export Invoice Tax Rules
- **Supplier Location:** Gaborone, Botswana (non-UK, non-EU established supplier).
- **B2B Place of Supply (UK VAT Notice 741A / EU VAT Directive Art. 44):** Electronic/software/web-design services supplied strictly **B2B** to UK or EU businesses fall outside Botswana VAT (zero-rated export of services) and outside supplier-collected UK/EU VAT.
- **Required Invoice Text (Exact Copy):**
  > **VAT / Tax Treatment:** 0% VAT charged — Zero-rated B2B export of digital services from Botswana. For UK/EU VAT-registered business clients, the **Reverse Charge** mechanism applies (customer accounts for VAT on their local VAT return under UK VAT Notice 741A / EU VAT Directive Art. 44 & 196). Non-VAT-registered UK small businesses owe no additional UK VAT on this invoice.
- **Proof of B2B Status:** Record the client's **UK Companies House Number**, **UK/EU VAT ID** (if registered), or verifiable **business trading name & website/directory listing** on every invoice in `/ops`. (Avoid selling B2C to private non-business consumers in UK/EU without a Merchant of Record like Paddle or Dodo Payments, as B2C digital rules have £0 VAT registration thresholds.)

### 5.3 Weekly Reconciliation & Ledger SOP (Every Friday · 15 Minutes)
1. **Check Incoming Settlements:** Log into your Botswana bank portal + Skrill account (`samukeliso.mayabane@gmail.com`) and match each incoming GBP credit against its reference (`AIV-TRD-149`, `AIV-TRD-249`, `AIV-SPRINT-160`).
2. **Update `/ops` Ledger:** Open `http://localhost:5173/ops` → **GBP Invoices & Payments** and mark matched invoices **`paid`**. Export monthly JSON backup from `/ops` for bookkeeping.
3. **Send Paid Receipt (Same Day):** Email/WhatsApp the updated `PAID` PDF receipt immediately — UK tradespeople forward these straight to their bookkeeper/Xero for tax-deductible business expense claims.
4. **Track Standing Orders & Overdue Grace Period:**
   - **Day 25 (5 days before renewal):** Send next month's invoice + usage summary (*"X customer enquiries handled, Y jobs booked"*).
   - **Day +3 overdue:** Friendly WhatsApp check-in (*"Just flagging your £149 invoice in case it slipped past while on site"*).
   - **Day +7 overdue:** Formal email reminder with both Bank Transfer & Skrill quick options.
   - **Day +14 overdue:** Temporarily pause AI receptionist webhook (keep website & lead data intact for 30 days).

### 5.4 Milestone Payment Upgrade Roadmap (Zero Premature Friction)
| MRR Trigger | Upgrade Action | Operational Benefit |
| :--- | :--- | :--- |
| **£0 – £1,000/mo** *(Day 1)* | **Payoneer** (Free Botswana signup → UK GBP Sort Code & Account No + Card Payment Link) + **Skrill** (`samukeliso.mayabane@gmail.com`) + Formal GBP Invoice | £0 fixed overhead; UK clients pay via instant **UK Faster Payments** or Standing Order; withdraws straight to local Botswana bank. |
| **£500 – £2,000/mo** *(3–12 clients)* | Activate **Paddle** (BW Seller supported → pays out to Payoneer) or **Dodo Payments** (Merchant of Record) connected to `POST /api/webhooks/payment` | Automated GBP card, Apple Pay, Google Pay & recurring 30-day SaaS subscriptions + automated UK/EU VAT handling + zero-touch client provisioning. |
| **£2,500+/mo** *(15+ clients)* | Optional **UK Ltd incorporation** + **Stripe / GoCardless Direct Debit** + Dedicated €4/mo Hetzner EU Voice VPS | Lowest card processing fees (~1.5% UK cards) + automated BACS Direct Debit for multi-van trade fleets. |
