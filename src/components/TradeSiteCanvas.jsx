import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BadgeCheck,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Hammer,
  MapPin,
  MessageSquare,
  Phone,
  Radio,
  ShieldCheck,
  Sparkles,
  Star,
  Wrench,
} from 'lucide-react';
import { cn } from '../lib/cn';
import TradeChatWidget from './TradeChatWidget';

// Compute readable button foreground (#FFFFFF or #09090B) for any hex accent override
function getContrastText(hex, fallback = '#FFFFFF') {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#') || (hex.length !== 7 && hex.length !== 4)) {
    return fallback;
  }
  let r;
  let g;
  let b;
  if (hex.length === 4) {
    r = parseInt(hex[1] + hex[1], 16);
    g = parseInt(hex[2] + hex[2], 16);
    b = parseInt(hex[3] + hex[3], 16);
  } else {
    r = parseInt(hex.slice(1, 3), 16);
    g = parseInt(hex.slice(3, 5), 16);
    b = parseInt(hex.slice(5, 7), 16);
  }
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#09090B' : '#FFFFFF';
}

export function mergeTemplateWithCustomization(template, customization = {}) {
  const base = template;
  const customPalette = {
    ...base.palette,
    ...(customization.accentColor
      ? {
          accent: customization.accentColor,
          accentText: getContrastText(customization.accentColor, base.palette.accentText),
        }
      : {}),
  };

  const city = customization.city || base.defaultBusiness.city;
  const businessName = customization.businessName || base.defaultBusiness.businessName;
  const postcodeArea = customization.postcodeArea || base.defaultBusiness.postcodeArea;
  const phone = customization.phone || base.defaultBusiness.phone;
  const whatsapp = customization.whatsapp || phone;
  const email = customization.email || base.defaultBusiness.email;
  const trade = customization.trade || base.categoryName;

  const services =
    Array.isArray(customization.services) && customization.services.length > 0
      ? customization.services
      : base.services;

  const accreditations =
    Array.isArray(customization.accreditations) && customization.accreditations.length > 0
      ? customization.accreditations
      : base.accreditations;

  const reviews =
    Array.isArray(customization.reviews) && customization.reviews.length > 0
      ? customization.reviews
      : base.reviews;

  const emergencyFeeGbp =
    customization.aiReceptionist?.emergencyFeeGbp ??
    customization.emergencyFeeGbp ??
    base.aiReceptionist.emergencyFeeGbp;

  // Replace default sample city in template headline/subheadline if user changed city without overriding headline
  const heroHeadline =
    customization.heroHeadline ||
    (city !== base.defaultBusiness.city
      ? base.heroHeadline.replaceAll(base.defaultBusiness.city, city)
      : base.heroHeadline);

  const heroSubheadline =
    customization.heroSubheadline ||
    (city !== base.defaultBusiness.city || postcodeArea !== base.defaultBusiness.postcodeArea
      ? base.heroSubheadline
          .replaceAll(base.defaultBusiness.city, city)
          .replaceAll(base.defaultBusiness.postcodeArea, postcodeArea)
      : base.heroSubheadline);

  const aiReceptionist = {
    ...base.aiReceptionist,
    ...(customization.aiReceptionist || {}),
    emergencyFeeGbp,
    greeting:
      customization.aiReceptionist?.greeting ||
      base.aiReceptionist.greeting
        .replaceAll(base.defaultBusiness.businessName, businessName)
        .replaceAll(base.defaultBusiness.city, city),
  };

  const sections = {
    emergencyBanner: customization.sections?.emergencyBanner ?? base.layout.showEmergencyBanner,
    trustBar: customization.sections?.trustBar ?? true,
    services: customization.sections?.services ?? true,
    coverage: customization.sections?.coverage ?? true,
    reviews: customization.sections?.reviews ?? true,
    faq: customization.sections?.faq ?? true,
    aiChat: customization.sections?.aiChat ?? true,
  };

  return {
    palette: customPalette,
    layout: base.layout,
    isDark: base.isDark,
    business: {
      businessName,
      trade,
      tradesperson: base.defaultBusiness.tradesperson,
      city,
      postcodeArea,
      phone,
      whatsapp,
      email,
      tagline:
        customization.tagline ||
        `Fixed GBP (£) quotes upfront · ${accreditations[0]} · 24/7 AI Booking`,
      yearsInBusiness: customization.yearsInBusiness || base.defaultBusiness.yearsInBusiness,
      rating: customization.rating || base.defaultBusiness.rating,
      reviewCount: customization.reviewCount || base.defaultBusiness.reviewCount,
      responseTime: customization.responseTime || base.defaultBusiness.responseTime,
      emergencyFeeGbp,
      heroHeadline,
      heroSubheadline,
      services,
      accreditations,
      reviews,
      aiReceptionist,
    },
    sections,
  };
}

