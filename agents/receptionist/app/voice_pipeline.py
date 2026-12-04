"""Open-weight & Hugging Face Voice-Note Pipeline (STT + TTS) with graceful degradation.

STT Backends:
- Local `faster-whisper` (`openai/whisper-large-v3-turbo` or `base.en`, int8 CPU)
- Groq Free Whisper API (`whisper-large-v3-turbo`)
- Ready config hook for `nvidia/parakeet-tdt-0.6b` (`PARAKEET_API_URL`)
- Ready config hook for `Qwen/Qwen3-ASR-1.7B` (`QWEN_ASR_API_URL`)

TTS Backends:
- Local `Kokoro-82M` via `kokoro-fastapi` OpenAI-compatible `/v1/audio/speech` (Apache 2.0)
- Ready config hook for `Zyphra/ZONOS3-Mini` (`ZONOS_BASE_URL`)

All heavy ML libraries (`faster_whisper`) are lazily imported so the receptionist
and its test suite run cleanly in lightweight Python environments.
"""

from __future__ import annotations

import importlib.util
import json
import tempfile
import urllib.error
import urllib.request
import uuid
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Callable, Dict, Optional, Tuple

from .config import Settings


HttpRawFn = Callable[[str, Dict[str, str], bytes, float], Tuple[int, bytes, str]]


def _default_http_raw(
    url: str,
    headers: Dict[str, str],
    body: bytes,
    timeout: float,
) -> Tuple[int, bytes, str]:
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            content_type = resp.headers.get("Content-Type", "application/octet-stream")
            return resp.status, resp.read(), content_type
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(), exc.headers.get("Content-Type", "text/plain")


