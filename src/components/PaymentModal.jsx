import React, { useEffect, useState } from 'react';
import {
  X,
  ExternalLink,
  Copy,
  Check,
  Mail,
  MessageCircle,
  Lock,
  Clock,
} from 'lucide-react';
import { OFFER_CONFIG } from '../config/offer';
import { cn } from '../lib/cn';

function CopyRow({ label, value }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-fg-subtle">{label}</p>
        <p className="mt-0.5 break-all font-mono text-xs font-medium text-fg">{value}</p>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex h-7 shrink-0 items-center justify-center gap-1.5 self-start rounded-md border border-line bg-surface px-2.5 text-[11px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg sm:self-center"
      >
        {copied ? (
          <>
            <Check className="h-3 w-3 text-accent" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3 w-3" />
            <span>Copy</span>
          </>
        )}
      </button>
    </div>
  );
}

export default function PaymentModal({ isOpen, initialTab = 'checkout', onClose }) {
  const [tab, setTab] = useState(initialTab);
  const [leadName, setLeadName] = useState('');
  const [leadCompany, setLeadCompany] = useState('');
  const [leadGoal, setLeadGoal] = useState('');

  useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const { payments, contact, offer, brand } = OFFER_CONFIG;

  const previewSubject = encodeURIComponent(
    `Free 3-Chart Preview Request — ${leadCompany || leadName || 'CSV Dashboard'}`
  );
  const previewBody = encodeURIComponent(
    `Hi ${brand.name},\n\nI'd like a free 3-chart executive dashboard preview for my CSV.\n\nName: ${
      leadName || '(Your Name)'
    }\nOrganization: ${leadCompany || '(Company / NGO)'}\nPrimary KPIs / Goal: ${
      leadGoal || 'Sales trends, top categories, and monthly breakdown'
    }\n\n(I'll attach a sample CSV export to this email.)`
  );
  const previewMailto = `mailto:${contact.email}?subject=${previewSubject}&body=${previewBody}`;
  const previewWhatsapp = `https://wa.me/${contact.whatsappNumber}?text=${encodeURIComponent(
    `Hi ${brand.name}! I'd like a free 3-chart CSV dashboard preview.${
      leadCompany ? ` Company: ${leadCompany}.` : ''
    }${leadGoal ? ` Goal: ${leadGoal}` : ''}`
  )}`;

  const invoiceMailto = `mailto:${contact.email}?subject=${encodeURIComponent(
    `48-Hour CSV-to-Dashboard Sprint (${offer.priceFormatted}) — Wise / Skrill Payment`
  )}&body=${encodeURIComponent(
    `Hi ${brand.name},\n\nI would like to book the ${offer.priceFormatted} 48-Hour CSV-to-Dashboard Sprint via Wise USD ACH or Skrill.\n\nPreferred payment method: [Wise USD / Skrill / Formal Invoice]\nTimeline & CSV notes:\n`
  )}`;

  const tabs = [
    { id: 'checkout', label: `Card · ${offer.priceFormatted}` },
    { id: 'alternative', label: 'Wise / Skrill' },
    { id: 'preview', label: 'Free Preview' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Book your 48-hour CSV-to-Dashboard Sprint"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface text-fg shadow-popover">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <p className="font-mono text-[11px] text-fg-subtle">{brand.name}</p>
            <h3 className="mt-0.5 font-serif text-2xl leading-tight text-fg">
              {offer.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-surface-subtle hover:text-fg"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Hairline Underline Tabs */}
        <div className="flex items-center gap-6 border-b border-line px-6" role="tablist">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={cn(
                  '-mb-px border-b-2 py-3 text-xs font-medium whitespace-nowrap transition-colors',
                  active
                    ? 'border-fg text-fg'
                    : 'border-transparent text-fg-muted hover:text-fg'
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="max-h-[72vh] overflow-y-auto p-6">
          {tab === 'checkout' && (
            <div className="space-y-5">
              <div className="rounded-lg border border-line bg-surface-subtle/60 p-4">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-xs font-medium text-fg-muted">
                    One-Time Flat Sprint Fee
                  </span>
                  <span className="font-mono text-2xl font-semibold tabular-nums text-fg">
                    {offer.priceFormatted}{' '}
                    <span className="text-xs font-normal text-fg-subtle">USD</span>
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-fg-muted">
                  Pay securely via Credit/Debit Card or Apple Pay through{' '}
                  {payments.primaryCheckoutName}. Send your CSV and brand assets immediately after
                  checkout to start your 48-hour build.
                </p>
              </div>

              <div className="grid divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                <div className="flex items-center gap-2.5 px-3.5 py-3 text-xs text-fg-muted">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
                  <span>Live deployed link in 48 hours</span>
                </div>
                <div className="flex items-center gap-2.5 px-3.5 py-3 text-xs text-fg-muted">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
                  <span>$0/mo hosting · Browser-local privacy</span>
                </div>
              </div>

              <a
                href={payments.primaryCheckoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-fg px-4 py-3 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
              >
                <span>
                  Continue to {payments.primaryCheckoutName} ({offer.priceFormatted})
                </span>
                <ExternalLink className="h-4 w-4" />
              </a>

              <p className="text-center text-xs text-fg-muted">
                Need Wise USD ACH, Skrill, or a B2B invoice?{' '}
                <button
                  type="button"
                  onClick={() => setTab('alternative')}
                  className="font-medium text-fg underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-fg"
                >
                  View direct payment details
                </button>
              </p>
            </div>
          )}

          {tab === 'alternative' && (
            <div className="space-y-5">
              <p className="text-xs leading-relaxed text-fg-muted">
                Built for B2B finance teams, NGOs, and international transfers. Copy either channel
                below, send <span className="font-mono font-medium text-fg">{offer.priceFormatted} USD</span>,
                and email your receipt with your CSV to start the 48-hour build.
              </p>

              {payments.wise.enabled && (
                <div className="overflow-hidden rounded-lg border border-line bg-surface">
                  <div className="flex items-center justify-between border-b border-line bg-surface-subtle/60 px-3.5 py-2">
                    <h4 className="text-xs font-semibold text-fg">{payments.wise.label}</h4>
                    <span className="font-mono text-[10px] text-fg-subtle">B2B · ACH / Wire</span>
                  </div>
                  <div className="divide-y divide-line">
                    <CopyRow label="Account Holder" value={payments.wise.accountHolder} />
                    <CopyRow label="Routing Number (ACH)" value={payments.wise.routingNumber} />
                    <CopyRow label="Account Number" value={payments.wise.accountNumber} />
                    <CopyRow label="Payment Reference" value={`${payments.wise.referencePrefix}-200`} />
                  </div>
                </div>
              )}

              {payments.skrill.enabled && (
                <div className="overflow-hidden rounded-lg border border-line bg-surface">
                  <div className="flex items-center justify-between border-b border-line bg-surface-subtle/60 px-3.5 py-2">
                    <h4 className="text-xs font-semibold text-fg">{payments.skrill.label}</h4>
                    <span className="font-mono text-[10px] text-fg-subtle">Instant Wallet</span>
                  </div>
                  <div className="divide-y divide-line">
                    <CopyRow label="Skrill Wallet Email" value={payments.skrill.email} />
                    <CopyRow label="Payment Reference" value={`${payments.skrill.referencePrefix}-200`} />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2.5">
                <a
                  href={invoiceMailto}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Request Invoice / Send Receipt
                </a>
                <a
                  href={`https://wa.me/${contact.whatsappNumber}?text=${encodeURIComponent(
                    `Hi ${brand.name}, I'd like to book the ${offer.priceFormatted} 48-Hour CSV-to-Dashboard Sprint via Wise/Skrill.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-xs font-medium text-fg transition-colors hover:border-line-strong hover:bg-surface-subtle"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-fg-muted" />
                  WhatsApp
                </a>
              </div>
            </div>
          )}

          {tab === 'preview' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-line bg-surface-subtle/60 p-3.5">
                <h4 className="text-xs font-semibold text-fg">
                  Free 3-Chart Executive Preview
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-fg-muted">
                  Send a sample or anonymized CSV export and receive a clean 3-chart executive
                  snapshot within 12 hours — zero upfront commitment.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-fg">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="e.g. Sarah M."
                    className="w-full rounded-md border border-line bg-surface px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-fg focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-fg">
                    Company / NGO
                  </label>
                  <input
                    type="text"
                    value={leadCompany}
                    onChange={(e) => setLeadCompany(e.target.value)}
                    placeholder="e.g. Apex Logistics"
                    className="w-full rounded-md border border-line bg-surface px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-fg focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg">
                  Key metrics to highlight
                </label>
                <textarea
                  rows={2}
                  value={leadGoal}
                  onChange={(e) => setLeadGoal(e.target.value)}
                  placeholder="e.g. Monthly revenue by region, top categories, and gross margin trend"
                  className="w-full rounded-md border border-line bg-surface px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-fg focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <a
                  href={previewMailto}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email Sample CSV
                </a>
                <a
                  href={previewWhatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-xs font-medium text-fg transition-colors hover:border-line-strong hover:bg-surface-subtle"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-fg-muted" />
                  Send via WhatsApp
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
