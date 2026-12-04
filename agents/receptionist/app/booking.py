"""Double-booking-safe SQLite scheduler, GBP (£) quote estimator,
emergency escalation detector, and GDPR/PECR opt-out suppression manager.
"""

from __future__ import annotations

import json
import re
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Tuple

from .config import TenantConfig


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def utc_now_iso() -> str:
    return utc_now().isoformat()


def normalize_contact_key(raw: str) -> str:
    """Normalize phone numbers, WhatsApp IDs, or emails for suppression lookups."""
    cleaned = (raw or "").strip()
    if not cleaned:
        return ""
    if "@" in cleaned:
        return cleaned.lower()
    digits = re.sub(r"[^\d+]", "", cleaned)
    if digits.startswith("00"):
        digits = "+" + digits[2:]
    return digits or cleaned.lower()


# ---------------------------------------------------------------------------
# GDPR / UK PECR Opt-Out Detection (word-boundary safe: never trips on "stopcock")
# ---------------------------------------------------------------------------
_EXACT_OPT_OUT_PHRASES = {
    "stop",
    "stop all",
    "stop messages",
    "stop messaging",
    "unsubscribe",
    "opt out",
    "opt-out",
    "optout",
    "remove me",
    "do not contact",
    "don't contact me",
    "dont contact me",
    "delete my data",
    "cancel messages",
}

_OPT_OUT_REGEX = re.compile(
    r"^\s*(?:please\s+)?("
    r"stop(?:\s+(?:all|messages|messaging|texting|contacting\s+me))?"
    r"|unsubscribe(?:\s+me)?"
    r"|opt[\s-]?out"
    r"|remove\s+me"
    r"|do\s+not\s+contact(?:\s+me)?"
    r"|delete\s+my\s+data"
    r")(?:\s+(?:please|thanks|thank\s+you|now))?[\s.!?,]*$",
    re.IGNORECASE,
)

_OPT_IN_REGEX = re.compile(
    r"^\s*(?:start|resubscribe|opt[\s-]?in)[\s.!?,]*$",
    re.IGNORECASE,
)


def is_opt_out_message(message: str) -> bool:
    """Return True when the customer explicitly requests GDPR/PECR opt-out."""
    text = (message or "").strip()
    if not text:
        return False
    lowered = re.sub(r"[.!?,]+$", "", text.lower()).strip()
    if lowered in _EXACT_OPT_OUT_PHRASES:
        return True
    return bool(_OPT_OUT_REGEX.match(text))


def is_opt_in_message(message: str) -> bool:
    """Return True when a previously opted-out user explicitly sends START."""
    return bool(_OPT_IN_REGEX.match((message or "").strip()))


# ---------------------------------------------------------------------------
# Emergency Escalation Detection (UK/EU Trades Safety Triage)
# ---------------------------------------------------------------------------
@dataclass
class EmergencyAssessment:
    is_emergency: bool
    category: Optional[str] = None
    severity: str = "standard"  # standard | high | critical
    matched_triggers: List[str] = field(default_factory=list)
    safety_advice: str = ""
    owner_alert_text: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


