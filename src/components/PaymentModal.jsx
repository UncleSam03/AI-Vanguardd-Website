import React, { useEffect, useState } from 'react';
import {
  X,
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

function normalizeTab(tab) {
  if (tab === 'skrill' || tab === 'alternative') return 'skrill';
  if (tab === 'preview') return 'preview';
  return 'invoice';
}

export default function PaymentModal({ isOpen, initialTab = 'invoice', onClose }) {
  const [tab, setTab] = useState(() => normalizeTab(initialTab));
  const [leadName, setLeadName] = useState('');
  const [leadCompany, setLeadCompany] = useState('');
  const [leadGoal, setLeadGoal] = useState('');

  useEffect(() => {
    if (isOpen) setTab(normalizeTab(initialTab));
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

  // Invoice / Bank Transfer Request links
  const invoiceSubject = encodeURIComponent(
    `48-Hour CSV-to-Dashboard Sprint (${offer.priceFormatted}) — Invoice & Transfer Request`
  );
  const invoiceBody = encodeURIComponent(
    `Hi ${brand.name},\n\nI would like to book the ${offer.priceFormatted} 48-Hour CSV-to-Dashboard Sprint and receive an itemized invoice with bank transfer details.\n\nName: ${
      leadName || '(Your Name)'
    }\nOrganization: ${leadCompany || '(Company / NGO)'}\nPreferred transfer method: [International Wire (SWIFT) / Local Bank Transfer]\nCSV & KPI notes:\n`
  );
  const invoiceMailto = `mailto:${contact.email}?subject=${invoiceSubject}&body=${invoiceBody}`;
  const invoiceWhatsapp = `https://wa.me/${contact.whatsappNumber}?text=${encodeURIComponent(
    `Hi ${brand.name}! I'd like to book the ${offer.priceFormatted} 48-Hour CSV-to-Dashboard Sprint and request an invoice with bank transfer details.${
      leadCompany ? ` Organization: ${leadCompany}.` : ''
    }`
  )}`;

  // Skrill Receipt & CSV Handoff links
  const skrillReceiptMailto = `mailto:${contact.email}?subject=${encodeURIComponent(
    `Skrill Payment Receipt (${payments.skrill.referencePrefix}-200) — ${leadCompany || leadName || '48h Sprint'}`
  )}&body=${encodeURIComponent(
    `Hi ${brand.name},\n\nI have sent ${offer.priceFormatted} USD via Skrill (Ref: ${payments.skrill.referencePrefix}-200) to ${payments.skrill.email}.\n\nName: ${
      leadName || '(Your Name)'
    }\nOrganization: ${leadCompany || '(Company / NGO)'}\n\nI have attached my payment receipt, CSV export, and brand details to start the 48-hour build.`
  )}`;
  const skrillWhatsapp = `https://wa.me/${contact.whatsappNumber}?text=${encodeURIComponent(
    `Hi ${brand.name}, I'm booking the ${offer.priceFormatted} 48-Hour CSV-to-Dashboard Sprint via Skrill (Ref: ${payments.skrill.referencePrefix}-200).`
  )}`;

  // Free 3-Chart Preview links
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

  const tabs = [
    { id: 'invoice', label: 'Bank / Invoice' },
    { id: 'skrill', label: `Skrill · ${offer.priceFormatted}` },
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
          {tab === 'invoice' && (
            <div className="space-y-4">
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
                  {payments.invoice.note}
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

              <div className="flex flex-wrap gap-2.5 pt-1">
                <a
                  href={invoiceMailto}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Request Invoice & Bank Details
                </a>
                <a
                  href={invoiceWhatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-xs font-medium text-fg transition-colors hover:border-line-strong hover:bg-surface-subtle"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-fg-muted" />
                  WhatsApp
                </a>
              </div>

              <p className="text-center text-xs text-fg-muted">
                Prefer an instant wallet transfer?{' '}
                <button
                  type="button"
                  onClick={() => setTab('skrill')}
                  className="font-medium text-fg underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-fg"
                >
                  Pay directly via Skrill
                </button>
              </p>
            </div>
          )}

          {tab === 'skrill' && (
            <div className="space-y-5">
              <p className="text-xs leading-relaxed text-fg-muted">
                Send <span className="font-mono font-medium text-fg">{offer.priceFormatted} USD</span>{' '}
                directly to the Skrill wallet below, then email or WhatsApp your payment receipt
                along with your CSV to kick off your 48-hour build.
              </p>

              {payments.skrill.enabled && (
                <div className="overflow-hidden rounded-lg border border-line bg-surface">
                  <div className="flex items-center justify-between border-b border-line bg-surface-subtle/60 px-3.5 py-2">
                    <h4 className="text-xs font-semibold text-fg">{payments.skrill.label}</h4>
                    <span className="font-mono text-[10px] text-fg-subtle">Instant Wallet</span>
                  </div>
                  <div className="divide-y divide-line">
                    <CopyRow label="Skrill Wallet Email" value={payments.skrill.email} />
                    <CopyRow label="Amount" value={`${offer.priceFormatted} USD`} />
                    <CopyRow
                      label="Payment Reference"
                      value={`${payments.skrill.referencePrefix}-200`}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2.5">
                <a
                  href={skrillReceiptMailto}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email Receipt & CSV
                </a>
                <a
                  href={skrillWhatsapp}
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
                  snapshot within {offer.previewTurnaround} — zero upfront commitment.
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
