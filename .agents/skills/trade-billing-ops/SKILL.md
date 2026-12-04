---
name: trade-billing-ops
description: >-
  Manages cross-border GBP (£) invoicing, payment collection, zero-rated B2B
  export tax wording (Botswana to UK/EU), standing-order monthly renewals, and
  payment-rail upgrades for AI Vanguard. Uses Direct Bank Transfer on Formal
  Invoice (Primary) and Skrill Quick Transfer (samukeliso.mayabane@gmail.com)
  (Secondary). Use when issuing GBP invoices, handling payment questions,
  reconciling renewals in /ops, or planning Wise/Payoneer/Stripe milestones.
---

# Trade Billing & Cross-Border GBP (£) Payment Operations

Operate clean, audit-ready **British Pound (GBP £)** billing from **Gaborone, Botswana** to UK, Ireland, and European B2B clients using **£0/month Day-1 payment rails** with a clear milestone upgrade path.

---

## Active Day-1 Pricing & Reference Codes (Unified GBP £)

| Service / Tier | Billing Type | Amount (GBP) | Invoice ID Pattern | Payment Reference Code |
| :--- | :--- | :---: | :--- | :--- |
| **CSV-to-Dashboard Sprint** | One-off flat fee | **£160.00** | `AIV-CSV-2026-XXXX` | `AIV-SPRINT-160` |
| **AI Vanguard Trades — Starter** | Monthly recurring (£0 setup promo) | **£149.00 / mo** | `AIV-TRD-2026-XXXX` | `AIV-TRD-149` |
| **AI Vanguard Trades — Growth** | Monthly recurring (£0 setup promo) | **£249.00 / mo** | `AIV-TRD-2026-XXXX` | `AIV-TRD-249` |
| **Referral Credit ("Give £50, Get £50")** | Line-item discount on next invoice | **-£50.00** | Applied on next `AIV-TRD` invoice | `REF-CREDIT-50` |

*Rule:* Never quote USD (`$200`) on UK/EU storefronts, invoices, or DMs. For Eurozone clients (Ireland, Netherlands, France, Belgium) who explicitly request EUR on an invoice, quote the live mid-market GBP equivalent clearly noted as `GBP £149.00 (approx. €175.00)` while keeping GBP as the canonical ledger currency.

---

## Day-1 Payment Rails (Live Now · £0 Monthly Fee)

### Primary Rail: Direct Bank Transfer on Formal Itemized GBP Invoice
- **Best For:** UK Ltd companies, VAT-registered contractors, Irish/EU SMEs, and bookkeepers needing a proper PDF tax invoice for accounting (Xero / QuickBooks / FreeAgent).
- **Security Protocol:** **Never** publish raw personal/business bank account numbers or SWIFT details publicly on landing pages. Generate an itemized GBP invoice in `/ops` (**GBP Invoices & Payments** tab → Print/Save PDF) and send bank transfer / SWIFT details privately upon booking confirmation.
- **Payment Terms:**
  - *CSV Sprint (£160):* Due upon delivery approval (or 50% £80 deposit / 50% £80 on 48h delivery for cautious first-time buyers).
  - *Trades AI (£149/£249/mo):* Month 1 due before connecting custom domain + live WhatsApp Cloud API webhook; subsequent months due on the 1st or anniversary date via monthly standing order / invoice.

### Secondary Rail: Skrill Quick Transfer (Instant Cross-Border)
- **Recipient Email:** `samukeliso.mayabane@gmail.com`
- **Currency:** GBP (`£`)
- **Required Memo / Reference:** `AIV-SPRINT-160`, `AIV-TRD-149`, or `AIV-TRD-249` + Business Name
- **Best For:** Sole traders and fast-moving tradespeople who want their site live the same afternoon without waiting 1–3 business days for an international SWIFT wire to clear.

---

## Mandatory Cross-Border B2B Export Tax & Invoice Wording

AI Vanguard supplies remote digital B2B services from **Gaborone, Botswana** to business customers in the **UK and EU**. Include these exact fields on every invoice issued via `/ops`:

