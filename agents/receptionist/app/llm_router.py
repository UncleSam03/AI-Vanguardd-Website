"""$0-Cost Multi-Provider LLM Router for UK/EU Trade AI Receptionists.

Provider fallback chain (strictly $0/mo free-tier or local self-hosted):
1. Google Gemini Free Tier (gemini-2.0-flash)
2. Groq Free Tier (llama-3.3-70b-versatile)
3. OpenRouter Free Tier (meta-llama/llama-3.3-70b-instruct:free)
4. Local Ollama (mistral / llama3.2)
5. Hugging Face Inference / vLLM EU Open-Weight (Mistral-Small-24B / Salamandra-7B)
6. Smart Deterministic Trade Fallback (100% offline, zero API keys required)
"""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from dataclasses import asdict, dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple

from .config import Settings, TenantConfig


HttpPostFn = Callable[[str, Dict[str, str], Dict[str, Any], float], Tuple[int, Dict[str, Any]]]


def _default_http_post(
    url: str,
    headers: Dict[str, str],
    payload: Dict[str, Any],
    timeout: float,
) -> Tuple[int, Dict[str, Any]]:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raw_err = exc.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw_err)
        except json.JSONDecodeError:
            parsed = {"error": raw_err[:300]}
        return exc.code, parsed


@dataclass
class LLMResponse:
    text: str
    provider: str
    model: str
    latency_ms: int
    fallback_used: bool = False
    attempts: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def build_trade_system_prompt(
    tenant_config: TenantConfig,
    context: Optional[Dict[str, Any]] = None,
) -> str:
    """Build a focused, plain-spoken UK/EU trade receptionist system prompt."""
    ctx = context or {}
    accreditations = ", ".join(tenant_config.accreditations) or "Fully insured & certified"
    hours = tenant_config.business_hours.get(
        "summary", "Mon-Fri 08:00-18:00 (24/7 emergencies)"
    )
    postcodes = ", ".join(tenant_config.service_postcodes[:12])
    persona_name = tenant_config.ai_persona.get("name", "Sam")
    tone = tenant_config.ai_persona.get(
        "tone", "Friendly, plain-spoken UK trades receptionist. Short sentences, zero jargon."
    )
    quote = ctx.get("quote")
    slots = ctx.get("available_slots") or []
    booking = ctx.get("booking")

    lines = [
        f"You are {persona_name}, the 24/7 AI Customer Receptionist for {tenant_config.business_name} ({tenant_config.trade}, {tenant_config.city}).",
        f"Tone: {tone}",
        f"Currency: ALWAYS quote prices in {tenant_config.currency} ({tenant_config.currency_symbol}).",
        f"Accreditations: {accreditations}.",
        f"Hours: {hours}. Standard callout: {tenant_config.currency_symbol}{tenant_config.callout_standard_gbp}; Emergency callout: {tenant_config.currency_symbol}{tenant_config.callout_emergency_gbp}.",
        f"Core postcode coverage includes: {postcodes}.",
        "Rules:",
        "- Keep replies under 80 words unless giving safety steps.",
        "- Never invent prices outside the tenant guide range.",
        "- Always ask for postcode and preferred date/time if the customer wants to book.",
        "- Include the opt-out footer only when appropriate for first WhatsApp contact.",
    ]

    if quote:
        lines.append(
            f"Estimated guide quote for this inquiry: {quote['service_name']} "
            f"({quote['currency_symbol']}{quote['min_gbp']}–{quote['currency_symbol']}{quote['max_gbp']})."
        )
        if quote.get("postcode") and quote.get("in_service_area") is False:
            lines.append(
                f"Note: Customer postcode {quote['postcode']} appears outside normal coverage — offer to confirm travel availability with the engineer."
            )
    if slots:
        lines.append(f"Open appointment slots for {ctx.get('slot_date', 'next day')}: {', '.join(slots[:5])}.")
    if booking:
        lines.append(
            f"CONFIRMED BOOKING: {booking['id']} on {booking['slot_date']} at {booking['slot_time']} for {booking['service_type']}."
        )
    return "\n".join(lines)


