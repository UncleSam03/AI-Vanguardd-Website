---
name: eu-trade-outreach
description: >-
  Writes plain-spoken, zero-jargon blue-collar outreach messages for UK,
  Ireland, and European trade businesses across Facebook DM, Instagram DM,
  WhatsApp, and PECR-compliant Ltd B2B email. Enforces UK PECR corporate vs.
  sole trader rules, GDPR Article 14 transparency notices, Meta anti-ban
  human-in-the-loop (HITL) limits, and Day 0/3/7 follow-up cadences. Use when
  drafting cold trade outreach, running outreach-drafter.mjs, or auditing
  outreach compliance.
---

# EU & UK Trade Outreach (Zero-Jargon · PECR & GDPR Compliant)

Convert UK, Ireland, and European tradespeople using **Trojan Horse live previews** (`aivanguardd.com/sites/<slug>`) while maintaining 100% compliance with **UK PECR**, **UK/EU GDPR Article 14**, and **Meta anti-spam policies**.

---

## Hard Compliance Gates (Check Before Drafting)

1. **UK PECR Corporate vs. Sole Trader Rule (Mandatory):**
   - **`corporate_ltd` (UK Ltd / PLC / LLP verified via Companies House):** B2B cold email to a corporate work address is permitted under UK PECR Regulation 22 (corporate subscriber exemption), **provided** every first email includes a **GDPR Article 14 transparency notice** and an instant **opt-out line**.
   - **`sole_trader` / Unincorporated Partnership / Personal `@gmail.com`:** **BLOCK ALL AUTOMATED COLD EMAIL.** Set `b2bEmail: null` (`PECR_SOLE_TRADER_PROTECTION`). Reach sole traders strictly via **1-to-1 human-sent (HITL) social DMs**, local Facebook Groups, or inbound Comment-to-DM funnels.
2. **Global Suppression Check:** Always verify the prospect's email, phone, and slug are NOT on the suppression list (`data/suppression.json` or `/ops` → HITL Outbox & GDPR). If a prospect replies `"stop"`, `"not interested"`, or `"remove me"`, immediately add them to suppression across ALL channels.
3. **Meta Anti-Ban HITL Rules (Facebook, Instagram, WhatsApp):**
   - **NEVER** automate browser scraping, auto-DM bots, or unsolicited bulk WhatsApp blasts.
   - Every Facebook DM (`m.me/`), Instagram DM (`ig.me/`), and WhatsApp message (`wa.me/`) MUST be copied and sent manually by a human operator from the `/ops` HITL Outbox.
   - **Daily Safe Velocity Caps (per warm account):** Max **15–20 cold Facebook/IG DMs/day** (spaced 3–5 minutes apart); **never** cold-blast WhatsApp numbers that haven't opted in or explicitly published a WhatsApp business inquiry link.
4. **Country-Specific EU Gate:**
   - **UK & Ireland:** Start here (English, GBP/EUR, clear B2B corporate exemption).
   - **France / Netherlands / Belgium:** Strictly B2B role-based / professional relevance only; France CNIL requires transparent opt-out & professional fit.
   - **Germany (DACH) & Poland:** **NEVER send cold B2B email** (Germany UWG §7 requires prior explicit opt-in even for B2B). Use inbound ads/organic video, LinkedIn, or warm referrals only. See `docs/COMPLIANCE_AND_PAYMENTS.md` for full country matrix.

---

## Blue-Collar Voice & Copywriting Rules

Tradespeople read messages in a van between jobs. Every message must pass the **10-Second Van Test**:

- **Zero Corporate Jargon:** Banned words: *synergy, AI-powered ecosystem, digital transformation, leverage, optimize your funnel, SaaS, omni-channel*.
- **Use Plain Trade Language:** Talk about *missed calls while on a job, boiler/roofing quotes, WhatsApp enquiries at 8pm, booked jobs, £149/month, £0 setup*.
- **Lead With the Free Gift:** Open with the live preview already built for them (`aivanguardd.com/sites/<slug>`), never a generic sales pitch.
- **Keep DMs Under 65 Words:** Short sentences, natural line breaks, 1 low-friction question at the end.
- **GBP (£) Pricing Transparency:** Only quote **£149/mo (Starter)** or **£249/mo (Growth)** once asked or in concise value framing; never hide behind "book a 45-minute discovery call".

---

