import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Moon, Sun, ArrowRight, ArrowLeft } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { OFFER_CONFIG } from '../config/offer';
import { CLIENT_CONFIG } from '../config/client';

function BrandMark() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="h-4 w-4 text-fg"
    >
      <rect x="2.5" y="11.5" width="3.5" height="6" rx="0.75" fill="currentColor" opacity="0.45" />
      <rect x="8.25" y="7" width="3.5" height="10.5" rx="0.75" fill="currentColor" opacity="0.72" />
      <rect x="14" y="2.5" width="3.5" height="15" rx="0.75" fill="currentColor" />
    </svg>
  );
}

export default function Navbar({ onOpenBooking }) {
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const isClientMode = CLIENT_CONFIG.mode === 'client';
  const isAppRoute = location.pathname.startsWith('/app') || location.pathname.startsWith('/demo');

  return (
    <header className="no-print sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur-sm dark:bg-[#111113]/95">
      <div className="mx-auto flex h-[52px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Brand Lockup */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-fg transition-opacity hover:opacity-85"
        >
          {isClientMode && CLIENT_CONFIG.logoUrl ? (
            <img
              src={CLIENT_CONFIG.logoUrl}
              alt={CLIENT_CONFIG.brandName}
              className="h-6 w-6 shrink-0 rounded object-contain"
            />
          ) : isClientMode ? (
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[11px] font-mono font-semibold text-white"
              style={{ backgroundColor: CLIENT_CONFIG.primaryAccent || '#0f766e' }}
            >
              {CLIENT_CONFIG.logoInitials}
            </span>
          ) : (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle">
              <BrandMark />
            </span>
          )}

          <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-fg">
            {isClientMode ? CLIENT_CONFIG.brandName : OFFER_CONFIG.brand.name}
          </span>

          {isClientMode && CLIENT_CONFIG.subtitle && (
            <span className="hidden whitespace-nowrap border-l border-line pl-2.5 text-xs text-fg-muted lg:inline">
              {CLIENT_CONFIG.subtitle}
            </span>
          )}
        </Link>

        {/* Center Navigation (Storefront mode only) */}
        {!isClientMode && (
          <nav
            aria-label="Primary"
            className="hidden items-center gap-6 text-[13px] font-medium text-fg-muted md:flex"
          >
            {!isAppRoute ? (
              <>
                <a
                  href="#live-proof"
                  className="shrink-0 whitespace-nowrap transition-colors hover:text-fg"
                >
                  Proof
                </a>
                <a
                  href="#process"
                  className="shrink-0 whitespace-nowrap transition-colors hover:text-fg"
                >
                  Process
                </a>
                <a
                  href="#pricing"
                  className="shrink-0 whitespace-nowrap transition-colors hover:text-fg"
                >
                  Pricing
                </a>
                <a
                  href="#faq"
                  className="shrink-0 whitespace-nowrap transition-colors hover:text-fg"
                >
                  FAQ
                </a>
              </>
            ) : (
              <Link
                to="/"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap transition-colors hover:text-fg"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Storefront
              </Link>
            )}
          </nav>
        )}

        {/* Right Actions */}
        <div className="flex shrink-0 items-center gap-2">
          {!isClientMode && isAppRoute && (
            <Link
              to="/"
              className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-line bg-surface px-2.5 text-xs font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg md:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Storefront
            </Link>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {!isClientMode && (
            <>
              {!isAppRoute && (
                <Link
                  to="/app"
                  className="hidden h-8 shrink-0 items-center whitespace-nowrap rounded-md border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:border-line-strong hover:bg-surface-subtle sm:inline-flex"
                >
                  Live Engine
                </Link>
              )}

              <button
                type="button"
                onClick={() => onOpenBooking?.('checkout')}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-fg px-3 text-xs font-medium text-canvas transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-fg/20"
              >
                <span>Book Sprint</span>
                <span className="hidden font-mono tabular-nums sm:inline">
                  · {OFFER_CONFIG.offer.priceFormatted}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