_EMERGENCY_RULES: List[Tuple[str, str, List[str], str]] = [
    (
        "gas_leak",
        "critical",
        [
            "gas leak",
            "smell gas",
            "smells of gas",
            "smelling gas",
            "gas smell",
            "hissing gas",
            "gas escaping",
            "leaking gas",
        ],
        (
            "IMMEDIATE SAFETY ADVICE: Turn off your gas supply at the emergency control valve "
            "by the meter immediately, open all doors and windows, do NOT touch electrical light "
            "switches or appliances or use naked flames, leave the property, and call the UK "
            "National Gas Emergency Service free on 0800 111 999 right now."
        ),
    ),
    (
        "carbon_monoxide",
        "critical",
        [
            "carbon monoxide",
            "co alarm",
            "co detector",
            "monoxide alarm",
        ],
        (
            "IMMEDIATE SAFETY ADVICE: Leave the property immediately into fresh air, open windows "
            "if safe to do so, switch off gas appliances, and call 0800 111 999 (or 999 if anyone "
            "feels dizzy, nauseous, or unwell)."
        ),
    ),
    (
        "electrical_hazard",
        "critical",
        [
            "sparks",
            "sparking",
            "burning smell",
            "smell of burning",
            "burning plastic",
            "smoke from socket",
            "socket smoking",
            "fuse box smoking",
            "consumer unit smoking",
            "electric shock",
            "arcing",
            "melted socket",
            "fire in socket",
        ],
        (
            "IMMEDIATE SAFETY ADVICE: Do NOT touch the socket, cable, or appliance. If it is safe "
            "to reach your consumer unit (fuse box), switch off the main isolator switch. Keep "
            "everyone clear and call 999 immediately if there is active smoke or fire."
        ),
    ),
    (
        "burst_pipe",
        "high",
        [
            "burst pipe",
            "pipe burst",
            "pipe has burst",
            "water pouring",
            "gushing water",
            "water gushing",
            "flooding",
            "flooded",
            "water through ceiling",
            "ceiling bulging",
            "uncontrollable leak",
            "mains burst",
        ],
        (
            "IMMEDIATE SAFETY ADVICE: Turn off your internal stopcock right away (usually under "
            "the kitchen sink or where the mains pipe enters the house), open the lowest cold tap "
            "to drain the pipes, and switch off your electrics at the fuse box if water is near "
            "any sockets or light fittings."
        ),
    ),
    (
        "active_roof_leak",
        "high",
        [
            "active roof leak",
            "rain pouring through",
            "water pouring from roof",
            "roof caved",
            "hole in roof",
            "tiles blown off",
            "storm damage roof",
        ],
        (
            "IMMEDIATE SAFETY ADVICE: Move valuables clear, put buckets under the water ingress, "
            "stay off ladders in wind or rain, and switch off upstairs lighting circuits at the "
            "consumer unit if water is coming near ceiling roses or spotlights."
        ),
    ),
]


def detect_emergency(
    message: str,
    tenant_config: Optional[TenantConfig] = None,
) -> EmergencyAssessment:
    """Detect high-urgency UK trade emergencies requiring immediate safety advice & escalation."""
    text = (message or "").lower()
    if not text.strip():
        return EmergencyAssessment(is_emergency=False)

    for category, severity, patterns, advice in _EMERGENCY_RULES:
        hits = [p for p in patterns if p in text]
        if hits:
            biz = tenant_config.business_name if tenant_config else "On-Call Engineer"
            alert = (
                f"URGENT [{severity.upper()}] {category.replace('_', ' ').title()} reported to {biz}: "
                f'"{message.strip()[:220]}"'
            )
            return EmergencyAssessment(
                is_emergency=True,
                category=category,
                severity=severity,
                matched_triggers=hits,
                safety_advice=advice,
                owner_alert_text=alert,
            )

    # Check any custom tenant emergency keywords
    if tenant_config and tenant_config.emergency_keywords:
        custom_hits = [
            kw for kw in tenant_config.emergency_keywords if kw and kw.lower() in text
        ]
        if custom_hits:
            advice = (
                "IMMEDIATE SAFETY ADVICE: If safe, isolate the mains supply (stopcock for water, "
                "main switch for electrics, or emergency valve for gas) and keep everyone clear "
                "while our emergency engineer contacts you."
            )
            return EmergencyAssessment(
                is_emergency=True,
                category="urgent_trade_emergency",
                severity="high",
                matched_triggers=custom_hits,
                safety_advice=advice,
                owner_alert_text=(
                    f'URGENT [HIGH] Custom emergency trigger ({", ".join(custom_hits)}): '
                    f'"{message.strip()[:220]}"'
                ),
            )

    return EmergencyAssessment(is_emergency=False)


# ---------------------------------------------------------------------------
# UK Postcode Extraction & GBP (£) Quote Estimator
# ---------------------------------------------------------------------------
# Matches full UK postcodes (e.g., M14 5AB, SW1A 1AA) or outward codes (e.g., M20, SK4, BS1)
_UK_POSTCODE_FULL_RE = re.compile(
    r"\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b",
    re.IGNORECASE,
)
_UK_OUTWARD_RE = re.compile(
    r"\b([A-Z]{1,2}\d{1,2}[A-Z]?)\b",
)

# Common uppercase non-postcodes to ignore when scanning outward codes
_POSTCODE_STOPWORDS = {
    "CP12",
    "E1",
    "F1",
    "F22",
    "F28",
    "F75",
    "A1",
    "A2",
    "UK",
    "EU",
    "TV",
    "AC",
    "CO2",
    "H2O",
    "24H",
}


