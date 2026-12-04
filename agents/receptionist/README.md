# AI Vanguard — $0-Cost Python/FastAPI AI Customer Receptionist

Production-ready 24/7 AI Customer Receptionist starter for paying UK & European blue-collar trades clients (plumbing & heating, electrical, roofing, HVAC, locksmiths). Designed to run at **£0/mo** locally or on a **€4/mo Hetzner EU VPS** (Falkenstein / Helsinki — 100% EU GDPR data residency).

## What It Does
- **$0 Multi-Provider LLM Router (`app/llm_router.py`)**: Automatic failover across Google Gemini Free Tier → Groq Free Tier → OpenRouter Free Tier → Local Ollama (`mistral` / `Salamandra-7B`) → Hugging Face vLLM (`Mistral-Small-24B`) → **Smart Deterministic UK Trade Fallback** (zero API keys needed for offline demos & tests).
- **Double-Booking-Safe SQLite Scheduler (`app/booking.py`)**: Atomic `BEGIN IMMEDIATE` transactions with a partial `UNIQUE` index on `(tenant_id, slot_date, slot_time)` so concurrent WhatsApp + web bookings can never double-book an engineer.
- **GBP (£) Quote Estimator & UK Postcode Check**: Maps plain-English customer descriptions ("combi boiler showing F22 fault in M14") to guide ranges in `£`, verifies postcode coverage, and shows live open slots.
- **Emergency Safety Triage & Owner Escalation**: Immediately catches **gas leaks**, **carbon monoxide alarms**, **burst pipes / flooding**, **electrical sparks / burning smells**, and **active roof leaks** — responds with actionable UK safety steps (e.g., `0800 111 999`, stopcock shutoff, consumer unit isolation) and dispatches/logs an instant WhatsApp alert to `escalation_phone`.
- **UK GDPR / PECR Opt-Out Compliance**: Word-boundary-safe `STOP` / `UNSUBSCRIBE` detection (never false-triggers on words like "stopcock"), adds contacts to the SQLite `suppressions` table, and halts automated replies unless the customer explicitly replies `START`.
- **Open-Weight Hugging Face Voice Pipeline (`app/voice_pipeline.py`)**:
  - **STT**: Local `faster-whisper` (`openai/whisper-large-v3-turbo` / `base.en`, `int8` CPU) + Groq Free Whisper API + ready HTTP hooks for `nvidia/parakeet-tdt-0.6b` (`PARAKEET_API_URL`) and `Qwen/Qwen3-ASR-1.7B` (`QWEN_ASR_API_URL`).
  - **TTS**: Local Apache 2.0 `Kokoro-82M` (`kokoro-fastapi` `/v1/audio/speech`, British voice `bf_emma`) + ready hook for `Zyphra/ZONOS3-Mini` (`ZONOS_BASE_URL`).
  - Gracefully degrades if optional ML audio packages aren't installed.
- **Meta WhatsApp Cloud API + 24h Service Window**: Implements `GET /webhook` verification challenge and `POST /webhook` inbound text + audio voice-note handling with 24-hour customer service window tracking.
- **Founder `/ops` Telemetry Bridge**: Automatically pushes live inquiries, bookings, emergency escalations, and opt-outs to `MONITOR_API_URL` (`http://localhost:4310/api/events`) without ever blocking customer responses if the monitor server is offline.

---

## Quick Start (Local Python)

```bash
cd agents/receptionist
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Verify health:
```bash
curl http://localhost:8000/health
```

Test a live web-widget chat (works offline with zero API keys):
```bash
curl -X POST http://localhost:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"sender_id": "web-001", "message": "My combi boiler stopped heating in M14, how much to fix?", "customer_name": "Dave"}'
```

---

## Deploy on Local Docker or €4/mo Hetzner EU VPS

1. Copy `tenant_config.example.json` to `tenant_config.json` and customize the client's business name, Gas Safe / NICEIC accreditations, postcodes, GBP (`£`) rates, and `escalation_phone`.
2. Create `.env` with any free API keys you want (all optional):
   ```env
   TENANT_CONFIG_PATH=/app/tenant_config.example.json
   GEMINI_API_KEY=
   GROQ_API_KEY=
   OPENROUTER_API_KEY=
   HF_TOKEN=
   WHATSAPP_VERIFY_TOKEN=aivanguard-verify-token
   WHATSAPP_ACCESS_TOKEN=
   WHATSAPP_PHONE_NUMBER_ID=
   MONITOR_API_URL=http://host.docker.internal:4310/api/events
   ```
3. Launch the stack:
   ```bash
   # Core lightweight receptionist (~120MB RAM)
   docker compose up -d --build

   # Core + local Apache 2.0 Kokoro-82M voice replies
   docker compose --profile voice up -d --build

   # Full EU-sovereign local stack (Receptionist + Kokoro-82M + Ollama)
   docker compose --profile voice --profile local-llm up -d --build
   docker exec -it aiv-ollama ollama pull mistral
   ```

---

## API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health status, provider readiness & metrics (polled by `server/monitor-api.mjs`) |
| `GET` | `/webhook` | Meta WhatsApp Cloud API verification challenge (`hub.mode`, `hub.verify_token`, `hub.challenge`) |
| `POST` | `/webhook` | Meta WhatsApp Cloud API inbound text & audio voice-note handler |
| `POST` | `/api/chat` | Web widget chat endpoint (CORS-enabled for `TradeChatWidget.jsx`) |
| `GET` | `/api/bookings` | List bookings (filter by `?date=YYYY-MM-DD&status=confirmed`, returns `available_slots`) |
| `POST` | `/api/bookings` | Create double-booking-safe appointment (`201` Created or `409` Conflict with alternatives) |
| `GET` | `/api/escalations` | Inspect logged emergency escalations dispatched to the business owner |
| `GET` | `/api/suppressions` | Inspect GDPR/PECR opt-out suppression list |

---

## Running the Test Suite

From the repository root:
```bash
python -m unittest discover -s agents/receptionist/tests -v
```
Or from `agents/receptionist/`:
```bash
python -m unittest discover -s tests -v
```
