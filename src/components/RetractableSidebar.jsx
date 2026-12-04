import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Home,
  Smartphone,
  Wrench,
  Sparkles,
  Activity,
  Monitor,
  ChevronRight,
  Menu,
  X,
} from 'lucide-react';
import { cn } from '../lib/cn';

const SIDEBAR_ITEMS = [
  { label: 'CSV Sprint', to: '/', icon: Home },
  { label: 'Apps', to: '/apps', icon: Smartphone, badge: 'Live' },
  { label: 'Trades AI', to: '/trades', icon: Wrench },
  { label: 'Vision Studio', to: '/studio', icon: Sparkles },
  { label: 'Live Engine', to: '/app', icon: Activity },
  { label: 'Monitor', to: '/ops', icon: Monitor },
];

export default function RetractableSidebar() {
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();

  const isActive = (to) => {
    if (to === '/') return pathname === '/';
    return pathname.startsWith(to);
  };

  return (
    <>
      {/* Mobile floating button (above bottom nav) */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation sidebar"
        className="no-print fixed bottom-20 right-4 z-50 flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-white/95 text-fg shadow-lg backdrop-blur-md md:hidden dark:bg-[#161619]/95"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Auto-retractable sidebar */}
      <aside
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        aria-label="Quick navigation sidebar"
        className={cn(
          'no-print fixed left-0 top-0 z-50 flex h-screen flex-col justify-between border-r border-line bg-white/95 backdrop-blur-md transition-all duration-300 ease-out dark:bg-[#111113]/95',
          mobileOpen ? 'w-60 translate-x-0' : '-translate-x-full md:translate-x-0',
          expanded ? 'md:w-60 shadow-2xl' : 'md:w-14'
        )}
      >
        <div>
          <div className="flex h-[54px] items-center justify-between border-b border-line px-3">
            <span
              className={cn(
                'truncate text-xs font-semibold uppercase tracking-wider text-fg-muted transition-opacity duration-200',
                expanded || mobileOpen ? 'opacity-100' : 'md:pointer-events-none md:opacity-0'
              )}
            >
              Navigation
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close sidebar"
              className="rounded-lg p-1 text-fg-muted hover:text-fg md:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="mt-2 space-y-1 p-2">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  onClick={() => {
                    setExpanded(false);
                    setMobileOpen(false);
                  }}
                  className={cn(
                    'flex items-center gap-3 overflow-hidden rounded-xl px-2.5 py-2 text-sm font-medium transition-colors',
                    active
                      ? 'bg-fg text-canvas'
                      : 'text-fg-muted hover:bg-surface-subtle hover:text-fg'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span
                    className={cn(
                      'flex-1 whitespace-nowrap transition-opacity duration-200',
                      expanded || mobileOpen ? 'opacity-100' : 'md:pointer-events-none md:opacity-0'
                    )}
                  >
                    {item.label}
                  </span>
                  {item.badge && (expanded || mobileOpen) && (
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 overflow-hidden border-t border-line p-3 text-xs text-fg-muted">
          <ChevronRight
            className={cn(
              'h-4 w-4 shrink-0 transition-transform duration-300',
              expanded ? 'rotate-180' : ''
            )}
          />
          <span
            className={cn(
              'whitespace-nowrap transition-opacity duration-200',
              expanded || mobileOpen ? 'opacity-100' : 'md:pointer-events-none md:opacity-0'
            )}
          >
            Auto-retracting
          </span>
        </div>
      </aside>
    </>
  );
}