def extract_uk_postcode(text: str, explicit_postcode: Optional[str] = None) -> Optional[str]:
    """Extract normalized UK postcode or outward prefix from explicit value or message."""
    if explicit_postcode and explicit_postcode.strip():
        return re.sub(r"\s+", " ", explicit_postcode.strip().upper())

    raw = text or ""
    full = _UK_POSTCODE_FULL_RE.search(raw)
    if full:
        return f"{full.group(1).upper()} {full.group(2).upper()}"

    # Look for outward code only in uppercase or explicitly preceded by "postcode"/"in"/"at"
    contextual = re.search(
        r"(?:postcode|post\s*code|area|in|at|near)\s+([A-Z]{1,2}\d{1,2}[A-Z]?)\b",
        raw,
        re.IGNORECASE,
    )
    if contextual:
        candidate = contextual.group(1).upper()
        if candidate not in _POSTCODE_STOPWORDS:
            return candidate

    for match in _UK_OUTWARD_RE.finditer(raw):
        candidate = match.group(1).upper()
        if candidate not in _POSTCODE_STOPWORDS:
            return candidate

    return None


def postcode_outward_prefix(postcode: Optional[str]) -> Optional[str]:
    if not postcode:
        return None
    parts = postcode.strip().upper().split()
    return parts[0] if parts else None


@dataclass
class QuoteEstimate:
    service_id: str
    service_name: str
    min_gbp: int
    max_gbp: int
    callout_gbp: int
    currency: str = "GBP"
    currency_symbol: str = "£"
    postcode: Optional[str] = None
    in_service_area: Optional[bool] = None
    notes: str = ""

    def formatted_range(self) -> str:
        return f"{self.currency_symbol}{self.min_gbp}–{self.currency_symbol}{self.max_gbp}"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def estimate_quote_gbp(
    message: str,
    tenant_config: TenantConfig,
    is_emergency: bool = False,
    explicit_postcode: Optional[str] = None,
) -> QuoteEstimate:
    """Estimate a realistic GBP (£) guide price from tenant pricing & postcode coverage."""
    lowered = (message or "").lower()
    postcode = extract_uk_postcode(message or "", explicit_postcode=explicit_postcode)
    outward = postcode_outward_prefix(postcode)

    in_area: Optional[bool] = None
    if outward and tenant_config.service_postcodes:
        in_area = outward in tenant_config.service_postcodes

    best_service: Optional[Dict[str, Any]] = None
    best_score = 0
    for svc in tenant_config.services:
        score = 0
        for kw in svc.get("keywords", []):
            kw_low = kw.lower()
            if kw_low in lowered:
                score += 2 if " " in kw_low else 1
        if score > best_score:
            best_score = score
            best_service = svc

    callout = (
        tenant_config.callout_emergency_gbp
        if is_emergency
        else tenant_config.callout_standard_gbp
    )

    if best_service:
        min_gbp = int(best_service.get("min_gbp", callout))
        max_gbp = int(best_service.get("max_gbp", callout + 120))
        if is_emergency:
            min_gbp = max(min_gbp, callout)
            max_gbp = max(max_gbp, min_gbp + 90)
        notes = str(best_service.get("description", ""))
        return QuoteEstimate(
            service_id=str(best_service.get("id", "general")),
            service_name=str(best_service.get("name", tenant_config.trade)),
            min_gbp=min_gbp,
            max_gbp=max_gbp,
            callout_gbp=callout,
            currency=tenant_config.currency,
            currency_symbol=tenant_config.currency_symbol,
            postcode=postcode,
            in_service_area=in_area,
            notes=notes,
        )

    return QuoteEstimate(
        service_id="diagnostic-callout",
        service_name=f"{tenant_config.trade} Diagnostic Callout",
        min_gbp=callout,
        max_gbp=callout + 95,
        callout_gbp=callout,
        currency=tenant_config.currency,
        currency_symbol=tenant_config.currency_symbol,
        postcode=postcode,
        in_service_area=in_area,
        notes="Includes initial inspection and upfront written quote before extra parts are fitted.",
    )


# ---------------------------------------------------------------------------
# Date / Time Extraction Helpers for Natural Chat Booking
# ---------------------------------------------------------------------------
_ISO_DATE_RE = re.compile(r"\b(20\d{2}-\d{2}-\d{2})\b")
_TIME_24_RE = re.compile(r"\b([01]?\d|2[0-3]):([0-5]\d)\b")
_TIME_AMPM_RE = re.compile(r"\b(1[0-2]|0?[1-9])\s*(am|pm)\b", re.IGNORECASE)


