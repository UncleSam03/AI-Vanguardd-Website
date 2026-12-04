# AI Vanguard — Master Go-To-Market & Operating Playbook (UK & Europe)

**Brand:** AI Vanguard (`https://aivanguardd.com`)  
**Founder & Operations Hub:** Samukeliso Mayabane — Gaborone, Botswana (Serving UK, Ireland & European SMEs Worldwide)  
**Direct Contact:** `samukeliso.mayabane@gmail.com` · WhatsApp `+267 7591 1908`  
**Unified Storefront & Billing Currency:** **British Pounds Sterling (GBP £)**  
**Starting Fixed Infrastructure Cost:** **£0 / month** (scales to ~£3.50 / €4.00/mo on Hetzner EU VPS once MRR > £500/mo)  
**30-Day Revenue Target:** **10 paying trade clients = £1,490 – £2,490/mo MRR** (+ £320–£640/mo from Service 01 CSV Sprints)

---

## 1. Dual-Service Strategic Positioning

AI Vanguard operates a **barbell revenue model** unified in **GBP (£)**, combining fast-cash productized sprints with high-retention recurring revenue from European blue-collar trades:

| Dimension | Service 01: 48-Hour CSV-to-Dashboard Sprint *(Cashflow Engine)* | Service 02: AI Vanguard Trades — Website + 24/7 AI Receptionist *(Core MRR Engine)* |
| :--- | :--- | :--- |
| **Pricing (GBP £)** | **£160 flat** (£0/mo hosting on Vercel) | **£149/mo Starter** · **£249/mo Growth** (£0 setup promo) |
| **Target ICP** | Shopify/WooCommerce stores, boutique agencies, fractional CFOs, NGOs, SMEs | UK, Ireland & EU blue-collar trades: plumbers, heating engineers, electricians, roofers, HVAC, locksmiths, drainage, builders (**£8k–£400k/yr turnover**, 1–8 vans) |
| **Core Pain Solved** | Hours lost to manual spreadsheets & expensive BI licenses; fear of uploading sensitive financial CSVs to cloud tools | **30–60% of inbound calls missed while on the tools / up a ladder / driving**, costing **£300–£1,200+ per lost job** |
| **Trojan Horse Conversion Asset** | Live 100% browser-side sandbox (`/demo`, `/app`) + Free 3-Chart Preview (24h) | Live custom preview website + interactive AI receptionist (`/sites/<slug>`) + **150-Template Vision Studio (`/studio`)** + `/trades` Simulator |
| **Payment Rails (Day 1)** | Bank Transfer on Formal GBP Invoice (`AIV-CSV-2026-XXXX`) + Skrill (`AIV-SPRINT-160`) | Bank Transfer on Formal GBP Invoice (`AIV-TRD-2026-XXXX`) + Skrill (`AIV-TRD-149` / `AIV-TRD-249`) |

### Why UK & European Blue-Collar Trades Are an Unfair Wedge
1. **Immediate, Obvious ROI in GBP (£):** A single saved boiler swap (£1,850+), consumer unit upgrade (£550+), or emergency roof repair (£350+) pays for **3 to 12 months** of the £149/mo subscription.
2. **Severe Digital & Responsiveness Gap:** Across UK cities (Manchester, Leeds, Birmingham, Bristol, Glasgow) and Ireland (Dublin, Cork), thousands of 4.8-star tradespeople either rely solely on a stagnant Facebook page or have an outdated non-mobile website with a dead contact form that nobody answers after 5pm.
3. **"Show, Don't Tell" Advantage:** Traditional agencies pitch tradespeople with £2,500 quotes and 6-week wireframes. AI Vanguard sends a **working website with their business name, local postcodes, GBP pricing, and a live 24/7 AI chat widget** on Touch 1 (`aivanguardd.com/sites/<slug>`), plus self-serve customization across **150 templates** (`/studio`).

---

## 2. Technical Architecture & Open-Source / Hugging Face Research Synthesis

Our zero-fixed-cost stack synthesizes battle-tested patterns from GitHub open-source repositories and Hugging Face open-weight models—eliminating expensive SaaS subscriptions (Apollo, Clay, GoHighLevel, Vapi, Twilio voice markups, ElevenLabs):

