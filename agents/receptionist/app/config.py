"""Configuration and tenant profile loader for AI Vanguard Receptionist.

Zero hard external dependencies: reads environment variables and optional `.env`
files using Python's standard library so the core service and tests run anywhere.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional


PACKAGE_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_TENANT_CONFIG_PATH = PACKAGE_ROOT / "tenant_config.example.json"
DEFAULT_DATABASE_PATH = PACKAGE_ROOT / "data" / "receptionist.db"


def _load_dotenv_if_present(dotenv_path: Path) -> None:
    """Load simple KEY=VALUE lines from .env without overriding real env vars."""
    if not dotenv_path.is_file():
        return
    try:
        for raw_line in dotenv_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value
    except OSError:
        return


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None:
        return default
    try:
        return float(raw)
    except ValueError:
        return default


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None:
        return default
    try:
        return int(raw)
    except ValueError:
        return default


@dataclass
class Settings:
    """Runtime settings for the $0-cost AI receptionist."""

    tenant_config_path: Path = field(default_factory=lambda: DEFAULT_TENANT_CONFIG_PATH)
    database_path: str = field(default_factory=lambda: str(DEFAULT_DATABASE_PATH))
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: List[str] = field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://localhost:4173",
            "http://localhost:3000",
            "http://127.0.0.1:5173",
            "https://aivanguardd.com",
            "https://www.aivanguardd.com",
        ]
    )

    # Founder /ops monitor telemetry
    monitor_api_url: str = "http://localhost:4310/api/events"
    monitor_telemetry_enabled: bool = True

    # $0-cost multi-provider LLM router
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    openrouter_api_key: str = ""
    openrouter_model: str = "meta-llama/llama-3.3-70b-instruct:free"
    ollama_base_url: str = "http://localhost:11434/v1"
    ollama_model: str = "mistral"
    ollama_enabled: bool = True
    hf_token: str = ""
    hf_vllm_base_url: str = "https://router.huggingface.co/v1"
    hf_model: str = "mistralai/Mistral-Small-24B-Instruct-2501"
    llm_timeout_seconds: float = 12.0
    llm_offline_only: bool = False

    # Open-weight voice pipeline (STT + TTS)
    stt_backend: str = "auto"  # auto | faster-whisper | groq | parakeet | qwen3-asr | disabled
    whisper_model: str = "base.en"  # or openai/whisper-large-v3-turbo / Systran/faster-whisper-large-v3
    whisper_compute_type: str = "int8"
    groq_whisper_model: str = "whisper-large-v3-turbo"
    parakeet_api_url: str = ""  # Hook for nvidia/parakeet-tdt-0.6b inference endpoint
    qwen_asr_api_url: str = ""  # Hook for Qwen/Qwen3-ASR-1.7B inference endpoint

    tts_backend: str = "auto"  # auto | kokoro | zonos | disabled
    kokoro_base_url: str = "http://localhost:8880/v1"
    kokoro_voice: str = "bf_emma"
    zonos_base_url: str = ""  # Hook for Zyphra/ZONOS3-Mini inference endpoint
    zonos_voice: str = "en-gb-default"

    # Meta WhatsApp Cloud API
    whatsapp_verify_token: str = "aivanguard-verify-token"
    whatsapp_access_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_graph_version: str = "v21.0"
    whatsapp_service_window_hours: int = 24

    @classmethod
    def from_env(cls, dotenv_path: Optional[Path] = None) -> "Settings":
        _load_dotenv_if_present(dotenv_path or (PACKAGE_ROOT / ".env"))

        cors_raw = os.getenv("CORS_ORIGINS", "")
        cors_origins = (
            [origin.strip() for origin in cors_raw.split(",") if origin.strip()]
            if cors_raw.strip()
            else [
                "http://localhost:5173",
                "http://localhost:4173",
                "http://localhost:3000",
                "http://127.0.0.1:5173",
                "https://aivanguardd.com",
                "https://www.aivanguardd.com",
            ]
        )

        tenant_cfg_raw = os.getenv("TENANT_CONFIG_PATH")
        tenant_path = Path(tenant_cfg_raw) if tenant_cfg_raw else DEFAULT_TENANT_CONFIG_PATH

        return cls(
            tenant_config_path=tenant_path,
            database_path=os.getenv("DATABASE_PATH", str(DEFAULT_DATABASE_PATH)),
            host=os.getenv("HOST", "0.0.0.0"),
            port=_env_int("PORT", 8000),
            cors_origins=cors_origins,
            monitor_api_url=os.getenv("MONITOR_API_URL", "http://localhost:4310/api/events"),
            monitor_telemetry_enabled=_env_bool("MONITOR_TELEMETRY_ENABLED", True),
            gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
            gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip(),
            groq_api_key=os.getenv("GROQ_API_KEY", "").strip(),
            groq_model=os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip(),
            openrouter_api_key=os.getenv("OPENROUTER_API_KEY", "").strip(),
            openrouter_model=os.getenv(
                "OPENROUTER_MODEL", "meta-llama/llama-3.3-70b-instruct:free"
            ).strip(),
            ollama_base_url=os.getenv("OLLAMA_BASE_URL", "http://localhost:11434/v1").strip(),
            ollama_model=os.getenv("OLLAMA_MODEL", "mistral").strip(),
            ollama_enabled=_env_bool("OLLAMA_ENABLED", True),
            hf_token=os.getenv("HF_TOKEN", "").strip(),
            hf_vllm_base_url=os.getenv(
                "HF_VLLM_BASE_URL", "https://router.huggingface.co/v1"
            ).strip(),
            hf_model=os.getenv(
                "HF_MODEL", "mistralai/Mistral-Small-24B-Instruct-2501"
            ).strip(),
            llm_timeout_seconds=_env_float("LLM_TIMEOUT_SECONDS", 12.0),
            llm_offline_only=_env_bool("LLM_OFFLINE_ONLY", False),
            stt_backend=os.getenv("STT_BACKEND", "auto").strip().lower(),
            whisper_model=os.getenv("WHISPER_MODEL", "base.en").strip(),
            whisper_compute_type=os.getenv("WHISPER_COMPUTE_TYPE", "int8").strip(),
            groq_whisper_model=os.getenv(
                "GROQ_WHISPER_MODEL", "whisper-large-v3-turbo"
            ).strip(),
            parakeet_api_url=os.getenv("PARAKEET_API_URL", "").strip(),
            qwen_asr_api_url=os.getenv("QWEN_ASR_API_URL", "").strip(),
            tts_backend=os.getenv("TTS_BACKEND", "auto").strip().lower(),
            kokoro_base_url=os.getenv("KOKORO_BASE_URL", "http://localhost:8880/v1").strip(),
            kokoro_voice=os.getenv("KOKORO_VOICE", "bf_emma").strip(),
            zonos_base_url=os.getenv("ZONOS_BASE_URL", "").strip(),
            zonos_voice=os.getenv("ZONOS_VOICE", "en-gb-default").strip(),
            whatsapp_verify_token=os.getenv(
                "WHATSAPP_VERIFY_TOKEN", "aivanguard-verify-token"
            ).strip(),
            whatsapp_access_token=os.getenv("WHATSAPP_ACCESS_TOKEN", "").strip(),
            whatsapp_phone_number_id=os.getenv("WHATSAPP_PHONE_NUMBER_ID", "").strip(),
            whatsapp_graph_version=os.getenv("WHATSAPP_GRAPH_VERSION", "v21.0").strip(),
            whatsapp_service_window_hours=_env_int("WHATSAPP_SERVICE_WINDOW_HOURS", 24),
        )

    def safe_provider_summary(self) -> Dict[str, Any]:
        """Return safe configuration flags without leaking any API keys."""
        return {
            "gemini_configured": bool(self.gemini_api_key),
            "groq_configured": bool(self.groq_api_key),
            "openrouter_configured": bool(self.openrouter_api_key),
            "ollama_enabled": self.ollama_enabled and bool(self.ollama_base_url),
            "hf_vllm_configured": bool(self.hf_token),
            "deterministic_fallback": True,
            "whatsapp_live_send_configured": bool(
                self.whatsapp_access_token and self.whatsapp_phone_number_id
            ),
            "offline_only": self.llm_offline_only,
        }


@dataclass
class TenantConfig:
    """Loaded UK/EU trades business profile used by the AI receptionist."""

    tenant_id: str
    business_name: str
    trade: str
    country: str
    currency: str
    currency_symbol: str
    city: str
    service_postcodes: List[str]
    phone: str
    whatsapp_number: str
    escalation_phone: str
    email: str
    website: str
    accreditations: List[str]
    business_hours: Dict[str, Any]
    pricing: Dict[str, Any]
    ai_persona: Dict[str, Any]
    emergency_keywords: List[str] = field(default_factory=list)

    @property
    def available_slots(self) -> List[str]:
        return list(
            self.business_hours.get(
                "available_slots",
                ["08:00", "09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "16:00"],
            )
        )

    @property
    def services(self) -> List[Dict[str, Any]]:
        return list(self.pricing.get("services", []))

    @property
    def callout_standard_gbp(self) -> int:
        return int(self.pricing.get("callout_standard_gbp", 75))

    @property
    def callout_emergency_gbp(self) -> int:
        return int(self.pricing.get("callout_emergency_gbp", 120))

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "TenantConfig":
        return cls(
            tenant_id=str(data.get("tenant_id", "default-trade")),
            business_name=str(data.get("business_name", "Local Trade Services Ltd")),
            trade=str(data.get("trade", "Plumbing & Heating")),
            country=str(data.get("country", "UK")),
            currency=str(data.get("currency", "GBP")),
            currency_symbol=str(data.get("currency_symbol", "£")),
            city=str(data.get("city", "Manchester")),
            service_postcodes=[
                str(code).upper().strip() for code in data.get("service_postcodes", [])
            ],
            phone=str(data.get("phone", "+44 161 555 0192")),
            whatsapp_number=str(data.get("whatsapp_number", "+447700900192")),
            escalation_phone=str(data.get("escalation_phone", "+447700900199")),
            email=str(data.get("email", "bookings@example.co.uk")),
            website=str(data.get("website", "https://aivanguardd.com/trades")),
            accreditations=list(data.get("accreditations", [])),
            business_hours=dict(data.get("business_hours", {})),
            pricing=dict(data.get("pricing", {})),
            ai_persona=dict(data.get("ai_persona", {})),
            emergency_keywords=list(data.get("emergency_keywords", [])),
        )


def load_tenant_config(path: Optional[Path] = None) -> TenantConfig:
    """Load tenant profile JSON, falling back to the bundled UK example."""
    target = Path(path) if path else DEFAULT_TENANT_CONFIG_PATH
    if not target.is_file():
        target = DEFAULT_TENANT_CONFIG_PATH
    data = json.loads(target.read_text(encoding="utf-8"))
    return TenantConfig.from_dict(data)
