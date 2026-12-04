import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Send,
  RotateCcw,
  Sparkles,
  PhoneMissed,
  Calendar,
  MapPin,
  ShieldCheck,
  ExternalLink,
  MessageCircle,
  Zap,
  Flame,
  Home,
} from 'lucide-react';
import { OFFER_CONFIG } from '../config/offer';
import { cn } from '../lib/cn';

const TRADE_SCENARIOS = [
  {
    id: 'plumbing',
    label: 'Boiler Emergency (Plumbing)',
    icon: Flame,
    company: 'Manchester Boiler & Heating Ltd',
    slug: 'manchester-boiler-plumbing',
    accreditation: 'Gas Safe #594120',
    area: 'Greater Manchester (M1–M25)',
    postcodeRegex: /\bM\d{1,2}\b/i,
    defaultPostcode: 'M20',
    calloutRate: '£95 diagnostic',
    guideRange: '£180 – £420',
    slots: ['Today 17:30 – 19:30 (Emergency)', 'Tomorrow 08:30 – 10:30', 'Tomorrow 11:30 – 13:30'],
    initialMessages: [
      {
        role: 'ai',
        time: 'Now',
        text: 'Hi! You have reached Manchester Boiler & Heating Ltd (Gas Safe). Need an emergency boiler repair, annual service, or leak fix? Tell me what is happening and your Manchester postcode.',
      },
    ],
    quickPrompts: [
      'My Worcester combi boiler lost pressure and has no hot water in M20',
      'How much is an emergency callout?',
      'Book tomorrow 08:30 – 10:30, name is Sarah, 14 Oak Road M20',
    ],
  },
  {
    id: 'electrical',
    label: 'Fuseboard Fault (Electrical)',
    icon: Zap,
    company: 'Dublin Spark Electrical Ltd',
    slug: 'dublin-spark-electrical',
    accreditation: 'Safe Electric / NICEIC',
    area: 'Dublin & Surrounding (D1–D24)',
    postcodeRegex: /\bD\d{1,2}\b/i,
    defaultPostcode: 'D06',
    calloutRate: '£85 callout',
    guideRange: '£160 – £390',
    slots: ['Today 18:00 – 20:00 (Priority)', 'Tomorrow 09:00 – 11:00', 'Tomorrow 14:00 – 16:00'],
    initialMessages: [
      {
        role: 'ai',
        time: 'Now',
        text: 'Hello from Dublin Spark Electrical Ltd. Whether it is a tripping RCD fuseboard, EV charger quote, or urgent fault — drop your issue and postcode and I will check availability.',
      },
    ],
    quickPrompts: [
      'Our RCD fuseboard keeps tripping every time the shower turns on in D06',
      'What is the price for a fault find or consumer unit upgrade?',
      'Book Tomorrow 09:00 – 11:00 for Mark Byrne, 22 Rathgar Ave D06',
    ],
  },
  {
    id: 'roofing',
    label: 'Storm Roof Leak (Roofing)',
    icon: Home,
    company: 'Bristol Apex Roofing',
    slug: 'bristol-apex-roofing',
    accreditation: 'NFRC Certified',
    area: 'Bristol & Bath (BS1–BS20)',
    postcodeRegex: /\bBS\d{1,2}\b/i,
    defaultPostcode: 'BS8',
    calloutRate: '£110 make-safe inspection',
    guideRange: '£320 – £780',
    slots: ['Tomorrow 08:00 – 10:00 (Make-Safe)', 'Tomorrow 13:00 – 15:00', 'Thursday 09:30 – 11:30'],
    initialMessages: [
      {
        role: 'ai',
        time: 'Now',
        text: 'Hi! Bristol Apex Roofing 24/7 desk here. Active leak, slipped tiles after high winds, or flat roof quote? Share your BS postcode and a quick summary of the issue.',
      },
    ],
    quickPrompts: [
      'Water is dripping into our loft after last night wind in BS8',
      'How much to replace slipped ridge tiles and make safe?',
      'Book Tomorrow 08:00 – 10:00 — Claire Davies, 9 Clifton Park BS8',
    ],
  },
];

function formatGbpWhole(val) {
  return `£${Math.round(val).toLocaleString('en-GB')}`;
}