### A. GitHub Open-Source Architecture Patterns Integrated
| Reference Repository | Architectural Pattern Borrowed | How AI Vanguard Implements It (`£0/mo`) |
| :--- | :--- | :--- |
| **`kaymen99/google-maps-lead-generator`** | Structured local-business discovery, website presence checks, and automated lead scoring pipeline | `scripts/trade-lead-agent.mjs` queries free **OpenStreetMap Overpass API** + **UK Companies House Free REST API** (`corporate_ltd` vs. `sole_trader`), computes the **£8k–£400k Revenue-Proxy Band** and **0–100 Digital Gap Score**, and writes `data/trade-leads.json` & `.csv`. |
| **`asiifdev/business-leads-ai-automation`** | Automated multi-stage lead enrichment → personalized asset generation → outreach drafting | End-to-end CLI pipeline: `agent:leads` → `agent:previews` (auto-maps to `tpl-001`..`tpl-150`, writes `public/previews/<slug>.json`) → `agent:outreach` (generates PECR/GDPR-compliant HITL drafts in `data/outreach-outbox.json`). |
| **`Hiberius/whatsapp-receptionist`** | Meta WhatsApp Cloud API webhook handling, 24-hour customer service window compliance, and appointment state management | `agents/receptionist/app/main.py` (`GET/POST /webhook`, `POST /api/chat`) + `booking.py` (double-booking-safe SQLite slot scheduler, emergency gas/burst-pipe/sparks escalation, GDPR `STOP` opt-out suppression). |
| **`7XLabs/Aiva`** | Conversational triage engine that qualifies customer intent, location/postcode, urgency, and price range before booking | Embedded `TradeChatWidget.jsx` on every `/sites/:slug` and `/studio` canvas + Python `ReceptionistEngine` with deterministic GBP quote estimators and emergency safety protocols. |
| **`Hesper-Labs/owly`** | Lightweight, multi-provider LLM routing with resilient fallbacks and operator telemetry observability | `scripts/lib/llm-router.mjs` (Node) + `agents/receptionist/app/llm_router.py` (Python) + zero-dependency `server/monitor-api.mjs` feeding live telemetry into `/ops` (`OperatorDashboard.jsx`). |

### B. Hugging Face Open-Weight & Free-Tier Model Stack (EU-Ready & Sovereign)
Instead of locking into costly US-only proprietary APIs, AI Vanguard's router and voice pipeline (`agents/receptionist/app/voice_pipeline.py`) leverage top-performing open-weight models from Hugging Face alongside generous free inference tiers:

| Pipeline Stage | Day-1 £0 Cloud Tier | Self-Hosted / Sovereign EU Open-Weight Stack (Hugging Face) | Why It Fits UK & EU Trades |
| :--- | :--- | :--- | :--- |
| **Text Reasoning & Triage (LLM)** | 1. Google Gemini Free (`gemini-2.0-flash`)<br>2. Groq Free (`llama-3.3-70b-versatile`)<br>3. OpenRouter Free (`llama-3.3-70b-instruct:free`) | **`mistralai/Mistral-Small-24B-Instruct-2501`** (EU Apache 2.0, top FR/DE/NL/EN trade fluency) · **`BSC-LT/salamandra-7b-instruct`** (35 European languages, EU-sovereign, runs locally via Ollama/vLLM) | Handles regional UK slang (*combi, stopcock, consumer unit, damp course*) and European trade terminology with zero per-seat markup and EU data residency options. |
| **Voice-Note Speech-to-Text (STT)** | Groq Free Whisper API | **`faster-whisper`** (`openai/whisper-large-v3-turbo` / `base.en`, int8 CPU) · **`nvidia/parakeet-tdt-0.6b`** (ultra-fast English accuracy) · **`Qwen/Qwen3-ASR`** (multilingual EU accents) | Homeowners frequently send 20-second WhatsApp voice notes from noisy boiler cupboards or gardens; fast int8 STT transcribes them for £0/minute. |
| **Voice Replies Text-to-Speech (TTS)** | Text-first WhatsApp reply (Starter £149/mo) | **`hexgrad/Kokoro-82M`** (Apache 2.0, runs on CPU via `kokoro-fastapi` OpenAI-compatible endpoint, crisp British English voices `bf_emma` / `bm_george`) · **`Zyphra/ZONOS3-Mini`** (expressive multilingual EU voices) | Eliminates £0.15–£0.30/min ElevenLabs bills; Growth (£249/mo) clients get natural British/Irish/European voice replies at near-zero marginal cost. |

---

## 3. Unit Economics & Margin Model (GBP £)

### Fixed & Variable Cost Structure

