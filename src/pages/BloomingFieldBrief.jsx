import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, MapPin, MessageCircle, Sparkles } from 'lucide-react';

const WHATSAPP_NUMBER = '26775911908';

const GOALS = [
  {
    id: 'venue-bookings',
    title: 'Venue Bookings & Inquiries',
    desc: 'Make it effortless for guests to view spaces, check packages, and book dates.',
  },
  {
    id: 'lifestyle-hub',
    title: 'Lifestyle & Community Events',
    desc: 'Showcase book launches, gatherings, and upcoming public events in Tlokweng.',
  },
  {
    id: 'both',
    title: 'Both — Venue + Events Hub',
    desc: 'A complete home for private bookings alongside your public lifestyle calendar.',
  },
];

const MOODS = [
  {
    id: 'warm-editorial',
    title: 'Warm & Editorial',
    desc: 'Magazine-like typography, calm whitespace, and refined storytelling.',
  },
  {
    id: 'lush-botanical',
    title: 'Lush & Botanical',
    desc: 'Earthy textures, natural warmth, and an inviting garden-venue feel.',
  },
  {
    id: 'modern-minimal',
    title: 'Modern & Minimal',
    desc: 'Crisp, clean, and photography-first with zero clutter.',
  },
];

const PALETTES = [
  {
    id: 'logo-original',
    name: 'Signature Blooming Field',
    note: 'Drawn directly from your logo',
    bg: '#FAF7F2',
    surface: '#FFFFFF',
    primary: '#5D4347',
    accent: '#D96B27',
    text: '#2E2325',
    muted: '#7A686B',
  },
  {
    id: 'kalahari-sage',
    name: 'Tlokweng Sage & Clay',
    note: 'Botanical green with warm terracotta',
    bg: '#F6F7F3',
    surface: '#FFFFFF',
    primary: '#354A3E',
    accent: '#C96A3B',
    text: '#1F2A24',
    muted: '#627068',
  },
  {
    id: 'evening-plum',
    name: 'Evening Celebration',
    note: 'Rich plum with soft champagne gold',
    bg: '#FBF8F6',
    surface: '#FFFFFF',
    primary: '#4A2E35',
    accent: '#B8863B',
    text: '#26181C',
    muted: '#756065',
  },
];

const SECTIONS = [
  'Hero & Brand Story',
  'Venue Spaces & Capacity',
  'Event Packages & Pricing',
  'Photo & Video Gallery',
  'Upcoming Events Calendar',
  'Guest Testimonials',
  'Tlokweng Map & Directions',
  'FAQ & House Rules',
];

const BOOKING_FLOWS = [
  { id: 'whatsapp', label: 'Direct WhatsApp Booking' },
  { id: 'form', label: 'Website Inquiry Form' },
  { id: 'both', label: 'Both WhatsApp & Form' },
];

const SOCIALS = ['TikTok', 'Facebook', 'Instagram', 'WhatsApp'];

const ASSETS_READY = [
  'Logo file (high-res)',
  'Venue & event photos',
  'Package prices / rates',
  'Exact Tlokweng Google Maps pin',
  'Short bio / story text',
];

