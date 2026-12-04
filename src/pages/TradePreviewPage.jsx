import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Rocket,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { TRADE_TEMPLATES, getTemplateById, matchCategoryIdFromTrade } from '../data/tradeTemplates';
import { SAMPLE_PREVIEW_LIST, getSamplePreviewBySlug } from '../data/sampleTradePreviews';
import TradeSiteCanvas from '../components/TradeSiteCanvas';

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

function trackPreviewOpen(slug, businessName) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1000);
    fetch(`${MONITOR_API_BASE}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'preview_page_viewed',
        source: 'trade_preview_page',
        slug,
        businessName,
        timestamp: new Date().toISOString(),
      }),
      signal: controller.signal,
    })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  } catch {
    // Offline/static mode
  }
}

export default function TradePreviewPage({ onOpenBooking }) {
  const { slug } = useParams();
  const [previewData, setPreviewData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    async function loadPreview() {
      let loaded = null;

      if (slug) {
        // 1. Check live Cloud Store first (serves both Live Production Client Tenants & 24/7 Cloud Agent Previews)
        try {
          const cloudRes = await fetch(`${MONITOR_API_BASE}/previews/${encodeURIComponent(slug)}`);
          if (cloudRes.ok) {
            const payload = await cloudRes.json();
            if (payload?.ok && payload.item) {
              loaded = payload.item;
            }
          }
        } catch {
          // Static fallback below
        }

        // 2. Static public/previews/<slug>.json fallback
        if (!loaded) {
          try {
            const res = await fetch(`/previews/${encodeURIComponent(slug)}.json`);
            if (res.ok) {
              const ct = res.headers.get('content-type') || '';
              if (ct.includes('application/json')) {
                loaded = await res.json();
              }
            }
          } catch {
            // Network/static fallback handled below
          }
        }

        // 3. Built-in showcase sample fallback
        if (!loaded) {
          loaded = getSamplePreviewBySlug(slug);
        }
      }

      if (!active) return;

      setPreviewData(loaded);
      setLoading(false);

      if (loaded) {
        const isLiveClient = loaded.mode === 'live_client';
        document.title = isLiveClient
          ? `${loaded.businessName} · ${loaded.trade || '24/7 Local Specialists'} in ${loaded.city || 'UK'}`
          : `${loaded.businessName} · Live Trade Preview | AI Vanguard`;
        if (!isLiveClient) {
          trackPreviewOpen(slug, loaded.businessName);
        }
      }
    }

    loadPreview();
    return () => {
      active = false;
    };
  }, [slug]);

  const resolvedTemplate = useMemo(() => {
    if (!previewData) return TRADE_TEMPLATES[0];
    const direct = getTemplateById(previewData.templateId);
    if (direct) return direct;
    const catId = matchCategoryIdFromTrade(previewData.trade || '');
    return TRADE_TEMPLATES.find((t) => t.categoryId === catId) || TRADE_TEMPLATES[0];
  }, [previewData]);

  const customization = useMemo(() => {
    if (!previewData) return {};
    return {
      slug: previewData?.slug || slug,
      businessName: previewData.businessName,
      trade: previewData.trade,
      city: previewData.city,
      postcodeArea: previewData.postcodeArea,
      phone: previewData.phone,
      whatsapp: previewData.whatsapp || previewData.phone,
      email: previewData.email,
      tagline: previewData.tagline,
      yearsInBusiness: previewData.yearsInBusiness,
      rating: previewData.rating,
      reviewCount: previewData.reviewCount,
      responseTime: previewData.responseTime,
      accentColor: previewData.accentColor,
      heroHeadline: previewData.heroHeadline,
      heroSubheadline: previewData.heroSubheadline,
      services: previewData.services,
      accreditations: previewData.accreditations,
      reviews: previewData.reviews,
      aiReceptionist: previewData.aiReceptionist,
    };
  }, [previewData]);

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas text-fg flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-mono text-fg-muted">
            Loading live trade preview for <span className="text-fg font-semibold">{slug}</span>...
          </p>
        </div>
      </div>
    );
  }

  if (!previewData) {
    return (
      <div className="min-h-screen bg-canvas text-fg flex flex-col items-center justify-center p-6">
        <div className="max-w-2xl w-full border border-line bg-surface rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-fg"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to aivanguardd.com
            </Link>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-surface-subtle text-fg-muted">
              /sites/{slug}
            </span>
          </div>

          <div>
            <h1 className="font-serif text-3xl text-fg">Preview Not Found Yet</h1>
            <p className="text-sm text-fg-muted mt-2 leading-relaxed">
              We couldn’t find a generated preview manifest for <strong className="text-fg">{slug}</strong>.
              Explore one of our flagship UK & Ireland trade previews below or build your own in our
              150-Template Vision Studio.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            {SAMPLE_PREVIEW_LIST.map((item) => (
              <Link
                key={item.slug}
                to={`/sites/${item.slug}`}
                className="p-3.5 rounded-xl border border-line bg-canvas hover:border-accent transition-colors flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="text-[10px] font-mono uppercase text-accent font-semibold">
                    {item.trade} · {item.city}
                  </div>
                  <div className="text-xs font-bold mt-1">{item.businessName}</div>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-fg-muted">
                  Open Preview <ExternalLink className="w-3 h-3" />
                </span>
              </Link>
            ))}
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              to="/studio"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-95"
            >
              <Sparkles className="w-4 h-4" />
              Open 150-Template Vision Studio
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/trades"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-line bg-canvas text-xs font-semibold hover:bg-surface-subtle"
            >
              Explore AI Vanguard Trades (£149/mo)
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleClaim = () => {
    if (onOpenBooking) {
      onOpenBooking({
        tab: 'invoice',
        service: 'trades',
        plan: 'starter',
        slug: previewData?.slug || slug,
        businessName: previewData.businessName,
        templateId: resolvedTemplate.id,
        customNote: `Claimed Live Preview (/sites/${previewData.slug}) · ${previewData.city}`,
      });
    }
  };

  const isLiveClient = previewData.mode === 'live_client';

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      {/* Sleek Floating Trojan-Horse Preview Bar (Automatically hidden for Live Paying Client Tenants!) */}
      {!isLiveClient && (
      <div className="sticky top-0 z-50 border-b border-zinc-800 bg-[#09090B]/95 backdrop-blur-md text-zinc-100 px-3 sm:px-5 py-2.5 shadow-lg">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/"
              className="p-1.5 rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white transition-colors shrink-0"
              title="Back to AI Vanguard"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-teal-500/15 border border-teal-500/30 text-teal-300 text-[10px] font-mono uppercase tracking-wider shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
              Live Preview
            </span>
            <p className="text-xs sm:text-sm font-medium truncate">
              Live Preview prepared for{' '}
              <strong className="text-white font-semibold">{previewData.businessName}</strong>{' '}
              <span className="text-zinc-400 hidden md:inline">· AI Vanguard</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/studio?slug=${encodeURIComponent(previewData.slug || slug)}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 text-xs font-semibold transition-colors"
            >
              <Sliders className="w-3.5 h-3.5 text-teal-400" />
              <span>Customize in Vision Studio (150 Templates)</span>
            </Link>

            <button
              type="button"
              onClick={handleClaim}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition-colors shadow-sm"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>Claim &amp; Go Live (£149/mo)</span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Full-Bleed Trade Website Canvas */}
      <div className="flex-1">
        <TradeSiteCanvas
          template={resolvedTemplate}
          customization={customization}
          embeddedInStudio={false}
          compactViewport={false}
        />
      </div>
    </div>
  );
}
