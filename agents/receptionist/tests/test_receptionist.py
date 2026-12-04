"""Comprehensive unit & integration test suite for the $0-Cost AI Trade Receptionist.

Runs cleanly with Python's standard library `unittest` from either the repo root:
    python -m unittest discover -s agents/receptionist/tests -v
or the receptionist directory:
    python -m unittest discover -s tests -v
"""

from __future__ import annotations

import base64
import json
import sys
import tempfile
import threading
import unittest
from datetime import timedelta
from pathlib import Path
from typing import Any, Dict, List, Tuple

# Ensure `agents/receptionist` is importable regardless of current working directory
RECEPTIONIST_ROOT = Path(__file__).resolve().parent.parent
if str(RECEPTIONIST_ROOT) not in sys.path:
    sys.path.insert(0, str(RECEPTIONIST_ROOT))

from app.booking import (  # noqa: E402
    BookingManager,
    SlotUnavailableError,
    detect_emergency,
    estimate_quote_gbp,
    is_opt_out_message,
    utc_now,
)
from app.config import DEFAULT_TENANT_CONFIG_PATH, Settings, load_tenant_config  # noqa: E402
from app.llm_router import LLMRouter  # noqa: E402
from app.main import ReceptionistEngine, create_app  # noqa: E402
from app.voice_pipeline import VoicePipeline  # noqa: E402

try:
    from fastapi.testclient import TestClient

    HAS_FASTAPI = True
except ImportError:
    HAS_FASTAPI = False


def _make_offline_settings(db_path: str = ":memory:") -> Settings:
    return Settings(
        tenant_config_path=DEFAULT_TENANT_CONFIG_PATH,
        database_path=db_path,
        monitor_telemetry_enabled=False,
        gemini_api_key="",
        groq_api_key="",
        openrouter_api_key="",
        ollama_enabled=False,
        hf_token="",
        llm_offline_only=True,
        stt_backend="disabled",
        tts_backend="disabled",
        whatsapp_verify_token="test-verify-secret-123",
        whatsapp_access_token="",
        whatsapp_phone_number_id="",
    )


