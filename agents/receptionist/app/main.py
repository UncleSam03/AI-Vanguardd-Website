"""FastAPI AI Customer Receptionist & standalone ReceptionistEngine.

Core `ReceptionistEngine` has zero web-framework dependencies and is directly
testable with Python's standard library `unittest`. FastAPI is imported lazily
so the HTTP service runs cleanly when FastAPI/Uvicorn are installed without
breaking offline or minimal-environment tests.
"""

from __future__ import annotations

import base64
import json
import time
import urllib.error
import urllib.request
from datetime import timedelta
from typing import Any, Callable, Dict, List, Optional

from . import __version__
from .booking import (
    BookingManager,
    SlotUnavailableError,
    detect_emergency,
    estimate_quote_gbp,
    extract_requested_slot,
    is_opt_in_message,
    is_opt_out_message,
    utc_now,
    utc_now_iso,
)
from .config import Settings, TenantConfig, load_tenant_config
from .llm_router import LLMRouter
from .voice_pipeline import VoicePipeline


TelemetryEmitter = Callable[[Dict[str, Any]], None]
MediaFetcher = Callable[[str], Optional[bytes]]


def _build_default_telemetry_emitter(settings: Settings) -> TelemetryEmitter:
    def _emit(event: Dict[str, Any]) -> None:
        if not settings.monitor_telemetry_enabled or not settings.monitor_api_url:
            return
        try:
            body = json.dumps(event).encode("utf-8")
            req = urllib.request.Request(
                settings.monitor_api_url,
                data=body,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=0.6):
                pass
        except Exception:
            # Fire-and-forget: never fail a customer message if /ops monitor is offline
            return

    return _emit