| Cost Item | Phase 1 (0–10 Clients) | Phase 2 (10–30 Clients) | Phase 3 (30–100 Clients) |
| :--- | :---: | :---: | :---: |
| **Storefront, Studio & Preview Hosting (Vercel)** | £0 / mo | £0 – £16 / mo (Pro if needed) | £16 / mo |
| **Backend Receptionist + Monitor + Kokoro TTS** | £0 / mo (Local / Free Cloud tiers) | £3.50 / mo (Hetzner CX22 EU VPS, Falkenstein/Helsinki) | £12 / mo (Hetzner CX32 EU VPS) |
| **LLM Inference (Gemini/Groq Free → Mistral/Ollama)** | £0 / mo | £0 – £10 / mo | £15 – £35 / mo |
| **Meta WhatsApp Cloud API (Service Conversations)** | **£0 / mo** *(Meta made user-initiated 24h service conversations FREE unlimited)* | £0 / mo | £0 / mo |
| **Lead Discovery (OSM Overpass + UK Companies House)** | £0 / mo | £0 / mo | £0 / mo |
| **Payment Rails (Bank Transfer + Skrill → Wise/MoR)** | £0 fixed (client covers wire / ~1.5% Skrill FX) | £0 fixed (Wise Business UK Sort Code / SEPA) | ~2–5% variable (Paddle / Stripe) |
| **Total Monthly Fixed Cost** | **£0 / mo** | **~£15 / mo** | **~£65 / mo** |

### Revenue & Gross Margin Forecast

| Client Count | Conservative Mix (70% Starter £149 / 30% Growth £249) | Monthly Recurring Revenue (MRR) | Service 01 CSV Bonus (2 sprints/mo) | Est. Monthly Costs | Net Monthly Profit (Gross Margin) |
| :---: | :--- | :---: | :---: | :---: | :---: |
| **5 Clients** | 4 Starter + 1 Growth | **£845 / mo** | +£320 | £0 – £4 | **£1,161 / mo (~99%)** |
| **10 Clients *(30-Day Goal)*** | 7 Starter + 3 Growth | **£1,790 / mo** | +£320 | £15 | **£2,095 / mo (~99%)** |
| **25 Clients *(Day-90 Goal)*** | 16 Starter + 9 Growth | **£4,625 / mo** | +£480 | £45 | **£5,060 / mo (~99%)** |
| **50 Clients *(Scale)*** | 30 Starter + 20 Growth | **£9,450 / mo** | +£640 | £120 + ~3% MoR | **£9,667 / mo (~96%)** |

*Unit-Economic Discipline:* Onboarding a new trade client takes **~45 minutes** (connect custom domain on Vercel + clone `tenant_config.example.json` + link their Meta WhatsApp Business number). Even at £149/mo, Month 1 yields **~£198/hour effective rate**, and Months 2–12 require **<15 minutes/month** maintenance per client.

---

## 4. Operating Workflow: From Raw Lead to Paid GBP Retainer

Every weekday follows one deterministic loop orchestrated via CLI and `/ops`:

```text
[1. Discover & Score]   npm run agent:leads -- --mode=overpass --city=Manchester
         │              Filters £8k–£400k revenue proxy, checks Companies House Ltd vs Sole Trader
         ▼
[2. Build Previews]     npm run agent:previews
         │              Maps top gap-score leads to tpl-001..tpl-150 -> public/previews/<slug>.json
         ▼
[3. Draft Compliant]    npm run agent:outreach
         │              Writes HITL Facebook/IG/WA DMs + PECR-safe Ltd Emails (blocks Sole Trader email)
         ▼
[4. Execute HITL /ops]  Open http://localhost:5173/ops -> HITL Social Outbox & GDPR
         │              1-click Copy + m.me/ / ig.me/ / mailto: send (15–20/day max per channel)
         ▼
[5. Self-Serve Studio]  Prospect opens /sites/<slug> -> tests AI Chat -> clicks /studio?slug=<slug>
         │              Customizes template & submits Build Brief -> appears in /ops Studio Build Queue
         ▼
[6. Invoice & Go Live]  1-click "Generate GBP Invoice" (£149/£249) -> Bank Transfer or Skrill clears
                        Deploy live site + activate agents/receptionist/ -> Trigger Day-7 £50 Referral Loop
```

---

## 5. 30-Day Sprint Calendar: Path to First 10 Paying Trade Clients (£1,490–£2,490/mo MRR)

**Daily Founder Commitment:** **90–120 minutes/day** (6 days/week) · **£0 Ad Spend**