class TestBookingAndQuotes(unittest.TestCase):
    def setUp(self) -> None:
        self.tenant = load_tenant_config(DEFAULT_TENANT_CONFIG_PATH)
        self.manager = BookingManager(":memory:", self.tenant)

    def tearDown(self) -> None:
        self.manager.close()

    def test_gbp_quote_estimation_and_postcode_coverage(self) -> None:
        q_in = estimate_quote_gbp(
            "My combi boiler has no hot water in M14 5AB",
            self.tenant,
        )
        self.assertEqual(q_in.currency, "GBP")
        self.assertEqual(q_in.currency_symbol, "£")
        self.assertEqual(q_in.service_id, "boiler-repair")
        self.assertGreaterEqual(q_in.min_gbp, 75)
        self.assertEqual(q_in.postcode, "M14 5AB")
        self.assertTrue(q_in.in_service_area)

        q_out = estimate_quote_gbp(
            "Need an annual boiler service at SW1A 1AA",
            self.tenant,
        )
        self.assertEqual(q_out.service_id, "boiler-service")
        self.assertEqual(q_out.postcode, "SW1A 1AA")
        self.assertFalse(q_out.in_service_area)

    def test_create_list_cancel_and_rebook_slot(self) -> None:
        slot_date = "2026-12-10"
        booking = self.manager.create_booking(
            customer_name="Claire Davies",
            customer_phone="+447700900111",
            slot_date=slot_date,
            slot_time="10:00",
            service_type="Annual Boiler Service",
            postcode="M20",
            estimated_min_gbp=85,
            estimated_max_gbp=110,
        )
        self.assertTrue(booking.id.startswith("BK-"))
        self.assertNotIn("10:00", self.manager.get_available_slots(slot_date))

        # Sequential double-booking raises SlotUnavailableError with alternatives
        with self.assertRaises(SlotUnavailableError) as ctx:
            self.manager.create_booking(
                customer_name="Another Caller",
                customer_phone="+447700900222",
                slot_date=slot_date,
                slot_time="10:00",
                service_type="Boiler Repair",
            )
        self.assertIn("09:00", ctx.exception.suggested_slots)
        self.assertNotIn("10:00", ctx.exception.suggested_slots)

        # Cancelling frees the slot for a new customer
        self.assertTrue(self.manager.cancel_booking(booking.id))
        self.assertIn("10:00", self.manager.get_available_slots(slot_date))

        rebooked = self.manager.create_booking(
            customer_name="Another Caller",
            customer_phone="+447700900222",
            slot_date=slot_date,
            slot_time="10:00",
            service_type="Boiler Repair",
        )
        self.assertEqual(rebooked.status, "confirmed")

    def test_double_booking_concurrent_race_prevention(self) -> None:
        """8 concurrent threads race to book the exact same SQLite slot: strictly 1 wins."""
        with tempfile.TemporaryDirectory() as tmpdir:
            db_file = str(Path(tmpdir) / "race_test.db")
            race_manager = BookingManager(db_file, self.tenant)
            barrier = threading.Barrier(8)
            successes: List[str] = []
            conflicts: List[str] = []
            unexpected: List[Exception] = []
            lock = threading.Lock()

            def worker(idx: int) -> None:
                try:
                    barrier.wait()
                    rec = race_manager.create_booking(
                        customer_name=f"Caller {idx}",
                        customer_phone=f"+44770090010{idx}",
                        slot_date="2026-12-15",
                        slot_time="14:00",
                        service_type="Boiler Breakdown & Diagnostic Repair",
                    )
                    with lock:
                        successes.append(rec.id)
                except SlotUnavailableError as err:
                    with lock:
                        conflicts.append(str(err))
                except Exception as exc:
                    with lock:
                        unexpected.append(exc)

            threads = [threading.Thread(target=worker, args=(i,)) for i in range(8)]
            for t in threads:
                t.start()
            for t in threads:
                t.join()

            self.assertEqual(unexpected, [], f"Unexpected errors: {unexpected}")
            self.assertEqual(len(successes), 1)
            self.assertEqual(len(conflicts), 7)
            self.assertEqual(len(race_manager.list_bookings(slot_date="2026-12-15")), 1)


class TestEmergencyAndGDPR(unittest.TestCase):
    def setUp(self) -> None:
        self.events: List[Dict[str, Any]] = []
        self.settings = _make_offline_settings(":memory:")
        self.tenant = load_tenant_config(DEFAULT_TENANT_CONFIG_PATH)
        self.engine = ReceptionistEngine(
            settings=self.settings,
            tenant_config=self.tenant,
            telemetry_emitter=self.events.append,
        )

    def tearDown(self) -> None:
        self.engine.booking_manager.close()

    def test_emergency_gas_leak_escalation(self) -> None:
        res = self.engine.handle_message(
            sender_id="+447700900333",
            text="Help! I can smell gas near the boiler in M20!",
            channel="whatsapp",
        )
        self.assertEqual(res["urgency"], "emergency")
        self.assertEqual(res["emergency"]["category"], "gas_leak")
        self.assertEqual(res["emergency"]["severity"], "critical")
        self.assertIn("0800 111 999", res["reply"])
        self.assertEqual(
            res["emergency"]["owner_target_phone"], self.tenant.escalation_phone
        )

        escalations = self.engine.booking_manager.list_escalations()
        self.assertEqual(len(escalations), 1)
        self.assertEqual(escalations[0]["category"], "gas_leak")
        self.assertTrue(any(e["type"] == "emergency_escalation" for e in self.events))

    def test_emergency_burst_pipe_sparks_and_roof_leak(self) -> None:
        burst = self.engine.handle_message(
            sender_id="+447700900444",
            text="We have a burst pipe and water pouring under the sink!",
            channel="web",
        )
        self.assertEqual(burst["urgency"], "emergency")
        self.assertEqual(burst["emergency"]["category"], "burst_pipe")
        self.assertIn("stopcock", burst["reply"].lower())

        sparks = detect_emergency("Sparks and a burning smell coming from the kitchen socket")
        self.assertTrue(sparks.is_emergency)
        self.assertEqual(sparks.category, "electrical_hazard")
        self.assertIn("consumer unit", sparks.safety_advice.lower())

        roof = detect_emergency("Active roof leak with rain pouring through the ceiling")
        self.assertTrue(roof.is_emergency)
        self.assertEqual(roof.category, "active_roof_leak")

    def test_gdpr_stop_and_unsubscribe_suppression(self) -> None:
        # Must NOT false-trigger on normal plumbing terms containing "stop"
        self.assertFalse(is_opt_out_message("My stopcock is stiff and won't turn"))
        self.assertTrue(is_opt_out_message("STOP"))
        self.assertTrue(is_opt_out_message("unsubscribe please"))

        contact = "+447700900555"
        first = self.engine.handle_message(sender_id=contact, text="STOP", channel="whatsapp")
        self.assertTrue(first["suppressed"])
        self.assertEqual(first["opt_out_action"], "suppressed_now")
        self.assertIn("GDPR suppression list", first["reply"])
        self.assertTrue(self.engine.booking_manager.is_suppressed(contact))

        # Subsequent message stays suppressed (no automated reply or booking)
        second = self.engine.handle_message(
            sender_id=contact,
            text="Can you book me for 2026-12-20 at 10:00?",
            channel="whatsapp",
        )
        self.assertTrue(second["suppressed"])
        self.assertEqual(second["opt_out_action"], "already_suppressed")
        self.assertEqual(second["reply"], "")
        self.assertIsNone(second["booking"])

        # Explicit START re-enables contact
        reopt = self.engine.handle_message(sender_id=contact, text="START", channel="whatsapp")
        self.assertFalse(reopt["suppressed"])
        self.assertFalse(self.engine.booking_manager.is_suppressed(contact))


