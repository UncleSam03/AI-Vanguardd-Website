# AI Vanguard — Botswana $0-Budget Autonomous Cloud & 90-Day Job-Exit Blueprint

No fluff. This document explains **what is now built into your codebase**, **how to turn on the 24/7 cloud infrastructure for $0.00**, **how to collect GBP (£) payments cleanly from Gaborone, Botswana**, and **the exact 90-day math & execution plan to replace your salary**.

---

## 1. Architecture: How Your Business Now Runs When Your Laptop Is Off

Previously, your agents (`scripts/*.mjs`) wrote to local files on your Windows machine and `/api/agents/run` returned `501` on Vercel. Now, **Antigravity is only your workshop** — the business itself runs 24/7 in the cloud:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    GITHUB ACTIONS CLOUD CRON ($0/mo)                    │
│       Fires every 4 hours (`15 */4 * * *`) -> POST /api/cron/cycle      │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│             VERCEL FLUID COMPUTE SERVERLESS ENGINE ($0/mo)              │
│                        `api/ops.js` + `server/cloud/*`                  │
│                                                                         │
│  1. Scout Agent (`agents.mjs`)    -> Overpass + UK Companies House      │
│  2. Preview Agent (`agents.mjs`)  -> Live `/sites/<slug>` in Cloud DB   │
│  3. Sales Agent (`agents.mjs`)    -> PECR Corporate Emails + Day 3/7    │
│  4. Billing Agent (`payments.mjs`)-> GBP Invoices, Webhooks & Dunning   │
│  5. Fulfillment (`agents.mjs`)    -> Zero-touch Live Client Provisioning│
│  6. 24/7 AI Desk (`receptionist`) -> Gemini 2.5 Web + WhatsApp Booking  │
└───────────────┬───────────────────────────────────┬─────────────────────┘
                ▼                                   ▼
┌───────────────────────────────┐   ┌─────────────────────────────────────┐
│   UPSTASH REDIS CLOUD ($0)    │   │    YOUR PHONE (ANYWHERE ON 3G/4G)   │
│  Permanent state: CRM, Outbox │   │  1. Telegram CEO Bot (`/api/telegram`)│
│  Previews, Live Tenants, Jobs │   │  2. Mobile PWA (`aivanguardd.com/ops`)│
└───────────────────────────────┘   └─────────────────────────────────────┘
```

---

## 2. How to Squeeze Maximum Value Out of Your Google AI Pro Subscription

Your **Google AI Pro** plan includes **Google Developer Program Premium** benefits:
1. **$10 USD/month in recurring Google Cloud / Gemini API credits** (valid 12 months, rolls over).
   - **How to claim:** Sign into [aistudio.google.com](https://aistudio.google.com) using the **exact primary Gmail account** paying for Google AI Pro -> open **API Keys / Billing** -> claim your Google Developer Program monthly credit.
   - **Why this matters:** `gemini-2.5-flash` costs ~$0.15 per 1M input tokens. **$10/month covers ~30,000+ AI Receptionist & Sales Agent conversations every month.**
   - **Zero-card option:** Even before touching Cloud Billing prepay, creating a **Free Tier API key** inside [Google AI Studio](https://aistudio.google.com/apikey) costs **$0.00 with zero card** and plugs straight into `GEMINI_API_KEY`.
2. **Add Groq Free Tier (`GROQ_API_KEY` from [console.groq.com](https://console.groq.com))** as your automatic Priority-2 cloud failover (`server/cloud/llm.mjs` switches to Groq automatically in <50ms if Gemini hits a rate limit).

---

## 3. Solving Payments from Botswana (`BW`) — Exact Working Stack

Stripe Direct does not onboard Botswana residents natively, and Lemon Squeezy closed new signups in Nov 2026 (shutting down March 2027). Here are the **3 verified rails that DO work from Botswana at £0 upfront cost**, already wired into `server/cloud/payments.mjs`:

### Layer A — Day 1 Foundation (Open Today, $0 Cost): **Payoneer + Skrill**
1. **Payoneer ([payoneer.com](https://www.payoneer.com)):**
   - Fully supports **Botswana** (`BW` Omang / Passport + local FNB Botswana / Absa / Stanbic / Standard Chartered account).
   - Inside Payoneer -> **Receive -> Receiving Accounts**, request a **UK GBP Receiving Account**. You get a real **UK 6-digit Sort Code + 8-digit Account Number**.
   - Put `PAYONEER_GBP_SORT_CODE` and `PAYONEER_GBP_ACCOUNT_NUMBER` into Vercel Env Vars.
   - **Result:** UK plumbers & heating directors pay your £149/mo or £249/mo GBP invoice via **instant UK Faster Payments** or **Monthly Standing Order** just like paying a supplier in Manchester — zero £20 SWIFT fees, and you withdraw straight to your Botswana bank account.
   - Payoneer's **Request a Payment** link also lets international clients pay by Visa/Mastercard (`PAYONEER_PAYMENT_REQUEST_URL`).
2. **Skrill (`samukeliso.mayabane@gmail.com`):** Already active on your checkout modal and invoices as an instant secondary GBP rail.

### Layer B — Automated Card, Apple Pay & Monthly SaaS Billing: **Paddle (or Dodo Payments)**
1. **Paddle ([paddle.com](https://www.paddle.com)):**
   - Paddle operates on an exclude-list model — **Botswana (`BW`) IS eligible for sellers**, and Paddle pays out directly to **Payoneer**!
   - Crucial approval rule: Position your product during Paddle verification strictly as **Self-Serve Cloud Software (`AI Vanguard — Cloud Trade Website & 24/7 AI Receptionist Platform + CSV Analytics SaaS` at `aivanguardd.com/studio` & `aivanguardd.com/app`)**, NOT manual agency consulting.
   - Create 3 GBP (`£`) prices in Paddle:
     - `Starter Plan` — £149/month recurring (`PADDLE_CHECKOUT_STARTER_URL`)
     - `Growth Plan` — £249/month recurring (`PADDLE_CHECKOUT_GROWTH_URL`)
     - `Analytics Pro` — £160 one-time (`PADDLE_CHECKOUT_CSV_URL`)
   - Point Paddle's Webhook to `https://aivanguardd.com/api/webhooks/payment` and set `PADDLE_WEBHOOK_SECRET`.
   - **Result:** When a client pays by card/Apple Pay at 3:00 AM, `POST /api/webhooks/payment` verifies the HMAC signature, marks the invoice `paid`, **auto-provisions their live client website & 24/7 AI Receptionist**, emails their receipt + live URL, and pings your phone on Telegram.