function generateAiReply(scenario, userText, currentLead) {
  const lower = userText.toLowerCase();
  const nextLead = { ...currentLead };

  // Extract postcode if present
  const pcMatch = userText.match(scenario.postcodeRegex);
  if (pcMatch) {
    nextLead.postcode = `${pcMatch[0].toUpperCase()} · Verified in area`;
  }

  // Detect urgency
  if (
    lower.includes('leak') ||
    lower.includes('no hot water') ||
    lower.includes('tripping') ||
    lower.includes('emergency') ||
    lower.includes('burst') ||
    lower.includes('dripping') ||
    lower.includes('pressure')
  ) {
    nextLead.urgency = 'High · Emergency Triage';
    nextLead.estValue = scenario.guideRange;
  } else if (lower.includes('quote') || lower.includes('price') || lower.includes('much') || lower.includes('cost')) {
    nextLead.estValue = scenario.guideRange;
    if (nextLead.urgency === 'Awaiting details') {
      nextLead.urgency = 'Standard · Quote Enquiry';
    }
  }

  // Detect slot booking
  const matchedSlot = scenario.slots.find((slot) => {
    const firstChunk = slot.split(' ')[0].toLowerCase();
    const timeChunk = slot.match(/\d{2}:\d{2}/)?.[0] || '';
    return lower.includes('book') || (timeChunk && lower.includes(timeChunk)) || lower.includes(firstChunk);
  });

  if (lower.includes('book') || matchedSlot) {
    const slotPicked = matchedSlot || scenario.slots[1];
    nextLead.slot = slotPicked;
    nextLead.ownerAlertSent = true;
    if (nextLead.postcode === 'Pending check') {
      nextLead.postcode = `${scenario.defaultPostcode} · Verified in area`;
    }
    if (nextLead.urgency === 'Awaiting details') {
      nextLead.urgency = 'Priority · Confirmed Booking';
    }
    nextLead.estValue = scenario.guideRange;

    return {
      lead: nextLead,
      reply: `Confirmed — I have pencilled you in for ${slotPicked} with ${scenario.company} (${scenario.accreditation}). Our on-duty engineer has just received your WhatsApp dispatch brief and will text 20 minutes before arrival. Guide price: ${scenario.calloutRate} (${scenario.guideRange} typical completed job).`,
    };
  }

  if (lower.includes('much') || lower.includes('price') || lower.includes('cost') || lower.includes('quote')) {
    return {
      lead: nextLead,
      reply: `Transparent GBP pricing: our ${scenario.calloutRate} covers full inspection and upfront written quote before work starts. Most jobs of this type finish between ${scenario.guideRange}. Would you like me to hold ${scenario.slots[0]} or ${scenario.slots[1]}?`,
    };
  }

  // Default smart qualification reply
  const pcNote = pcMatch
    ? `Great — ${pcMatch[0].toUpperCase()} is right inside our ${scenario.area} coverage zone.`
    : `We cover ${scenario.area} with rapid dispatch.`;

  return {
    lead: nextLead,
    reply: `${pcNote} Based on your description, I have flagged this as priority (${scenario.guideRange} typical repair range; ${scenario.calloutRate}). Next available slots: ${scenario.slots[0]} or ${scenario.slots[1]}. Reply "Book" with your preferred slot and address to confirm.`,
  };
}