def deterministic_trade_reply(
    user_message: str,
    tenant_config: TenantConfig,
    context: Optional[Dict[str, Any]] = None,
) -> str:
    """Zero-cost offline deterministic fallback so demos and tests always sound great."""
    ctx = context or {}
    low = (user_message or "").lower().strip()
    sym = tenant_config.currency_symbol
    biz = tenant_config.business_name
    persona = tenant_config.ai_persona.get("name", "Sam")
    quote = ctx.get("quote")
    slots = ctx.get("available_slots") or []
    slot_date = ctx.get("slot_date", "tomorrow")
    booking = ctx.get("booking")
    slot_conflict = ctx.get("slot_conflict")

    # 1. Booking confirmed
    if booking:
        ref = booking["id"]
        price_note = ""
        if booking.get("estimated_min_gbp") and booking.get("estimated_max_gbp"):
            price_note = f" Guide price: {sym}{booking['estimated_min_gbp']}–{sym}{booking['estimated_max_gbp']}."
        return (
            f"All booked! Your {booking['service_type']} with {biz} is confirmed for "
            f"{booking['slot_date']} at {booking['slot_time']} (Ref: {ref}).{price_note} "
            f"Our engineer will text you 30 mins before arrival."
        )

    # 2. Requested slot already taken
    if slot_conflict:
        alts = ", ".join(slot_conflict.get("suggested_slots", [])[:4])
        if alts:
            return (
                f"Sorry, {slot_conflict['slot_date']} at {slot_conflict['slot_time']} has just been taken. "
                f"We still have {alts} open on {slot_conflict['slot_date']} — reply with the time that suits you and I'll lock it in."
            )
        return (
            f"Sorry, we're fully booked on {slot_conflict['slot_date']}. "
            f"Send another date that works and I'll check our next open slot right away."
        )

    # 3. Simple greeting
    if low in {"hi", "hello", "hey", "good morning", "good afternoon", "good evening"}:
        return tenant_config.ai_persona.get(
            "greeting",
            f"Hi! I'm {persona} at {biz}. Tell me what job you need a quote or booking for, plus your postcode.",
        )

    # 4. Accreditations / trust check
    if any(k in low for k in ("gas safe", "insured", "qualified", "accredited", "warranty")):
        creds = ", ".join(tenant_config.accreditations)
        return (
            f"Yes — {biz} is {creds}. "
            f"Let me know what work you need and your postcode, and I can give you a guide price in {sym} and open slots."
        )

    # 5. Hours / opening times
    if any(k in low for k in ("open", "hours", "weekend", "saturday", "sunday")):
        hours = tenant_config.business_hours.get(
            "summary", "Mon-Fri 08:00-18:00 with 24/7 emergency callout"
        )
        return (
            f"Our hours at {biz} are {hours}. "
            f"Standard callout is {sym}{tenant_config.callout_standard_gbp} and 24/7 emergency callout is {sym}{tenant_config.callout_emergency_gbp}. "
            f"Would you like to book a slot?"
        )

    # 6. Quote / job inquiry response using live GBP estimate & open slots
    parts: List[str] = []
    if quote:
        parts.append(
            f"Thanks for getting in touch with {biz}. For {quote['service_name']}, "
            f"our guide price is {sym}{quote['min_gbp']}–{sym}{quote['max_gbp']} "
            f"(standard callout {sym}{tenant_config.callout_standard_gbp})."
        )
        if quote.get("postcode"):
            if quote.get("in_service_area") is True:
                parts.append(f"We cover {quote['postcode']} daily.")
            elif quote.get("in_service_area") is False:
                parts.append(
                    f"{quote['postcode']} is slightly outside our usual {tenant_config.city} patch, "
                    "so let me take your details and confirm with the engineer."
                )
        else:
            parts.append("What's your postcode so I can confirm coverage?")
    else:
        parts.append(
            f"Thanks for messaging {biz}! Tell me a bit more about the job and your postcode "
            f"and I'll give you a guide price in {sym}."
        )

    if slots:
        parts.append(
            f"Next open slots for {slot_date}: {', '.join(slots[:4])}. "
            "Reply with your preferred date, time, and name to book."
        )

    return " ".join(parts)


