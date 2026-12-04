import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CalendarCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageSquare,
  PhoneCall,
  Send,
  ShieldAlert,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { cn } from '../lib/cn';

function resolveMonitorApiBase() {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MONITOR_API_URL) {
    return import.meta.env.VITE_MONITOR_API_URL;
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:4310/api';
    }
  }
  return '/api';
}

const MONITOR_API_BASE = resolveMonitorApiBase();

function postTelemetryEvent(payload) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    fetch(`${MONITOR_API_BASE}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  } catch {
    // Offline/static mode — silently ignored
  }
}

const POSTCODE_REGEX = /\b([A-Z]{1,2}\d[A-Z\d]?\s?\d?[A-Z]{0,2}|D\d{1,2})\b/i;
const PHONE_REGEX = /(\+?\d[\d\s-]{8,14}\d)/;

const EMERGENCY_KEYWORDS = [
  'leak',
  'burst',
  'flood',
  'no heat',
  'no hot water',
  'tripping',
  'sparks',
  'power out',
  'locked out',
  'storm',
  'urgent',
  'emergency',
  'overflow',
  'smell gas',
  'wasp',
  'broken',
  'jammed',
  'today',
  'now',
  'asap',
];

function buildBookingRef() {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `JOB-${num}`;
}

function generateAiTurn(userText, context, business) {
  const lower = userText.toLowerCase();
  const services = business.services || [];
  const emergencyFee = business.aiReceptionist?.emergencyFeeGbp || business.emergencyFeeGbp || 85;
  const city = business.city || 'your area';
  const postcodes = business.postcodeArea || 'local postcodes';
  const tone = business.aiReceptionist?.tone || 'friendly';
  const firstCred = (business.accreditations && business.accreditations[0]) || 'Fully Accredited';

  // Extract entities
  const postcodeMatch = userText.match(POSTCODE_REGEX);
  const phoneMatch = userText.match(PHONE_REGEX);
  const nextContext = { ...context };

  if (postcodeMatch) {
    nextContext.postcode = postcodeMatch[1].toUpperCase();
  }
  if (phoneMatch) {
    nextContext.phone = phoneMatch[1].trim();
  }

  // Detect emergency
  const isEmergency = EMERGENCY_KEYWORDS.some((kw) => lower.includes(kw));
  if (isEmergency) {
    nextContext.urgency = 'Emergency / Priority';
  }

  // Match service from trade catalog
  const matchedService = services.find((svc) => {
    const words = svc.name
      .toLowerCase()
      .split(/[\s/&()-]+/)
      .filter((w) => w.length >= 4);
    return words.some((w) => lower.includes(w));
  });

  if (matchedService) {
    nextContext.matchedService = matchedService.name;
    nextContext.estimatedGbp = matchedService.priceGbp;
  }

  // Tone openers
  const tonePrefix =
    tone === 'urgent'
      ? 'Priority dispatch check complete. '
      : tone === 'technical'
      ? 'Diagnostic triage logged. '
      : tone === 'commercial'
      ? 'Commercial SLA desk here. '
      : tone === 'consultative'
      ? 'Thank you for getting in touch. '
      : '';

  // Case 1: Gas smell safety override
  if (lower.includes('smell gas') || lower.includes('gas leak')) {
    nextContext.urgency = 'CRITICAL SAFETY';
    return {
      text: `Safety first: if you smell gas right now, please turn off the emergency control valve at your meter, open windows, avoid switches, and call the National Gas Emergency Service on 0800 111 999 immediately. Once Cadent/SGN make it safe, our Gas Safe team in ${city} can attend for £${emergencyFee} to repair and re-commission your system.`,
      nextContext,
      showSlots: true,
      suggestedSlots: ['Urgent Standby (60 mins)', 'Today Priority Slot'],
    };
  }

  // Case 2: User provided phone number -> confirm callback/booking
  if (phoneMatch && !nextContext.bookingRef) {
    const ref = buildBookingRef();
    nextContext.bookingRef = ref;
    const slotText = nextContext.selectedSlot || 'Next available priority window';
    const estText = nextContext.estimatedGbp
      ? `Guide price: £${nextContext.estimatedGbp} GBP`
      : `Diagnostic rate from £${emergencyFee} GBP`;

    return {
      text: `All locked in! Reference ${ref} is confirmed for ${business.businessName}. We’ve texted & WhatsApped ${nextContext.phone} with your slot (${slotText}) and ${estText}. Our local engineer covering ${nextContext.postcode || postcodes} will call 20 minutes before arrival.`,
      nextContext,
      showSlots: false,
      bookingConfirmed: true,
    };
  }

  // Case 3: Asking about price / quote / cost
  if (lower.includes('how much') || lower.includes('cost') || lower.includes('price') || lower.includes('quote') || matchedService) {
    if (matchedService) {
      return {
        text: `${tonePrefix}For ${matchedService.name}, our transparent guide price is ${matchedService.priceLabel} (${matchedService.duration}) — ${matchedService.description} ${
          nextContext.postcode
            ? `Good news: we actively cover ${nextContext.postcode} (${postcodes}).`
            : `We cover ${city} (${postcodes}) with zero hidden callout fees.`
        } Would you like to lock in one of these slots or share your mobile number for a WhatsApp quote?`,
        nextContext,
        showSlots: true,
        suggestedSlots: matchedService.emergency
          ? ['Priority Today (60–90m)', 'Today 15:00–17:00', 'Tomorrow 08:30–10:30']
          : ['Tomorrow 08:30–10:30', 'Tomorrow 13:00–15:00', 'Thu 09:00–11:00'],
      };
    }

    const top3 = services
      .slice(0, 3)
      .map((s) => `• ${s.name}: ${s.priceLabel}`)
      .join('\n');
    return {
      text: `${tonePrefix}Here are our upfront GBP (£) guide rates for ${city}:\n${top3}\n\nEvery job comes with a written fixed quote before work starts (${firstCred}). Drop your postcode or pick a slot below to reserve a visit.`,
      nextContext,
      showSlots: true,
      suggestedSlots: ['Today Priority Callout', 'Tomorrow Morning (08:30)', 'Tomorrow Afternoon (13:30)'],
    };
  }

  // Case 4: Emergency triage
  if (isEmergency) {
    nextContext.estimatedGbp = emergencyFee;
    return {
      text: `${tonePrefix}I’ve flagged this as a Priority Callout for ${business.businessName}. Our local ${
        business.tradesperson || 'engineer'
      } covering ${nextContext.postcode || postcodes} can typically attend within ${
        business.responseTime || '60 minutes'
      }. Emergency attendance starts from £${emergencyFee} GBP with fixed written repair pricing before we start. Select an urgent arrival slot below or share your postcode & mobile number.`,
      nextContext,
      showSlots: true,
      suggestedSlots: ['Urgent Dispatch (60 min ETA)', 'Today 14:30–16:30', 'Today Evening 17:30–19:30'],
    };
  }

  // Case 5: Postcode check
  if (postcodeMatch || lower.includes('postcode') || lower.includes('cover') || lower.includes('area')) {
    return {
      text: `${tonePrefix}Yes — our engineers cover ${nextContext.postcode || city} and all surrounding ${postcodes} postcodes daily with zero travel surcharge. ${firstCred}, with standard rates from £${emergencyFee}. Which slot works best for a visit or free estimate?`,
      nextContext,
      showSlots: true,
      suggestedSlots: ['Tomorrow 08:30–10:30', 'Tomorrow 13:00–15:00', 'Friday Morning'],
    };
  }

  // Case 6: Accreditation / FAQ check
  if (lower.includes('safe') || lower.includes('insur') || lower.includes('cert') || lower.includes('warrant') || lower.includes('guarantee')) {
    const faqs = business.aiReceptionist?.faqs || [];
    const answer = faqs[0]?.a || `Yes — we are ${firstCred}, fully insured, and provide written guarantees on all workmanship.`;
    return {
      text: `${answer} All certificates and GBP invoices are delivered digitally on completion. Would you like to book a visit or get an estimate?`,
      nextContext,
      showSlots: true,
      suggestedSlots: ['Book Free Estimate', 'Tomorrow 09:00–11:00', 'WhatsApp Callback'],
    };
  }

  // Default smart qualification reply
  return {
    text: `${tonePrefix}Got it — I can arrange a ${firstCred} specialist from ${business.businessName} for you in ${city}. Standard callouts start from £${emergencyFee} GBP with written fixed quotes upfront. Share your postcode (e.g. ${
      postcodes.split('–')[0] || 'M20'
    }) or tap a slot below so we can confirm right away.`,
    nextContext,
    showSlots: true,
    suggestedSlots: ['Urgent Today Slot', 'Tomorrow 08:30–10:30', 'Tomorrow 14:00–16:00'],
  };
}

export default function TradeChatWidget({
  business,
  palette,
  mode = 'floating',
  initialOpen = false,
  onLeadCaptured,
}) {
  const accent = palette?.accent || '#0F766E';
  const accentText = palette?.accentText || '#FFFFFF';
  const isDark = Boolean(palette?.bg && ['#09090B', '#111827', '#0C0C0E', '#070B14'].includes(palette.bg));

  const businessKey = `${business?.businessName || 'trade'}-${business?.city || 'uk'}-${business?.aiReceptionist?.tone || 'std'}`;

  const [isOpen, setIsOpen] = useState(mode === 'embedded' ? true : initialOpen);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [leadCtx, setLeadCtx] = useState({
    urgency: 'Standard',
    postcode: null,
    phone: null,
    matchedService: null,
    estimatedGbp: null,
    selectedSlot: null,
    bookingRef: null,
  });

  const initialGreeting = useMemo(() => {
    if (business?.aiReceptionist?.greeting) return business.aiReceptionist.greeting;
    return `Hi! I’m the 24/7 AI Receptionist for ${business?.businessName || 'our trade team'} in ${
      business?.city || 'your area'
    }. Tell me what you need help with and your postcode for an instant £ estimate & booking.`;
  }, [business]);

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'ai',
      text: initialGreeting,
      time: 'Just now',
      showSlots: false,
    },
  ]);

  const scrollRef = useRef(null);

  // Reset conversation neatly when template/business changes
  useEffect(() => {
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'ai',
        text: initialGreeting,
        time: 'Just now',
        showSlots: false,
      },
    ]);
    setLeadCtx({
      urgency: 'Standard',
      postcode: null,
      phone: null,
      matchedService: null,
      estimatedGbp: null,
      selectedSlot: null,
      bookingRef: null,
    });
  }, [businessKey, initialGreeting]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping, isOpen]);

  const quickPrompts = business?.aiReceptionist?.quickPrompts || [
    'Emergency repair needed today',
    'How much is a standard callout in £?',
    `Do you cover ${business?.postcodeArea || 'my postcode'}?`,
    'Book a free quote visit',
  ];

  const handleSend = async (overrideText) => {
    const text = (overrideText ?? input).trim();
    if (!text || isTyping) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) setInput('');
    setIsTyping(true);

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      const res = await fetch(`${MONITOR_API_BASE}/receptionist/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: business?.slug || '',
          business,
          message: text,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const cloud = await res.json();
        if (cloud?.ok && cloud.reply) {
          const mergedCtx = {
            ...leadCtx,
            ...(cloud.context || {}),
            urgency: cloud.context?.urgency || leadCtx.urgency,
            postcode: cloud.context?.postcode || leadCtx.postcode,
            phone: cloud.context?.phone || leadCtx.phone,
            matchedService: cloud.context?.matchedService || leadCtx.matchedService,
            estimatedGbp: cloud.context?.estimatedGbp || leadCtx.estimatedGbp,
            bookingRef: cloud.context?.bookingRef || leadCtx.bookingRef,
          };
          setLeadCtx(mergedCtx);
          const openLabels = Array.isArray(cloud.openSlots)
            ? cloud.openSlots.map((s) => s.label).slice(0, 3)
            : [];
          const confirmed = Boolean(cloud.booking);

          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: 'ai',
              text: cloud.reply,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              showSlots: !confirmed && openLabels.length > 0,
              suggestedSlots: openLabels,
              bookingConfirmed: confirmed,
            },
          ]);
          setIsTyping(false);
          if (confirmed && onLeadCaptured) {
            onLeadCaptured(mergedCtx);
          }
          return;
        }
      }
    } catch {
      // Seamless local deterministic fallback below if offline
    }

    postTelemetryEvent({
      type: 'ai_receptionist_message',
      source: 'trade_chat_widget',
      businessName: business?.businessName,
      city: business?.city,
      messagePreview: text.slice(0, 120),
      timestamp: new Date().toISOString(),
    });

    const result = generateAiTurn(text, leadCtx, business || {});
    setLeadCtx(result.nextContext);
    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'ai',
        text: result.text,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        showSlots: result.showSlots,
        suggestedSlots: result.suggestedSlots || [],
        bookingConfirmed: result.bookingConfirmed,
      },
    ]);
    setIsTyping(false);

    if (result.bookingConfirmed && onLeadCaptured) {
      onLeadCaptured(result.nextContext);
    }
  };

  const handlePickSlot = (slotLabel) => {
    const ref = buildBookingRef();
    const updatedCtx = {
      ...leadCtx,
      selectedSlot: slotLabel,
      bookingRef: ref,
    };
    setLeadCtx(updatedCtx);

    const userMsg = {
      id: `u-slot-${Date.now()}`,
      role: 'user',
      text: `Reserve slot: ${slotLabel}`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const aiMsg = {
      id: `a-slot-${Date.now() + 1}`,
      role: 'ai',
      text: `Provisional slot held: ${slotLabel} (Ref: ${ref}). Drop your mobile number here (e.g. 07700 900123) or tap "Continue on WhatsApp" below so our engineer can confirm arrival & send your fixed GBP quote.`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      bookingConfirmed: true,
    };

    setMessages((prev) => [...prev, userMsg, aiMsg]);

    postTelemetryEvent({
      type: 'ai_slot_reserved',
      source: 'trade_chat_widget',
      businessName: business?.businessName,
      slot: slotLabel,
      bookingRef: ref,
      estimatedGbp: updatedCtx.estimatedGbp || business?.aiReceptionist?.emergencyFeeGbp || 85,
      timestamp: new Date().toISOString(),
    });

    if (onLeadCaptured) {
      onLeadCaptured(updatedCtx);
    }
  };

  const whatsappNumber = (business?.whatsapp || business?.phone || '+447700900123').replace(/[^+\d]/g, '').replace(/^\+/, '');
  const whatsappText = encodeURIComponent(
    `Hi ${business?.businessName || ''}, I chatted with your 24/7 AI Receptionist${
      leadCtx.bookingRef ? ` (Ref: ${leadCtx.bookingRef})` : ''
    }.${leadCtx.matchedService ? ` Service: ${leadCtx.matchedService}.` : ''}${
      leadCtx.selectedSlot ? ` Preferred slot: ${leadCtx.selectedSlot}.` : ''
    }${leadCtx.postcode ? ` Postcode: ${leadCtx.postcode}.` : ''}`
  );
  const whatsappHref = `https://wa.me/${whatsappNumber || '447700900123'}?text=${whatsappText}`;

  const chatPanel = (
    <div
      className={cn(
        'flex flex-col overflow-hidden border shadow-2xl',
        mode === 'embedded' ? 'h-full w-full rounded-xl' : 'w-[340px] sm:w-[375px] h-[510px] rounded-2xl',
        isDark
          ? 'bg-[#111318] border-zinc-800 text-zinc-100'
          : 'bg-white border-zinc-200 text-zinc-900'
      )}
    >
      {/* Header */}
      <div
        className="px-4 py-3 flex items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: accent, color: accentText }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-black/15 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate flex items-center gap-1.5">
              <span>{business?.aiReceptionist?.agentName || '24/7 AI Receptionist'}</span>
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
            </div>
            <div className="text-[11px] opacity-85 truncate">
              {business?.businessName} · Replies in &lt;2s
            </div>
          </div>
        </div>
        {mode === 'floating' && (
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close AI Receptionist"
            className="p-1 rounded-md hover:bg-black/15 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Live Lead Telemetry Strip */}
      <div
        className={cn(
          'px-3.5 py-2 text-[11px] border-b flex flex-wrap items-center gap-2 shrink-0',
          isDark ? 'bg-zinc-900/90 border-zinc-800 text-zinc-300' : 'bg-zinc-50 border-zinc-200 text-zinc-600'
        )}
      >
        <span className="inline-flex items-center gap-1 font-medium">
          {leadCtx.urgency !== 'Standard' ? (
            <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
          ) : (
            <Clock className="w-3.5 h-3.5 text-emerald-600" />
          )}
          {leadCtx.urgency}
        </span>
        {leadCtx.postcode && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono">
            <MapPin className="w-3 h-3" />
            {leadCtx.postcode}
          </span>
        )}
        {leadCtx.estimatedGbp && (
          <span className="font-mono font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
            Est. £{leadCtx.estimatedGbp}
          </span>
        )}
        {leadCtx.bookingRef && (
          <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-600 dark:text-emerald-400 ml-auto">
            <CheckCircle2 className="w-3 h-3" />
            {leadCtx.bookingRef}
          </span>
        )}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {messages.map((msg) => (
          <div key={msg.id} className={cn('flex flex-col', msg.role === 'user' ? 'items-end' : 'items-start')}>
            <div className="flex items-end gap-1.5 max-w-[88%]">
              {msg.role === 'ai' && (
                <div
                  className={cn(
                    'w-6 h-6 rounded-full flex items-center justify-center shrink-0 mb-0.5',
                    isDark ? 'bg-zinc-800 text-zinc-200' : 'bg-zinc-100 text-zinc-700'
                  )}
                >
                  <Sparkles className="w-3 h-3" />
                </div>
              )}
              <div
                className={cn(
                  'px-3 py-2 rounded-2xl text-xs leading-relaxed whitespace-pre-line',
                  msg.role === 'user'
                    ? 'rounded-br-sm font-medium'
                    : isDark
                    ? 'bg-zinc-800/90 text-zinc-100 rounded-bl-sm'
                    : 'bg-zinc-100 text-zinc-800 rounded-bl-sm'
                )}
                style={msg.role === 'user' ? { backgroundColor: accent, color: accentText } : undefined}
              >
                {msg.text}
              </div>
              {msg.role === 'user' && (
                <div
                  className={cn(
                    'w-6 h-6 rounded-full flex items-center justify-center shrink-0 mb-0.5',
                    isDark ? 'bg-zinc-800 text-zinc-300' : 'bg-zinc-200 text-zinc-700'
                  )}
                >
                  <User className="w-3 h-3" />
                </div>
              )}
            </div>

            {/* Interactive Slot Chips */}
            {msg.role === 'ai' && msg.showSlots && msg.suggestedSlots?.length > 0 && (
              <div className="mt-2 ml-7 flex flex-wrap gap-1.5">
                {msg.suggestedSlots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => handlePickSlot(slot)}
                    className={cn(
                      'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all hover:scale-[1.02]',
                      isDark
                        ? 'bg-zinc-900 border-zinc-700 text-zinc-100 hover:border-emerald-400'
                        : 'bg-white border-zinc-300 text-zinc-800 hover:border-zinc-900'
                    )}
                  >
                    <CalendarCheck className="w-3 h-3 text-emerald-500" />
                    {slot}
                  </button>
                ))}
              </div>
            )}

            {/* WhatsApp Handoff Action */}
            {msg.role === 'ai' && msg.bookingConfirmed && (
              <div className="mt-2 ml-7 flex flex-wrap gap-2">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                >
                  <PhoneCall className="w-3 h-3" />
                  Continue on WhatsApp
                  <ExternalLink className="w-3 h-3 opacity-80" />
                </a>
              </div>
            )}
          </div>
        ))}

        {isTyping && (
          <div className="flex items-center gap-2 text-xs text-zinc-400 ml-7">
            <span className="inline-flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce [animation-delay:120ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce [animation-delay:240ms]" />
            </span>
            <span>Checking engineer slots & £ rates...</span>
          </div>
        )}
      </div>

      {/* Quick Prompts */}
      <div
        className={cn(
          'px-3 py-2 border-t flex gap-1.5 overflow-x-auto shrink-0',
          isDark ? 'border-zinc-800 bg-zinc-900/60' : 'border-zinc-200 bg-zinc-50/70'
        )}
      >
        {quickPrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => handleSend(prompt)}
            className={cn(
              'shrink-0 text-[11px] px-2.5 py-1 rounded-full border transition-colors',
              isDark
                ? 'border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:border-zinc-500'
                : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
            )}
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className={cn(
          'p-2.5 border-t flex items-center gap-2 shrink-0',
          isDark ? 'border-zinc-800 bg-[#0D0F14]' : 'border-zinc-200 bg-white'
        )}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Describe job, postcode (e.g. M20), or ask £ price..."
          className={cn(
            'flex-1 text-xs px-3 py-2 rounded-lg border outline-none transition-colors',
            isDark
              ? 'bg-zinc-900 border-zinc-700 text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500'
              : 'bg-zinc-50 border-zinc-200 text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400'
          )}
        />
        <button
          type="submit"
          aria-label="Send message"
          className="p-2 rounded-lg transition-transform active:scale-95 shrink-0"
          style={{ backgroundColor: accent, color: accentText }}
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );

  if (mode === 'embedded') {
    return chatPanel;
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end">
      {isOpen ? (
        chatPanel
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group flex items-center gap-2.5 pl-3.5 pr-4 py-3 rounded-full shadow-2xl border border-black/10 transition-transform hover:scale-[1.03] active:scale-[0.98]"
          style={{ backgroundColor: accent, color: accentText }}
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-300" />
          </span>
          <MessageSquare className="w-4 h-4" />
          <div className="text-left leading-tight">
            <div className="text-xs font-semibold">24/7 AI Quote & Booking</div>
            <div className="text-[10px] opacity-85">Instant £ estimate · Online now</div>
          </div>
        </button>
      )}
    </div>
  );
}
