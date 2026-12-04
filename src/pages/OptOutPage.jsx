import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';

function resolveApiBase() {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MONITOR_API_URL) {
    return import.meta.env.VITE_MONITOR_API_URL;
  }
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') return 'http://localhost:4310/api';
  }
  return '/api';
}

export default function OptOutPage() {
  const [searchParams] = useSearchParams();
  const initialSlug = searchParams.get('slug') || '';
  const initialEmail = searchParams.get('email') || '';

  const [slugOrName, setSlugOrName] = useState(initialSlug);
  const [email, setEmail] = useState(initialEmail);
  const [status, setStatus] = useState('idle'); // idle | loading | done | error
  const [message, setMessage] = useState('');

  const submitOptOut = async (payload) => {
    setStatus('loading');
    try {
      const res = await fetch(`${resolveApiBase()}/opt-out`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setStatus('done');
        setMessage(
          data.message ||
            'Your business details and temporary preview have been permanently suppressed.'
        );
      } else {
        setStatus('error');
        setMessage(data.error || 'Could not process request automatically. Email samukeliso.mayabane@gmail.com with STOP.');
      }
    } catch {
      setStatus('error');
      setMessage('Network unavailable. Email samukeliso.mayabane@gmail.com with "STOP" for immediate removal.');
    }
  };

  useEffect(() => {
    document.title = '1-Click Privacy Opt-Out | AI Vanguard';
    if (initialSlug || initialEmail) {
      submitOptOut({ slug: initialSlug, email: initialEmail, reason: '1-Click URL Unsubscribe' });
    }
  }, [initialSlug, initialEmail]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!slugOrName.trim() && !email.trim()) return;
    submitOptOut({
      slug: slugOrName.trim(),
      businessName: slugOrName.trim(),
      email: email.trim(),
      reason: 'Web Opt-Out Form',
    });
  };

  return (
    <div className="min-h-screen bg-canvas text-fg flex items-center justify-center p-6">
      <div className="max-w-lg w-full rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-5 shadow-sm">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-fg"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>aivanguardd.com</span>
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 font-mono text-[10px] text-accent">
            <ShieldCheck className="h-3 w-3" />
            UK GDPR Art. 21 &amp; PECR
          </span>
        </div>

        <div>
          <h1 className="font-serif text-2xl text-fg">Instant Do-Not-Contact &amp; Preview Takedown</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">
            Suppress your company email, trading name, or temporary preview page permanently across all AI Vanguard outreach systems.
          </p>
        </div>

        {status === 'done' ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-fg">Permanent Suppression Confirmed</p>
              <p className="text-xs text-fg-muted leading-relaxed">{message}</p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleManualSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-fg mb-1">
                Business Name or Preview Slug
              </label>
              <input
                type="text"
                value={slugOrName}
                onChange={(e) => setSlugOrName(e.target.value)}
                placeholder="e.g. manchester-boiler-plumbing"
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-fg mb-1">
                Business Email (optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="info@yourcompany.co.uk"
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-fg focus:border-accent focus:outline-none"
              />
            </div>
            {status === 'error' && (
              <p className="text-xs text-rose-500">{message}</p>
            )}
            <button
              type="submit"
              disabled={status === 'loading'}
              className="w-full rounded-lg bg-fg px-4 py-2.5 text-xs font-semibold text-canvas hover:opacity-90 disabled:opacity-60"
            >
              {status === 'loading' ? 'Suppressing...' : 'Opt Out Permanently (1-Click)'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