export default function TradeSiteCanvas({
  template,
  customization = {},
  embeddedInStudio = false,
  compactViewport = false,
}) {
  const merged = useMemo(
    () => mergeTemplateWithCustomization(template, customization),
    [template, customization]
  );

  const { palette, layout, isDark, business, sections } = merged;

  // Interactive hero quick-quote form state
  const [selectedSvcIdx, setSelectedSvcIdx] = useState(0);
  const [quotePostcode, setQuotePostcode] = useState('');
  const [quotePhone, setQuotePhone] = useState('');
  const [quoteSubmitted, setQuoteSubmitted] = useState(false);

  const activeService = business.services[selectedSvcIdx] || business.services[0];

  const displayFontClass =
    layout.fontDisplay === 'serif'
      ? 'font-serif font-normal tracking-tight'
      : layout.fontDisplay === 'mono'
      ? 'font-mono font-bold tracking-tight'
      : 'font-sans font-extrabold tracking-tight';

  const cardRadius = layout.radius || 'rounded-lg';

  const handleQuoteSubmit = (e) => {
    e.preventDefault();
    setQuoteSubmitted(true);
    setTimeout(() => setQuoteSubmitted(false), 6000);
  };

  const heroUsesDarkBg =
    isDark || layout.heroStyle === 'split-urgent' || layout.heroStyle === 'commercial-band';

  const blueprintGridStyle =
    layout.heroStyle === 'industrial-grid' || layout.heroStyle === 'dispatch-console'
      ? {
          backgroundImage: `linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)`,
          backgroundSize: '28px 28px',
        }
      : undefined;

  const hivisStripeStyle =
    layout.heroStyle === 'hivis-banner'
      ? {
          backgroundImage: `repeating-linear-gradient(-45deg, ${palette.accent}, ${palette.accent} 10px, #111827 10px, #111827 20px)`,
        }
      : undefined;

  // Render Quote / Triage Box shared by split-urgent, quote-calculator-hero, hivis-banner
  const renderInstantQuoteCard = () => (
    <div
      className={cn(
        'p-5 border shadow-xl',
        cardRadius,
        heroUsesDarkBg
          ? 'bg-white/95 text-zinc-900 border-white/20'
          : 'bg-white text-zinc-900 border-zinc-200'
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <span
            className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded font-semibold"
            style={{ backgroundColor: `${palette.accent}18`, color: palette.accent }}
          >
            <Sparkles className="w-3 h-3" />
            Instant £ Estimate
          </span>
          <h3 className="text-base font-bold mt-1 text-zinc-900">
            Check Availability in {business.city}
          </h3>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-mono">Guide Rate</div>
          <div className="text-lg font-extrabold font-mono text-zinc-900">
            {activeService?.priceLabel || `From £${business.emergencyFeeGbp}`}
          </div>
        </div>
      </div>

      {quoteSubmitted ? (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Priority Request Logged!
          </div>
          <p className="text-xs text-emerald-800 leading-relaxed">
            Our 24/7 AI Receptionist has reserved a callback for{' '}
            <strong>{quotePostcode || business.postcodeArea}</strong> regarding{' '}
            <strong>{activeService?.name}</strong>. Expect a WhatsApp & SMS confirmation within 2 minutes.
          </p>
        </div>
      ) : (
        <form onSubmit={handleQuoteSubmit} className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
              Select Job Type
            </label>
            <select
              value={selectedSvcIdx}
              onChange={(e) => setSelectedSvcIdx(Number(e.target.value))}
              className="w-full text-xs px-3 py-2 rounded-md border border-zinc-300 bg-zinc-50 text-zinc-900 outline-none focus:border-zinc-900"
            >
              {business.services.map((svc, idx) => (
                <option key={svc.name} value={idx}>
                  {svc.name} ({svc.priceLabel})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Postcode
              </label>
              <input
                type="text"
                value={quotePostcode}
                onChange={(e) => setQuotePostcode(e.target.value)}
                placeholder={business.postcodeArea.split('–')[0] || 'M20'}
                className="w-full text-xs px-3 py-2 rounded-md border border-zinc-300 bg-zinc-50 text-zinc-900 outline-none focus:border-zinc-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Mobile / WhatsApp
              </label>
              <input
                type="tel"
                value={quotePhone}
                onChange={(e) => setQuotePhone(e.target.value)}
                placeholder="07700 900123"
                className="w-full text-xs px-3 py-2 rounded-md border border-zinc-300 bg-zinc-50 text-zinc-900 outline-none focus:border-zinc-900"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95"
            style={{ backgroundColor: palette.accent, color: palette.accentText }}
          >
            <span>Lock In Fixed Quote & Slot</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <p className="text-[10px] text-zinc-500 text-center">
            Zero obligation · {business.accreditations[0]} · Written GBP (£) quote before work begins
          </p>
        </form>
      )}
    </div>
  );

  // Render Hero according to archetype geometry
  const renderHero = () => {
    // 1. EDITORIAL CENTERED / LUXURY MINIMAL
    if (layout.heroStyle === 'editorial-centered' || layout.heroStyle === 'luxury-minimal') {
      return (
        <section
          className="px-6 py-14 sm:py-20 border-b"
          style={{
            backgroundColor: palette.heroBg,
            color: palette.heroText,
            borderColor: palette.border,
          }}
        >
          <div className="max-w-4xl mx-auto text-center">
            <div
              className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] px-3 py-1 border mb-6"
              style={{ borderColor: palette.border, color: palette.accent }}
            >
              <span>Est. {new Date().getFullYear() - Number(business.yearsInBusiness || 12)}</span>
              <span>·</span>
              <span>{business.city}</span>
              <span>·</span>
              <span>{business.accreditations[0]}</span>
            </div>

            <h1
              className={cn(
                displayFontClass,
                compactViewport ? 'text-3xl leading-[1.1]' : 'text-4xl sm:text-5xl lg:text-[54px] leading-[1.06]',
                'mb-5'
              )}
            >
              {business.heroHeadline}
            </h1>

            <p
              className="text-sm sm:text-base max-w-2xl mx-auto leading-relaxed mb-8"
              style={{ color: isDark ? palette.textMuted : '#57534E' }}
            >
              {business.heroSubheadline}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 mb-12">
              <a
                href="#services"
                className={cn(
                  'px-6 py-3 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 transition-opacity hover:opacity-90',
                  cardRadius
                )}
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
              >
                {template.primaryCta}
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
              <a
                href={`tel:${business.phone}`}
                className={cn(
                  'px-6 py-3 text-xs font-semibold uppercase tracking-wider border inline-flex items-center gap-2',
                  cardRadius
                )}
                style={{ borderColor: palette.border, color: palette.heroText }}
              >
                <Phone className="w-3.5 h-3.5" />
                {business.phone}
              </a>
            </div>

            {/* Editorial Ledger Strip */}
            <div
              className="grid grid-cols-3 border-t border-b py-5 gap-4 text-left"
              style={{ borderColor: palette.border }}
            >
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider opacity-60">
                  Homeowner Rating
                </div>
                <div className="text-lg sm:text-xl font-serif mt-0.5 flex items-center gap-1.5">
                  {business.rating} ★{' '}
                  <span className="text-xs font-sans opacity-70">({business.reviewCount})</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider opacity-60">
                  Service Area
                </div>
                <div className="text-sm sm:text-base font-medium mt-1 truncate">
                  {business.postcodeArea}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider opacity-60">
                  Standard Callout
                </div>
                <div className="text-lg sm:text-xl font-mono font-semibold mt-0.5">
                  From £{business.emergencyFeeGbp}
                </div>
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 2. INDUSTRIAL GRID / 24/7 DISPATCH COMMAND
    if (layout.heroStyle === 'industrial-grid' || layout.heroStyle === 'dispatch-console') {
      return (
        <section
          className="px-6 py-12 sm:py-16 border-b relative overflow-hidden"
          style={{
            backgroundColor: palette.heroBg,
            color: palette.heroText,
            borderColor: palette.border,
            ...blueprintGridStyle,
          }}
        >
          <div className={cn('max-w-6xl mx-auto grid gap-8 items-center', compactViewport ? 'grid-cols-1' : 'lg:grid-cols-12')}>
            <div className={compactViewport ? '' : 'lg:col-span-7'}>
              <div
                className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 rounded border mb-4"
                style={{
                  borderColor: `${palette.accent}55`,
                  backgroundColor: `${palette.accent}15`,
                  color: palette.accent,
                }}
              >
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>
                  {layout.heroStyle === 'dispatch-console'
                    ? `LIVE DISPATCH · 3 VANS ACTIVE IN ${business.city.toUpperCase()}`
                    : `${business.accreditations[0]} · ${business.postcodeArea}`}
                </span>
              </div>

              <h1
                className={cn(
                  displayFontClass,
                  compactViewport ? 'text-2xl leading-tight' : 'text-3xl sm:text-5xl leading-[1.08]',
                  'mb-4'
                )}
              >
                {business.heroHeadline}
              </h1>

              <p className="text-sm sm:text-base text-zinc-400 leading-relaxed mb-6 max-w-xl">
                {business.heroSubheadline}
              </p>

              <div className="flex flex-wrap gap-3">
                <a
                  href="#services"
                  className={cn('px-5 py-3 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2', cardRadius)}
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                >
                  {template.primaryCta}
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href={`tel:${business.phone}`}
                  className={cn(
                    'px-5 py-3 text-xs font-mono font-semibold border inline-flex items-center gap-2 text-zinc-100',
                    cardRadius
                  )}
                  style={{ borderColor: palette.border, backgroundColor: palette.surface }}
                >
                  <Phone className="w-3.5 h-3.5" style={{ color: palette.accent }} />
                  {business.phone}
                </a>
              </div>
            </div>

            {/* Live Dispatch Telemetry Console Card */}
            <div className={compactViewport ? '' : 'lg:col-span-5'}>
              <div
                className={cn('p-5 border font-mono text-xs space-y-4', cardRadius)}
                style={{ backgroundColor: palette.surface, borderColor: palette.border }}
              >
                <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: palette.border }}>
                  <span className="uppercase tracking-wider text-[11px] text-zinc-400">
                    {business.city} Dispatch Telemetry
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 text-[11px]">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    ONLINE 24/7
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded border" style={{ borderColor: palette.border, backgroundColor: palette.surfaceAlt }}>
                    <div className="text-[10px] text-zinc-400 uppercase">Next ETA</div>
                    <div className="text-base font-bold mt-0.5" style={{ color: palette.accent }}>
                      {business.responseTime}
                    </div>
                  </div>
                  <div className="p-3 rounded border" style={{ borderColor: palette.border, backgroundColor: palette.surfaceAlt }}>
                    <div className="text-[10px] text-zinc-400 uppercase">Diagnostic Fee</div>
                    <div className="text-base font-bold mt-0.5 text-white">
                      £{business.emergencyFeeGbp} GBP
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-[11px]">
                  <div className="flex items-center justify-between text-zinc-300">
                    <span>Coverage Zone</span>
                    <span className="font-semibold text-white">{business.postcodeArea}</span>
                  </div>
                  <div className="flex items-center justify-between text-zinc-300">
                    <span>AI Receptionist Response</span>
                    <span className="text-emerald-400 font-semibold">&lt; 2 seconds</span>
                  </div>
                  <div className="flex items-center justify-between text-zinc-300">
                    <span>Verified Local Rating</span>
                    <span className="text-amber-400 font-semibold">
                      {business.rating} ★ ({business.reviewCount})
                    </span>
                  </div>
                </div>

                <div
                  className="p-2.5 rounded text-[11px] flex items-center gap-2"
                  style={{ backgroundColor: `${palette.accent}18`, color: palette.accent }}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{business.accreditations[0]} · Written Fixed GBP Quotes</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 3. NORDIC ASYMMETRIC / LOCAL FAMILY WARMTH
    if (layout.heroStyle === 'nordic-asymmetric' || layout.heroStyle === 'neighborhood-card') {
      const spotlightReview = business.reviews[0];
      return (
        <section
          className="px-6 py-12 sm:py-16 border-b"
          style={{
            backgroundColor: palette.heroBg,
            color: palette.heroText,
            borderColor: palette.border,
          }}
        >
          <div className={cn('max-w-6xl mx-auto grid gap-8 items-center', compactViewport ? 'grid-cols-1' : 'lg:grid-cols-12')}>
            <div className={compactViewport ? '' : 'lg:col-span-7'}>
              <div
                className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full mb-4"
                style={{ backgroundColor: palette.surfaceAlt, color: palette.accent }}
              >
                <BadgeCheck className="w-4 h-4" />
                <span>
                  {layout.heroStyle === 'neighborhood-card'
                    ? `Family-Run in ${business.city} for ${business.yearsInBusiness} Years`
                    : `${business.accreditations[0]} · Transparent GBP Pricing`}
                </span>
              </div>

              <h1
                className={cn(
                  displayFontClass,
                  compactViewport ? 'text-2xl leading-tight' : 'text-3xl sm:text-5xl leading-[1.1]',
                  'mb-4'
                )}
              >
                {business.heroHeadline}
              </h1>

              <p className="text-sm sm:text-base leading-relaxed mb-6 max-w-xl" style={{ color: palette.textMuted }}>
                {business.heroSubheadline}
              </p>

              <div className="flex flex-wrap items-center gap-3 mb-6">
                <a
                  href="#services"
                  className={cn('px-5 py-3 text-xs font-semibold inline-flex items-center gap-2 shadow-sm', cardRadius)}
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                >
                  {template.primaryCta}
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href={`tel:${business.phone}`}
                  className={cn('px-5 py-3 text-xs font-semibold border bg-white inline-flex items-center gap-2', cardRadius)}
                  style={{ borderColor: palette.border, color: palette.text }}
                >
                  <Phone className="w-3.5 h-3.5" style={{ color: palette.accent }} />
                  {business.phone}
                </a>
              </div>

              <div className="flex flex-wrap gap-4 text-xs" style={{ color: palette.textMuted }}>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Fixed GBP Quotes
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Zero Hidden Callout Surprises
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  24/7 AI Booking Desk
                </span>
              </div>
            </div>

            <div className={compactViewport ? '' : 'lg:col-span-5'}>
              <div
                className={cn('p-6 border bg-white shadow-lg space-y-4', cardRadius)}
                style={{ borderColor: palette.border }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 text-amber-500">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className="w-4 h-4 fill-current" />
                    ))}
                  </div>
                  <span className="text-xs font-mono font-semibold text-zinc-600">
                    {business.rating}/5 · {business.reviewCount} Local Reviews
                  </span>
                </div>

                {spotlightReview && (
                  <blockquote className="text-sm text-zinc-700 leading-relaxed italic">
                    “{spotlightReview.text}”
                  </blockquote>
                )}

                {spotlightReview && (
                  <div className="flex items-center justify-between pt-3 border-t border-zinc-100 text-xs">
                    <div>
                      <div className="font-semibold text-zinc-900">{spotlightReview.author}</div>
                      <div className="text-zinc-500">
                        {spotlightReview.location} · {spotlightReview.jobType}
                      </div>
                    </div>
                    <span
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                      style={{ backgroundColor: palette.surfaceAlt, color: palette.accent }}
                    >
                      Verified Job
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 4. COMMERCIAL BAND
    if (layout.heroStyle === 'commercial-band') {
      return (
        <section
          className="px-6 py-12 sm:py-16 border-b"
          style={{
            backgroundColor: palette.heroBg,
            color: palette.heroText,
            borderColor: palette.border,
          }}
        >
          <div className="max-w-6xl mx-auto">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <span
                className="text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 rounded font-semibold"
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
              >
                Commercial & Domestic SLA
              </span>
              <span className="text-xs font-mono text-slate-300">
                RAMS Ready · £10M Liability · {business.postcodeArea}
              </span>
            </div>

            <div className={cn('grid gap-8 items-end', compactViewport ? 'grid-cols-1' : 'lg:grid-cols-12')}>
              <div className={compactViewport ? '' : 'lg:col-span-8'}>
                <h1 className={cn(displayFontClass, compactViewport ? 'text-2xl' : 'text-3xl sm:text-5xl', 'leading-[1.08] mb-4')}>
                  {business.heroHeadline}
                </h1>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                  {business.heroSubheadline}
                </p>
              </div>
              <div className={cn('flex flex-col gap-2.5', compactViewport ? '' : 'lg:col-span-4')}>
                <a
                  href="#services"
                  className={cn('px-5 py-3 text-xs font-bold text-center inline-flex items-center justify-center gap-2', cardRadius)}
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                >
                  {template.primaryCta}
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href={`tel:${business.phone}`}
                  className={cn('px-5 py-3 text-xs font-mono font-semibold text-center border border-slate-700 bg-slate-800/70 text-white inline-flex items-center justify-center gap-2', cardRadius)}
                >
                  <Phone className="w-3.5 h-3.5" />
                  Direct Desk: {business.phone}
                </a>
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 5. DEFAULT SPLIT-URGENT / QUOTE-FIRST / HI-VIS BANNER
    return (
      <section
        className="border-b relative overflow-hidden"
        style={{
          backgroundColor: palette.heroBg,
          color: palette.heroText,
          borderColor: palette.border,
        }}
      >
        {hivisStripeStyle && <div className="h-2.5 w-full" style={hivisStripeStyle} />}
        <div className="px-6 py-12 sm:py-16">
          <div className={cn('max-w-6xl mx-auto grid gap-8 items-center', compactViewport ? 'grid-cols-1' : 'lg:grid-cols-12')}>
            <div className={compactViewport ? '' : 'lg:col-span-7'}>
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 rounded font-bold"
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {business.responseTime} Response
                </span>
                <span
                  className={cn(
                    'text-xs font-medium px-2.5 py-1 rounded border',
                    heroUsesDarkBg
                      ? 'border-white/15 bg-white/5 text-slate-200'
                      : 'border-zinc-200 bg-white text-zinc-700'
                  )}
                >
                  {business.accreditations[0]}
                </span>
              </div>

              <h1
                className={cn(
                  displayFontClass,
                  compactViewport ? 'text-2xl leading-tight' : 'text-3xl sm:text-5xl leading-[1.06]',
                  'mb-4'
                )}
              >
                {business.heroHeadline}
              </h1>

              <p
                className={cn(
                  'text-sm sm:text-base leading-relaxed mb-6 max-w-xl',
                  heroUsesDarkBg ? 'text-slate-300' : 'text-zinc-600'
                )}
              >
                {business.heroSubheadline}
              </p>

              <div className="flex flex-wrap items-center gap-3 mb-6">
                <a
                  href={`tel:${business.phone}`}
                  className={cn('px-5 py-3 text-sm font-bold inline-flex items-center gap-2 shadow-lg', cardRadius)}
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                >
                  <Phone className="w-4 h-4" />
                  Call {business.phone}
                </a>
                <a
                  href="#services"
                  className={cn(
                    'px-5 py-3 text-xs font-semibold border inline-flex items-center gap-2',
                    cardRadius,
                    heroUsesDarkBg
                      ? 'border-white/20 text-white hover:bg-white/10'
                      : 'border-zinc-300 text-zinc-900 bg-white hover:bg-zinc-50'
                  )}
                >
                  {template.secondaryCta}
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs opacity-90">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  {business.rating}/5 ({business.reviewCount} reviews)
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <MapPin className="w-4 h-4" style={{ color: palette.accent }} />
                  {business.postcodeArea}
                </span>
              </div>
            </div>

            <div className={compactViewport ? '' : 'lg:col-span-5'}>{renderInstantQuoteCard()}</div>
          </div>
        </div>
      </section>
    );
  };

  return (
    <div
      className="relative min-h-full transition-colors duration-200"
      style={{ backgroundColor: palette.bg, color: palette.text }}
    >
      {/* Optional Emergency Top Banner */}
      {sections.emergencyBanner && (
        <div
          className="px-4 py-2 text-xs font-medium flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center"
          style={{ backgroundColor: palette.accent, color: palette.accentText }}
        >
          <span className="inline-flex items-center gap-1.5 font-bold">
            <AlertTriangle className="w-3.5 h-3.5" />
            24/7 Emergency Callout Available in {business.city} ({business.postcodeArea})
          </span>
          <span className="opacity-90 font-mono">
            Fixed Diagnostic From £{business.emergencyFeeGbp} · {business.phone}
          </span>
        </div>
      )}

      {/* Site Header / Navigation */}
      <header
        className="px-6 py-4 border-b sticky top-0 z-20 backdrop-blur-md"
        style={{
          backgroundColor: isDark ? `${palette.bg}E8` : `${palette.surface}EC`,
          borderColor: palette.border,
        }}
      >
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={cn('w-9 h-9 flex items-center justify-center shrink-0 font-bold text-sm', cardRadius)}
              style={{ backgroundColor: palette.accent, color: palette.accentText }}
            >
              {layout.heroStyle === 'editorial-centered' || layout.heroStyle === 'luxury-minimal' ? (
                <Hammer className="w-4 h-4" />
              ) : (
                <Wrench className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-base truncate leading-tight">
                {business.businessName}
              </div>
              <div className="text-[11px] truncate" style={{ color: palette.textMuted }}>
                {business.trade} · {business.city}
              </div>
            </div>
          </div>

          {!compactViewport && (
            <nav className="hidden md:flex items-center gap-6 text-xs font-medium" style={{ color: palette.textMuted }}>
              <a href="#services" className="hover:opacity-80">
                Services & Rates (£)
              </a>
              <a href="#coverage" className="hover:opacity-80">
                Areas Covered
              </a>
              <a href="#reviews" className="hover:opacity-80">
                Reviews ({business.reviewCount})
              </a>
              <a href="#faq" className="hover:opacity-80">
                FAQs
              </a>
            </nav>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`tel:${business.phone}`}
              className={cn('px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5', cardRadius)}
              style={{ backgroundColor: palette.accent, color: palette.accentText }}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{compactViewport ? 'Call Now' : business.phone}</span>
            </a>
          </div>
        </div>
      </header>

      {/* Dynamic Hero Section */}
      {renderHero()}

      {/* Trust & Accreditations Strip */}
      {sections.trustBar && (
        <section
          className="px-6 py-5 border-b"
          style={{ backgroundColor: palette.surfaceAlt, borderColor: palette.border }}
        >
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
            {business.accreditations.map((cred) => (
              <div key={cred} className="inline-flex items-center gap-2 text-xs font-semibold">
                <Award className="w-4 h-4 shrink-0" style={{ color: palette.accent }} />
                <span>{cred}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Services & Transparent GBP Pricing Grid */}
      {sections.services && (
        <section id="services" className="px-6 py-12 sm:py-16">
          <div className="max-w-6xl mx-auto">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div>
                <div
                  className="text-[11px] font-mono uppercase tracking-widest font-semibold mb-1.5"
                  style={{ color: palette.accent }}
                >
                  Transparent GBP (£) Guide Rates
                </div>
                <h2 className={cn(displayFontClass, compactViewport ? 'text-2xl' : 'text-3xl')}>
                  {business.trade} Services in {business.city}
                </h2>
              </div>
              <p className="text-xs max-w-sm" style={{ color: palette.textMuted }}>
                {business.tagline}
              </p>
            </div>

            <div
              className={cn(
                'grid gap-4',
                compactViewport ? 'grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-3'
              )}
            >
              {business.services.map((svc) => (
                <div
                  key={svc.name}
                  className={cn(
                    'p-5 border flex flex-col justify-between transition-all hover:shadow-md',
                    cardRadius
                  )}
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: svc.emergency ? `${palette.accent}66` : palette.border,
                  }}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <span
                        className="text-xs font-mono font-bold px-2.5 py-1 rounded"
                        style={{
                          backgroundColor: `${palette.accent}18`,
                          color: palette.accent,
                        }}
                      >
                        {svc.priceLabel || `From £${svc.priceGbp}`}
                      </span>
                      <span
                        className="text-[11px] font-mono inline-flex items-center gap-1"
                        style={{ color: palette.textMuted }}
                      >
                        <Clock className="w-3 h-3" />
                        {svc.duration || 'Same/Next Day'}
                      </span>
                    </div>

                    <h3 className="font-bold text-sm sm:text-base leading-snug mb-2">
                      {svc.name}
                    </h3>
                    <p className="text-xs leading-relaxed" style={{ color: palette.textMuted }}>
                      {svc.description}
                    </p>
                  </div>

                  <div
                    className="mt-4 pt-3 border-t flex items-center justify-between text-[11px] font-semibold"
                    style={{ borderColor: palette.border }}
                  >
                    <span className="inline-flex items-center gap-1" style={{ color: palette.accent }}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {svc.emergency ? 'Priority Emergency Slot' : 'Written Fixed Quote'}
                    </span>
                    <span className="opacity-70">GBP (£)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Local Postcode Coverage + 24/7 AI Receptionist Callout */}
      {sections.coverage && (
        <section
          id="coverage"
          className="px-6 py-12 border-t border-b"
          style={{ backgroundColor: palette.surfaceAlt, borderColor: palette.border }}
        >
          <div
            className={cn(
              'max-w-6xl mx-auto grid gap-6 items-center',
              compactViewport ? 'grid-cols-1' : 'lg:grid-cols-12'
            )}
          >
            <div className={compactViewport ? '' : 'lg:col-span-7'}>
              <div
                className="text-[11px] font-mono uppercase tracking-widest font-semibold mb-1.5"
                style={{ color: palette.accent }}
              >
                Local Coverage & Instant AI Desk
              </div>
              <h2 className={cn(displayFontClass, compactViewport ? 'text-2xl' : 'text-3xl', 'mb-3')}>
                Covering {business.city} ({business.postcodeArea}) — Never Miss a Call
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed mb-5" style={{ color: palette.textMuted }}>
                When our engineers are under a floorboard, on a roof, or testing a fuseboard, our
                24/7 AI Receptionist answers instantly on web chat and WhatsApp — checking your
                postcode, sharing upfront GBP (£) guide prices, and booking your preferred visit window.
              </p>
              <div className="flex flex-wrap gap-2">
                {['No Callout Traps', 'Digital Certificates', 'WhatsApp Updates', 'Fully Insured'].map(
                  (pill) => (
                    <span
                      key={pill}
                      className="text-xs px-3 py-1.5 rounded-full border font-medium"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                      }}
                    >
                      ✓ {pill}
                    </span>
                  )
                )}
              </div>
            </div>

            <div className={compactViewport ? '' : 'lg:col-span-5'}>
              <div
                className={cn('p-5 border space-y-3', cardRadius)}
                style={{ backgroundColor: palette.surface, borderColor: palette.border }}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Calendar className="w-4 h-4" style={{ color: palette.accent }} />
                  <span>Operating Hours & Dispatch</span>
                </div>
                <div className="text-xs space-y-2" style={{ color: palette.textMuted }}>
                  <div className="flex justify-between">
                    <span>Coverage Postcodes:</span>
                    <strong style={{ color: palette.text }}>{business.postcodeArea}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Dispatch Hours:</span>
                    <strong style={{ color: palette.text }}>{business.aiReceptionist.hours}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Phone & WhatsApp:</span>
                    <strong style={{ color: palette.text }}>{business.phone}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Local Reviews */}
      {sections.reviews && (
        <section id="reviews" className="px-6 py-12 sm:py-16">
          <div className="max-w-6xl mx-auto">
            <div className="mb-8">
              <div
                className="text-[11px] font-mono uppercase tracking-widest font-semibold mb-1.5"
                style={{ color: palette.accent }}
              >
                Verified Local Homeowners
              </div>
              <h2 className={cn(displayFontClass, compactViewport ? 'text-2xl' : 'text-3xl')}>
                Rated {business.rating}★ Across {business.city}
              </h2>
            </div>

            <div className={cn('grid gap-4', compactViewport ? 'grid-cols-1' : 'md:grid-cols-3')}>
              {business.reviews.map((rev) => (
                <div
                  key={`${rev.author}-${rev.jobType}`}
                  className={cn('p-5 border flex flex-col justify-between', cardRadius)}
                  style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: rev.rating || 5 }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-current" />
                        ))}
                      </div>
                      <span className="text-[11px]" style={{ color: palette.textMuted }}>
                        {rev.date}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed mb-4">“{rev.text}”</p>
                  </div>

                  <div className="pt-3 border-t text-xs flex items-center justify-between" style={{ borderColor: palette.border }}>
                    <div>
                      <div className="font-bold">{rev.author}</div>
                      <div className="text-[11px]" style={{ color: palette.textMuted }}>
                        {rev.location}
                      </div>
                    </div>
                    <span
                      className="text-[10px] font-mono px-2 py-0.5 rounded"
                      style={{ backgroundColor: palette.surfaceAlt, color: palette.accent }}
                    >
                      {rev.jobType}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQs */}
      {sections.faq && business.aiReceptionist?.faqs?.length > 0 && (
        <section
          id="faq"
          className="px-6 py-12 border-t"
          style={{ backgroundColor: palette.surfaceAlt, borderColor: palette.border }}
        >
          <div className="max-w-4xl mx-auto">
            <h2 className={cn(displayFontClass, compactViewport ? 'text-xl' : 'text-2xl', 'mb-6')}>
              Common Questions
            </h2>
            <div className="space-y-3">
              {business.aiReceptionist.faqs.map((item) => (
                <div
                  key={item.q}
                  className={cn('p-4 border', cardRadius)}
                  style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                >
                  <div className="font-bold text-sm mb-1">{item.q}</div>
                  <p className="text-xs leading-relaxed" style={{ color: palette.textMuted }}>
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer
        className="px-6 py-8 border-t text-xs"
        style={{ backgroundColor: palette.surface, borderColor: palette.border, color: palette.textMuted }}
      >
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-bold text-sm" style={{ color: palette.text }}>
              {business.businessName}
            </div>
            <div className="mt-0.5">
              {business.trade} · Serving {business.city} ({business.postcodeArea}) · {business.phone}
            </div>
          </div>
          <div className="inline-flex items-center gap-2 font-mono text-[11px]">
            <MessageSquare className="w-3.5 h-3.5" style={{ color: palette.accent }} />
            <span>Powered by AI Vanguard 24/7 Trade Receptionist</span>
          </div>
        </div>
      </footer>

      {/* Embedded Live AI Receptionist Widget */}
      {sections.aiChat && (
        <div className={embeddedInStudio ? 'sticky bottom-4 float-right mr-4 z-30' : ''}>
          {embeddedInStudio ? (
            <StudioContainedChat business={business} palette={palette} />
          ) : (
            <TradeChatWidget business={business} palette={palette} mode="floating" />
          )}
        </div>
      )}
    </div>
  );
}

// Keeps the floating chat widget neatly inside the Studio preview frame so it never covers Studio chrome
function StudioContainedChat({ business, palette }) {
  const [open, setOpen] = useState(false);
  const accent = palette?.accent || '#0F766E';
  const accentText = palette?.accentText || '#FFFFFF';

  if (open) {
    return (
      <div className="relative mb-4 w-[320px] sm:w-[350px] h-[460px] shadow-2xl rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute top-2.5 right-2.5 z-50 px-2 py-1 rounded bg-black/25 text-white text-[10px] font-semibold hover:bg-black/40"
        >
          Minimise
        </button>
        <TradeChatWidget business={business} palette={palette} mode="embedded" />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="mb-4 flex items-center gap-2 px-4 py-2.5 rounded-full shadow-2xl border border-black/15 text-xs font-semibold transition-transform hover:scale-[1.03]"
      style={{ backgroundColor: accent, color: accentText }}
    >
      <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
      <MessageSquare className="w-3.5 h-3.5" />
      <span>Test 24/7 AI Chat</span>
    </button>
  );
}