class TestLLMRouterAndVoicePipeline(unittest.TestCase):
    def setUp(self) -> None:
        self.tenant = load_tenant_config(DEFAULT_TENANT_CONFIG_PATH)

    def test_offline_deterministic_fallback(self) -> None:
        settings = _make_offline_settings()
        router = LLMRouter(settings, self.tenant)
        quote = estimate_quote_gbp("My boiler needs a repair in M14", self.tenant)
        res = router.generate(
            "My boiler needs a repair in M14",
            context={
                "quote": quote.to_dict(),
                "slot_date": "2026-12-12",
                "available_slots": ["09:00", "11:00", "14:00"],
            },
        )
        self.assertTrue(res.fallback_used)
        self.assertEqual(res.provider, "deterministic_fallback")
        self.assertIn("£", res.text)
        self.assertIn("M14", res.text)
        self.assertIn("09:00", res.text)

    def test_multi_provider_failover_gemini_to_groq(self) -> None:
        calls: List[str] = []

        def fake_post(
            url: str, headers: Dict[str, str], payload: Dict[str, Any], timeout: float
        ) -> Tuple[int, Dict[str, Any]]:
            calls.append(url)
            if "generativelanguage.googleapis.com" in url:
                return 429, {"error": "quota exceeded"}
            if "api.groq.com" in url:
                return 200, {
                    "choices": [
                        {
                            "message": {
                                "content": "Hi! A boiler service is £85–£110 in M14. Fancy 10:00 tomorrow?"
                            }
                        }
                    ]
                }
            return 500, {}

        settings = Settings(
            gemini_api_key="fake-gemini-key",
            groq_api_key="fake-groq-key",
            ollama_enabled=False,
            llm_offline_only=False,
        )
        router = LLMRouter(settings, self.tenant, http_post=fake_post)
        res = router.generate("How much for a boiler service in M14?")
        self.assertFalse(res.fallback_used)
        self.assertEqual(res.provider, "groq")
        self.assertIn("£85", res.text)
        self.assertIn("gemini:http_429", res.attempts)
        self.assertIn("groq:ok", res.attempts)

    def test_voice_pipeline_graceful_degradation_and_mock_adapters(self) -> None:
        # 1. Graceful degradation when unavailable
        offline_vp = VoicePipeline(_make_offline_settings())
        stt_off = offline_vp.transcribe_audio(b"fake-ogg-bytes")
        self.assertFalse(stt_off.ok)
        tts_off = offline_vp.synthesize_speech("Hello from Manchester")
        self.assertFalse(tts_off.ok)

        # 2. Mocked Groq Whisper STT + Kokoro-82M TTS success
        def fake_raw(
            url: str, headers: Dict[str, str], body: bytes, timeout: float
        ) -> Tuple[int, bytes, str]:
            if "/audio/transcriptions" in url:
                return 200, json.dumps({"text": "Hi, my combi boiler is leaking in M14"}).encode("utf-8"), "application/json"
            if "/audio/speech" in url:
                return 200, b"ID3-MOCK-MP3-BYTES", "audio/mpeg"
            return 404, b"", "text/plain"

        voice_settings = Settings(
            stt_backend="groq",
            groq_api_key="fake-groq-key",
            tts_backend="kokoro",
            kokoro_base_url="http://localhost:8880/v1",
            kokoro_voice="bf_emma",
        )
        vp = VoicePipeline(voice_settings, http_raw=fake_raw)
        stt = vp.transcribe_audio(b"OggS-mock-voice-note")
        self.assertTrue(stt.ok)
        self.assertEqual(stt.provider, "groq-whisper")
        self.assertIn("boiler is leaking", stt.text)

        tts = vp.synthesize_speech("We can send an engineer at 10am.")
        self.assertTrue(tts.ok)
        self.assertEqual(tts.provider, "kokoro-82m")
        self.assertEqual(tts.voice, "bf_emma")
        self.assertGreater(len(tts.audio_bytes), 0)