## Channel Templates (Day 0 / Day 3 / Day 7 Cadence)

### 1. Facebook / Instagram DM (HITL Copy & Send via `m.me/` or `ig.me/`)

- **Day 0 (Preview Drop — ~55 words):**
  > Hi [First Name/Team], saw [Business Name] covering [City] — noticed you don't have a site with instant quote booking yet, so I mocked up a quick live demo for you:
  > https://aivanguardd.com/sites/[slug]
  >
  > Try the chat box in the bottom corner — it replies to customers 24/7 while you're on the tools. You can tweak colours/styles here too: https://aivanguardd.com/studio?slug=[slug]
  >
  > Worth a quick look?

- **Day 3 (Missed-Call Angle — ~40 words):**
  > Quick bump [First Name] — even 1 missed [boiler/roof/electrical] call a month usually costs £300–£900. Happy to tweak anything on your preview (free) or bin it if you're already flat out with work. Just say the word!

- **Day 7 (Polite Breakup — ~30 words):**
  > Last note from me [First Name] — I'll leave your demo up at aivanguardd.com/sites/[slug] for a few more days in case it's handy later. All the best with [Business Name] this season!

### 2. WhatsApp Message (Inbound / Published Business Inquiry Only via `wa.me/`)

- **Day 0 (~45 words):**
  > Hi [Business Name] team — Sam from AI Vanguard here. Built a quick free preview website + 24/7 WhatsApp quote assistant for your [City] [trade] work: https://aivanguardd.com/sites/[slug] — no catch, just wanted to show you what it looks like. Happy to remove if not needed!

### 3. UK Ltd B2B Cold Email (`entityType === 'corporate_ltd'` ONLY)

- **Subject:** `Quick preview site for [Business Name] ([City])`
- **Body:**
  > Hi [First Name / Business Name team],
  >
  > I noticed [Business Name] has great local presence in [City] but no automated way to catch evening/weekend enquiries when you're on a job.
  >
  > I put together a working preview site with a 24/7 customer receptionist tailored for your services so you can test it in 30 seconds:
  > https://aivanguardd.com/sites/[slug]
  >
  > You can also test 150 layouts or edit the wording yourself in our Vision Studio:
  > https://aivanguardd.com/studio?slug=[slug]
  >
  > If you want us to put it live on your domain (website + 24/7 web & WhatsApp receptionist), it's £149/month flat with £0 setup — cancel anytime.
  >
  > Want me to customise your prices or logo on the preview?
  >
  > Best,
  > Samukeliso Mayabane
  > AI Vanguard · https://aivanguardd.com
  > WhatsApp: +267 7591 1908
  >
  > ---
  > **Privacy & Opt-Out Notice (UK GDPR Art. 14 / PECR):** AI Vanguard (Gaborone, Botswana; contact: samukeliso.mayabane@gmail.com) obtained your business contact details from publicly available UK Companies House / OpenStreetMap business listings under Legitimate Interest (Art. 6(1)(f)) to offer B2B website and enquiry-handling services. We do not sell or share your data. Reply "STOP" or "OPT OUT" at any time for immediate permanent removal.

---

## Automated Drafting & Operator Workflow

1. **Generate Compliant Outbox:**
   ```bash
   npm run agent:outreach
   ```
   Outputs `data/outreach-outbox.json` and `docs/OUTREACH_QUEUE.md`. Automatically sets `b2bEmail: null` for any non-`corporate_ltd` lead.
2. **Verify PECR & GDPR Gates:**
   ```bash
   npm run test:agents
   ```
   Confirm tests pass: sole traders blocked from email, Ltd emails include Art. 14 notice + opt-out.
3. **Execute HITL Daily Batch in `/ops`:**
   - Open `http://localhost:5173/ops` → **HITL Social Outbox & GDPR** tab.
   - Click **Copy + Open Deep Link** (`m.me/`, `ig.me/`, `wa.me/`, or `mailto:`).
   - Send manually, update status (`sent` → `follow_up_1` → `follow_up_2` → `replied` → `booked` or `opted_out`).

---

## Reference Playbooks

- Full legal LIA, Art. 14 templates & EU country matrix: `docs/COMPLIANCE_AND_PAYMENTS.md`
- 10 blue-collar objection handlers & extra DM swipes: `docs/MARKETING_CAMPAIGN_KIT.md`
