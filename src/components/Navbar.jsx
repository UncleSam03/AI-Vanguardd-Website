import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Moon, Sun, ArrowRight, Menu, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { OFFER_CONFIG } from '../config/offer';
import { CLIENT_CONFIG } from '../config/client';
import { cn } from '../lib/cn';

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
  const [mobileOpen, setMobileOpen] = useState(false);

  const isClientMode = CLIENT_CONFIG.mode === 'client';
  const pathname = location.pathname;
  const isTradesRoute = pathname.startsWith('/trades');
  const isAppRoute = pathname.startsWith('/app') || pathname.startsWith('/demo');
  const isOpsRoute = pathname.startsWith('/ops');
  const isHomeRoute = pathname === '/';

  const navItems = [
    {
      label: 'CSV Sprint',
      to: isHomeRoute ? '/#csv-sprint' : '/',
      isAnchor: isHomeRoute,
      href: '#csv-sprint',
      active: isHomeRoute,
    },
    {
      label: 'Trades AI',
      to: '/trades',
      active: isTradesRoute,
    },
    {
      label: 'Apps',
      to: '/apps',
      active: pathname.startsWith('/apps'),
    },
    {
      label: 'Vision Studio',
      to: '/studio',
      badge: '150',
      active: pathname.startsWith('/studio'),
    },
    {
      label: 'Live Engine',
      to: '/app',
      active: isAppRoute,
    },
    {
      label: 'Monitor',
      to: '/ops',
      active: isOpsRoute,
    },
  ];

  const handleBookingClick = () => {
    setMobileOpen(false);
    if (isTradesRoute) {
      onOpenBooking?.({ tab: 'invoice', service: 'trades', plan: 'starter' });
    } else {
      onOpenBooking?.({ tab: 'invoice', service: 'csv' });
    }
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur-sm dark:bg-[#111113]/95">
      <div className="mx-auto flex h-[54px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Brand Lockup */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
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
            className="hidden items-center gap-5 text-[13px] font-medium text-fg-muted md:flex"
          >
            {navItems.map((item) => {
              const classes = cn(
                'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap transition-colors hover:text-fg',
                item.active && 'text-fg'
              );
              if (item.isAnchor) {
                return (
                  <a key={item.label} href={item.href} className={classes}>
                    <span>{item.label}</span>
                  </a>
                );
              }
              return (
                <Link key={item.label} to={item.to} className={classes}>
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="rounded border border-line bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] leading-none text-accent">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        )}

        {/* Right Actions */}
        <div className="flex shrink-0 items-center gap-2">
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
              <button
                type="button"
                onClick={handleBookingClick}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-fg px-3 text-xs font-medium text-canvas transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-fg/20"
              >
                <span>{isTradesRoute ? 'Book Trades AI' : 'Book Build'}</span>
                <span className="hidden font-mono tabular-nums sm:inline">
                  · {isTradesRoute ? `${OFFER_CONFIG.trades.tiers.starter.priceFormatted}/mo` : OFFER_CONFIG.offer.priceFormatted}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileOpen}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-fg-muted transition-colors hover:border-line-strong hover:text-fg md:hidden"
              >
                {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile Drawer */}
      {!isClientMode && mobileOpen && (
        <div className="border-t border-line bg-surface px-4 py-3 md:hidden">
          <nav aria-label="Mobile Primary" className="grid grid-cols-2 gap-2">
            {navItems.map((item) => {
              const classes = cn(
                'flex items-center justify-between rounded-md border border-line px-3 py-2 text-xs font-medium transition-colors',
                item.active
                  ? 'border-fg bg-surface-subtle text-fg'
                  : 'bg-canvas text-fg-muted hover:text-fg'
              );
              if (item.isAnchor) {
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={classes}
                  >
                    <span>{item.label}</span>
                  </a>
                );
              }
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={classes}
                >
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="font-mono text-[10px] text-accent">{item.badge}</span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