def extract_requested_slot(
    message: str,
    explicit_date: Optional[str] = None,
    explicit_time: Optional[str] = None,
    reference_date: Optional[date] = None,
) -> Tuple[Optional[str], Optional[str]]:
    """Extract (YYYY-MM-DD, HH:MM) if present in explicit args or natural message."""
    today = reference_date or utc_now().date()
    slot_date = explicit_date.strip() if explicit_date else None
    slot_time = explicit_time.strip() if explicit_time else None

    raw = message or ""
    low = raw.lower()

    if not slot_date:
        m_date = _ISO_DATE_RE.search(raw)
        if m_date:
            slot_date = m_date.group(1)
        elif "tomorrow" in low:
            slot_date = (today + timedelta(days=1)).isoformat()
        elif "today" in low:
            slot_date = today.isoformat()

    if not slot_time:
        m_24 = _TIME_24_RE.search(raw)
        if m_24:
            slot_time = f"{int(m_24.group(1)):02d}:{m_24.group(2)}"
        else:
            m_ampm = _TIME_AMPM_RE.search(raw)
            if m_ampm:
                hour = int(m_ampm.group(1))
                period = m_ampm.group(2).lower()
                if period == "pm" and hour != 12:
                    hour += 12
                elif period == "am" and hour == 12:
                    hour = 0
                slot_time = f"{hour:02d}:00"

    return slot_date, slot_time


# ---------------------------------------------------------------------------
# Double-Booking-Safe SQLite Scheduler, Escalations & GDPR Suppression Store
# ---------------------------------------------------------------------------
class SlotUnavailableError(Exception):
    """Raised when an appointment slot is already booked (including race conditions)."""

    def __init__(self, slot_date: str, slot_time: str, suggested_slots: List[str]):
        self.slot_date = slot_date
        self.slot_time = slot_time
        self.suggested_slots = suggested_slots
        super().__init__(
            f"Slot {slot_date} at {slot_time} is already booked. "
            f"Available alternatives: {', '.join(suggested_slots) or 'none'}"
        )


