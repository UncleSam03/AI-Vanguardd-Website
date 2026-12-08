import React, { useEffect, useState } from 'react';
import { ExternalLink, Smartphone, Globe, CheckCircle2, Download, Send, Store, ArrowDown } from 'lucide-react';

function AndroidIcon({ className = 'h-4 w-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85a.637.637 0 0 0-.83.22l-1.88 3.24a11.463 11.463 0 0 0-8.94 0L5.65 5.67a.643.643 0 0 0-.87-.2c-.28.18-.37.54-.22.83L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z" />
    </svg>
  );
}

const APPS = [
  {
    id: 'fides-apparell',
    name: 'Fides Apparell',
    tagline: 'Streetwear & Apparel Storefront',
    description:
      'Official Fides Apparell mobile storefront with live shop updates, merch catalog, pricing, member sign-up, and an Owner Dashboard.',
    icon: '/apps/fides-apparell.webp',
    webAppUrl: 'https://apparel-shop-web.samukeliso.workers.dev',
    androidApkUrl:
      'https://github.com/UncleSam03/AI-Vanguardd-Website/releases/download/fides-apparell-latest/Fides-Apparell.apk',
    platforms: ['Android Native (.apk)', 'iOS Web App (PWA)'],
    features: [
      'Live Merch Catalog & Pricing',
      'Shop Drops & Updates Feed',
      'Member Sign Up & Sign In',
      'Owner Dashboard (Add Merch & Updates)',
    ],
    status: 'Live',
  },
];

