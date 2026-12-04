import React from 'react';
import { ExternalLink, Smartphone, Globe, CheckCircle2, Download } from 'lucide-react';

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
  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-10 max-w-2xl">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface-subtle px-3 py-1 text-xs font-medium text-fg-muted">
          <Smartphone className="h-3.5 w-3.5" />
          App Directory
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-fg sm:text-4xl">
          Apps Built by AI Vanguard
        </h1>
        <p className="mt-3 text-base text-fg-muted">
          Download our native Android APKs directly to your device, or launch the iOS-ready Web Apps in Safari and add them to your Home Screen.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {APPS.map((app) => (
          <article
            key={app.id}
            className="flex flex-col justify-between rounded-2xl border border-line bg-white p-6 shadow-sm transition-colors hover:border-fg-muted/40 dark:bg-[#161619]"
          >
            <div>
              <div className="mb-5 flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <img
                    src={app.icon}
                    alt={`${app.name} icon`}
                    className="h-14 w-14 rounded-xl border border-line object-cover shadow-sm"
                  />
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
    </main>
  );
}