1. **Supplier Block:** `AI Vanguard (Samukeliso Mayabane) · Gaborone, Botswana · samukeliso.mayabane@gmail.com · aivanguardd.com`
2. **Client Block:** Legal Business Name, Trading Address, and **UK Company No. / VAT Number** (if applicable — confirms B2B status).
3. **Tax Treatment Line (0% UK/EU VAT Charged by Supplier):**
   > **Tax / VAT Status:** Zero-rated export of B2B digital services supplied from Botswana (outside UK/EU VAT territory). **0% VAT charged on this invoice.**
   > **UK / EU Business Customers (Reverse Charge Notice):** Where the customer is VAT-registered in the UK or EU, the supply of B2B electronic/software services falls under the general B2B place-of-supply rule — **Customer to account for VAT under the Reverse Charge mechanism** (UK VAT Notice 741A / EU VAT Directive Art. 44 & 196). Non-VAT-registered UK small businesses below the UK VAT threshold (£90,000) owe no additional UK VAT on this invoice.
4. **Compliance Reminder:** Monitor Botswana domestic VAT registration thresholds and UK/EU digital service rules annually with a local accountant; never collect UK VAT unless formally UK VAT-registered.

---

## Step-by-Step Invoice & Standing-Order Renewal SOP

### 1. Issuing Month 1 Invoice (From `/ops`)
1. Open `http://localhost:5173/ops` → **Studio Build Queue** (or **GBP Invoices & Payments**).
2. Click **"Generate GBP Invoice"** on the client's brief (pre-fills business name, tier `£149`/`£249`, and `AIV-TRD-2026-XXXX`).
3. Click **Print / Save PDF**, verify the Reverse Charge tax footer and GBP total, and send via email + WhatsApp confirmation.
4. Once funds settle in bank or Skrill, mark invoice status **`paid`** in `/ops` and log a confirmation receipt message to the client.

### 2. Setting Up Frictionless Monthly Renewals (Standing Order)
To eliminate manual monthly chasing before adding automated card billing:
- **Day 25 Renewal Reminder (WhatsApp + Email):**
  > Hi [Name] — quick heads-up your [Month] AI Vanguard Trades invoice (`AIV-TRD-2026-XXXX`, **£149.00**) is attached! This month your AI receptionist handled [X] customer enquiries and booked [Y] leads. You can settle via Bank Transfer (standing order ref `AIV-TRD-149-[SLUG]`) or Skrill (`samukeliso.mayabane@gmail.com`) by [Due Date]. Let me know if you want any services or prices updated on your site!
- **Grace Period Policy:** Day +3 gentle WhatsApp nudge → Day +7 formal reminder → Day +14 pause AI receptionist webhook (never delete the client's site or lead history without 30 days' written notice).

---

## Payment Rail Upgrade Roadmap (Milestone-Triggered — Zero Premature Overhead)

Do **not** waste Week 1 fighting payment-processor approvals. Upgrade rails strictly when MRR unlocks them:

| Milestone | Target MRR | Upgrade Action | Why It Matters |
| :--- | :---: | :--- | :--- |
| **Phase 1 (Now)** | £0 – £1,000/mo | **Formal GBP Invoice (SWIFT/Bank) + Skrill (`samukeliso.mayabane@gmail.com`)** | £0 fixed cost; live on Day 1; proves product-market fit before incorporation costs. |
| **Phase 2 (Local UK/EU Rails)** | **£1,000 – £2,000/mo** *(7–12 clients)* | Open **Wise Business** or **Payoneer** receiving accounts for a **local UK GBP Sort Code & Account Number (Faster Payments)** + **EU SEPA IBAN** | UK tradespeople pay via free 5-second Faster Payments standing orders instead of £15–£25 SWIFT wires; lifts close rate 20–30%. |
| **Phase 3 (Auto-Recurring Cards)** | **£2,500+/mo** *(15+ clients)* | Add **Paddle** or **Lemon Squeezy** (Merchant of Record — handles global VAT/cards/Apple Pay automatically) OR form a **UK Ltd + Stripe Direct Debit (BACS / GoCardless)** | Zero manual invoice chasing; 1-click self-serve upgrades from `/studio` and `/trades`; enables `OFFER_CONFIG.payments.cardCheckout.enabled = true`. |

---

## Reference Playbooks

- Full GBP Bank Transfer & Skrill reconciliation ledger SOP and UK/EU compliance pack: `docs/COMPLIANCE_AND_PAYMENTS.md`
- Pricing psychology & payment-trust objection scripts ("Why are you based outside the UK?"): `docs/MARKETING_CAMPAIGN_KIT.md`