export default function AppsPage() {
  const [liveShops, setLiveShops] = useState([]);
  const [reqForm, setReqForm] = useState({
    brandName: '',
    ownerName: '',
    email: '',
    phone: '',
    currency: 'ZAR',
    logoUrl: '',
    primaryColor: '#111111',
    accentColor: '#6366f1',
    notes: '',
  });
  const [reqStatus, setReqStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const SHOP_API_BASE = 'https://apparel-shop-api.samukeliso.workers.dev';
    let cancelled = false;

    fetch('/api/app-requests')
      .then((res) => res.json())
      .then(async (data) => {
        const seenSlugs = new Set(['fides-apparell']);
        const live = (data.requests || [])
          .filter((r) => r.status === 'live' && r.brandName)
          .map((r) => {
            const slug = r.brandName
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-+|-+$/g, '');
            return {
              id: `tenant-${slug || r.id}`,
              slug,
              name: r.brandName,
              tagline: `${r.currency || 'ZAR'} Mobile Storefront`,
              description:
                r.notes?.trim() ||
                `Official ${r.brandName} mobile storefront with live catalog, drops feed, and instant checkout.`,
              icon: r.logoUrl || '',
              primaryColor: r.primaryColor || '#111111',
              accentColor: r.accentColor || '#6366f1',
              webAppUrl: `https://apparel-shop-web.samukeliso.workers.dev/?tenant=${slug}`,
              androidApkUrl: `https://github.com/UncleSam03/AI-Vanguardd-Website/releases/download/store-${slug}-latest/${slug}.apk`,
              platforms: ['Android Native (.apk)', 'iOS Web App (PWA)'],
              features: [
                'Live Merch Catalog & Pricing',
                'Shop Drops & Updates Feed',
                'Instant Order & Proof of Payment',
              ],
              status: 'Live',
            };
          })
          .filter((s) => {
            if (!s.slug || seenSlugs.has(s.slug)) return false;
            seenSlugs.add(s.slug);
            return true;
          });

        if (!cancelled) setLiveShops(live);

        // Hydrate live logo, colors, name & currency directly from each storefront's live settings
        const hydrated = await Promise.all(
          live.map(async (shop) => {
            try {
              const sRes = await fetch(`${SHOP_API_BASE}/api/settings?tenant=${encodeURIComponent(shop.slug)}`);
              if (!sRes.ok) return shop;
              const s = await sRes.json();
              return {
                ...shop,
                name: s.shopName || shop.name,
                tagline: `${s.currency || shop.tagline.split(' ')[0] || 'ZAR'} Mobile Storefront`,
                icon: s.logoUrl || shop.icon,
                primaryColor: s.primaryColor || shop.primaryColor,
                accentColor: s.accentColor || shop.accentColor,
              };
            } catch {
              return shop;
            }
          })
        );

        if (!cancelled) setLiveShops(hydrated);
      })
      .catch(() => {
        if (!cancelled) setLiveShops([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const allShops = [...APPS, ...liveShops];

  const scrollToRequestForm = () => {
    document.getElementById('request-app-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleLogoFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        const scale = Math.min(size / img.width, size / img.height, 1);
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/webp', 0.85);
        setReqForm((prev) => ({ ...prev, logoUrl: dataUrl }));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setReqStatus('');
    try {
      const res = await fetch('/api/app-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit request');
      setReqStatus('Request received! AI Vanguard will build your app and send your owner login credentials.');
      setReqForm({
        brandName: '',
        ownerName: '',
        email: '',
        phone: '',
        currency: 'ZAR',
        logoUrl: '',
        primaryColor: '#111111',
        accentColor: '#6366f1',
        notes: '',
      });
    } catch (err) {
      setReqStatus(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-10 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface-subtle px-3 py-1 text-xs font-medium text-fg-muted">
            <Store className="h-3.5 w-3.5" />
            App Marketplace
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-fg sm:text-4xl">
            Shops &amp; Apps Built by AI Vanguard
          </h1>
          <p className="mt-3 text-base text-fg-muted">
            Browse live storefronts built on our platform, download native Android APKs, or launch iOS-ready Web Apps straight from your browser.
          </p>
        </div>

        <button
          type="button"
          onClick={scrollToRequestForm}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-fg px-5 py-3 text-sm font-semibold text-canvas shadow-sm transition-opacity hover:opacity-90"
        >
          <span>Request Your Own App</span>
          <ArrowDown className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {allShops.map((app) => (
          <article
            key={app.id}
            className="flex flex-col justify-between rounded-2xl border border-line bg-white p-6 shadow-sm transition-colors hover:border-fg-muted/40 dark:bg-[#161619]"
          >
            <div>
              <div className="mb-5 flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  {app.icon ? (
                    <img
                      src={app.icon}
                      alt={`${app.name} icon`}
                      className="h-14 w-14 rounded-xl border border-line object-cover shadow-sm"
                    />
                  ) : (
                    <div
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-lg font-extrabold text-white shadow-sm"
                      style={{
                        background: `linear-gradient(135deg, ${app.accentColor || '#6366f1'}, ${app.primaryColor || '#111111'})`,
                      }}
                    >
                      {app.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h2 className="text-lg font-bold text-fg">{app.name}</h2>
                    <p className="text-xs text-fg-muted">{app.tagline}</p>
                  </div>
                </div>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
                  {app.status}
                </span>
              </div>

              <p className="mb-4 text-sm leading-relaxed text-fg-muted">
                {app.description}
              </p>

              <div className="mb-4 flex flex-wrap gap-2">
                {app.platforms.map((platform) => (
                  <span
                    key={platform}
                    className="rounded-full border border-line bg-surface-subtle px-2.5 py-0.5 text-xs text-fg-muted"
                  >
                    {platform}
                  </span>
                ))}
              </div>

              <ul className="mb-6 space-y-2">
                {app.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-2 text-xs text-fg-muted">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2.5 border-t border-line pt-4">
              {app.androidApkUrl && (
                <a
                  href={app.androidApkUrl}
                  download
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500"
                >
                  <AndroidIcon className="h-4 w-4" />
                  Download for Android
                  <Download className="h-3.5 w-3.5" />
                </a>
              )}

              <a
                href={app.webAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-fg px-4 py-2.5 text-sm font-semibold text-canvas transition-opacity hover:opacity-90"
              >
                <Globe className="h-4 w-4" />
                Launch / Install iOS &amp; Web App
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <p className="text-center text-[11px] text-fg-muted">
                iPhone: Open in Safari → Share → Add to Home Screen
              </p>
            </div>
          </article>
        ))}
      </div>

      {/* White-Label App Request Form */}
      <section id="request-app-form" className="mt-16 scroll-mt-24 rounded-3xl border border-line bg-white p-6 sm:p-8 dark:bg-[#161619]">
        <div className="max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-600 dark:text-amber-300">
            Launch Offer · Only 15 Spots Available · P200 Setup + P50/mo
          </div>
          <h2 className="text-2xl font-bold text-fg">Request Your Own Apparel Storefront App</h2>
          <p className="mt-2 text-sm text-fg-muted">
            Want a white-label Android + iOS Web app like Fides Apparell for your brand? Submit your details below and we will notify our studio, build your app, and send your owner login credentials.
          </p>

          <form onSubmit={handleRequestSubmit} className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Brand / Shop Name"
              value={reqForm.brandName}
              onChange={(e) => setReqForm({ ...reqForm, brandName: e.target.value })}
              className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-fg"
            />
            <input
              type="text"
              required
              placeholder="Owner Full Name"
              value={reqForm.ownerName}
              onChange={(e) => setReqForm({ ...reqForm, ownerName: e.target.value })}
              className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-fg"
            />
            <input
              type="email"
              required
              placeholder="Owner Email"
              value={reqForm.email}
              onChange={(e) => setReqForm({ ...reqForm, email: e.target.value })}
              className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-fg"
            />
            <input
              type="tel"
              placeholder="Phone / WhatsApp Number"
              value={reqForm.phone}
              onChange={(e) => setReqForm({ ...reqForm, phone: e.target.value })}
              className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-fg"
            />
            <select
              value={reqForm.currency}
              onChange={(e) => setReqForm({ ...reqForm, currency: e.target.value })}
              className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-fg"
            >
              <option value="ZAR">South African Rand (ZAR)</option>
              <option value="BWP">Botswana Pula (BWP)</option>
              <option value="SZL">Eswatini Emalangeni (SZL)</option>
            </select>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-4 py-2 text-sm text-fg cursor-pointer">
              <div className="flex items-center gap-3 min-w-0">
                {reqForm.logoUrl ? (
                  <img
                    src={reqForm.logoUrl}
                    alt="Logo preview"
                    className="h-8 w-8 rounded-lg object-cover border border-line shrink-0"
                  />
                ) : null}
                <span className="truncate text-xs text-fg-muted">
                  {reqForm.logoUrl ? 'Logo selected (click to change)' : 'Upload Store Logo (optional)'}
                </span>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoFileChange}
                className="hidden"
              />
              <span className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-fg shrink-0">
                Choose Image
              </span>
            </label>
            <div className="flex items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-2 text-sm text-fg">
              <label className="flex items-center gap-2 text-xs text-fg-muted">
                Primary
                <input
                  type="color"
                  value={reqForm.primaryColor}
                  onChange={(e) => setReqForm({ ...reqForm, primaryColor: e.target.value })}
                  className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-fg-muted">
                Accent
                <input
                  type="color"
                  value={reqForm.accentColor}
                  onChange={(e) => setReqForm({ ...reqForm, accentColor: e.target.value })}
                  className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
                />
              </label>
            </div>
            <input
              type="text"
              placeholder="Notes (domain, extra details, etc.)"
              value={reqForm.notes}
              onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })}
              className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-fg sm:col-span-2"
            />
            <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-fg px-5 py-2.5 text-sm font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Submitting...' : 'Request White-Label App'}
              </button>
              {reqStatus && <p className="text-sm text-emerald-500">{reqStatus}</p>}
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}