### Week 1 (Days 1–7): Foundation, First 50 Previews & First 1–2 Clients
| Days | Focus | Exact Daily Outputs | Target Milestone |
| :---: | :--- | :--- | :--- |
| **Days 1–2** | **Launch Readiness & Flagship Assets** | Verify `aivanguardd.com`, `/trades`, `/studio` (150 templates), and `/sites/manchester-boiler-plumbing`, `/sites/dublin-spark-electrical`, `/sites/bristol-apex-roofing` on mobile. Run `npm run ops:server` + `npm run test:agents`. Record Video Scripts #1 & #2 from `docs/MARKETING_CAMPAIGN_KIT.md`. | Live dual-service storefront + 2 vertical Reels ready |
| **Days 3–4** | **Manchester & Leeds Plumbing/Heating Blitz** | Run `agent:leads` on Manchester & Leeds. Generate **25 custom `/sites/<slug>` previews** for high-gap plumbers/heating engineers. Send 15 HITL FB/IG DMs + 10 PECR-compliant Ltd emails/day via `/ops`. Post Video #1 across FB Reels, IG Reels, TikTok, YT Shorts (`Comment 'TRADES'`). | 50 prospects contacted · 5–8 warm conversations |
| **Days 5–7** | **Follow-Ups, Group Authority & Close #1** | Send Day-3 follow-ups to Days 3–4 batch. Post 2 value-first threads in UK Trade FB Groups (*"Dropping 3 free live trade site mockups tonight — comment your trade + town"*). Answer all Comment-to-DM leads within 60 minutes. Run 20 min/day LinkedIn/Reddit for Service 01 (£160 CSV). | **Close Trade Client #1–#2 (£149–£398/mo MRR)** + 1 CSV Sprint (£160) |

### Week 2 (Days 8–14): Multi-Trade Expansion (Electrical & Roofing) → 4 Clients Total
| Days | Focus | Exact Daily Outputs | Target Milestone |
| :---: | :--- | :--- | :--- |
| **Days 8–10** | **Bristol, Birmingham & Dublin Blitz** | Run `agent:leads` on Electrical & Roofing firms in Bristol, Birmingham, and Dublin. Generate **35 fresh previews**. Send 20 HITL social DMs + 12 Ltd emails/day. Cross-post Video #3 (Electrician EICR) & Video #4 (Roofer up a ladder). | 110 cumulative prospects · 10+ Studio Briefs submitted |
| **Days 11–14** | **Case-Study Clip & Referral Ignition** | Record a 35s screen-capture of Client #1's live AI receptionist answering a real test enquiry (anonymized). Launch Day-7 **"Give £50 Off, Get £50 Off"** WhatsApp referral message with Client #1–#2. Run full Day-3 & Day-7 follow-up sweep. | **4 Paying Trade Clients (~£696–£896/mo MRR)** |

### Week 3 (Days 15–21): High-Ticket Trades (HVAC, Solar/EV, Drainage) & Growth Tier Push → 7 Clients Total
| Days | Focus | Exact Daily Outputs | Target Milestone |
| :---: | :--- | :--- | :--- |
| **Days 15–17** | **Growth Tier (£249/mo) Voice-Note Demo Push** | Target HVAC, Solar/EV installers, and 24/7 Drainage firms (higher average job value £600–£4,500). Demo WhatsApp voice-note transcription (`faster-whisper`) + British voice reply (`Kokoro-82M`). Send 20 HITL DMs + 15 Ltd emails/day. | 175 cumulative prospects · 2+ Growth (£249) upgrades/closes |
| **Days 18–21** | **Local Partner Seeding** | Reach out to 15 UK trade bookkeepers, van signwriters, and builders' merchant reps using the Partner Kit in `docs/MARKETING_CAMPAIGN_KIT.md` (offer £50 recurring or £100 flat finder's fee per referred trade). Post 3 Reels/Shorts. | **7 Paying Trade Clients (~£1,143–£1,543/mo MRR)** — **UNLOCKS PHASE 2 WISE/PAYONEER UK SORT CODE!** |

### Week 4 (Days 22–30): Standing Orders, Referral Flywheel & 10-Client Finish Line
| Days | Focus | Exact Daily Outputs | Target Milestone |
| :---: | :--- | :--- | :--- |
| **Days 22–25** | **Payment Rail Upgrade & Referral Harvest** | Apply for Wise Business / Payoneer local **UK GBP Sort Code & Account Number** (eliminates SWIFT friction). Follow up every trade referral from Clients #1–#7. Run 2nd city pass on Glasgow, Sheffield & Cardiff (40 previews). | Faster Payments UK rail live/in progress · 2–3 warm referrals |
| **Days 26–30** | **Month-1 Renewal Proofs & Close #8–#10** | Send Day-25 usage summary + GBP renewal invoices (`AIV-TRD-2026-XXXX`) to Week 1–2 clients showing exact enquiries handled. Sweep all warm Studio Briefs and Comment-to-DM leads from Days 1–25 with a polite end-of-month `£0 setup` close. | **10 Paying Trade Clients (£1,490 – £2,490/mo MRR)** · Churn < 5% |