export default function TradesPage({ onOpenBooking }) {
  const [scenarioId, setScenarioId] = useState('plumbing');
  const scenario = useMemo(
    () => TRADE_SCENARIOS.find((s) => s.id === scenarioId) || TRADE_SCENARIOS[0],
    [scenarioId]
  );

  const [messages, setMessages] = useState(scenario.initialMessages);
  const [inputValue, setInputValue] = useState('');
  const [leadState, setLeadState] = useState({
    urgency: 'Awaiting details',
    postcode: 'Pending check',
    estValue: '—',
    slot: 'Not booked yet',
    ownerAlertSent: false,
  });

  // Missed-Call ROI Calculator (£ GBP)
  const [missedPerWeek, setMissedPerWeek] = useState(6);
  const [avgJobGbp, setAvgJobGbp] = useState(360);
  const [closeRatePct, setCloseRatePct] = useState(45);

  const roi = useMemo(() => {
    const monthlyEnquiries = missedPerWeek * 4.33;
    const lostJobs = monthlyEnquiries * (closeRatePct / 100);
    const monthlyLeak = lostJobs * avgJobGbp;
    const annualLeak = monthlyLeak * 12;
    const starterPaybackJobs = (149 / Math.max(1, avgJobGbp)).toFixed(2);
    const growthPaybackJobs = (249 / Math.max(1, avgJobGbp)).toFixed(2);
    return {
      lostJobs: lostJobs.toFixed(1),
      monthlyLeak,
      annualLeak,
      starterPaybackJobs,
      growthPaybackJobs,
      starterRoi: (monthlyLeak / 149).toFixed(1),
      growthRoi: (monthlyLeak / 249).toFixed(1),
    };
  }, [missedPerWeek, avgJobGbp, closeRatePct]);

  const handleSelectScenario = (nextId) => {
    const nextScenario = TRADE_SCENARIOS.find((s) => s.id === nextId) || TRADE_SCENARIOS[0];
    setScenarioId(nextId);
    setMessages(nextScenario.initialMessages);
    setInputValue('');
    setLeadState({
      urgency: 'Awaiting details',
      postcode: 'Pending check',
      estValue: '—',
      slot: 'Not booked yet',
      ownerAlertSent: false,
    });
  };

  const handleSendMessage = (rawText) => {
    const text = (rawText ?? inputValue).trim();
    if (!text) return;

    const userMsg = { role: 'user', time: 'Just now', text };
    const { reply, lead } = generateAiReply(scenario, text, leadState);
    const aiMsg = { role: 'ai', time: '3.1s', text: reply };

    setMessages((prev) => [...prev, userMsg, aiMsg]);
    setLeadState(lead);
    setInputValue('');
  };

  const { trades } = OFFER_CONFIG;

  return (
    <div className="min-h-screen bg-canvas text-fg">
      {/* HERO */}
      <section className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2.5 font-mono text-xs text-accent">
              <span className="inline-block h-px w-5 bg-accent" aria-hidden="true" />
              <span>{trades.badge}</span>
            </div>

            <h1 className="mt-4 font-serif text-4xl leading-[1.06] tracking-tight text-fg sm:text-5xl lg:text-6xl">
              A high-trust trade website +{' '}
              <span className="italic">24/7 AI Receptionist</span> that books jobs while you are on
              the tools.
            </h1>

            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-fg-muted sm:text-[15px]">
              Designed specifically for UK &amp; Ireland plumbers, heating engineers, electricians,
              roofers, and HVAC contractors (£8k–£400k/yr turnover). Answer Web &amp; WhatsApp
              enquiries in under 4 seconds, verify postcodes, quote guide £ rates, and capture
              confirmed jobs automatically.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/studio"
                className="inline-flex items-center gap-2 rounded-lg bg-fg px-5 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
              >
                <Sparkles className="h-4 w-4" />
                <span>Customize 150 Templates in Vision Studio</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <button
                type="button"
                onClick={() =>
                  onOpenBooking({ tab: 'invoice', service: 'trades', plan: 'starter' })
                }
                className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-surface-subtle"
              >
                <span>Start Starter — £149/mo</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenBooking({ tab: 'preview', service: 'trades' })}
                className="text-xs font-medium text-fg-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
              >
                Or request a Free Custom Trade Preview →
              </button>
            </div>

            <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 sm:grid-cols-4">
              {[
                { value: '£0', label: 'Setup Promo' },
                { value: '< 4s', label: 'AI Reply Speed' },
                { value: '150', label: 'Trade Templates' },
                { value: '£149/mo', label: 'Starter GBP Plan' },
              ].map((stat) => (
                <div key={stat.label}>
                  <dt className="text-[11px] text-fg-subtle">{stat.label}</dt>
                  <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-fg">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* INTERACTIVE IN-BROWSER AI RECEPTIONIST SIMULATOR */}
      <section id="simulator" className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="font-mono text-xs text-accent">01 / Interactive Simulator</p>
              <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
                Test the 24/7 AI Receptionist live in your browser
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-fg-muted">
                Pick a trade below, click a realistic homeowner message (or type your own), and
                watch the receptionist triage urgency, verify postcode coverage, quote GBP ranges,
                and lock in a diary slot.
              </p>
            </div>

            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Trade scenario">
              {TRADE_SCENARIOS.map((item) => {
                const Icon = item.icon;
                const active = item.id === scenarioId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectScenario(item.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors',
                      active
                        ? 'border-fg bg-fg text-canvas'
                        : 'border-line bg-canvas text-fg-muted hover:border-line-strong hover:text-fg'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-canvas lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Left: Chat Interface */}
            <div className="flex flex-col lg:col-span-7">
              <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-subtle/60 px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-fg">{scenario.company}</p>
                  <p className="font-mono text-[11px] text-fg-subtle">
                    {scenario.accreditation} · {scenario.area}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectScenario(scenarioId)}
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-fg-muted transition-colors hover:text-fg"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>

              {/* Chat Thread */}
              <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ minHeight: '300px', maxHeight: '380px' }}>
                {messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      'flex flex-col',
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    )}
                  >
                    <div
                      className={cn(
                        'max-w-[88%] rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed',
                        msg.role === 'user'
                          ? 'border-fg bg-fg text-canvas'
                          : 'border-line bg-surface text-fg'
                      )}
                    >
                      <p>{msg.text}</p>
                    </div>
                    <span className="mt-1 font-mono text-[10px] text-fg-subtle">
                      {msg.role === 'user' ? 'Homeowner' : 'AI Receptionist'} · {msg.time}
                    </span>
                  </div>
                ))}
              </div>

              {/* Quick Prompt Chips */}
              <div className="border-t border-line bg-surface-subtle/40 px-4 py-2.5">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                  Try a realistic customer message:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {scenario.quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSendMessage(prompt)}
                      className="rounded-md border border-line bg-surface px-2.5 py-1 text-left text-[11px] text-fg-muted transition-colors hover:border-accent hover:text-fg"
                    >
                      “{prompt}”
                    </button>
                  ))}
                </div>
              </div>

              {/* Input Row */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-center gap-2 border-t border-line bg-surface px-4 py-3"
              >
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="Type a homeowner enquiry (include a postcode like M20, D06, or BS8)..."
                  className="flex-1 rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-fg focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-fg px-3.5 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </div>

            {/* Right: Live Lead Qualification & Owner WhatsApp Alert Panel */}
            <div className="flex flex-col justify-between bg-surface p-5 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                    Live Lead Capture Ledger
                  </p>
                  <span
                    className={cn(
                      'rounded px-2 py-0.5 font-mono text-[10px]',
                      leadState.ownerAlertSent
                        ? 'bg-accent-soft text-accent'
                        : 'border border-line bg-canvas text-fg-subtle'
                    )}
                  >
                    {leadState.ownerAlertSent ? 'Booked & Dispatched' : 'Listening'}
                  </span>
                </div>

                <dl className="divide-y divide-line text-xs">
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-fg-subtle">Urgency Triage</dt>
                    <dd className="font-mono font-medium text-fg">{leadState.urgency}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="flex items-center gap-1.5 text-fg-subtle">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Postcode Check</span>
                    </dt>
                    <dd className="font-mono font-medium text-fg">{leadState.postcode}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-fg-subtle">Est. Job Value (GBP)</dt>
                    <dd className="font-mono font-semibold text-accent">{leadState.estValue}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="flex items-center gap-1.5 text-fg-subtle">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Calendar Slot</span>
                    </dt>
                    <dd className="font-mono font-medium text-fg">{leadState.slot}</dd>
                  </div>
                </dl>

                {/* Simulated Owner WhatsApp Dispatch Preview */}
                <div className="mt-4 rounded-lg border border-line bg-canvas p-3.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-fg">
                      <MessageCircle className="h-3.5 w-3.5 text-accent" />
                      Owner WhatsApp Lead Alert
                    </span>
                    <span className="font-mono text-[10px] text-fg-subtle">Instant</span>
                  </div>
                  <p className="mt-2 font-mono text-[11px] leading-relaxed text-fg-muted">
                    {leadState.ownerAlertSent
                      ? `[NEW BOOKED JOB] ${scenario.company} · ${leadState.postcode} · ${leadState.slot} · Est. ${leadState.estValue}. Full transcript logged.`
                      : 'Interact with the simulator on the left to see the structured WhatsApp job brief pushed to your phone automatically.'}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                <Link
                  to={`/sites/${scenario.slug}`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-medium text-fg transition-colors hover:border-line-strong"
                >
                  <span>View Full Live Demo Site</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to={`/studio?slug=${scenario.slug}`}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-fg px-3 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <span>Customize</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MISSED-CALL ROI CALCULATOR (GBP £) */}
      <section id="roi-calculator" className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8 max-w-2xl">
            <p className="font-mono text-xs text-fg-subtle">02 / Missed-Call ROI Calculator</p>
            <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
              One recovered boiler or rewire job pays for months of AI Vanguard
            </h2>
          </div>

          <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            <div className="space-y-5 p-6 lg:col-span-7">
              <div className="flex items-center gap-2">
                <PhoneMissed className="h-4 w-4 text-accent" />
                <h3 className="text-sm font-semibold text-fg">
                  Adjust to match your weekly call volume
                </h3>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="trades-missed" className="text-fg-muted">
                      Unanswered calls / late WhatsApp replies per week
                    </label>
                    <span className="font-mono font-semibold tabular-nums text-fg">
                      {missedPerWeek} / week
                    </span>
                  </div>
                  <input
                    id="trades-missed"
                    type="range"
                    min={1}
                    max={25}
                    step={1}
                    value={missedPerWeek}
                    onChange={(e) => setMissedPerWeek(Number(e.target.value))}
                    className="w-full accent-[#0F766E]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="trades-avg" className="text-fg-muted">
                      Average completed job value (GBP £)
                    </label>
                    <span className="font-mono font-semibold tabular-nums text-fg">
                      {formatGbpWhole(avgJobGbp)}
                    </span>
                  </div>
                  <input
                    id="trades-avg"
                    type="range"
                    min={100}
                    max={1500}
                    step={20}
                    value={avgJobGbp}
                    onChange={(e) => setAvgJobGbp(Number(e.target.value))}
                    className="w-full accent-[#0F766E]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="trades-close" className="text-fg-muted">
                      Enquiry-to-job win rate when answered instantly
                    </label>
                    <span className="font-mono font-semibold tabular-nums text-fg">
                      {closeRatePct}%
                    </span>
                  </div>
                  <input
                    id="trades-close"
                    type="range"
                    min={20}
                    max={80}
                    step={5}
                    value={closeRatePct}
                    onChange={(e) => setCloseRatePct(Number(e.target.value))}
                    className="w-full accent-[#0F766E]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between bg-canvas p-6 lg:col-span-5">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4 border-b border-line pb-4">
                  <div>
                    <p className="text-[11px] text-fg-subtle">Monthly Leak</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-fg">
                      {formatGbpWhole(roi.monthlyLeak)}
                    </p>
                    <p className="font-mono text-[11px] text-fg-subtle">~{roi.lostJobs} jobs/mo</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-fg-subtle">Annual Leak</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-accent">
                      {formatGbpWhole(roi.annualLeak)}
                    </p>
                    <p className="font-mono text-[11px] text-fg-subtle">recoverable</p>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-fg-muted">Starter (£149/mo) Break-Even</span>
                    <span className="font-mono font-semibold text-fg">
                      {roi.starterPaybackJobs} jobs ({roi.starterRoi}x ROI)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-fg-muted">Growth (£249/mo) Break-Even</span>
                    <span className="font-mono font-semibold text-fg">
                      {roi.growthPaybackJobs} jobs ({roi.growthRoi}x ROI)
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenBooking({ tab: 'invoice', service: 'trades', plan: 'growth' })
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <span>Book Growth — £249/mo</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 150-TEMPLATE VISION STUDIO BANNER + UK PREVIEWS */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="flex flex-col justify-between gap-6 rounded-xl border border-line bg-canvas p-6 sm:p-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="font-mono text-xs text-accent">
                03 / 150-Template Trade Vision Studio
              </p>
              <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
                Design your exact trade website across 150 curated templates before we launch
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-fg-muted">
                Filter across 15 European blue-collar trade verticals (Plumbing, Electrical,
                Roofing, HVAC, Locksmiths, Builders, Solar &amp; EV, Landscaping, Drainage &amp;
                more) × 10 high-converting visual styles. Type your company name, postcodes, and
                submit your build brief directly from the studio.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Link
                to="/studio"
                className="inline-flex items-center gap-2 rounded-lg bg-fg px-5 py-3 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
              >
                <Sparkles className="h-4 w-4" />
                <span>Launch Vision Studio (/studio)</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {trades.featuredPreviews.map((p) => (
              <div
                key={p.slug}
                className="flex flex-col justify-between rounded-xl border border-line bg-canvas p-5"
              >
                <div>
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-accent">{p.trade}</span>
                    <span className="text-fg-subtle">{p.city}</span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-fg">{p.name}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">{p.summary}</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <Link
                    to={`/sites/${p.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-fg hover:text-accent"
                  >
                    <span>Live Preview</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to={`/studio?slug=${p.slug}`}
                    className="font-mono text-[11px] text-fg-muted hover:text-fg"
                  >
                    Edit in Studio →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* GBP PRICING LEDGER (STARTER £149/MO vs GROWTH £249/MO) */}
      <section id="trades-pricing" className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-10">
            <p className="font-mono text-xs text-fg-subtle">04 / GBP (£) Pricing</p>
            <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
              Simple monthly plans. £0 setup promo.
            </h2>
            <p className="mt-2 text-sm text-fg-muted">
              Pay via UK Faster Payments, SEPA / Bank Transfer Standing Order on a formal GBP
              invoice, or instant Skrill transfer.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {['starter', 'growth'].map((tierKey) => {
              const tier = trades.tiers[tierKey];
              const isGrowth = tierKey === 'growth';
              return (
                <div
                  key={tier.id}
                  className={cn(
                    'flex flex-col justify-between rounded-xl border bg-surface p-6 sm:p-7',
                    isGrowth ? 'border-fg' : 'border-line'
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-accent">{tier.name} Tier</span>
                      <span
                        className={cn(
                          'rounded px-2 py-0.5 font-mono text-[10px]',
                          isGrowth
                            ? 'bg-fg text-canvas'
                            : 'border border-line bg-canvas text-fg-muted'
                        )}
                      >
                        {tier.badge || tier.setupNote}
                      </span>
                    </div>

                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className="font-mono text-5xl font-semibold tabular-nums text-fg">
                        {tier.priceFormatted}
                      </span>
                      <span className="text-xs text-fg-subtle">GBP {tier.billingCycle}</span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-accent">
                      {tier.setupNote} · Ref {tier.skrillRef}
                    </p>
                    <p className="mt-3 text-xs leading-relaxed text-fg-muted">{tier.summary}</p>

                    <ul className="mt-5 space-y-2.5 border-t border-line pt-5">
                      {tier.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2 text-xs leading-snug text-fg-muted"
                        >
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 space-y-2 border-t border-line pt-5">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenBooking({ tab: 'invoice', service: 'trades', plan: tier.id })
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                    >
                      <span>Request GBP Bank Invoice — {tier.priceFormatted}/mo</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenBooking({ tab: 'skrill', service: 'trades', plan: tier.id })
                        }
                        className="rounded-lg border border-line bg-canvas px-3 py-2 text-[11px] font-medium text-fg transition-colors hover:border-line-strong"
                      >
                        Pay via Skrill
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenBooking({ tab: 'preview', service: 'trades', plan: tier.id })
                        }
                        className="rounded-lg border border-line bg-canvas px-3 py-2 text-[11px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
                      >
                        Free Custom Preview
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-5 py-3.5 text-xs">
            <span className="flex items-center gap-2 font-medium text-fg">
              <ShieldCheck className="h-4 w-4 text-accent" />
              Need a 48-Hour CSV Executive Dashboard instead?
            </span>
            <Link
              to="/"
              className="inline-flex items-center gap-1 font-medium text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg"
            >
              View Service 01 (£160 Flat CSV Sprint)
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