def _encode_multipart(
    fields: Dict[str, str],
    file_field: str,
    filename: str,
    file_bytes: bytes,
    content_type: str = "audio/ogg",
) -> Tuple[bytes, str]:
    boundary = f"----AIVanguardVoice{uuid.uuid4().hex}"
    chunks = []
    for name, value in fields.items():
        chunks.append(f"--{boundary}\r\n".encode("utf-8"))
        chunks.append(
            f'Content-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode(
                "utf-8"
            )
        )
    chunks.append(f"--{boundary}\r\n".encode("utf-8"))
    chunks.append(
        (
            f'Content-Disposition: form-data; name="{file_field}"; filename="{filename}"\r\n'
            f"Content-Type: {content_type}\r\n\r\n"
        ).encode("utf-8")
    )
    chunks.append(file_bytes)
    chunks.append(f"\r\n--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


@dataclass
class TranscriptionResult:
    ok: bool
    text: str = ""
    provider: str = "unavailable"
    model: str = ""
    language: str = "en"
    error: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class SynthesisResult:
    ok: bool
    audio_bytes: bytes = b""
    mime_type: str = ""
    provider: str = "unavailable"
    voice: str = ""
    error: Optional[str] = None

    def to_metadata(self) -> Dict[str, Any]:
        return {
            "ok": self.ok,
            "byte_length": len(self.audio_bytes),
            "mime_type": self.mime_type,
            "provider": self.provider,
            "voice": self.voice,
            "error": self.error,
        }


class VoicePipeline:
    """Handles inbound WhatsApp voice notes (STT) and optional spoken replies (TTS)."""

    def __init__(
        self,
        settings: Settings,
        http_raw: Optional[HttpRawFn] = None,
    ):
        self.settings = settings
        self._http_raw = http_raw or _default_http_raw
        self._whisper_model: Any = None

    @staticmethod
    def is_faster_whisper_installed() -> bool:
        return importlib.util.find_spec("faster_whisper") is not None

    def get_capabilities(self) -> Dict[str, Any]:
        return {
            "stt_backend": self.settings.stt_backend,
            "faster_whisper_installed": self.is_faster_whisper_installed(),
            "whisper_model": self.settings.whisper_model,
            "groq_whisper_configured": bool(self.settings.groq_api_key),
            "parakeet_hook_configured": bool(self.settings.parakeet_api_url),
            "qwen3_asr_hook_configured": bool(self.settings.qwen_asr_api_url),
            "tts_backend": self.settings.tts_backend,
            "kokoro_url": self.settings.kokoro_base_url,
            "kokoro_voice": self.settings.kokoro_voice,
            "zonos_hook_configured": bool(self.settings.zonos_base_url),
        }

    # ------------------------------------------------------------------
    # Speech-to-Text (STT)
    # ------------------------------------------------------------------
    def transcribe_audio(
        self,
        audio_bytes: bytes,
        *,
        filename: str = "voice_note.ogg",
        mime_type: str = "audio/ogg",
        language: str = "en",
    ) -> TranscriptionResult:
        if not audio_bytes:
            return TranscriptionResult(
                ok=False, provider="none", error="Empty audio payload."
            )

        backend = self.settings.stt_backend
        if backend == "disabled":
            return TranscriptionResult(
                ok=False, provider="disabled", error="STT backend is disabled."
            )

        if backend == "parakeet" or (backend == "auto" and self.settings.parakeet_api_url):
            res = self._transcribe_openai_audio_endpoint(
                provider="nvidia-parakeet-tdt-0.6b",
                url=self.settings.parakeet_api_url,
                model="nvidia/parakeet-tdt-0.6b",
                api_key="",
                audio_bytes=audio_bytes,
                filename=filename,
                mime_type=mime_type,
                language=language,
            )
            if res.ok or backend == "parakeet":
                return res

        if backend == "qwen3-asr" or (backend == "auto" and self.settings.qwen_asr_api_url):
            res = self._transcribe_openai_audio_endpoint(
                provider="qwen3-asr-1.7b",
                url=self.settings.qwen_asr_api_url,
                model="Qwen/Qwen3-ASR-1.7B",
                api_key=self.settings.hf_token,
                audio_bytes=audio_bytes,
                filename=filename,
                mime_type=mime_type,
                language=language,
            )
            if res.ok or backend == "qwen3-asr":
                return res

        if backend in {"auto", "faster-whisper"}:
            res = self._transcribe_faster_whisper(audio_bytes, filename=filename, language=language)
            if res.ok or backend == "faster-whisper":
                return res

        if backend in {"auto", "groq"} and self.settings.groq_api_key:
            return self._transcribe_openai_audio_endpoint(
                provider="groq-whisper",
                url="https://api.groq.com/openai/v1/audio/transcriptions",
                model=self.settings.groq_whisper_model,
                api_key=self.settings.groq_api_key,
                audio_bytes=audio_bytes,
                filename=filename,
                mime_type=mime_type,
                language=language,
            )

        return TranscriptionResult(
            ok=False,
            provider="unavailable",
            error=(
                "No STT backend available (install faster-whisper, set GROQ_API_KEY, "
                "or configure PARAKEET_API_URL / QWEN_ASR_API_URL)."
            ),
        )

    def _transcribe_faster_whisper(
        self,
        audio_bytes: bytes,
        *,
        filename: str,
        language: str,
    ) -> TranscriptionResult:
        if not self.is_faster_whisper_installed():
            return TranscriptionResult(
                ok=False,
                provider="faster-whisper",
                model=self.settings.whisper_model,
                error="Optional package faster-whisper is not installed.",
            )
        try:
            from faster_whisper import WhisperModel  # type: ignore

            if self._whisper_model is None:
                self._whisper_model = WhisperModel(
                    self.settings.whisper_model,
                    device="cpu",
                    compute_type=self.settings.whisper_compute_type,
                )

            suffix = Path(filename).suffix or ".ogg"
            with tempfile.NamedTemporaryFile(suffix=suffix, delete=True) as tmp:
                tmp.write(audio_bytes)
                tmp.flush()
                segments, info = self._whisper_model.transcribe(
                    tmp.name, language=language or None, vad_filter=True
                )
                transcript = " ".join(seg.text.strip() for seg in segments).strip()
            return TranscriptionResult(
                ok=bool(transcript),
                text=transcript,
                provider="faster-whisper",
                model=self.settings.whisper_model,
                language=getattr(info, "language", language) or language,
                error=None if transcript else "No speech detected in voice note.",
            )
        except Exception as exc:
            return TranscriptionResult(
                ok=False,
                provider="faster-whisper",
                model=self.settings.whisper_model,
                error=f"faster-whisper error: {exc}",
            )

    def _transcribe_openai_audio_endpoint(
        self,
        *,
        provider: str,
        url: str,
        model: str,
        api_key: str,
        audio_bytes: bytes,
        filename: str,
        mime_type: str,
        language: str,
    ) -> TranscriptionResult:
        if not url:
            return TranscriptionResult(
                ok=False, provider=provider, model=model, error="Endpoint URL not configured."
            )
        endpoint = url.rstrip("/")
        if not endpoint.endswith("/audio/transcriptions"):
            endpoint = f"{endpoint}/audio/transcriptions"

        body, content_type = _encode_multipart(
            fields={"model": model, "language": language},
            file_field="file",
            filename=filename,
            file_bytes=audio_bytes,
            content_type=mime_type,
        )
        headers = {"Content-Type": content_type}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"

        try:
            status, raw, _ = self._http_raw(endpoint, headers, body, 15.0)
            if status == 200:
                parsed = json.loads(raw.decode("utf-8"))
                text = (parsed.get("text") or "").strip()
                return TranscriptionResult(
                    ok=bool(text),
                    text=text,
                    provider=provider,
                    model=model,
                    language=language,
                    error=None if text else "Empty transcription returned.",
                )
            return TranscriptionResult(
                ok=False,
                provider=provider,
                model=model,
                error=f"HTTP {status}: {raw.decode('utf-8', errors='replace')[:200]}",
            )
        except Exception as exc:
            return TranscriptionResult(
                ok=False,
                provider=provider,
                model=model,
                error=f"{provider} request failed: {exc}",
            )

    # ------------------------------------------------------------------
    # Text-to-Speech (TTS)
    # ------------------------------------------------------------------
    def synthesize_speech(
        self,
        text: str,
        *,
        response_format: str = "mp3",
    ) -> SynthesisResult:
        clean = (text or "").strip()
        if not clean:
            return SynthesisResult(ok=False, provider="none", error="Empty text.")

        backend = self.settings.tts_backend
        if backend == "disabled":
            return SynthesisResult(
                ok=False, provider="disabled", error="TTS backend is disabled."
            )

        if backend == "zonos" or (backend == "auto" and self.settings.zonos_base_url):
            res = self._call_tts_endpoint(
                provider="zyphra-zonos3-mini",
                base_url=self.settings.zonos_base_url,
                model="Zyphra/ZONOS3-Mini",
                voice=self.settings.zonos_voice,
                text=clean,
                response_format=response_format,
            )
            if res.ok or backend == "zonos":
                return res

        if backend in {"auto", "kokoro"} and self.settings.kokoro_base_url:
            return self._call_tts_endpoint(
                provider="kokoro-82m",
                base_url=self.settings.kokoro_base_url,
                model="kokoro",
                voice=self.settings.kokoro_voice,
                text=clean,
                response_format=response_format,
            )

        return SynthesisResult(
            ok=False,
            provider="unavailable",
            error="No TTS backend configured (start kokoro-fastapi or set ZONOS_BASE_URL).",
        )

    def _call_tts_endpoint(
        self,
        *,
        provider: str,
        base_url: str,
        model: str,
        voice: str,
        text: str,
        response_format: str,
    ) -> SynthesisResult:
        if not base_url:
            return SynthesisResult(
                ok=False, provider=provider, voice=voice, error="TTS base URL not configured."
            )
        endpoint = base_url.rstrip("/")
        if not endpoint.endswith("/audio/speech"):
            endpoint = f"{endpoint}/audio/speech"

        payload = json.dumps(
            {
                "model": model,
                "voice": voice,
                "input": text,
                "response_format": response_format,
            }
        ).encode("utf-8")
        try:
            status, audio_bytes, content_type = self._http_raw(
                endpoint,
                {"Content-Type": "application/json"},
                payload,
                5.0,
            )
            if status == 200 and audio_bytes:
                return SynthesisResult(
                    ok=True,
                    audio_bytes=audio_bytes,
                    mime_type=content_type or f"audio/{response_format}",
                    provider=provider,
                    voice=voice,
                )
            return SynthesisResult(
                ok=False,
                provider=provider,
                voice=voice,
                error=f"TTS HTTP {status}",
            )
        except Exception as exc:
            return SynthesisResult(
                ok=False,
                provider=provider,
                voice=voice,
                error=f"{provider} unreachable: {exc}",
            )