### 30-Day Funnel Math Check
- **Total Custom Previews Built & Sent:** ~220–250 qualified UK/IE trade leads
- **Preview Open / Engagement Rate (Warm Trojan Horse):** 28–38% (~65–90 opens)
- **Conversation / Studio Customization Rate:** 12–18% (~30–40 warm replies)
- **Close Rate on Warm Conversations (Zero-Setup £149/mo):** 25–33% = **8–12 paying clients**

---

## 6. Pan-European Expansion Matrix (Phased Rollout)

Do **not** translate into 6 languages on Day 1. Dominate English-speaking UK & Ireland first to validate scripts, billing, and retention, then expand strictly by compliance friendliness and English/LLM readiness:

| Phase & Timing | Target Markets | Currency & Billing Rail | Primary Language / HF Model | Outreach Legal Regime | Recommended Entry Verticals |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Wave 1 (Days 1–45)** | **United Kingdom & Ireland** *(Manchester, Leeds, Birmingham, Bristol, Glasgow, Dublin, Cork)* | **GBP (£)** *(EUR note for IE)* · Bank Transfer + Skrill → Wise UK Sort Code | English · `Gemini/Groq` + `Kokoro-82M` (`bf_emma`/`bm_george`) | **UK PECR / Irish ePrivacy:** Corporate Ltd B2B email allowed with GDPR Art. 14 + opt-out; Sole Traders HITL social/inbound only | Plumbing & Heating, Electrical, Roofing, HVAC, Drainage, Locksmiths |
| **Wave 2 (Days 45–90)** | **Benelux** *(Netherlands & Flanders/Belgium)* | **GBP / EUR (€)** via Wise SEPA IBAN | Dutch + high English proficiency · `Mistral-Small-24B` + `Salamandra-7B` | **Strict B2B Relevance:** Opt-out required; high WhatsApp Business adoption (ideal for inbound Reels + HITL WhatsApp/LinkedIn) | Heat Pumps (`Warmtepomp`), Solar/EV, Plumbers (`Loodgieter`), Electricians |
| **Wave 3 (Months 4–6)** | **France** *(Lyon, Toulouse, Bordeaux, Lille, Paris suburbs)* | **EUR (€)** via Wise SEPA IBAN | French · `Mistral-Small-24B` (native French excellence) + `ZONOS3-Mini` | **CNIL B2B Rule:** B2B email allowed to professional addresses if directly relevant to trade role + transparent opt-out | Plombiers-Chauffagistes, Électriciens, Couvreurs, Climatisation |
| **Wave 4 (Months 6+)** | **DACH** *(Germany, Austria, Switzerland)* | **EUR (€) / CHF** via SEPA / Paddle MoR | German · `Mistral-Small-24B` / `Salamandra-7B` | **ZERO Cold Email/Call (UWG §7):** Strictly inbound organic Reels/TikTok, YouTube Shorts, paid Meta Lead Ads (once funded by MRR), and local Handwerk referrals | SHK (Sanitär-Heizung-Klima), Elektro, Dachdecker, Photovoltaik |

---

## 7. Weekly Operating Governance (Kill Switches & Quality Bars)

Review these 5 metrics every Sunday evening inside `/ops` (`Overview & Telemetry` tab):
1. **Preview-to-Reply Rate (< 10%?):** Your opening DM is too long or sounds automated. Cut to <55 words and mention a specific local postcode or review.
2. **Reply-to-Studio/Close Rate (< 20%?):** Payment friction or trust hesitation. Offer a 3-minute WhatsApp voice note from the founder + confirm **£0 setup, cancel anytime** + verify `docs/MARKETING_CAMPAIGN_KIT.md` objection handlers.
3. **Receptionist Latency / Hallucination Audit:** Test 3 live client widgets every Sunday for emergency escalation (gas leak, burst pipe, sparking fuse box) and accurate GBP guide prices.
4. **Compliance Audit:** Confirm `data/suppression.json` is synced, 0 sole traders received automated email, and all Ltd emails carry the GDPR Art. 14 footer.
5. **Dual-Service Balance:** Keep **80% of energy on Trades AI (£149–£249/mo MRR)** and **20% on CSV Sprints (£160 flat)** until Trades MRR crosses **£2,500/mo**.
