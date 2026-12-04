import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Mail,
  MessageCircle,
  Lock,
  Clock,
  Sparkles,
  FileSpreadsheet,
  Wrench,
  ExternalLink,
  ShieldCheck,
  Send,
  Upload,
  CreditCard,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { OFFER_CONFIG } from '../config/offer';
import { cn } from '../lib/cn';

function resolveOrdersApiBase() {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MONITOR_API_URL) {
    return import.meta.env.VITE_MONITOR_API_URL;
  }
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') return 'http://localhost:4310/api';
  }
  return '/api';
}

async function copyTextSafe(text) {
  if (navigator?.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function buildGmailComposeUrl(to, subject, body) {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to,
    su: subject,
    body,
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

function buildMailtoUrl(to, subject, body) {
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function CopyRow({ label, value }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyTextSafe(value);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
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
            <span>Copied!</span>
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
  if (tab === 'invoice' || tab === 'sprint' || tab === 'book') return 'invoice';
  if (tab === 'skrill' || tab === 'alternative') return 'skrill';
  return 'preview';
}

function normalizeService(service) {
  return service === 'trades' ? 'trades' : 'csv';
}

function normalizePlan(plan) {
  return plan === 'growth' ? 'growth' : 'starter';
}

export default function PaymentModal({
  isOpen,
  initialTab = 'preview',
  bookingContext = null,
  onClose,
}) {
  const [tab, setTab] = useState(() => normalizeTab(bookingContext?.tab || initialTab));
  const [service, setService] = useState(() => normalizeService(bookingContext?.service));
  const [plan, setPlan] = useState(() => normalizePlan(bookingContext?.plan));
  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadCompany, setLeadCompany] = useState('');
  const [datasetType, setDatasetType] = useState('');
  const [leadGoal, setLeadGoal] = useState('');
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [submitState, setSubmitState] = useState('idle'); // 'idle' | 'submitting' | 'success' | 'error'
  const [submitError, setSubmitError] = useState('');
  const [orderResult, setOrderResult] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setTab(normalizeTab(bookingContext?.tab || initialTab));
    setService(normalizeService(bookingContext?.service));
    setPlan(normalizePlan(bookingContext?.plan));
    setSubmitState('idle');
    setSubmitError('');
    setOrderResult(null);
    setCopiedBrief(false);
    if (bookingContext?.businessName) {
      setLeadCompany(bookingContext.businessName);
    }
    if (bookingContext?.customNote) {
      setLeadGoal(bookingContext.customNote);
    }
  }, [isOpen, initialTab, bookingContext]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const { payments, contact, offer, trades, brand, leadCapture } = OFFER_CONFIG;
  const activeTier = trades.tiers[plan];
  const templateId = bookingContext?.templateId || '';

  // Active GBP pricing & Skrill reference based on selected service/tier
  const isTrades = service === 'trades';
  const activeTitle = isTrades
    ? `AI Vanguard Trades — ${activeTier.name}`
    : offer.title;
  const activePrice = isTrades ? activeTier.priceFormatted : offer.priceFormatted;
  const activePriceSuffix = isTrades ? 'GBP / mo' : 'GBP / flat';
  const activeAmountCopy = isTrades
    ? `${activeTier.priceFormatted} GBP (Monthly · £0 setup promo)`
    : `${offer.priceFormatted} GBP (Flat)`;
  const activeRef = isTrades ? activeTier.skrillRef : offer.skrillRef;

  const emailLine = leadEmail ? `\nReply Email: ${leadEmail}` : '';
  const datasetTypeLine = !isTrades && datasetType ? `\nDataset / Use-Case Type: ${datasetType}` : '';
  const templateNoteLine = templateId ? `\nSelected Vision Studio Template: ${templateId}` : '';
  const extraNotesLine = leadGoal ? `\nNotes / Requirements: ${leadGoal}` : '';

  // Tab 1 (Default): Free Preview (£0 Upfront)
  const previewSubjectPlain = isTrades
    ? `Free Custom Trade Website + AI Preview — ${leadCompany || leadName || 'UK Trade'}`
    : `Free 3-Chart CSV Preview Request (£0 Upfront) — ${leadCompany || leadName || 'CSV Dashboard'}`;
  const previewBodyPlain = isTrades
    ? `Hi ${brand.founderName},\n\nI'd like a free custom Trade Website + 24/7 AI Receptionist live preview (£0 upfront).\n\nName: ${
        leadName || '(Your Name)'
      }${emailLine}\nTrade Business & City: ${
        leadCompany || '(e.g. Smith Heating, Leeds)'
      }${templateNoteLine}\nServices / Postcodes / Notes: ${
        leadGoal || 'Emergency callouts, installations, servicing'
      }\n`
    : `Hi ${brand.founderName},\n\nI'd like a free 3-chart executive dashboard preview for my CSV (£0 upfront, delivered within ${offer.previewTurnaround}).\n\nName: ${
        leadName || '(Your Name)'
      }${emailLine}\nOrganization: ${
        leadCompany || '(Company / NGO)'
      }${datasetTypeLine}\nDataset / KPIs / Goal: ${
        leadGoal || 'Sales trends, top categories, and monthly breakdown'
      }\n\n(I'll attach a sample or anonymized CSV export to this email.)`;
  const previewGmail = buildGmailComposeUrl(contact.email, previewSubjectPlain, previewBodyPlain);
  const previewMailto = buildMailtoUrl(contact.email, previewSubjectPlain, previewBodyPlain);
  const previewWhatsapp = `https://wa.me/${contact.whatsappNumber}?text=${encodeURIComponent(
    isTrades
      ? `Hi ${brand.name}! I'd like a free custom Trade Website + 24/7 AI Receptionist preview (£0 upfront).${
          leadCompany ? ` Business: ${leadCompany}.` : ''
        }${templateId ? ` Template: ${templateId}.` : ''}${leadGoal ? ` Notes: ${leadGoal}` : ''}`
      : `Hi ${brand.name}! I'd like a free 3-chart CSV dashboard preview (£0 upfront).${
          leadCompany ? ` Company: ${leadCompany}.` : ''
        }${datasetType ? ` Dataset: ${datasetType}.` : ''}${leadGoal ? ` Goal: ${leadGoal}` : ''}`
  )}`;

  // Tab 2: 48-Hour Sprint Booking / Bank Transfer & Formal GBP Invoice
  const invoiceSubjectPlain = isTrades
    ? `${activeTitle} (${activePrice}/mo GBP) — Invoice & Activation Request`
    : `${offer.title} (${offer.priceFormatted} GBP Flat) — Booking & Invoice Request`;
  const invoiceBodyPlain = isTrades
    ? `Hi ${brand.founderName},\n\nI would like to activate ${activeTitle} (${activePrice}/mo GBP, £0 setup promo) and receive a formal itemized GBP invoice with UK Faster Payments / SEPA / International Bank Transfer instructions.\n\nName: ${
        leadName || '(Your Name)'
      }${emailLine}\nTrade Business: ${
        leadCompany || '(Business Name & City)'
      }\nSelected Plan: ${activeTier.name} (${activePrice}/mo GBP)\nReference: ${activeRef}${templateNoteLine}${extraNotesLine}\n`
    : `Hi ${brand.founderName},\n\nI would like to book the ${offer.priceFormatted} GBP flat 48-Hour CSV-to-Dashboard Sprint and receive a formal itemized GBP invoice with bank transfer details.\n\nName: ${
        leadName || '(Your Name)'
      }${emailLine}\nOrganization: ${
        leadCompany || '(Company / NGO)'
      }${datasetTypeLine}\nPreferred transfer method: [UK Faster Payments / International Wire (SWIFT) / Local Bank Transfer]\nReference: ${activeRef}${extraNotesLine}\n`;
  const invoiceGmail = buildGmailComposeUrl(contact.email, invoiceSubjectPlain, invoiceBodyPlain);
  const invoiceMailto = buildMailtoUrl(contact.email, invoiceSubjectPlain, invoiceBodyPlain);
  const invoiceWhatsapp = `https://wa.me/${contact.whatsappNumber}?text=${encodeURIComponent(
    isTrades
      ? `Hi ${brand.name}! I'd like to activate ${activeTitle} (${activePrice}/mo GBP, £0 setup) via Bank Transfer Invoice.${
          leadCompany ? ` Business: ${leadCompany}.` : ''
        }${templateId ? ` Template: ${templateId}.` : ''}`
      : `Hi ${brand.name}! I'd like to book the ${offer.priceFormatted} GBP 48-Hour CSV-to-Dashboard Sprint and request a GBP invoice with bank transfer details.${
          leadCompany ? ` Organization: ${leadCompany}.` : ''
        }`
  )}`;

  // Tab 3: Skrill Quick Transfer
  const skrillSubjectPlain = `Skrill GBP Payment Receipt (${activeRef}) — ${
    leadCompany || leadName || activeTitle
  }`;
  const skrillBodyPlain = isTrades
    ? `Hi ${brand.founderName},\n\nI have sent ${activePrice} GBP via Skrill (Ref: ${activeRef}) to ${payments.skrill.email} for ${activeTitle}.\n\nName: ${
        leadName || '(Your Name)'
      }${emailLine}\nTrade Business: ${
        leadCompany || '(Business Name & City)'
      }${templateNoteLine}${extraNotesLine}\n\nPayment receipt attached — ready to launch our trade website and 24/7 AI Receptionist.`
    : `Hi ${brand.founderName},\n\nI have sent ${offer.priceFormatted} GBP via Skrill (Ref: ${activeRef}) to ${payments.skrill.email}.\n\nName: ${
        leadName || '(Your Name)'
      }${emailLine}\nOrganization: ${
        leadCompany || '(Company / NGO)'
      }${datasetTypeLine}${extraNotesLine}\n\nI have attached my payment receipt, CSV export, and brand details to start the 48-hour build.`;
  const skrillGmail = buildGmailComposeUrl(contact.email, skrillSubjectPlain, skrillBodyPlain);
  const skrillReceiptMailto = buildMailtoUrl(contact.email, skrillSubjectPlain, skrillBodyPlain);
  const skrillWhatsapp = `https://wa.me/${contact.whatsappNumber}?text=${encodeURIComponent(
    `Hi ${brand.name}, I'm booking ${activeTitle} (${activePrice} GBP) via Skrill (Ref: ${activeRef}).${
      leadCompany ? ` Business: ${leadCompany}.` : ''
    }${templateId ? ` Template: ${templateId}.` : ''}`
  )}`;

  // Active message payload for Copy Brief & Web3Forms direct submit
  const activeSubject =
    tab === 'preview'
      ? previewSubjectPlain
      : tab === 'invoice'
      ? invoiceSubjectPlain
      : skrillSubjectPlain;
  const activeBody =
    tab === 'preview'
      ? previewBodyPlain
      : tab === 'invoice'
      ? invoiceBodyPlain
      : skrillBodyPlain;

  const handleCopyBrief = async () => {
    const fullText = `To: ${contact.email}\nSubject: ${activeSubject}\n\n${activeBody}`;
    const ok = await copyTextSafe(fullText);
    if (ok) {
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2400);
    }
  };

  const handleDirectSubmit = async (e) => {
    e.preventDefault();

    const trimmedEmail = leadEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setSubmitState('error');
      setSubmitError('Please enter a valid email address so we can send your instant preview or GBP invoice.');
      return;
    }

    setSubmitState('submitting');
    setSubmitError('');

    try {
      // 1. Primary: AI Vanguard Autonomous Cloud Order & Instant Preview / Invoice Engine
      const cloudRes = await fetch(`${resolveOrdersApiBase()}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: tab === 'preview' ? 'preview' : 'invoice',
          service,
          plan,
          templateId,
          slug: bookingContext?.slug || '',
          name: leadName.trim(),
          email: trimmedEmail,
          businessName: leadCompany.trim() || leadName.trim() || 'New Client',
          notes: leadGoal.trim() || datasetType || '',
        }),
      });

      const cloudData = await cloudRes.json().catch(() => ({}));

      // 2. Optional secondary mirror to Web3Forms if configured
      if (leadCapture?.web3formsEnabled) {
        fetch(leadCapture.web3formsEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            access_key: leadCapture.web3formsKey,
            subject: activeSubject,
            from_name: leadName.trim() || `${brand.name} Website Lead`,
            email: trimmedEmail,
            replyto: trimmedEmail,
            message: activeBody,
          }),
        }).catch(() => {});
      }

      if (cloudRes.ok && cloudData?.ok) {
        setOrderResult(cloudData);
        setSubmitState('success');
        return;
      }

      setSubmitState('error');
      setSubmitError(
        cloudData?.error ||
          'Cloud checkout busy — use Open in Gmail Web or Copy Brief below (nothing you typed was lost).'
      );
    } catch {
      setSubmitState('error');
      setSubmitError(
        'Network error while submitting directly. Use Open in Gmail Web or Copy Brief below — your details are preserved.'
      );
    }
  };

  const handleTabChange = (nextTab) => {
    setTab(nextTab);
    setCopiedBrief(false);
    if (submitState !== 'idle') {
      setSubmitState('idle');
      setSubmitError('');
    }
  };

  const tabs = [
    {
      id: 'preview',
      label: isTrades ? 'Free Preview (£0)' : 'Free 3-Chart Preview (£0)',
    },
    {
      id: 'invoice',
      label: isTrades ? `Book ${activePrice}/mo` : `48h Sprint · ${activePrice} Flat`,
    },
    {
      id: 'skrill',
      label: `Skrill · ${activePrice}`,
    },
  ];

  const renderLeadFields = (showNotes = true) => (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="modal-lead-name" className="mb-1.5 block text-xs font-medium text-fg">
            Your Name
          </label>
          <input
            id="modal-lead-name"
            type="text"
            value={leadName}
            onChange={(e) => setLeadName(e.target.value)}
            placeholder={isTrades ? 'e.g. Dave Hughes' : 'e.g. Sarah M.'}
            className="w-full rounded-md border border-line bg-surface px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-fg focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="modal-lead-email" className="mb-1.5 block text-xs font-medium text-fg">
            Your Email{leadCapture?.web3formsEnabled ? ' *' : ''}
          </label>
          <input
            id="modal-lead-email"
            type="email"
            value={leadEmail}
            onChange={(e) => setLeadEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full rounded-md border border-line bg-surface px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-fg focus:outline-none"
          />
        </div>
      </div>

      <div className={cn('grid gap-3', !isTrades ? 'sm:grid-cols-2' : 'grid-cols-1')}>
        <div>
          <label htmlFor="modal-lead-company" className="mb-1.5 block text-xs font-medium text-fg">
            {isTrades ? 'Trade Business & City' : 'Company / Organization'}
          </label>
          <input
            id="modal-lead-company"
            type="text"
            value={leadCompany}
            onChange={(e) => setLeadCompany(e.target.value)}
            placeholder={isTrades ? 'e.g. Manchester Boiler Ltd' : 'e.g. Apex Logistics'}
            className="w-full rounded-md border border-line bg-surface px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-fg focus:outline-none"
          />
        </div>

        {!isTrades && (
          <div>
            <label htmlFor="modal-dataset-type" className="mb-1.5 block text-xs font-medium text-fg">
              Dataset / Use-Case <span className="font-normal text-fg-subtle">(optional)</span>
            </label>
            <select
              id="modal-dataset-type"
              value={datasetType}
              onChange={(e) => setDatasetType(e.target.value)}
              className="w-full rounded-md border border-line bg-surface px-3 py-2 text-xs text-fg focus:border-fg focus:outline-none"
            >
              <option value="">Select sample / CSV type...</option>
              {(leadCapture?.datasetTypes || []).map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {showNotes && (
        <div>
          <label htmlFor="modal-lead-goal" className="mb-1.5 block text-xs font-medium text-fg">
            {isTrades
              ? 'Services, postcodes & accreditations'
              : 'Dataset / KPIs / Use-case notes'}
          </label>
          <textarea
            id="modal-lead-goal"
            rows={2}
            value={leadGoal}
            onChange={(e) => setLeadGoal(e.target.value)}
            placeholder={
              isTrades
                ? 'e.g. Gas Safe boiler repairs, emergency leaks, LS1–LS20, £95 callout'
                : 'e.g. Monthly revenue by region, top categories, gross margin trend, or sample CSV link'
            }
            className="w-full rounded-md border border-line bg-surface px-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-fg focus:outline-none"
          />
        </div>
      )}
    </div>
  );

  const renderDeliveryButtons = ({
    gmailUrl,
    mailtoUrl,
    whatsappUrl,
    primarySubmitLabel,
    gmailLabel,
    mailtoLabel,
    allowDirectSubmit = true,
  }) => {
    const showDirectSubmit = allowDirectSubmit;
    return (
    <div className="space-y-2.5 pt-1">
      {showDirectSubmit && (
        <button
          type="submit"
          disabled={submitState === 'submitting'}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" />
          <span>
            {submitState === 'submitting' ? 'Sending request...' : primarySubmitLabel}
          </span>
        </button>
      )}

      {submitState === 'error' && submitError && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-fg">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <a
          href={gmailUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-xs font-medium transition-opacity',
            showDirectSubmit
              ? 'border border-line bg-surface text-fg hover:border-line-strong hover:bg-surface-subtle'
              : 'bg-fg text-canvas hover:opacity-90'
          )}
        >
          <Mail className="h-3.5 w-3.5 shrink-0" />
          <span>{gmailLabel || 'Open in Gmail Web'}</span>
          <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
        </a>

        <button
          type="button"
          onClick={handleCopyBrief}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-xs font-medium text-fg transition-colors hover:border-line-strong hover:bg-surface-subtle"
        >
          {copiedBrief ? (
            <>
              <Check className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="text-accent">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
              <span>Copy Brief &amp; Email</span>
            </>
          )}
        </button>
      </div>

      {leadCapture?.tallyEnabled && (
        <a
          href={leadCapture.tallyFormUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-accent/40 bg-accent-soft px-3.5 py-2 text-xs font-medium text-fg transition-colors hover:border-accent"
        >
          <Upload className="h-3.5 w-3.5 text-accent" />
          <span>Upload Sample CSV via Tally Form (No Email Needed)</span>
          <ExternalLink className="h-3 w-3 opacity-70" />
        </a>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-fg-muted">
        <a
          href={mailtoUrl}
          className="inline-flex items-center gap-1.5 underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
        >
          <Mail className="h-3 w-3" />
          <span>{mailtoLabel || 'Open default mail app'}</span>
        </a>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-medium text-fg underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-fg"
        >
          <MessageCircle className="h-3 w-3 text-accent" />
          <span>Send via WhatsApp</span>
        </a>
      </div>

      <p className="font-mono text-[10px] text-fg-subtle">
        Direct inbox: {contact.email} · No mail app required — use Gmail Web or Copy Brief anytime.
      </p>
    </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Request or book ${activeTitle}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface text-fg shadow-popover">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-[11px] text-fg-subtle">{brand.name} · GBP (£)</p>
              <span className="rounded border border-accent/30 bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] text-accent">
                £0 Upfront Preview Available
              </span>
              {templateId && isTrades && (
                <span className="rounded border border-line bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-accent">
                  Blueprint {templateId}
                </span>
              )}
            </div>
            <h3 className="mt-1 font-serif text-2xl leading-tight text-fg">
              {tab === 'preview'
                ? isTrades
                  ? 'Free Custom Trade Site + AI Preview'
                  : 'Free 3-Chart Preview First (£0 Upfront)'
                : activeTitle}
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

        {/* Service Selector Strip */}
        <div className="border-b border-line bg-surface-subtle/50 px-6 py-3">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Select service">
            <button
              type="button"
              onClick={() => setService('csv')}
              className={cn(
                'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                !isTrades
                  ? 'border-fg bg-surface text-fg'
                  : 'border-line bg-transparent text-fg-muted hover:border-line-strong hover:text-fg'
              )}
            >
              <span className="flex items-center gap-2 font-medium">
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>CSV Sprint</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">{offer.priceFormatted}</span>
            </button>

            <button
              type="button"
              onClick={() => setService('trades')}
              className={cn(
                'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                isTrades
                  ? 'border-fg bg-surface text-fg'
                  : 'border-line bg-transparent text-fg-muted hover:border-line-strong hover:text-fg'
              )}
            >
              <span className="flex items-center gap-2 font-medium">
                <Wrench className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>Trades AI</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">£149/mo</span>
            </button>
          </div>

          {isTrades && (
            <div className="mt-2.5 flex items-center gap-2" role="group" aria-label="Select trades tier">
              {['starter', 'growth'].map((tierKey) => {
                const tier = trades.tiers[tierKey];
                const selected = plan === tierKey;
                return (
                  <button
                    key={tierKey}
                    type="button"
                    onClick={() => setPlan(tierKey)}
                    className={cn(
                      'flex flex-1 items-center justify-between rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors',
                      selected
                        ? 'border-accent bg-accent-soft text-fg'
                        : 'border-line bg-surface text-fg-muted hover:text-fg'
                    )}
                  >
                    <span>{tier.name}</span>
                    <span className="font-mono tabular-nums">
                      {tier.priceFormatted}
                      {tier.billingCycle}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Hairline Underline Tabs (Free Preview FIRST, 48h Sprint right beside it) */}
        <div
          className="flex items-center gap-5 overflow-x-auto border-b border-line px-6"
          role="tablist"
        >
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabChange(t.id)}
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
        <div className="max-h-[62vh] overflow-y-auto p-6">
          {submitState === 'success' ? (
            <div className="space-y-4 rounded-xl border border-accent/40 bg-accent-soft p-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <div>
                  <h4 className="text-sm font-semibold text-fg">
                    {orderResult?.instantPreviewUrl
                      ? 'Your Live Trade Website + AI Receptionist Preview Is Ready!'
                      : orderResult?.invoice
                        ? `Invoice ${orderResult.invoice.invoiceNumber} Issued (${activePrice} GBP)`
                        : 'Request received in Cloud HQ'}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-fg-muted">
                    {orderResult?.instantPreviewUrl ? (
                      <>
                        Our autonomous build engine generated your live preview immediately and sent a copy to{' '}
                        <span className="font-mono font-medium text-fg">{leadEmail}</span>.
                      </>
                    ) : orderResult?.invoice ? (
                      <>
                        Your itemized GBP invoice (<span className="font-mono font-medium text-fg">{orderResult.invoice.invoiceNumber}</span>) has been logged and sent to{' '}
                        <span className="font-mono font-medium text-fg">{leadEmail}</span>.
                      </>
                    ) : (
                      <>
                        {brand.founderName} has your brief and will reply to{' '}
                        <span className="font-mono font-medium text-fg">{leadEmail}</span> within 24 hours.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {orderResult?.instantPreviewUrl && (
                  <a
                    href={orderResult.instantPreviewUrl}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Open Your Live Preview Now</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {orderResult?.checkoutUrl && (
                  <a
                    href={orderResult.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-fg px-4 py-2 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>Pay {activePrice} Now by Card / Apple Pay</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {leadCapture?.tallyEnabled && (
                  <a
                    href={leadCapture.tallyFormUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-fg px-3.5 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Sample CSV</span>
                  </a>
                )}
                <a
                  href={tab === 'preview' ? previewWhatsapp : invoiceWhatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-fg transition-colors hover:border-line-strong"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-accent" />
                  <span>Message on WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSubmitState('idle')}
                  className="inline-flex items-center rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-fg-muted transition-colors hover:text-fg"
                >
                  Back
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* TAB 1 (DEFAULT): FREE 3-CHART PREVIEW (£0 UPFRONT) */}
              {tab === 'preview' && (
                <form onSubmit={handleDirectSubmit} className="space-y-4">
                  <div className="rounded-lg border border-accent/30 bg-accent-soft/60 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-3.5 w-3.5 text-accent" />
                        <h4 className="text-xs font-semibold text-fg">
                          {isTrades
                            ? 'Free Custom Trade Website + AI Preview (£0 Upfront)'
                            : 'Free 3-Chart Executive Preview (£0 Upfront)'}
                        </h4>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-accent">
                        24h turnaround
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-fg-muted">
                      {isTrades
                        ? 'Share your trade, city, and core services. We build a live branded website preview with a working 24/7 AI Receptionist within 24 hours — zero commitment.'
                        : `Send a sample or anonymized CSV and receive a clean 3-chart preview in ${offer.previewTurnaround}. Only book the ${offer.priceFormatted} flat 48-hour sprint if you love it.`}
                    </p>
                  </div>

                  {renderLeadFields(true)}

                  {renderDeliveryButtons({
                    gmailUrl: previewGmail,
                    mailtoUrl: previewMailto,
                    whatsappUrl: previewWhatsapp,
                    primarySubmitLabel: isTrades
                      ? 'Request Free Trade Preview (£0)'
                      : 'Request Free 3-Chart Preview (£0)',
                    gmailLabel: 'Open in Gmail Web',
                    mailtoLabel: 'Open default mail app',
                  })}

                  <div className="flex items-center justify-between gap-2 border-t border-line pt-3 text-xs text-fg-muted">
                    <span>Ready to skip straight to full delivery?</span>
                    <button
                      type="button"
                      onClick={() => handleTabChange('invoice')}
                      className="font-medium text-fg underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-fg"
                    >
                      {isTrades
                        ? `Book ${activePrice}/mo`
                        : `Book 48h Sprint (${offer.priceFormatted})`}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2: 48-HOUR SPRINT / BANK INVOICE + OPTIONAL CARD CHECKOUT */}
              {tab === 'invoice' && (
                <form onSubmit={handleDirectSubmit} className="space-y-4">
                  <div className="rounded-lg border border-line bg-surface-subtle/60 p-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <div>
                        <span className="text-xs font-medium text-fg-muted">
                          {isTrades ? `${activeTier.name} Monthly Plan` : 'One-Time Flat Sprint Fee'}
                        </span>
                        <p className="mt-0.5 font-mono text-[11px] text-accent">
                          {isTrades
                            ? `${activeTier.setupNote} · No 12-month lock-in`
                            : `48-hour delivery · £0/mo hosting`}
                        </p>
                      </div>
                      <span className="font-mono text-2xl font-semibold tabular-nums text-fg">
                        {activePrice}{' '}
                        <span className="text-xs font-normal text-fg-subtle">
                          {activePriceSuffix}
                        </span>
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-fg-muted">
                      {payments.invoice.note}
                    </p>
                  </div>

                  {/* Optional Zero-Cost Instant Card Checkout (Lemon Squeezy / Gumroad via VITE_CARD_CHECKOUT_URL) */}
                  {payments.cardCheckout.enabled && payments.cardCheckout.url && (
                    <a
                      href={payments.cardCheckout.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-accent/50 bg-accent-soft px-4 py-3 text-xs transition-colors hover:border-accent"
                    >
                      <span className="flex items-center gap-2 font-medium text-fg">
                        <CreditCard className="h-4 w-4 shrink-0 text-accent" />
                        <span>
                          Pay {activePrice} Instantly by Card / PayPal ({payments.cardCheckout.name})
                        </span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-accent" />
                    </a>
                  )}

                  {/* 48-Hour Delivery Guarantee Callout */}
                  <div className="flex items-start gap-2.5 rounded-lg border border-line bg-canvas/60 px-3.5 py-3 text-xs">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <p className="leading-relaxed text-fg-muted">
                      <span className="font-medium text-fg">48-Hour Delivery Guarantee: </span>
                      {isTrades ? trades.guarantee : offer.guarantee}
                    </p>
                  </div>

                  <div className="grid divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    <div className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-fg-muted">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
                      <span>
                        {isTrades
                          ? 'Live site + AI receptionist in 48–72h'
                          : 'Live deployed link in 48 hours'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs text-fg-muted">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
                      <span>
                        {isTrades
                          ? 'UK Faster Payments · SEPA · Wire'
                          : '£0/mo hosting · Browser-local privacy'}
                      </span>
                    </div>
                  </div>

                  {renderLeadFields(true)}

                  {renderDeliveryButtons({
                    gmailUrl: invoiceGmail,
                    mailtoUrl: invoiceMailto,
                    whatsappUrl: invoiceWhatsapp,
                    primarySubmitLabel: `Request GBP Invoice & Book (${activePrice})`,
                    gmailLabel: 'Open in Gmail Web',
                    mailtoLabel: 'Open default mail app',
                  })}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-fg-muted">
                    <button
                      type="button"
                      onClick={() => handleTabChange('preview')}
                      className="font-medium text-fg underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-fg"
                    >
                      Want a £0 preview first?
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTabChange('skrill')}
                      className="font-medium text-fg underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-fg"
                    >
                      Pay {activePrice} GBP via Skrill
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 3: SKRILL QUICK TRANSFER */}
              {tab === 'skrill' && (
                <div className="space-y-4">
                  <p className="text-xs leading-relaxed text-fg-muted">
                    Send <span className="font-mono font-medium text-fg">{activePrice} GBP</span>{' '}
                    directly to the Skrill wallet below using reference{' '}
                    <span className="font-mono font-medium text-fg">{activeRef}</span>, then send
                    your receipt via Gmail Web, Copy Brief, or WhatsApp{' '}
                    {isTrades
                      ? 'to launch your trade website + AI Receptionist.'
                      : 'along with your CSV to kick off your 48-hour build.'}
                  </p>

                  {payments.skrill.enabled && (
                    <div className="overflow-hidden rounded-lg border border-line bg-surface">
                      <div className="flex items-center justify-between border-b border-line bg-surface-subtle/60 px-3.5 py-2">
                        <h4 className="text-xs font-semibold text-fg">{payments.skrill.label}</h4>
                        <span className="font-mono text-[10px] text-fg-subtle">
                          Instant GBP Wallet
                        </span>
                      </div>
                      <div className="divide-y divide-line">
                        <CopyRow label="Skrill Wallet Email" value={payments.skrill.email} />
                        <CopyRow label="Amount (GBP)" value={activeAmountCopy} />
                        <CopyRow label="Payment Reference" value={activeRef} />
                      </div>
                    </div>
                  )}

                  {renderDeliveryButtons({
                    gmailUrl: skrillGmail,
                    mailtoUrl: skrillReceiptMailto,
                    whatsappUrl: skrillWhatsapp,
                    gmailLabel: 'Open Receipt in Gmail Web',
                    mailtoLabel: 'Open default mail app',
                    allowDirectSubmit: false,
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Founder Attribution Strip */}
        <div className="border-t border-line bg-surface-subtle/50 px-6 py-2.5 text-center font-mono text-[10px] text-fg-subtle">
          {brand.founderAttribution}
        </div>
      </div>
    </div>
  );
}
