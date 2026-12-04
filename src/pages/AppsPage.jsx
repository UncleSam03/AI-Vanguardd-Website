import React from 'react';
import { ExternalLink, Smartphone, Globe, CheckCircle2 } from 'lucide-react';

const APPS = [
  {
    id: 'fides-apparell',
    name: 'Fides Apparell',
    tagline: 'Streetwear & Apparel Storefront',
    description:
      'Official Fides Apparell mobile storefront with live shop updates, merch catalog, pricing, member sign-up, and an Owner Dashboard.',
    icon: '/apps/fides-apparell.webp',
    webAppUrl: 'https://apparel-shop-web.samukeliso.workers.dev',
    platforms: ['iOS Web App (PWA)', 'Android Native'],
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
          Launch our iOS-ready Web Apps directly in Safari (and add them to your Home Screen) or run our native Android builds.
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

            <div className="space-y-2 border-t border-line pt-4">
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
                iPhone: Open link in Safari → Share → Add to Home Screen
              </p>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