class LLMRouter:
    """$0-cost multi-provider LLM router with automatic failover and offline trade fallback."""

    def __init__(
        self,
        settings: Settings,
        tenant_config: TenantConfig,
        http_post: Optional[HttpPostFn] = None,
    ):
        self.settings = settings
        self.tenant_config = tenant_config
        self._http_post = http_post or _default_http_post

    def get_status(self) -> Dict[str, Any]:
        return self.settings.safe_provider_summary()

    def generate(
        self,
        user_message: str,
        *,
        system_prompt: Optional[str] = None,
        context: Optional[Dict[str, Any]] = None,
    ) -> LLMResponse:
        start = time.monotonic()
        sys_prompt = system_prompt or build_trade_system_prompt(
            self.tenant_config, context=context
        )
        attempts: List[str] = []

        if not self.settings.llm_offline_only:
            provider_chain = [
                ("gemini", self._call_gemini),
                ("groq", self._call_groq),
                ("openrouter", self._call_openrouter),
                ("ollama", self._call_ollama),
                ("hf_vllm", self._call_hf_vllm),
            ]
            for name, fn in provider_chain:
                result = fn(sys_prompt, user_message, attempts)
                if result is not None:
                    text, model = result
                    return LLMResponse(
                        text=text.strip(),
                        provider=name,
                        model=model,
                        latency_ms=int((time.monotonic() - start) * 1000),
                        fallback_used=False,
                        attempts=attempts,
                    )
        else:
            attempts.append("offline_only:enabled")

        fallback_text = deterministic_trade_reply(
            user_message, self.tenant_config, context=context
        )
        attempts.append("deterministic_fallback:ok")
        return LLMResponse(
            text=fallback_text,
            provider="deterministic_fallback",
            model="trade-rules-gbp-v1",
            latency_ms=int((time.monotonic() - start) * 1000),
            fallback_used=True,
            attempts=attempts,
        )

    def _call_gemini(
        self,
        system_prompt: str,
        user_message: str,
        attempts: List[str],
    ) -> Optional[Tuple[str, str]]:
        if not self.settings.gemini_api_key:
            attempts.append("gemini:skipped_no_key")
            return None
        model = self.settings.gemini_model
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent?key={self.settings.gemini_api_key}"
        )
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_message}]}],
            "generationConfig": {"temperature": 0.3, "maxOutputTokens": 260},
        }
        try:
            status, data = self._http_post(
                url,
                {"Content-Type": "application/json"},
                payload,
                self.settings.llm_timeout_seconds,
            )
            if status == 200:
                candidates = data.get("candidates") or []
                parts = (
                    candidates[0].get("content", {}).get("parts", [])
                    if candidates
                    else []
                )
                text = "".join(p.get("text", "") for p in parts).strip()
                if text:
                    attempts.append("gemini:ok")
                    return text, model
            attempts.append(f"gemini:http_{status}")
        except Exception as exc:
            attempts.append(f"gemini:error:{type(exc).__name__}")
        return None

    def _call_openai_compat(
        self,
        provider: str,
        base_url: str,
        api_key: str,
        model: str,
        system_prompt: str,
        user_message: str,
        attempts: List[str],
        extra_headers: Optional[Dict[str, str]] = None,
        timeout_override: Optional[float] = None,
    ) -> Optional[Tuple[str, str]]:
        endpoint = base_url.rstrip("/")
        if not endpoint.endswith("/chat/completions"):
            endpoint = f"{endpoint}/chat/completions"
        headers = {"Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        if extra_headers:
            headers.update(extra_headers)
        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_message},
            ],
            "temperature": 0.3,
            "max_tokens": 260,
        }
        try:
            status, data = self._http_post(
                endpoint,
                headers,
                payload,
                timeout_override or self.settings.llm_timeout_seconds,
            )
            if status == 200:
                choices = data.get("choices") or []
                msg = choices[0].get("message", {}) if choices else {}
                text = (msg.get("content") or "").strip()
                if text:
                    attempts.append(f"{provider}:ok")
                    return text, model
            attempts.append(f"{provider}:http_{status}")
        except Exception as exc:
            attempts.append(f"{provider}:error:{type(exc).__name__}")
        return None

    def _call_groq(
        self, system_prompt: str, user_message: str, attempts: List[str]
    ) -> Optional[Tuple[str, str]]:
        if not self.settings.groq_api_key:
            attempts.append("groq:skipped_no_key")
            return None
        return self._call_openai_compat(
            "groq",
            "https://api.groq.com/openai/v1",
            self.settings.groq_api_key,
            self.settings.groq_model,
            system_prompt,
            user_message,
            attempts,
        )

    def _call_openrouter(
        self, system_prompt: str, user_message: str, attempts: List[str]
    ) -> Optional[Tuple[str, str]]:
        if not self.settings.openrouter_api_key:
            attempts.append("openrouter:skipped_no_key")
            return None
        return self._call_openai_compat(
            "openrouter",
            "https://openrouter.ai/api/v1",
            self.settings.openrouter_api_key,
            self.settings.openrouter_model,
            system_prompt,
            user_message,
            attempts,
            extra_headers={
                "HTTP-Referer": "https://aivanguardd.com",
                "X-Title": "AI Vanguard Trade Receptionist",
            },
        )

    def _call_ollama(
        self, system_prompt: str, user_message: str, attempts: List[str]
    ) -> Optional[Tuple[str, str]]:
        if not self.settings.ollama_enabled or not self.settings.ollama_base_url:
            attempts.append("ollama:disabled")
            return None
        return self._call_openai_compat(
            "ollama",
            self.settings.ollama_base_url,
            "ollama",
            self.settings.ollama_model,
            system_prompt,
            user_message,
            attempts,
            timeout_override=min(2.5, self.settings.llm_timeout_seconds),
        )

    def _call_hf_vllm(
        self, system_prompt: str, user_message: str, attempts: List[str]
    ) -> Optional[Tuple[str, str]]:
        if not self.settings.hf_token:
            attempts.append("hf_vllm:skipped_no_token")
            return None
        return self._call_openai_compat(
            "hf_vllm",
            self.settings.hf_vllm_base_url,
            self.settings.hf_token,
            self.settings.hf_model,
            system_prompt,
            user_message,
            attempts,
        )