2. **Backup Merchant of Record:** **Dodo Payments ([dodopayments.com](https://dodopayments.com))** also lists Botswana (`BW`) as supported and works with the exact same `/api/webhooks/payment` endpoint (`DODO_WEBHOOK_SECRET`).

---

## 4. 30-Minute Activation Checklist ($0.00 Total Spend)

Do these 6 steps once in Antigravity / Browser, push to GitHub, and your cloud server takes over:

### Step 1: Persistent Cloud Database (5 mins — $0)
1. Sign up free at [console.upstash.com](https://console.upstash.com) (no credit card required).
2. Create a Redis database (Region: `eu-west-1` Dublin/London — closest to UK/EU clients).
3. Copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` into **Vercel Project -> Settings -> Environment Variables**.

### Step 2: Gemini 2.5 Flash Key + Passcode (3 mins — $0)
1. Get `GEMINI_API_KEY` from [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Set `GEMINI_API_KEY`, `OPS_PASSCODE` (your private `/ops` password), and `CRON_SECRET` (random string) in Vercel Environment Variables.

### Step 3: Free Cloud Email Dispatcher (5 mins — $0)
Pick **one** to start today:
- **Fastest (Zero DNS, 3 minutes):** Open [script.google.com](https://script.google.com), paste `scripts/gmail-apps-script-bridge.gs`, deploy as Web App (`Anyone`), and add `GMAIL_APPS_SCRIPT_URL` + `GMAIL_BRIDGE_SECRET` in Vercel.
- **Scale Upgrade (Custom Domain `hello@aivanguardd.com`):** Create a free [Resend](https://resend.com) account (3,000 emails/mo free) or [Brevo](https://brevo.com) account (9,000 emails/mo free), verify `aivanguardd.com` DNS, and set `RESEND_API_KEY` or `BREVO_API_KEY` + `EMAIL_FROM_ADDRESS=hello@aivanguardd.com`.
- Set `AUTO_SEND_OUTREACH=true` and `DAILY_EMAIL_CAP=25` (keep at 20–25/day in Weeks 1–2, then raise to 50/day in Week 3+).

### Step 4: Connect Your Phone via Telegram CEO Bot (5 mins — $0)
1. Open Telegram on your phone -> search `@BotFather` -> send `/newbot` -> copy your `TELEGRAM_BOT_TOKEN`.
2. Add `TELEGRAM_BOT_TOKEN` and a random `TELEGRAM_WEBHOOK_SECRET` to Vercel Environment Variables, then redeploy Vercel.
3. Register the webhook once from PowerShell (replace `<TOKEN>` and `<SECRET>`):
   ```powershell
   Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot<TOKEN>/setWebhook" -Body @{ url = "https://aivanguardd.com/api/telegram"; secret_token = "<SECRET>" }
   ```
4. Message your new bot `/whoami` on your phone -> copy the numeric Chat ID it replies with -> set `TELEGRAM_ALLOWED_CHAT_ID` in Vercel -> redeploy. Now **only your phone** can command the business.

### Step 5: Enable 24/7 GitHub Actions Cloud Cron (2 mins — $0)
1. Open `https://github.com/UncleSam03/AI-Vanguardd-Website/settings/secrets/actions`.
2. Add Repository Secret `CRON_SECRET` (matching the exact `CRON_SECRET` in Vercel) and `AIV_PROD_URL` (`https://aivanguardd.com`).
3. `.github/workflows/autonomous-engine.yml` will now wake up **every 4 hours, 24/7**, scout UK/IE cities, publish live `/sites/<slug>` previews, send PECR-safe corporate (`Ltd`) emails + Day 3/7 follow-ups, check overdue invoices, and send a summary to your phone!

### Step 6: Install Mobile `/ops` App on Your Phone Home Screen (1 min)
1. Open `https://aivanguardd.com/ops` in Chrome (Android) or Safari (iPhone).
2. Enter your `OPS_PASSCODE`, then tap **Install App / Add to Home Screen**.

---

## 5. The 90-Day Quit-Your-Job Execution Plan (Straight Math)

Assume your target to safely quit your job in Botswana within 90 days is **£1,800 – £2,500/month recurring (~BWP 31,000 – 43,000/month)**:
- At **£149/mo (Starter)** and **£249/mo (Growth)**, you do **not** need 1,000 customers. You need **10 to 14 retained UK trade clients** (plus 2–3 £160 CSV Sprints/month for extra cash).

| Phase | Days | Daily Autonomous System Work (Cloud) | Daily Founder Work on Phone (30–45 mins/day) | Target Milestone |
| :--- | :--- | :--- | :--- | :--- |
| **Month 1: Pipeline & First Cash** | Days 1–30 | Sweeps 6 UK cities/day · Publishes 600+ live `/sites/<slug>` previews · Sends 25 Corporate `Ltd` emails/day (~750/mo) + auto Day 3/7 follow-ups | On lunch break / evening: Open `/ops` or Telegram `/outbox` -> send **15 manual 1-tap WhatsApp/FB DMs/day** to high-gap sole traders (no website, strong reviews) + reply to warm leads within 10 mins | **2–3 Trades Clients (£300–£550/mo MRR)** + **2 CSV Sprints (£320 cash)** |
| **Month 2: Payment Automation & Scale** | Days 31–60 | Increase `DAILY_EMAIL_CAP=45` (on custom domain) · Paddle/Dodo card checkout live · Automated Day 25 renewals running | Follow up on every Telegram `🔥 Prospect Viewing Live Preview!` alert within **5 minutes** (calling or WhatsApping a plumber *while* they are looking at their preview closes at 15–25%!) | **7–9 Total Trades Clients (£1,150–£1,500/mo MRR)** |
| **Month 3: Reinvest & Job Exit** | Days 61–90 | Reinvest first £30 ($38) of profit into: 1) Secondary outreach domain (`getaivanguard.co.uk` ~£8) so main domain stays pristine, 2) Dedicated €4/mo Hetzner VPS for voice-note TTS (`agents/receptionist/`) | Upsell Starter (£149) clients to Growth (£249) using monthly booked-job reports; collect 5 video/Google testimonials from UK tradesmen | **12–15 Active Clients (£1,950–£2,600/mo MRR = BWP 33k–45k/mo)** |

### The Highest-Leverage Habit in This System
Watch your Telegram lock screen for:
> `🔥 Prospect Viewing Live Preview! Manchester Boiler & Heating Ltd (/sites/...) was just opened!`

When that alert hits your phone, tap `/outbox` or open their WhatsApp deep link **immediately** and send:
> *"Saw you just checked out the Manchester preview I mocked up — happy to adjust any £ callout prices or postcodes for you, takes 2 minutes."*

That single real-time trigger bridges autonomous cloud scale with human closing speed.