class ReceptionistEngine:
    """Orchestrates chat, WhatsApp webhooks, voice notes, GBP quotes, bookings & escalations."""

    def __init__(
        self,
        settings: Optional[Settings] = None,
        tenant_config: Optional[TenantConfig] = None,
        booking_manager: Optional[BookingManager] = None,
        llm_router: Optional[LLMRouter] = None,
        voice_pipeline: Optional[VoicePipeline] = None,
        telemetry_emitter: Optional[TelemetryEmitter] = None,
        media_fetcher: Optional[MediaFetcher] = None,
    ):
        self.settings = settings or Settings.from_env()
        self.tenant_config = tenant_config or load_tenant_config(
            self.settings.tenant_config_path
        )
        self.booking_manager = booking_manager or BookingManager(
            self.settings.database_path, self.tenant_config
        )
        self.llm_router = llm_router or LLMRouter(self.settings, self.tenant_config)
        self.voice_pipeline = voice_pipeline or VoicePipeline(self.settings)
        self._emit_telemetry = telemetry_emitter or _build_default_telemetry_emitter(
            self.settings
        )
        self._media_fetcher = media_fetcher or self._download_whatsapp_media
        self._started_at = time.monotonic()

    def _push_event(
        self,
        event_type: str,
        summary: str,
        *,
        severity: str = "info",
        meta: Optional[Dict[str, Any]] = None,
    ) -> None:
        payload = {
            "type": event_type,
            "source": "python-receptionist",
            "tenantId": self.tenant_config.tenant_id,
            "businessName": self.tenant_config.business_name,
            "severity": severity,
            "summary": summary,
            "message": summary,
            "meta": meta or {},
            "timestamp": utc_now_iso(),
        }
        try:
            self._emit_telemetry(payload)
        except Exception:
            return

    # ------------------------------------------------------------------
    # Health & Telemetry
    # ------------------------------------------------------------------
    def get_health(self) -> Dict[str, Any]:
        counts = self.booking_manager.get_counts()
        return {
            "status": "ok",
            "service": "ai-vanguard-receptionist",
            "version": __version__,
            "uptime_seconds": round(time.monotonic() - self._started_at, 2),
            "tenant": {
                "id": self.tenant_config.tenant_id,
                "business_name": self.tenant_config.business_name,
                "trade": self.tenant_config.trade,
                "city": self.tenant_config.city,
                "currency": self.tenant_config.currency,
                "currency_symbol": self.tenant_config.currency_symbol,
            },
            "llm_providers": self.llm_router.get_status(),
            "voice_capabilities": self.voice_pipeline.get_capabilities(),
            "metrics": counts,
            "timestamp": utc_now_iso(),
        }

    # ------------------------------------------------------------------
    # Core Message Handler (Web Widget + WhatsApp Text/Voice)
    # ------------------------------------------------------------------
    def handle_message(
        self,
        *,
        sender_id: str,
        text: str,
        channel: str = "web",
        customer_name: Optional[str] = None,
        postcode: Optional[str] = None,
        preferred_date: Optional[str] = None,
        preferred_time: Optional[str] = None,
        generate_voice_reply: bool = False,
    ) -> Dict[str, Any]:
        """Process an inbound customer message end-to-end."""
        clean_text = (text or "").strip()
        contact = (sender_id or "web-visitor").strip()

        # 1. GDPR / UK PECR Opt-Out Suppression Handling
        if is_opt_out_message(clean_text):
            record = self.booking_manager.suppress_contact(
                contact, channel=channel, reason="USER_STOP", raw_message=clean_text
            )
            self._push_event(
                "gdpr_opt_out",
                f"Contact {record['contact_key']} opted out via {channel}",
                severity="warning",
                meta=record,
            )
            return {
                "reply": (
                    f"You have been opted out of messages from {self.tenant_config.business_name} "
                    "and added to our GDPR suppression list. You will not receive further automated "
                    "messages. Reply START if you ever wish to message us again."
                ),
                "provider": "compliance_guard",
                "model": "gdpr-opt-out",
                "channel": channel,
                "suppressed": True,
                "opt_out_action": "suppressed_now",
                "urgency": "standard",
                "emergency": None,
                "quote_gbp": None,
                "booking": None,
                "available_slots": [],
            }

        if self.booking_manager.is_suppressed(contact):
            if is_opt_in_message(clean_text):
                self.booking_manager.unsuppress_contact(contact)
                self._push_event(
                    "gdpr_opt_in",
                    f"Contact {contact} explicitly re-opted in via START",
                    severity="info",
                    meta={"contact": contact, "channel": channel},
                )
                return {
                    "reply": (
                        f"Welcome back! You've re-enabled messages with {self.tenant_config.business_name}. "
                        "How can we help today?"
                    ),
                    "provider": "compliance_guard",
                    "model": "gdpr-opt-in",
                    "channel": channel,
                    "suppressed": False,
                    "opt_out_action": "resubscribed",
                    "urgency": "standard",
                    "emergency": None,
                    "quote_gbp": None,
                    "booking": None,
                    "available_slots": [],
                }

            # Already suppressed: do NOT send automated marketing/replies or book appointments
            return {
                "reply": "",
                "provider": "compliance_guard",
                "model": "gdpr-suppressed",
                "channel": channel,
                "suppressed": True,
                "opt_out_action": "already_suppressed",
                "urgency": "standard",
                "emergency": None,
                "quote_gbp": None,
                "booking": None,
                "available_slots": [],
            }

        # 2. Record inbound timestamp (Meta WhatsApp 24-hour Customer Service Window)
        self.booking_manager.record_inbound_message(
            contact,
            channel=channel,
            context_update={
                "last_text": clean_text[:200],
                "customer_name": customer_name or "",
            },
        )
        within_window = self.booking_manager.is_within_service_window(
            contact, window_hours=self.settings.whatsapp_service_window_hours
        )

        # 3. Emergency Escalation Detection (gas leak, burst pipe, sparks/burning, active roof leak)
        emergency = detect_emergency(clean_text, self.tenant_config)
        quote = estimate_quote_gbp(
            clean_text,
            self.tenant_config,
            is_emergency=emergency.is_emergency,
            explicit_postcode=postcode,
        )

        if emergency.is_emergency:
            dispatch_status = self._dispatch_owner_whatsapp_alert(
                emergency.owner_alert_text, customer_contact=contact
            )
            esc_record = self.booking_manager.record_escalation(
                customer_contact=contact,
                assessment=emergency,
                message=clean_text,
                dispatch_status=dispatch_status,
            )
            self._push_event(
                "emergency_escalation",
                f"EMERGENCY ({emergency.category}): Escalated to owner {self.tenant_config.escalation_phone}",
                severity="critical",
                meta={
                    "escalation_id": esc_record["id"],
                    "category": emergency.category,
                    "severity": emergency.severity,
                    "postcode": quote.postcode,
                    "owner_target_phone": self.tenant_config.escalation_phone,
                    "channel": channel,
                },
            )

            sym = self.tenant_config.currency_symbol
            reply = (
                f"{emergency.safety_advice}\n\n"
                f"I have flagged this as a {emergency.severity.upper()} emergency and sent an "
                f"immediate WhatsApp alert to our on-call engineer ({self.tenant_config.business_name}, "
                f"Ref: {esc_record['id']}). Emergency callout guide rate is "
                f"{sym}{self.tenant_config.callout_emergency_gbp}. Please reply with your full "
                "address and postcode so they can head straight to you."
            )
            voice_meta = self._maybe_synthesize(reply, generate_voice_reply)
            return {
                "reply": reply,
                "provider": "emergency_escalation",
                "model": f"safety-triage-{emergency.category}",
                "channel": channel,
                "suppressed": False,
                "urgency": "emergency",
                "within_24h_window": within_window,
                "emergency": {
                    **emergency.to_dict(),
                    "escalation_id": esc_record["id"],
                    "owner_target_phone": self.tenant_config.escalation_phone,
                    "dispatch_status": dispatch_status,
                },
                "quote_gbp": quote.to_dict(),
                "booking": None,
                "available_slots": self.booking_manager.get_available_slots(
                    utc_now().date().isoformat()
                ),
                "voice_reply": voice_meta,
            }

        # 4. Standard / Urgent Slot Check & Direct Booking Attempt
        default_date = (utc_now().date() + timedelta(days=1)).isoformat()
        req_date, req_time = extract_requested_slot(
            clean_text,
            explicit_date=preferred_date,
            explicit_time=preferred_time,
        )
        target_date = req_date or default_date
        available_slots = self.booking_manager.get_available_slots(target_date)

        booking_dict: Optional[Dict[str, Any]] = None
        slot_conflict: Optional[Dict[str, Any]] = None

        wants_booking = bool(
            (req_date and req_time)
            and (
                preferred_date
                or preferred_time
                or any(
                    word in clean_text.lower()
                    for word in ("book", "slot", "appointment", "confirm", "schedule", "come at")
                )
            )
        )

        if wants_booking and req_date and req_time:
            try:
                created = self.booking_manager.create_booking(
                    customer_name=customer_name or "Trade Customer",
                    customer_phone=contact,
                    slot_date=req_date,
                    slot_time=req_time,
                    service_type=quote.service_name,
                    issue_summary=clean_text,
                    postcode=quote.postcode,
                    estimated_min_gbp=quote.min_gbp,
                    estimated_max_gbp=quote.max_gbp,
                    urgency="standard",
                    channel=channel,
                )
                booking_dict = created.to_dict()
                available_slots = self.booking_manager.get_available_slots(req_date)
                self._push_event(
                    "booking_created",
                    f"New {created.service_type} booked for {created.slot_date} {created.slot_time} "
                    f"({self.tenant_config.currency_symbol}{quote.min_gbp}-{self.tenant_config.currency_symbol}{quote.max_gbp})",
                    severity="success",
                    meta=booking_dict,
                )
            except SlotUnavailableError as err:
                slot_conflict = {
                    "slot_date": err.slot_date,
                    "slot_time": err.slot_time,
                    "suggested_slots": err.suggested_slots,
                }
                available_slots = err.suggested_slots

        # 5. Generate Reply via $0 Multi-Provider LLM Router (falls back to offline trade rules)
        llm_context = {
            "quote": quote.to_dict(),
            "slot_date": target_date,
            "available_slots": available_slots,
            "booking": booking_dict,
            "slot_conflict": slot_conflict,
        }
        llm_result = self.llm_router.generate(clean_text, context=llm_context)

        self.booking_manager.record_outbound_message(contact)
        self._push_event(
            "receptionist_inquiry",
            f"Handled {channel} inquiry via {llm_result.provider} ({quote.service_name})",
            severity="info",
            meta={
                "channel": channel,
                "provider": llm_result.provider,
                "service": quote.service_name,
                "quote_range": quote.formatted_range(),
                "postcode": quote.postcode,
                "booked": booking_dict is not None,
            },
        )

        voice_meta = self._maybe_synthesize(llm_result.text, generate_voice_reply)
        return {
            "reply": llm_result.text,
            "provider": llm_result.provider,
            "model": llm_result.model,
            "fallback_used": llm_result.fallback_used,
            "channel": channel,
            "suppressed": False,
            "urgency": "standard",
            "within_24h_window": within_window,
            "emergency": None,
            "quote_gbp": quote.to_dict(),
            "booking": booking_dict,
            "slot_conflict": slot_conflict,
            "slot_date": target_date,
            "available_slots": available_slots,
            "voice_reply": voice_meta,
        }

    def _maybe_synthesize(
        self, text: str, generate_voice_reply: bool
    ) -> Optional[Dict[str, Any]]:
        if not generate_voice_reply:
            return None
        res = self.voice_pipeline.synthesize_speech(text)
        meta = res.to_metadata()
        if res.ok and res.audio_bytes:
            meta["audio_base64"] = base64.b64encode(res.audio_bytes).decode("ascii")
        return meta

    # ------------------------------------------------------------------
    # Meta WhatsApp Cloud API Webhook Verification & Inbound Processing
    # ------------------------------------------------------------------
    def verify_whatsapp_webhook(
        self,
        mode: Optional[str],
        verify_token: Optional[str],
        challenge: Optional[str],
    ) -> Optional[str]:
        """Validate Meta WhatsApp Cloud API GET /webhook subscription challenge."""
        if (
            mode == "subscribe"
            and verify_token
            and verify_token == self.settings.whatsapp_verify_token
            and challenge is not None
        ):
            return challenge
        return None

    def handle_whatsapp_webhook(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Handle inbound Meta WhatsApp Cloud API text and voice-note webhook events."""
        results: List[Dict[str, Any]] = []
        entries = payload.get("entry") or []

        for entry in entries:
            for change in entry.get("changes") or []:
                value = change.get("value") or {}
                contacts_map: Dict[str, str] = {}
                for c in value.get("contacts") or []:
                    wa_id = c.get("wa_id")
                    name = (c.get("profile") or {}).get("name")
                    if wa_id and name:
                        contacts_map[wa_id] = name

                for msg in value.get("messages") or []:
                    sender = str(msg.get("from") or "").strip()
                    msg_type = str(msg.get("type") or "text")
                    customer_name = contacts_map.get(sender)
                    transcript_info: Optional[Dict[str, Any]] = None
                    inbound_text = ""

                    if msg_type == "text":
                        inbound_text = str((msg.get("text") or {}).get("body") or "")
                    elif msg_type == "audio":
                        audio_obj = msg.get("audio") or {}
                        media_id = str(audio_obj.get("id") or "")
                        mime_type = str(audio_obj.get("mime_type") or "audio/ogg")
                        inline_b64 = audio_obj.get("mock_audio_base64")
                        audio_bytes: Optional[bytes] = None
                        if inline_b64:
                            audio_bytes = base64.b64decode(inline_b64)
                        elif media_id:
                            audio_bytes = self._media_fetcher(media_id)

                        if audio_bytes:
                            stt = self.voice_pipeline.transcribe_audio(
                                audio_bytes, filename=f"{media_id or 'voice'}.ogg", mime_type=mime_type
                            )
                            transcript_info = stt.to_dict()
                            if stt.ok:
                                inbound_text = stt.text
                        if not inbound_text:
                            # Graceful voice-note fallback when STT backend/audio isn't available
                            self.booking_manager.record_inbound_message(
                                sender, channel="whatsapp"
                            )
                            fallback_msg = (
                                f"Thanks for sending a voice note to {self.tenant_config.business_name}! "
                                "Our voice transcription is temporarily busy — could you send a quick "
                                "text with the job details and your postcode so we can sort you out right away?"
                            )
                            dispatch = self._send_whatsapp_text(sender, fallback_msg)
                            results.append(
                                {
                                    "sender": sender,
                                    "message_type": "audio",
                                    "transcription": transcript_info,
                                    "reply": fallback_msg,
                                    "outbound_dispatch": dispatch,
                                }
                            )
                            continue
                    else:
                        inbound_text = f"[{msg_type} message received]"

                    handled = self.handle_message(
                        sender_id=sender,
                        text=inbound_text,
                        channel="whatsapp",
                        customer_name=customer_name,
                    )

                    outbound_dispatch = {"status": "suppressed_no_send"}
                    if handled.get("reply") and (
                        not handled.get("suppressed")
                        or handled.get("opt_out_action") == "suppressed_now"
                    ):
                        # Enforce Meta 24-hour customer service window on free-form replies
                        if (
                            handled.get("opt_out_action") == "suppressed_now"
                            or self.booking_manager.is_within_service_window(
                                sender,
                                window_hours=self.settings.whatsapp_service_window_hours,
                            )
                        ):
                            outbound_dispatch = self._send_whatsapp_text(
                                sender, handled["reply"]
                            )
                        else:
                            outbound_dispatch = {
                                "status": "blocked_outside_24h_window",
                                "note": "Requires pre-approved Meta template message.",
                            }

                    results.append(
                        {
                            "sender": sender,
                            "message_type": msg_type,
                            "transcription": transcript_info,
                            "result": handled,
                            "outbound_dispatch": outbound_dispatch,
                        }
                    )

        return {"status": "processed", "processed_count": len(results), "results": results}

    def _download_whatsapp_media(self, media_id: str) -> Optional[bytes]:
        if not self.settings.whatsapp_access_token or not media_id:
            return None
        headers = {"Authorization": f"Bearer {self.settings.whatsapp_access_token}"}
        meta_url = (
            f"https://graph.facebook.com/{self.settings.whatsapp_graph_version}/{media_id}"
        )
        try:
            req = urllib.request.Request(meta_url, headers=headers, method="GET")
            with urllib.request.urlopen(req, timeout=8.0) as resp:
                info = json.loads(resp.read().decode("utf-8"))
            dl_url = info.get("url")
            if not dl_url:
                return None
            dl_req = urllib.request.Request(dl_url, headers=headers, method="GET")
            with urllib.request.urlopen(dl_req, timeout=12.0) as resp:
                return resp.read()
        except Exception:
            return None

    def _send_whatsapp_text(self, recipient: str, body_text: str) -> Dict[str, Any]:
        if not (
            self.settings.whatsapp_access_token
            and self.settings.whatsapp_phone_number_id
        ):
            return {"status": "dry_run_logged", "recipient": recipient}

        url = (
            f"https://graph.facebook.com/{self.settings.whatsapp_graph_version}/"
            f"{self.settings.whatsapp_phone_number_id}/messages"
        )
        payload = {
            "messaging_product": "whatsapp",
            "to": recipient,
            "type": "text",
            "text": {"preview_url": False, "body": body_text[:4096]},
        }
        try:
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {self.settings.whatsapp_access_token}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8.0) as resp:
                return {"status": "sent", "http_status": resp.status}
        except Exception as exc:
            return {"status": "failed", "error": str(exc)}

    def _dispatch_owner_whatsapp_alert(
        self, alert_text: str, customer_contact: str
    ) -> str:
        full_alert = f"{alert_text}\nCustomer contact: {customer_contact}"
        res = self._send_whatsapp_text(self.tenant_config.escalation_phone, full_alert)
        if res.get("status") == "sent":
            return "sent"
        if res.get("status") == "failed":
            return "failed"
        return "logged"


# ---------------------------------------------------------------------------
# FastAPI Application Factory (gracefully optional when FastAPI isn't installed)
# ---------------------------------------------------------------------------
try:
    from fastapi import FastAPI, HTTPException, Query, Request
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import PlainTextResponse
    from pydantic import BaseModel, Field

    class ChatRequest(BaseModel):
        message: str = Field(..., min_length=1, max_length=2000)
        sender_id: Optional[str] = Field(default=None)
        session_id: Optional[str] = Field(default=None)
        customer_name: Optional[str] = Field(default=None)
        postcode: Optional[str] = Field(default=None)
        preferred_date: Optional[str] = Field(default=None)
        preferred_time: Optional[str] = Field(default=None)
        voice_reply: bool = Field(default=False)

    class BookingCreateRequest(BaseModel):
        customer_name: str = Field(..., min_length=1, max_length=120)
        customer_phone: str = Field(..., min_length=4, max_length=40)
        customer_email: Optional[str] = Field(default=None)
        postcode: Optional[str] = Field(default=None)
        service_type: str = Field(..., min_length=2, max_length=160)
        issue_summary: str = Field(default="")
        slot_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
        slot_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
        urgency: str = Field(default="standard")
        channel: str = Field(default="web")

    _HAS_FASTAPI = True
except ImportError:
    _HAS_FASTAPI = False


def create_app(engine: Optional[ReceptionistEngine] = None) -> Any:
    """Create the FastAPI application bound to a ReceptionistEngine instance."""
    if not _HAS_FASTAPI:
        raise ImportError("FastAPI is not installed. Run `pip install -r requirements.txt`.")

    active_engine = engine or ReceptionistEngine()

    app = FastAPI(
        title="AI Vanguard $0-Cost Trade Receptionist API",
        version=__version__,
        description=(
            "24/7 UK/EU Blue-Collar Trades AI Receptionist with $0 multi-provider LLM routing, "
            "open-weight voice notes, double-booking-safe SQLite scheduling, GBP (£) quoting, "
            "emergency escalation, and UK GDPR/PECR compliance."
        ),
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=active_engine.settings.cors_origins,
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.state.engine = active_engine

    @app.get("/health")
    def health() -> Dict[str, Any]:
        return active_engine.get_health()

    @app.get("/webhook")
    def verify_webhook(
        hub_mode: Optional[str] = Query(default=None, alias="hub.mode"),
        hub_verify_token: Optional[str] = Query(default=None, alias="hub.verify_token"),
        hub_challenge: Optional[str] = Query(default=None, alias="hub.challenge"),
    ) -> PlainTextResponse:
        challenge = active_engine.verify_whatsapp_webhook(
            hub_mode, hub_verify_token, hub_challenge
        )
        if challenge is None:
            raise HTTPException(status_code=403, detail="Invalid WhatsApp verify token")
        return PlainTextResponse(content=challenge, status_code=200)

    @app.post("/webhook")
    async def receive_whatsapp_webhook(request: Request) -> Dict[str, Any]:
        payload = await request.json()
        return active_engine.handle_whatsapp_webhook(payload)

    @app.post("/api/chat")
    def api_chat(body: ChatRequest) -> Dict[str, Any]:
        sender = body.sender_id or body.session_id or "web-widget-visitor"
        return active_engine.handle_message(
            sender_id=sender,
            text=body.message,
            channel="web",
            customer_name=body.customer_name,
            postcode=body.postcode,
            preferred_date=body.preferred_date,
            preferred_time=body.preferred_time,
            generate_voice_reply=body.voice_reply,
        )

    @app.get("/api/bookings")
    def list_bookings(
        slot_date: Optional[str] = Query(default=None, alias="date"),
        status: Optional[str] = Query(default=None),
    ) -> Dict[str, Any]:
        records = active_engine.booking_manager.list_bookings(
            slot_date=slot_date, status=status
        )
        response: Dict[str, Any] = {
            "tenant_id": active_engine.tenant_config.tenant_id,
            "currency": active_engine.tenant_config.currency,
            "count": len(records),
            "bookings": [r.to_dict() for r in records],
        }
        if slot_date:
            response["available_slots"] = active_engine.booking_manager.get_available_slots(
                slot_date
            )
        return response

    @app.post("/api/bookings", status_code=201)
    def create_booking(body: BookingCreateRequest) -> Dict[str, Any]:
        quote = estimate_quote_gbp(
            f"{body.service_type} {body.issue_summary}",
            active_engine.tenant_config,
            is_emergency=(body.urgency == "emergency"),
            explicit_postcode=body.postcode,
        )
        try:
            record = active_engine.booking_manager.create_booking(
                customer_name=body.customer_name,
                customer_phone=body.customer_phone,
                customer_email=body.customer_email,
                postcode=quote.postcode or body.postcode,
                service_type=body.service_type,
                issue_summary=body.issue_summary,
                slot_date=body.slot_date,
                slot_time=body.slot_time,
                estimated_min_gbp=quote.min_gbp,
                estimated_max_gbp=quote.max_gbp,
                urgency=body.urgency,
                channel=body.channel,
            )
        except SlotUnavailableError as err:
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "slot_unavailable",
                    "message": str(err),
                    "slot_date": err.slot_date,
                    "slot_time": err.slot_time,
                    "suggested_slots": err.suggested_slots,
                },
            )
        active_engine._push_event(
            "booking_created",
            f"API booking {record.id} for {record.service_type} on {record.slot_date} {record.slot_time}",
            severity="success",
            meta=record.to_dict(),
        )
        return {"status": "confirmed", "booking": record.to_dict()}

    @app.get("/api/escalations")
    def list_escalations() -> Dict[str, Any]:
        items = active_engine.booking_manager.list_escalations()
        return {"count": len(items), "escalations": items}

    @app.get("/api/suppressions")
    def list_suppressions() -> Dict[str, Any]:
        items = active_engine.booking_manager.list_suppressions()
        return {"count": len(items), "suppressions": items}

    return app


app = create_app() if _HAS_FASTAPI else None