class TestWhatsAppWebhookAndFastAPI(unittest.TestCase):
    def setUp(self) -> None:
        self.events: List[Dict[str, Any]] = []
        self.settings = _make_offline_settings(":memory:")
        self.tenant = load_tenant_config(DEFAULT_TENANT_CONFIG_PATH)
        self.engine = ReceptionistEngine(
            settings=self.settings,
            tenant_config=self.tenant,
            telemetry_emitter=self.events.append,
        )

    def tearDown(self) -> None:
        self.engine.booking_manager.close()

    def test_whatsapp_verification_and_24h_service_window(self) -> None:
        self.assertEqual(
            self.engine.verify_whatsapp_webhook(
                "subscribe", "test-verify-secret-123", "987654321"
            ),
            "987654321",
        )
        self.assertIsNone(
            self.engine.verify_whatsapp_webhook(
                "subscribe", "wrong-token", "987654321"
            )
        )

        # Record inbound message and check 24h window boundary
        now = utc_now()
        self.engine.booking_manager.record_inbound_message(
            "+447700900777", "whatsapp", inbound_at=now - timedelta(hours=2)
        )
        self.assertTrue(
            self.engine.booking_manager.is_within_service_window(
                "+447700900777", window_hours=24, now=now
            )
        )
        self.assertFalse(
            self.engine.booking_manager.is_within_service_window(
                "+447700900777", window_hours=24, now=now + timedelta(hours=25)
            )
        )

    def test_whatsapp_text_and_voice_note_webhook(self) -> None:
        # Inbound WhatsApp text booking
        payload = {
            "entry": [
                {
                    "changes": [
                        {
                            "value": {
                                "contacts": [
                                    {"wa_id": "447700900888", "profile": {"name": "Tom Briggs"}}
                                ],
                                "messages": [
                                    {
                                        "from": "447700900888",
                                        "type": "text",
                                        "text": {
                                            "body": "Please book an annual boiler service for 2026-12-18 at 09:00 in M20"
                                        },
                                    }
                                ],
                            }
                        }
                    ]
                }
            ]
        }
        out = self.engine.handle_whatsapp_webhook(payload)
        self.assertEqual(out["processed_count"], 1)
        result = out["results"][0]["result"]
        self.assertIsNotNone(result["booking"])
        self.assertEqual(result["booking"]["slot_date"], "2026-12-18")
        self.assertEqual(result["booking"]["slot_time"], "09:00")
        self.assertEqual(
            out["results"][0]["outbound_dispatch"]["status"], "dry_run_logged"
        )

        # Inbound WhatsApp audio voice note with mocked Groq Whisper transcription
        def fake_raw(
            url: str, headers: Dict[str, str], body: bytes, timeout: float
        ) -> Tuple[int, bytes, str]:
            return 200, json.dumps({"text": "Urgent burst pipe in M14 kitchen!"}).encode("utf-8"), "application/json"

        voice_settings = _make_offline_settings(":memory:")
        voice_settings.stt_backend = "groq"
        voice_settings.groq_api_key = "fake-key"
        voice_engine = ReceptionistEngine(
            settings=voice_settings,
            tenant_config=self.tenant,
            voice_pipeline=VoicePipeline(voice_settings, http_raw=fake_raw),
            telemetry_emitter=self.events.append,
        )
        try:
            audio_payload = {
                "entry": [
                    {
                        "changes": [
                            {
                                "value": {
                                    "messages": [
                                        {
                                            "from": "447700900999",
                                            "type": "audio",
                                            "audio": {
                                                "id": "media-123",
                                                "mime_type": "audio/ogg",
                                                "mock_audio_base64": base64.b64encode(
                                                    b"OggS-test"
                                                ).decode("ascii"),
                                            },
                                        }
                                    ]
                                }
                            }
                        ]
                    }
                ]
            }
            audio_out = voice_engine.handle_whatsapp_webhook(audio_payload)
            self.assertEqual(audio_out["processed_count"], 1)
            self.assertEqual(audio_out["results"][0]["result"]["urgency"], "emergency")
            self.assertEqual(
                audio_out["results"][0]["result"]["emergency"]["category"], "burst_pipe"
            )
        finally:
            voice_engine.booking_manager.close()

    @unittest.skipUnless(HAS_FASTAPI, "FastAPI not installed in this environment")
    def test_fastapi_http_endpoints(self) -> None:
        app = create_app(self.engine)
        client = TestClient(app)

        # GET /health
        health = client.get("/health")
        self.assertEqual(health.status_code, 200)
        h_json = health.json()
        self.assertEqual(h_json["status"], "ok")
        self.assertEqual(h_json["tenant"]["currency"], "GBP")

        # GET /webhook challenge
        ok_wh = client.get(
            "/webhook",
            params={
                "hub.mode": "subscribe",
                "hub.verify_token": "test-verify-secret-123",
                "hub.challenge": "CHALLENGE_OK",
            },
        )
        self.assertEqual(ok_wh.status_code, 200)
        self.assertEqual(ok_wh.text, "CHALLENGE_OK")

        bad_wh = client.get(
            "/webhook",
            params={
                "hub.mode": "subscribe",
                "hub.verify_token": "invalid-token",
                "hub.challenge": "CHALLENGE_NO",
            },
        )
        self.assertEqual(bad_wh.status_code, 403)

        # POST /api/chat
        chat = client.post(
            "/api/chat",
            json={
                "sender_id": "widget-user-1",
                "message": "How much for a landlord CP12 gas certificate in M14?",
                "customer_name": "Sarah",
            },
        )
        self.assertEqual(chat.status_code, 200)
        c_json = chat.json()
        self.assertEqual(c_json["provider"], "deterministic_fallback")
        self.assertEqual(c_json["quote_gbp"]["service_id"], "cp12-certificate")
        self.assertIn("£", c_json["reply"])

        # POST /api/bookings (201) + duplicate slot (409 Conflict)
        booking_payload = {
            "customer_name": "Sarah Jenkins",
            "customer_phone": "+447700900123",
            "postcode": "M14",
            "service_type": "Landlord Gas Safety Certificate (CP12)",
            "slot_date": "2026-12-22",
            "slot_time": "11:00",
        }
        b1 = client.post("/api/bookings", json=booking_payload)
        self.assertEqual(b1.status_code, 201)
        self.assertEqual(b1.json()["status"], "confirmed")

        b2 = client.post("/api/bookings", json=booking_payload)
        self.assertEqual(b2.status_code, 409)
        self.assertEqual(b2.json()["detail"]["error"], "slot_unavailable")
        self.assertIn("09:00", b2.json()["detail"]["suggested_slots"])

        # GET /api/bookings
        listed = client.get("/api/bookings", params={"date": "2026-12-22"})
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.json()["count"], 1)
        self.assertNotIn("11:00", listed.json()["available_slots"])


if __name__ == "__main__":
    unittest.main()