@dataclass
class BookingRecord:
    id: str
    tenant_id: str
    customer_name: str
    customer_phone: str
    customer_email: Optional[str]
    postcode: Optional[str]
    service_type: str
    issue_summary: str
    slot_date: str
    slot_time: str
    estimated_min_gbp: Optional[int]
    estimated_max_gbp: Optional[int]
    urgency: str
    status: str
    channel: str
    created_at: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class BookingManager:
    """Thread-safe & process-safe SQLite store for bookings, escalations, and GDPR opt-outs."""

    def __init__(self, db_path: str, tenant_config: TenantConfig):
        self.db_path = db_path
        self.tenant_config = tenant_config
        self._is_memory = db_path == ":memory:"
        self._lock = threading.RLock()
        self._shared_memory_conn: Optional[sqlite3.Connection] = None

        if not self._is_memory:
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        else:
            self._shared_memory_conn = self._open_connection()

        self._init_schema()

    def _open_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(
            self.db_path,
            timeout=15.0,
            isolation_level=None,  # Explicit BEGIN IMMEDIATE transactions
            check_same_thread=False,
        )
        conn.row_factory = sqlite3.Row
        if not self._is_memory:
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute("PRAGMA busy_timeout=10000;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    @contextmanager
    def _connection(self) -> Iterator[sqlite3.Connection]:
        if self._is_memory:
            with self._lock:
                assert self._shared_memory_conn is not None
                yield self._shared_memory_conn
        else:
            conn = self._open_connection()
            try:
                yield conn
            finally:
                conn.close()

    def close(self) -> None:
        if self._shared_memory_conn is not None:
            with self._lock:
                self._shared_memory_conn.close()
                self._shared_memory_conn = None

    def _init_schema(self) -> None:
        with self._connection() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS bookings (
                    id TEXT PRIMARY KEY,
                    tenant_id TEXT NOT NULL,
                    customer_name TEXT NOT NULL,
                    customer_phone TEXT NOT NULL,
                    customer_email TEXT,
                    postcode TEXT,
                    service_type TEXT NOT NULL,
                    issue_summary TEXT NOT NULL DEFAULT '',
                    slot_date TEXT NOT NULL,
                    slot_time TEXT NOT NULL,
                    estimated_min_gbp INTEGER,
                    estimated_max_gbp INTEGER,
                    urgency TEXT NOT NULL DEFAULT 'standard',
                    status TEXT NOT NULL DEFAULT 'confirmed',
                    channel TEXT NOT NULL DEFAULT 'web',
                    created_at TEXT NOT NULL
                );

                CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_unique_active_slot
                ON bookings (tenant_id, slot_date, slot_time)
                WHERE status IN ('confirmed', 'pending');

                CREATE TABLE IF NOT EXISTS suppressions (
                    contact_key TEXT PRIMARY KEY,
                    channel TEXT NOT NULL,
                    reason TEXT NOT NULL DEFAULT 'USER_STOP',
                    raw_message TEXT NOT NULL DEFAULT '',
                    opted_out_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS escalations (
                    id TEXT PRIMARY KEY,
                    tenant_id TEXT NOT NULL,
                    customer_contact TEXT NOT NULL,
                    category TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    message TEXT NOT NULL,
                    safety_advice_sent TEXT NOT NULL,
                    owner_target_phone TEXT NOT NULL,
                    dispatch_status TEXT NOT NULL DEFAULT 'logged',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS conversations (
                    contact_key TEXT PRIMARY KEY,
                    channel TEXT NOT NULL,
                    last_inbound_at TEXT NOT NULL,
                    last_outbound_at TEXT,
                    message_count INTEGER NOT NULL DEFAULT 0,
                    context_json TEXT NOT NULL DEFAULT '{}'
                );
                """
            )

    # ------------------------------------------------------------------
    # Bookings (Atomic Double-Booking Prevention)
    # ------------------------------------------------------------------
    def get_available_slots(self, slot_date: str) -> List[str]:
        all_slots = self.tenant_config.available_slots
        with self._connection() as conn:
            rows = conn.execute(
                """
                SELECT slot_time FROM bookings
                WHERE tenant_id = ? AND slot_date = ? AND status IN ('confirmed', 'pending')
                """,
                (self.tenant_config.tenant_id, slot_date),
            ).fetchall()
        booked = {row["slot_time"] for row in rows}
        return [slot for slot in all_slots if slot not in booked]

    def create_booking(
        self,
        *,
        customer_name: str,
        customer_phone: str,
        slot_date: str,
        slot_time: str,
        service_type: str,
        issue_summary: str = "",
        postcode: Optional[str] = None,
        customer_email: Optional[str] = None,
        estimated_min_gbp: Optional[int] = None,
        estimated_max_gbp: Optional[int] = None,
        urgency: str = "standard",
        channel: str = "web",
        status: str = "confirmed",
    ) -> BookingRecord:
        """Atomically reserve an appointment slot, raising SlotUnavailableError on conflict."""
        booking_id = f"BK-{slot_date.replace('-', '')}-{uuid.uuid4().hex[:6].upper()}"
        created_at = utc_now_iso()

        with self._connection() as conn:
            try:
                conn.execute("BEGIN IMMEDIATE;")
                conn.execute(
                    """
                    INSERT INTO bookings (
                        id, tenant_id, customer_name, customer_phone, customer_email,
                        postcode, service_type, issue_summary, slot_date, slot_time,
                        estimated_min_gbp, estimated_max_gbp, urgency, status,
                        channel, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        booking_id,
                        self.tenant_config.tenant_id,
                        customer_name.strip() or "Trade Customer",
                        customer_phone.strip(),
                        customer_email.strip() if customer_email else None,
                        postcode.strip().upper() if postcode else None,
                        service_type.strip(),
                        issue_summary.strip(),
                        slot_date.strip(),
                        slot_time.strip(),
                        estimated_min_gbp,
                        estimated_max_gbp,
                        urgency,
                        status,
                        channel,
                        created_at,
                    ),
                )
                conn.execute("COMMIT;")
            except sqlite3.IntegrityError:
                conn.execute("ROLLBACK;")
                alternatives = self.get_available_slots(slot_date)
                raise SlotUnavailableError(slot_date, slot_time, alternatives)
            except Exception:
                try:
                    conn.execute("ROLLBACK;")
                except sqlite3.Error:
                    pass
                raise

        return BookingRecord(
            id=booking_id,
            tenant_id=self.tenant_config.tenant_id,
            customer_name=customer_name.strip() or "Trade Customer",
            customer_phone=customer_phone.strip(),
            customer_email=customer_email.strip() if customer_email else None,
            postcode=postcode.strip().upper() if postcode else None,
            service_type=service_type.strip(),
            issue_summary=issue_summary.strip(),
            slot_date=slot_date.strip(),
            slot_time=slot_time.strip(),
            estimated_min_gbp=estimated_min_gbp,
            estimated_max_gbp=estimated_max_gbp,
            urgency=urgency,
            status=status,
            channel=channel,
            created_at=created_at,
        )

    def list_bookings(
        self,
        *,
        slot_date: Optional[str] = None,
        status: Optional[str] = None,
    ) -> List[BookingRecord]:
        clauses = ["tenant_id = ?"]
        params: List[Any] = [self.tenant_config.tenant_id]
        if slot_date:
            clauses.append("slot_date = ?")
            params.append(slot_date)
        if status:
            clauses.append("status = ?")
            params.append(status)

        query = (
            f"SELECT * FROM bookings WHERE {' AND '.join(clauses)} "
            "ORDER BY slot_date ASC, slot_time ASC, created_at ASC"
        )
        with self._connection() as conn:
            rows = conn.execute(query, params).fetchall()
        return [BookingRecord(**dict(row)) for row in rows]

    def cancel_booking(self, booking_id: str) -> bool:
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            cur = conn.execute(
                """
                UPDATE bookings SET status = 'cancelled'
                WHERE id = ? AND tenant_id = ? AND status != 'cancelled'
                """,
                (booking_id, self.tenant_config.tenant_id),
            )
            conn.execute("COMMIT;")
            return cur.rowcount > 0

    # ------------------------------------------------------------------
    # GDPR / PECR Opt-Out Suppression Table
    # ------------------------------------------------------------------
    def suppress_contact(
        self,
        contact: str,
        channel: str = "whatsapp",
        reason: str = "USER_STOP",
        raw_message: str = "",
    ) -> Dict[str, Any]:
        key = normalize_contact_key(contact)
        now = utc_now_iso()
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(
                """
                INSERT INTO suppressions (contact_key, channel, reason, raw_message, opted_out_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(contact_key) DO UPDATE SET
                    channel = excluded.channel,
                    reason = excluded.reason,
                    raw_message = excluded.raw_message,
                    opted_out_at = excluded.opted_out_at
                """,
                (key, channel, reason, raw_message[:300], now),
            )
            conn.execute("COMMIT;")
        return {
            "contact_key": key,
            "channel": channel,
            "reason": reason,
            "opted_out_at": now,
        }

    def unsuppress_contact(self, contact: str) -> bool:
        key = normalize_contact_key(contact)
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            cur = conn.execute(
                "DELETE FROM suppressions WHERE contact_key = ?", (key,)
            )
            conn.execute("COMMIT;")
            return cur.rowcount > 0

    def is_suppressed(self, contact: str) -> bool:
        key = normalize_contact_key(contact)
        if not key:
            return False
        with self._connection() as conn:
            row = conn.execute(
                "SELECT 1 FROM suppressions WHERE contact_key = ?", (key,)
            ).fetchone()
        return row is not None

    def list_suppressions(self) -> List[Dict[str, Any]]:
        with self._connection() as conn:
            rows = conn.execute(
                "SELECT * FROM suppressions ORDER BY opted_out_at DESC"
            ).fetchall()
        return [dict(row) for row in rows]

    # ------------------------------------------------------------------
    # Emergency Escalation Log
    # ------------------------------------------------------------------
    def record_escalation(
        self,
        *,
        customer_contact: str,
        assessment: EmergencyAssessment,
        message: str,
        dispatch_status: str = "logged",
    ) -> Dict[str, Any]:
        esc_id = f"ESC-{uuid.uuid4().hex[:8].upper()}"
        now = utc_now_iso()
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(
                """
                INSERT INTO escalations (
                    id, tenant_id, customer_contact, category, severity,
                    message, safety_advice_sent, owner_target_phone,
                    dispatch_status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    esc_id,
                    self.tenant_config.tenant_id,
                    normalize_contact_key(customer_contact) or customer_contact,
                    assessment.category or "emergency",
                    assessment.severity,
                    message[:500],
                    assessment.safety_advice,
                    self.tenant_config.escalation_phone,
                    dispatch_status,
                    now,
                ),
            )
            conn.execute("COMMIT;")
        return {
            "id": esc_id,
            "tenant_id": self.tenant_config.tenant_id,
            "customer_contact": normalize_contact_key(customer_contact) or customer_contact,
            "category": assessment.category or "emergency",
            "severity": assessment.severity,
            "owner_target_phone": self.tenant_config.escalation_phone,
            "dispatch_status": dispatch_status,
            "created_at": now,
        }

    def list_escalations(self) -> List[Dict[str, Any]]:
        with self._connection() as conn:
            rows = conn.execute(
                """
                SELECT * FROM escalations WHERE tenant_id = ?
                ORDER BY created_at DESC
                """,
                (self.tenant_config.tenant_id,),
            ).fetchall()
        return [dict(row) for row in rows]

    # ------------------------------------------------------------------
    # Meta WhatsApp 24-Hour Customer Service Window Tracking
    # ------------------------------------------------------------------
    def record_inbound_message(
        self,
        contact: str,
        channel: str,
        context_update: Optional[Dict[str, Any]] = None,
        inbound_at: Optional[datetime] = None,
    ) -> Dict[str, Any]:
        key = normalize_contact_key(contact) or contact
        ts = (inbound_at or utc_now()).isoformat()
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            existing = conn.execute(
                "SELECT message_count, context_json FROM conversations WHERE contact_key = ?",
                (key,),
            ).fetchone()
            merged_ctx: Dict[str, Any] = {}
            count = 1
            if existing:
                count = int(existing["message_count"]) + 1
                try:
                    merged_ctx = json.loads(existing["context_json"] or "{}")
                except json.JSONDecodeError:
                    merged_ctx = {}
            if context_update:
                merged_ctx.update(context_update)

            conn.execute(
                """
                INSERT INTO conversations (contact_key, channel, last_inbound_at, message_count, context_json)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(contact_key) DO UPDATE SET
                    channel = excluded.channel,
                    last_inbound_at = excluded.last_inbound_at,
                    message_count = excluded.message_count,
                    context_json = excluded.context_json
                """,
                (key, channel, ts, count, json.dumps(merged_ctx)),
            )
            conn.execute("COMMIT;")
        return {
            "contact_key": key,
            "channel": channel,
            "last_inbound_at": ts,
            "message_count": count,
            "context": merged_ctx,
        }

    def record_outbound_message(self, contact: str) -> None:
        key = normalize_contact_key(contact) or contact
        ts = utc_now_iso()
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(
                "UPDATE conversations SET last_outbound_at = ? WHERE contact_key = ?",
                (ts, key),
            )
            conn.execute("COMMIT;")

    def is_within_service_window(
        self,
        contact: str,
        window_hours: int = 24,
        now: Optional[datetime] = None,
    ) -> bool:
        """Verify Meta WhatsApp 24-hour free-form customer service window."""
        key = normalize_contact_key(contact) or contact
        with self._connection() as conn:
            row = conn.execute(
                "SELECT last_inbound_at FROM conversations WHERE contact_key = ?",
                (key,),
            ).fetchone()
        if not row:
            return False
        try:
            last_inbound = datetime.fromisoformat(row["last_inbound_at"])
            if last_inbound.tzinfo is None:
                last_inbound = last_inbound.replace(tzinfo=timezone.utc)
        except ValueError:
            return False
        current = now or utc_now()
        return (current - last_inbound) <= timedelta(hours=window_hours)

    def get_counts(self) -> Dict[str, int]:
        with self._connection() as conn:
            bookings = conn.execute(
                "SELECT COUNT(*) AS c FROM bookings WHERE tenant_id = ? AND status != 'cancelled'",
                (self.tenant_config.tenant_id,),
            ).fetchone()["c"]
            escalations = conn.execute(
                "SELECT COUNT(*) AS c FROM escalations WHERE tenant_id = ?",
                (self.tenant_config.tenant_id,),
            ).fetchone()["c"]
            suppressions = conn.execute(
                "SELECT COUNT(*) AS c FROM suppressions"
            ).fetchone()["c"]
        return {
            "bookings_count": int(bookings),
            "escalations_count": int(escalations),
            "suppressions_count": int(suppressions),
        }