export default function BloomingFieldBrief() {
  const [goal, setGoal] = useState('both');
  const [mood, setMood] = useState('warm-editorial');
  const [paletteId, setPaletteId] = useState('logo-original');
  const [selectedSections, setSelectedSections] = useState([
    'Hero & Brand Story',
    'Venue Spaces & Capacity',
    'Event Packages & Pricing',
    'Photo & Video Gallery',
    'Tlokweng Map & Directions',
  ]);
  const [bookingFlow, setBookingFlow] = useState('both');
  const [selectedSocials, setSelectedSocials] = useState(['TikTok', 'Facebook', 'WhatsApp']);
  const [readyAssets, setReadyAssets] = useState(['Logo file (high-res)']);
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);

  const activePalette = useMemo(
    () => PALETTES.find((p) => p.id === paletteId) || PALETTES[0],
    [paletteId]
  );

  const toggleItem = (list, setList, item) => {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  const summaryText = useMemo(() => {
    const goalLabel = GOALS.find((g) => g.id === goal)?.title || goal;
    const moodLabel = MOODS.find((m) => m.id === mood)?.title || mood;
    const bookingLabel = BOOKING_FLOWS.find((b) => b.id === bookingFlow)?.label || bookingFlow;

    return [
      'BLOOMING FIELD — WEBSITE BRIEF',
      'Location: Tlokweng, Botswana',
      'Tagline: Connect • Transform • Celebrate',
      '',
      `1. Primary Goal: ${goalLabel}`,
      `2. Visual Mood: ${moodLabel}`,
      `3. Color Palette: ${activePalette.name}`,
      `4. Pages & Sections (${selectedSections.length}):`,
      selectedSections.length ? `   - ${selectedSections.join('\n   - ')}` : '   - None selected',
      `5. Booking Preference: ${bookingLabel}`,
      `6. Social Channels: ${selectedSocials.length ? selectedSocials.join(', ') : 'None'}`,
      `7. Assets Ready: ${readyAssets.length ? readyAssets.join(', ') : 'Still gathering'}`,
      `8. Extra Notes: ${notes.trim() || 'None'}`,
    ].join('\n');
  }, [goal, mood, activePalette, selectedSections, bookingFlow, selectedSocials, readyAssets, notes]);

  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(summaryText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored if clipboard is restricted
    }
  };

  const handleDownload = () => {
    const blob = new Blob([summaryText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'blooming-field-website-brief.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="min-h-screen transition-colors duration-300 pb-28"
      style={{ backgroundColor: activePalette.bg, color: activePalette.text }}
    >
      {/* Top Editorial Header */}
      <header className="border-b" style={{ borderColor: `${activePalette.primary}1F` }}>
        <div className="max-w-4xl mx-auto px-5 py-8 sm:py-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center font-serif text-xl font-semibold border"
                style={{
                  backgroundColor: activePalette.surface,
                  borderColor: `${activePalette.primary}33`,
                  color: activePalette.primary,
                }}
              >
                B
              </div>
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight">
                  Blooming Field
                </h1>
                <p className="text-xs sm:text-sm tracking-widest uppercase" style={{ color: activePalette.accent }}>
                  Connect • Transform • Celebrate
                </p>
              </div>
            </div>

            <div
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border"
              style={{
                backgroundColor: activePalette.surface,
                borderColor: `${activePalette.primary}25`,
                color: activePalette.muted,
              }}
            >
              <MapPin className="w-3.5 h-3.5" style={{ color: activePalette.accent }} />
              Tlokweng, Botswana
            </div>
          </div>

          <div className="mt-6 max-w-2xl">
            <h2 className="text-xl sm:text-2xl font-medium leading-snug">
              Your interactive website brief.
            </h2>
            <p className="mt-2 text-sm sm:text-base leading-relaxed" style={{ color: activePalette.muted }}>
              Tap your preferences below to shape how Blooming Field looks, feels, and books guests online.
              When you&apos;re happy with your choices, tap <strong>Send via WhatsApp</strong> at the bottom.
            </p>
          </div>
        </div>
      </header>

      {/* Main Configurator */}
      <main className="max-w-4xl mx-auto px-5 py-10 space-y-12">
        {/* Step 1: Primary Goal */}
        <section>
          <div className="mb-4">
            <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: activePalette.accent }}>
              Step 01
            </span>
            <h3 className="text-lg sm:text-xl font-semibold mt-1">What is the main job of your website?</h3>
          </div>
          <div className="grid sm:grid-cols-3 gap-3.5">
            {GOALS.map((item) => {
              const active = goal === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGoal(item.id)}
                  className="text-left p-5 rounded-2xl border transition-all"
                  style={{
                    backgroundColor: activePalette.surface,
                    borderColor: active ? activePalette.accent : `${activePalette.primary}22`,
                    boxShadow: active ? `0 0 0 1px ${activePalette.accent}` : 'none',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-base">{item.title}</span>
                    {active && (
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: activePalette.accent }}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: activePalette.muted }}>
                    {item.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 2: Mood & Live Palette */}
        <section className="grid md:grid-cols-2 gap-8 items-start">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: activePalette.accent }}>
              Step 02
            </span>
            <h3 className="text-lg sm:text-xl font-semibold mt-1 mb-4">Choose your visual mood &amp; palette</h3>

            <div className="space-y-2.5 mb-6">
              {MOODS.map((item) => {
                const active = mood === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMood(item.id)}
                    className="w-full text-left p-4 rounded-xl border transition-all flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: activePalette.surface,
                      borderColor: active ? activePalette.primary : `${activePalette.primary}20`,
                    }}
                  >
                    <div>
                      <div className="font-medium text-sm sm:text-base">{item.title}</div>
                      <div className="text-xs sm:text-sm mt-0.5" style={{ color: activePalette.muted }}>
                        {item.desc}
                      </div>
                    </div>
                    {active && <Check className="w-4 h-4 shrink-0" style={{ color: activePalette.accent }} />}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              {PALETTES.map((p) => {
                const active = paletteId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaletteId(p.id)}
                    className="w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: activePalette.surface,
                      borderColor: active ? activePalette.accent : `${activePalette.primary}20`,
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex -space-x-1.5">
                        <span className="w-5 h-5 rounded-full border border-white" style={{ backgroundColor: p.primary }} />
                        <span className="w-5 h-5 rounded-full border border-white" style={{ backgroundColor: p.accent }} />
                        <span className="w-5 h-5 rounded-full border border-black/10" style={{ backgroundColor: p.bg }} />
                      </div>
                      <div>
                        <div className="font-medium text-sm">{p.name}</div>
                        <div className="text-xs" style={{ color: activePalette.muted }}>
                          {p.note}
                        </div>
                      </div>
                    </div>
                    {active && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: `${activePalette.accent}1A`, color: activePalette.accent }}>
                        Active
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Mini Preview */}
          <div
            className="rounded-2xl border p-6 shadow-sm"
            style={{
              backgroundColor: activePalette.surface,
              borderColor: `${activePalette.primary}22`,
            }}
          >
            <div className="flex items-center justify-between text-xs mb-4" style={{ color: activePalette.muted }}>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Sparkles className="w-3.5 h-3.5" style={{ color: activePalette.accent }} />
                Live Style Preview
              </span>
              <span>{activePalette.name}</span>
            </div>
            <div
              className="rounded-xl p-6 border"
              style={{
                backgroundColor: activePalette.bg,
                borderColor: `${activePalette.primary}18`,
              }}
            >
              <p className="text-xs uppercase tracking-widest font-medium" style={{ color: activePalette.accent }}>
                Tlokweng • Event &amp; Lifestyle Venue
              </p>
              <h4 className="font-serif text-2xl font-semibold mt-2" style={{ color: activePalette.primary }}>
                Where Tlokweng gathers to connect, transform, and celebrate.
              </h4>
              <p className="mt-2.5 text-sm leading-relaxed" style={{ color: activePalette.muted }}>
                Host intimate book launches, milestone celebrations, and curated lifestyle gatherings in a warm, welcoming space.
              </p>
              <div className="mt-5 flex flex-wrap gap-2.5">
                <span
                  className="px-4 py-2 rounded-lg text-xs font-medium text-white"
                  style={{ backgroundColor: activePalette.primary }}
                >
                  Book a Date
                </span>
                <span
                  className="px-4 py-2 rounded-lg text-xs font-medium border"
                  style={{ borderColor: `${activePalette.primary}33`, color: activePalette.primary }}
                >
                  Explore Spaces
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Step 3: Sections */}
        <section>
          <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: activePalette.accent }}>
            Step 03
          </span>
          <h3 className="text-lg sm:text-xl font-semibold mt-1 mb-1">Which sections should be on the site?</h3>
          <p className="text-sm mb-4" style={{ color: activePalette.muted }}>
            Tap to include or remove sections.
          </p>
          <div className="flex flex-wrap gap-2.5">
            {SECTIONS.map((sec) => {
              const active = selectedSections.includes(sec);
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => toggleItem(selectedSections, setSelectedSections, sec)}
                  className="px-4 py-2.5 rounded-full text-sm font-medium border transition-all inline-flex items-center gap-2"
                  style={{
                    backgroundColor: active ? activePalette.primary : activePalette.surface,
                    color: active ? '#FFFFFF' : activePalette.text,
                    borderColor: active ? activePalette.primary : `${activePalette.primary}26`,
                  }}
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                  {sec}
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 4: Booking & Socials */}
        <section className="grid sm:grid-cols-2 gap-8">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: activePalette.accent }}>
              Step 04
            </span>
            <h3 className="text-lg sm:text-xl font-semibold mt-1 mb-4">How should guests book?</h3>
            <div className="space-y-2.5">
              {BOOKING_FLOWS.map((flow) => {
                const active = bookingFlow === flow.id;
                return (
                  <button
                    key={flow.id}
                    type="button"
                    onClick={() => setBookingFlow(flow.id)}
                    className="w-full text-left px-4 py-3.5 rounded-xl border text-sm font-medium flex items-center justify-between"
                    style={{
                      backgroundColor: activePalette.surface,
                      borderColor: active ? activePalette.accent : `${activePalette.primary}22`,
                    }}
                  >
                    <span>{flow.label}</span>
                    {active && <Check className="w-4 h-4" style={{ color: activePalette.accent }} />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: activePalette.accent }}>
              Step 05
            </span>
            <h3 className="text-lg sm:text-xl font-semibold mt-1 mb-4">Socials to link</h3>
            <div className="flex flex-wrap gap-2.5">
              {SOCIALS.map((soc) => {
                const active = selectedSocials.includes(soc);
                return (
                  <button
                    key={soc}
                    type="button"
                    onClick={() => toggleItem(selectedSocials, setSelectedSocials, soc)}
                    className="px-4 py-2.5 rounded-xl text-sm font-medium border inline-flex items-center gap-2"
                    style={{
                      backgroundColor: active ? activePalette.accent : activePalette.surface,
                      color: active ? '#FFFFFF' : activePalette.text,
                      borderColor: active ? activePalette.accent : `${activePalette.primary}22`,
                    }}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    {soc}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Step 6: Assets & Notes */}
        <section className="grid sm:grid-cols-2 gap-8">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: activePalette.accent }}>
              Step 06
            </span>
            <h3 className="text-lg sm:text-xl font-semibold mt-1 mb-3">What do you already have ready?</h3>
            <div className="space-y-2">
              {ASSETS_READY.map((asset) => {
                const active = readyAssets.includes(asset);
                return (
                  <button
                    key={asset}
                    type="button"
                    onClick={() => toggleItem(readyAssets, setReadyAssets, asset)}
                    className="w-full text-left px-4 py-3 rounded-xl border text-sm flex items-center gap-3"
                    style={{
                      backgroundColor: activePalette.surface,
                      borderColor: `${activePalette.primary}20`,
                    }}
                  >
                    <span
                      className="w-4 h-4 rounded flex items-center justify-center border shrink-0"
                      style={{
                        backgroundColor: active ? activePalette.primary : 'transparent',
                        borderColor: active ? activePalette.primary : `${activePalette.primary}44`,
                        color: '#FFFFFF',
                      }}
                    >
                      {active && <Check className="w-3 h-3" />}
                    </span>
                    <span>{asset}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: activePalette.accent }}>
              Step 07
            </span>
            <h3 className="text-lg sm:text-xl font-semibold mt-1 mb-3">Anything else you&apos;d like to add?</h3>
            <textarea
              rows={6}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="E.g. specific event packages, opening hours, capacity, or any inspiration..."
              className="w-full rounded-xl border p-4 text-sm focus:outline-none"
              style={{
                backgroundColor: activePalette.surface,
                borderColor: `${activePalette.primary}25`,
                color: activePalette.text,
              }}
            />
          </div>
        </section>
      </main>

      {/* Sticky Bottom Action Bar */}
      <div
        className="fixed bottom-0 inset-x-0 border-t backdrop-blur-md z-40"
        style={{
          backgroundColor: `${activePalette.surface}EB`,
          borderColor: `${activePalette.primary}20`,
        }}
      >
        <div className="max-w-4xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm" style={{ color: activePalette.muted }}>
            <strong style={{ color: activePalette.text }}>{selectedSections.length} sections</strong> selected •{' '}
            <span>{activePalette.name}</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
              style={{
                backgroundColor: activePalette.surface,
                borderColor: `${activePalette.primary}30`,
                color: activePalette.text,
              }}
            >
              {copied ? <Check className="w-4 h-4" style={{ color: activePalette.accent }} /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy'}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
              style={{
                backgroundColor: activePalette.surface,
                borderColor: `${activePalette.primary}30`,
                color: activePalette.text,
              }}
            >
              <Download className="w-4 h-4" />
              Save
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 shadow-sm"
              style={{ backgroundColor: activePalette.accent }}
            >
              <MessageCircle className="w-4 h-4" />
              Send via WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
