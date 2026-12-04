import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Mail,
  MessageSquare,
  Play,
  Plus,
  PlusSquare,
  Printer,
  Radio,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Server,
  Share,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { EChart, getChartThemeTokens } from '../components/ui/EChart';
import { useTheme } from '../context/ThemeContext';
import { cn } from '../lib/cn';
import WhiteLabelAppsPanel from '../components/dashboard/WhiteLabelAppsPanel';
import {
  SKRILL_ACCOUNT_EMAIL,
  addSuppression,
  checkConnection,
  createInvoice,
  createLead,
  emailInvoiceNow,
  exportBackupJson,
  fulfillTenant,
  getEvents,
  getInvoices,
  getLeads,
  getOutbox,
  getOverview,
  getServicesStatus,
  getSubmissions,
  getSuppression,
  logOutreach,
  removeSuppression,
  runAgentTask,
  sendOutboxEmail,
  syncCliData,
  updateInvoice,
  updateLead,
  updateOutboxItem,
  updateSubmission,
} from '../lib/monitorClient';

const TABS = [
  { id: 'overview', label: 'Overview & Telemetry', shortLabel: 'Overview', icon: Activity },
  { id: 'leads', label: 'Lead Pipeline', shortLabel: 'Leads', icon: Users },
  { id: 'outbox', label: 'HITL Social Outbox & GDPR', shortLabel: 'Outbox', icon: Send },
  { id: 'studio', label: 'Studio Build Queue', shortLabel: 'Builds', icon: Layers },
  { id: 'invoices', label: 'GBP Invoices & Payments', shortLabel: 'Invoices', icon: Receipt },
  { id: 'whitelabel', label: 'White-Label Apps & Owners', shortLabel: 'Apps', icon: Smartphone },
];

const OUTBOX_STATUS_META = {
  queued: { label: 'Queued', cls: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700' },
  sent: { label: 'Sent', cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800' },
  follow_up_1: { label: 'Follow-Up 1', cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' },
  follow_up_2: { label: 'Follow-Up 2', cls: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800' },
  replied: { label: 'Replied', cls: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800' },
  booked: { label: 'Booked', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800' },
  opted_out: { label: 'Suppressed / Opt-Out', cls: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800' },
};

const INVOICE_STATUS_META = {
  draft: { label: 'Draft', cls: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700' },
  sent: { label: 'Sent', cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' },
  paid: { label: 'Paid', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800' },
  overdue: { label: 'Overdue', cls: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800' },
};

const SUBMISSION_STATUS_META = {
  new: { label: 'New Brief', cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800' },
  reviewing: { label: 'Reviewing', cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' },
  building: { label: 'Building', cls: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800' },
  live: { label: 'Live on Domain', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800' },
};

function formatGbp(amount) {
  const num = Number(amount || 0);
  return `£${num.toLocaleString('en-GB')}`;
}

function formatGbpCompact(amount) {
  const num = Number(amount || 0);
  if (num >= 1000) return `£${Math.round(num / 1000)}k`;
  return `£${num}`;
}

function formatTime(iso) {
  const raw = iso && typeof iso === 'object' ? iso.ranAt || iso.timestamp : iso;
  if (!raw) return 'Never';
  try {
    const d = new Date(raw);
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(raw);
  }
}

function downloadJsonFile(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function OperatorDashboard() {
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState('overview');
  const [connectionMode, setConnectionMode] = useState('local');
  const [storageDriver, setStorageDriver] = useState('local');
  const [loading, setLoading] = useState(true);
  const [busyTask, setBusyTask] = useState(null);
  const [toast, setToast] = useState(null);

  // PWA Install & Passcode Unlock state
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true
    );
  });
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [passcodeRequired, setPasscodeRequired] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeError, setPasscodeError] = useState('');

  const [overview, setOverview] = useState(null);
  const [services, setServices] = useState(null);
  const [leads, setLeads] = useState([]);
  const [outbox, setOutbox] = useState([]);
  const [suppression, setSuppression] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [events, setEvents] = useState([]);

  // Lead pipeline filters & quick-add
  const [leadQuery, setLeadQuery] = useState('');
  const [leadEntityFilter, setLeadEntityFilter] = useState('all');
  const [leadStageFilter, setLeadStageFilter] = useState('all');
  const [showAddLead, setShowAddLead] = useState(false);
  const [newLeadForm, setNewLeadForm] = useState({
    businessName: '',
    trade: 'Plumbing & Heating',
    city: 'Manchester',
    postcodeArea: 'M1–M20',
    entityType: 'corporate_ltd',
    estimatedAnnualGbp: 145000,
    gapBadge: 'No Website',
    phone: '',
    email: '',
  });

  // Outbox filters, selected channels per card, suppression drawer
  const [outboxFilter, setOutboxFilter] = useState('all');
  const [channelByCard, setChannelByCard] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [showSuppression, setShowSuppression] = useState(false);
  const [newSupForm, setNewSupForm] = useState({ businessName: '', email: '', reason: '' });

  // Invoices form & printable modal
  const [showCreateInvoice, setShowCreateInvoice] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState({
    service: 'trades',
    plan: 'starter',
    clientName: '',
    clientEmail: '',
    amountGbp: 149,
    paymentMethod: 'bank_transfer',
    notes: '',
  });
  const [printInvoice, setPrintInvoice] = useState(null);

  const notify = useCallback((message, tone = 'info') => {
    setToast({ message, tone, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  // Capture Android Chrome beforeinstallprompt & standalone display-mode changes
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalonePwa(true);
      setShowInstallModal(false);
      notify('AI Vanguard Ops Monitor installed on your device.', 'success');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [notify]);

  const handleInstallPhoneApp = async () => {
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setDeferredPrompt(null);
        }
      } catch {
        setShowInstallModal(true);
      }
      return;
    }
    setShowInstallModal(true);
  };

  const refreshAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const conn = await checkConnection();
      setConnectionMode(conn.mode);
      setStorageDriver(conn.storage || conn.storageMode || (conn.mode === 'live' ? 'cloud' : 'local'));
      if (conn.passcodeRequired) {
        setPasscodeRequired(true);
        setLoading(false);
        return;
      }
      const [ov, svc, lds, out, sup, subs, invs, evs] = await Promise.all([
        getOverview(),
        getServicesStatus(),
        getLeads(),
        getOutbox(),
        getSuppression(),
        getSubmissions(),
        getInvoices(),
        getEvents(),
      ]);
      setPasscodeRequired(false);
      setPasscodeError('');
      setOverview(ov);
      setServices(svc);
      if (svc?.storage || ov?.storage) {
        setStorageDriver(svc?.storage || ov?.storage);
      }
      setLeads(lds);
      setOutbox(out);
      setSuppression(sup);
      setSubmissions(subs);
      setInvoices(invs);
      setEvents(evs);
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('PASSCODE_REQUIRED') || msg.includes('401')) {
        setPasscodeRequired(true);
        setPasscodeError('Enter your operator passcode to unlock live telemetry.');
      } else {
        notify(`Refresh warning: ${msg}`, 'warning');
      }
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const handleUnlockPasscode = async (e) => {
    e.preventDefault();
    const trimmed = passcodeInput.trim();
    if (!trimmed) {
      setPasscodeError('Please enter your operator passcode.');
      return;
    }
    try {
      localStorage.setItem('aiv_ops_passcode', trimmed);
    } catch {
      // ignore storage quota errors
    }
    setPasscodeError('');
    setPasscodeInput('');
    await refreshAll(false);
  };

  useEffect(() => {
    refreshAll(false);
  }, [refreshAll]);

  // --- Actions ---
  const handleRunAgent = async (task) => {
    setBusyTask(task);
    try {
      const res = await runAgentTask(task);
      if (res.ok) {
        notify(`${res.label || task} completed (${res.durationMs ?? 0}ms).`, 'success');
      } else {
        notify(res.error || `Task ${task} returned an error`, 'warning');
      }
      await refreshAll(true);
    } finally {
      setBusyTask(null);
    }
  };

  const handleRunFullFixturePipeline = async () => {
    setBusyTask('pipeline');
    try {
      const r1 = await runAgentTask('leads-fixture');
      if (r1.offline) {
        notify(r1.error, 'warning');
        await refreshAll(true);
        return;
      }
      await runAgentTask('previews');
      await runAgentTask('outreach');
      notify('Fixture pipeline finished: Leads → Previews → PECR Outbox synced.', 'success');
      await refreshAll(true);
    } finally {
      setBusyTask(null);
    }
  };

  const handleSyncCli = async () => {
    setBusyTask('sync');
    try {
      const res = await syncCliData();
      notify(
        res.offline
          ? res.message
          : `Synced CLI data: ${res.totalLeads} leads, ${res.totalOutbox} outbox drafts.`,
        'success'
      );
      await refreshAll(true);
    } finally {
      setBusyTask(null);
    }
  };

  const handleExportBackup = async () => {
    const snapshot = await exportBackupJson();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(snapshot, `ai-vanguard-ops-backup-${stamp}.json`);
    notify('Downloaded full JSON operational backup.', 'success');
  };

  const handleCreateLead = async (e) => {
    e.preventDefault();
    if (!newLeadForm.businessName.trim()) return;
    await createLead({
      ...newLeadForm,
      estimatedAnnualGbp: Number(newLeadForm.estimatedAnnualGbp || 120000),
    });
    setNewLeadForm({
      businessName: '',
      trade: 'Plumbing & Heating',
      city: 'Manchester',
      postcodeArea: 'M1–M20',
      entityType: 'corporate_ltd',
      estimatedAnnualGbp: 145000,
      gapBadge: 'No Website',
      phone: '',
      email: '',
    });
    setShowAddLead(false);
    notify('Added trade lead to pipeline.', 'success');
    await refreshAll(true);
  };

  const handleLeadStageChange = async (id, stage) => {
    await updateLead(id, { stage });
    await refreshAll(true);
  };

  const handleSendOutboxEmail = async (item) => {
    setBusyTask(`send:${item.id}`);
    try {
      const res = await sendOutboxEmail(item.slug || item.id);
      if (res.ok) {
        notify(`Dispatched Corporate Ltd email to ${item.businessName} (${res.driver}).`, 'success');
      } else {
        notify(res.error || 'Could not send email.', 'warning');
      }
      await refreshAll(true);
    } catch (err) {
      notify(err?.message || 'Cloud email dispatch failed.', 'warning');
    } finally {
      setBusyTask(null);
    }
  };

  const handleFulfillBrief = async (brief) => {
    setBusyTask(`fulfill:${brief.id}`);
    try {
      const res = await fulfillTenant({ submissionId: brief.id, slug: brief.slug });
      if (res.ok) {
        notify(`Provisioned LIVE Client Tenant at ${res.liveUrl}`, 'success');
      } else {
        notify(res.error || 'Fulfillment failed.', 'warning');
      }
      await refreshAll(true);
    } catch (err) {
      notify(err?.message || 'Fulfillment failed.', 'warning');
    } finally {
      setBusyTask(null);
    }
  };

  const handleEmailInvoice = async (inv) => {
    setBusyTask(`inv-email:${inv.id}`);
    try {
      const res = await emailInvoiceNow(inv.invoiceNumber || inv.id);
      if (res.ok) {
        notify(`Emailed ${inv.status === 'paid' ? 'PAID Receipt' : 'GBP Invoice'} ${inv.invoiceNumber} to ${inv.clientEmail}.`, 'success');
      } else {
        notify(res.delivery?.error || res.error || 'Add RESEND_API_KEY, BREVO_API_KEY, or GMAIL_APPS_SCRIPT_URL first.', 'warning');
      }
      await refreshAll(true);
    } catch (err) {
      notify(err?.message || 'Invoice email failed.', 'warning');
    } finally {
      setBusyTask(null);
    }
  };

  const handleOutboxStatus = async (item, status) => {
    await updateOutboxItem(item.id, { status });
    notify(
      status === 'opted_out'
        ? `Suppressed ${item.businessName} — added to Global GDPR/PECR DNC list.`
        : `Updated ${item.businessName} outbox → ${OUTBOX_STATUS_META[status]?.label || status}.`,
      status === 'opted_out' ? 'warning' : 'success'
    );
    await refreshAll(true);
  };

  const handleCopyAndOpen = async (item, channelKey, text, deepLink) => {
    try {
      if (navigator.clipboard && text) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedId(`${item.id}:${channelKey}`);
      setTimeout(() => setCopiedId(null), 2000);
      if (deepLink) {
        window.open(deepLink, '_blank', 'noopener,noreferrer');
      }
      notify(`Copied ${channelKey} message${deepLink ? ' & opened deep link' : ''}.`, 'success');
    } catch {
      notify('Message ready — copy manually if clipboard is blocked.', 'info');
    }
  };

  const handleAddSuppression = async (e) => {
    e.preventDefault();
    if (!newSupForm.businessName.trim() && !newSupForm.email.trim()) return;
    const res = await addSuppression(newSupForm);
    setNewSupForm({ businessName: '', email: '', reason: '' });
    notify(
      `Added to Global Suppression List (${res.suppressedOutboxCount || 0} outbox draft(s) auto-suppressed).`,
      'warning'
    );
    await refreshAll(true);
  };

  const handleRemoveSuppression = async (id) => {
    await removeSuppression(id);
    notify('Removed entry from suppression list.', 'info');
    await refreshAll(true);
  };

  const handleSubmissionStatus = async (id, status) => {
    await updateSubmission(id, { status });
    notify(`Updated Studio Brief ${id} → ${status}.`, 'success');
    await refreshAll(true);
  };

  const handleGenerateInvoiceFromBrief = async (brief) => {
    const plan = brief.plan === 'growth' ? 'growth' : 'starter';
    const inv = await createInvoice({
      service: 'trades',
      plan,
      clientName: brief.businessName,
      clientEmail: brief.contactEmail || '',
      amountGbp: brief.monthlyGbp || (plan === 'growth' ? 249 : 149),
      paymentMethod: 'bank_transfer',
      status: 'sent',
      notes: `Generated from Vision Studio brief ${brief.id} (Template ${brief.templateId}).`,
    });
    notify(`Generated GBP invoice ${inv.invoiceNumber} (£${inv.amountGbp}/mo) for ${brief.businessName}.`, 'success');
    setActiveTab('invoices');
    await refreshAll(true);
  };

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    if (!invoiceForm.clientName.trim()) return;
    const inv = await createInvoice(invoiceForm);
    setShowCreateInvoice(false);
    setInvoiceForm({
      service: 'trades',
      plan: 'starter',
      clientName: '',
      clientEmail: '',
      amountGbp: 149,
      paymentMethod: 'bank_transfer',
      notes: '',
    });
    notify(`Created GBP invoice ${inv.invoiceNumber} (£${inv.amountGbp}).`, 'success');
    await refreshAll(true);
  };

  const handleInvoiceStatus = async (id, status) => {
    await updateInvoice(id, { status });
    notify(`Invoice marked ${status.toUpperCase()}.`, status === 'paid' ? 'success' : 'info');
    await refreshAll(true);
  };

  const handleToggleStandingOrder = async (inv) => {
    await updateInvoice(inv.id, { standingOrderActive: !inv.standingOrderActive });
    notify(
      !inv.standingOrderActive
        ? `Standing Order enabled for ${inv.clientName}.`
        : `Standing Order paused for ${inv.clientName}.`,
      'info'
    );
    await refreshAll(true);
  };

  // --- Manual outreach / response logging ---
  const [showLogModal, setShowLogModal] = useState(false);
  const [logForm, setLogForm] = useState({ kind: 'sent', businessName: '', channel: 'b2bEmail', contact: '', notes: '' });

  const openLogModal = (kind = 'sent') => {
    setLogForm((f) => ({ ...f, kind }));
    setShowLogModal(true);
  };

  const handleLogOutreach = async (e) => {
    e.preventDefault();
    if (!logForm.businessName.trim()) return;
    await logOutreach({
      businessName: logForm.businessName,
      channel: logForm.channel,
      contact: logForm.contact,
      notes: logForm.notes,
      status: logForm.kind === 'replied' ? 'replied' : 'sent',
    });
    setShowLogModal(false);
    setLogForm({ kind: 'sent', businessName: '', channel: 'b2bEmail', contact: '', notes: '' });
    notify(logForm.kind === 'replied' ? 'Response recorded.' : 'Outreach logged.', 'success');
    await refreshAll(true);
  };

  const hasPipelineActivity = Boolean(
    overview && (overview.totalLeads > 0 || overview.outreachSent > 0 || overview.studioSubmissions > 0 || overview.outreachQueued > 0)
  );
  const hasRevenueActivity = invoices.length > 0;

  // --- Filtered lists ---
  const filteredLeads = useMemo(() => {
    const q = leadQuery.trim().toLowerCase();
    return leads.filter((l) => {
      if (leadEntityFilter !== 'all' && l.entityType !== leadEntityFilter) return false;
      if (leadStageFilter !== 'all' && l.stage !== leadStageFilter) return false;
      if (!q) return true;
      return (
        String(l.businessName || '').toLowerCase().includes(q) ||
        String(l.city || '').toLowerCase().includes(q) ||
        String(l.trade || '').toLowerCase().includes(q) ||
        String(l.postcodeArea || '').toLowerCase().includes(q)
      );
    });
  }, [leads, leadQuery, leadEntityFilter, leadStageFilter]);

  const filteredOutbox = useMemo(() => {
    if (outboxFilter === 'all') return outbox;
    return outbox.filter((o) => o.status === outboxFilter);
  }, [outbox, outboxFilter]);

  // --- ECharts Options ---
  const tokens = useMemo(() => getChartThemeTokens(isDark), [isDark]);

  const funnelChartOption = useMemo(() => {
    const stages = overview?.funnelStages || [];
    return {
      tooltip: {
        ...tokens.tooltip,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      grid: { left: 12, right: 24, top: 14, bottom: 12, containLabel: true },
      xAxis: {
        type: 'value',
        splitLine: tokens.splitLine,
        axisLabel: tokens.axisLabelStyle,
        minInterval: 1,
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: stages.map((s) => s.label),
        axisLine: tokens.axisLineStyle,
        axisTick: { show: false },
        axisLabel: {
          color: tokens.fg,
          fontFamily: tokens.fontFamily,
          fontSize: 11,
        },
      },
      series: [
        {
          name: 'Count',
          type: 'bar',
          barWidth: 16,
          data: stages.map((s, idx) => ({
            value: s.count,
            itemStyle: {
              color: idx >= 4 ? tokens.accent : idx >= 2 ? tokens.palette[1] : tokens.palette[2],
              borderRadius: [0, 4, 4, 0],
            },
          })),
          label: {
            show: true,
            position: 'right',
            color: tokens.fgMuted,
            fontFamily: tokens.monoFontFamily,
            fontSize: 11,
          },
        },
      ],
    };
  }, [overview, tokens]);

  const revenueChartOption = useMemo(() => {
    const rows = overview?.monthlyForecast || [];
    return {
      tooltip: {
        ...tokens.tooltip,
        trigger: 'axis',
        valueFormatter: (val) => `£${Number(val || 0).toLocaleString('en-GB')}`,
      },
      legend: {
        top: 0,
        right: 0,
        textStyle: tokens.legendTextStyle,
        itemWidth: 10,
        itemHeight: 10,
      },
      grid: { left: 12, right: 16, top: 34, bottom: 12, containLabel: true },
      xAxis: {
        type: 'category',
        data: rows.map((r) => r.month),
        axisLine: tokens.axisLineStyle,
        axisTick: { show: false },
        axisLabel: tokens.axisLabelStyle,
      },
      yAxis: {
        type: 'value',
        splitLine: tokens.splitLine,
        axisLabel: {
          ...tokens.axisLabelStyle,
          formatter: (val) => `£${val}`,
        },
      },
      series: [
        {
          name: 'Trades MRR (£)',
          type: 'bar',
          stack: 'rev',
          barWidth: 20,
          itemStyle: { color: tokens.accent, borderRadius: [0, 0, 0, 0] },
          data: rows.map((r) => r.tradesMrrGbp),
        },
        {
          name: 'CSV Sprint (£160)',
          type: 'bar',
          stack: 'rev',
          barWidth: 20,
          itemStyle: { color: tokens.palette[1], borderRadius: [4, 4, 0, 0] },
          data: rows.map((r) => r.csvSprintGbp),
        },
        {
          name: 'Total GBP (£)',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          lineStyle: { color: tokens.palette[3], width: 2 },
          itemStyle: { color: tokens.palette[3] },
          data: rows.map((r) => r.totalGbp),
        },
      ],
    };
  }, [overview, tokens]);

  const tabCounts = {
    overview: events.length,
    leads: leads.length,
    outbox: outbox.filter((o) => o.status === 'queued').length,
    studio: submissions.length,
    invoices: invoices.length,
  };

  return (
    <div className="min-h-screen bg-canvas text-fg pb-24 md:pb-20">
      {/* Top Operator Header Bar */}
      <div className="border-b border-line bg-surface/95 backdrop-blur sticky top-0 z-30 no-print">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-accent">
                  AI Vanguard · /ops Command
                </span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium',
                    connectionMode === 'live'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300'
                  )}
                >
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      connectionMode === 'live' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                    )}
                  />
                  {connectionMode === 'live' ? 'Backend Live' : 'Local Browser Mode'}
                </span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px]',
                    connectionMode === 'live'
                      ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-300'
                      : 'border-line bg-surface-subtle text-fg-muted'
                  )}
                >
                  <Cloud className="h-3 w-3" />
                  {connectionMode === 'live'
                    ? storageDriver === 'kv' || storageDriver === 'upstash'
                      ? 'Cloud KV Sync'
                      : 'Cloud Storage'
                    : 'Offline Cache'}
                </span>
                <span className="hidden sm:inline-flex items-center rounded-full border border-line bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-fg-muted">
                  GBP (£) Ledger
                </span>
              </div>
              <h1 className="mt-1 font-serif text-2xl sm:text-3xl text-fg">
                Operations & Backend Telemetry
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/api/android/download"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition hover:bg-emerald-500/20"
              >
                <Download className="h-3.5 w-3.5" />
                Download Android APK
              </a>
              {!isStandalonePwa && (
                <button
                  type="button"
                  onClick={handleInstallPhoneApp}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-xs font-medium text-accent transition hover:bg-accent hover:text-white"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Install on Phone
                </button>
              )}
              <button
                type="button"
                onClick={handleRunFullFixturePipeline}
                disabled={Boolean(busyTask)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
              >
                <Play className={cn('h-3.5 w-3.5', busyTask === 'pipeline' && 'animate-spin')} />
                {busyTask === 'pipeline' ? 'Running Pipeline…' : 'Run Pipeline (Fixture)'}
              </button>
              <button
                type="button"
                onClick={handleSyncCli}
                disabled={Boolean(busyTask)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-fg transition hover:bg-surface-subtle disabled:opacity-50"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', busyTask === 'sync' && 'animate-spin')} />
                Sync CLI Data
              </button>
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-fg transition hover:bg-surface-subtle"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
            </div>
          </div>

          {/* 5 Clean Navigation Tabs */}
          <div className="mt-4 flex items-center gap-1 overflow-x-auto pb-0.5">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition',
                    isActive
                      ? 'border-accent/40 bg-accent-soft text-accent'
                      : 'border-transparent text-fg-muted hover:bg-surface-subtle hover:text-fg'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums',
                      isActive ? 'bg-accent/15 text-accent' : 'bg-surface-subtle text-fg-subtle'
                    )}
                  >
                    {tabCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-4 no-print">
          <div
            className={cn(
              'flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium',
              toast.tone === 'success' &&
                'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
              toast.tone === 'warning' &&
                'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
              toast.tone === 'info' && 'border-line bg-surface text-fg'
            )}
          >
            <span>{toast.message}</span>
            <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 space-y-6 no-print">
        {passcodeRequired && (
          <section className="mx-auto max-w-md rounded-xl border border-line bg-surface p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-subtle">
                  Protected Telemetry
                </p>
                <h2 className="font-serif text-xl text-fg">Operator Passcode Required</h2>
              </div>
            </div>
            <p className="text-xs text-fg-muted">
              This live backend requires your founder passcode to read and modify operational data.
            </p>
            <form onSubmit={handleUnlockPasscode} className="space-y-3">
              <input
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter ops passcode…"
                autoComplete="current-password"
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none"
              />
              {passcodeError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{passcodeError}</p>
              )}
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white transition hover:opacity-90"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Unlock Dashboard
              </button>
            </form>
          </section>
        )}

        {loading && !overview && !passcodeRequired ? (
          <div className="rounded-xl border border-line bg-surface p-10 text-center text-sm text-fg-muted">
            Loading AI Vanguard Operations Ledger…
          </div>
        ) : null}

        {/* ============================================================ */}
        {/* TAB 1: OVERVIEW & TELEMETRY                                  */}
        {/* ============================================================ */}
        {activeTab === 'overview' && overview && (
          <div className="space-y-6">
            {hasPipelineActivity || hasRevenueActivity ? null : (
              <EmptyState
                icon={Sparkles}
                title="Waiting for your first live outreach & leads"
                body="Metrics populate automatically as you send emails and receive responses. Everything below starts at zero — no demo data."
                actions={
                  <>
                    <button type="button" onClick={() => openLogModal('sent')} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90">
                      <Plus className="h-3.5 w-3.5" /> Log Email / Outreach
                    </button>
                    <button type="button" onClick={() => openLogModal('replied')} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg hover:bg-surface-subtle">
                      <Mail className="h-3.5 w-3.5" /> Record Response
                    </button>
                  </>
                }
              />
            )}
            {hasPipelineActivity || hasRevenueActivity ? (
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => openLogModal('sent')} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90">
                  <Plus className="h-3.5 w-3.5" /> Log Email / Outreach
                </button>
                <button type="button" onClick={() => openLogModal('replied')} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg hover:bg-surface-subtle">
                  <Mail className="h-3.5 w-3.5" /> Record Response
                </button>
              </div>
            ) : null}
            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              <KpiBox
                label="Emails Sent"
                value={overview.emailsSent ?? overview.outreachSent ?? 0}
                sub={`${overview.outreachQueued || 0} queued · ${overview.suppressedCount || 0} DNC`}
                accent
              />
              <KpiBox
                label="Responses Gotten"
                value={overview.responsesReceived ?? overview.outreachReplied ?? 0}
                sub={`${overview.replyRatePct ?? 0}% reply rate`}
                accent
              />
              <KpiBox
                label="Qualified Leads"
                value={overview.qualifiedLeads}
                sub={`of ${overview.totalLeads} · £8k–£400k band`}
              />
              <KpiBox
                label="Previews Live"
                value={overview.previewsLive}
                sub="Trojan Horse /sites/*"
                accent
              />
              <KpiBox
                label="Outreach Replied"
                value={`${overview.outreachReplied}/${overview.outreachSent}`}
                sub={`${overview.outreachQueued} queued · ${overview.suppressedCount} DNC`}
              />
              <KpiBox
                label="Studio Briefs"
                value={overview.studioSubmissions}
                sub="From 150-Template /studio"
              />
              <KpiBox
                label="Collected (GBP)"
                value={formatGbp(overview.collectedGbp)}
                sub={`${formatGbp(overview.pendingGbp)} pending`}
                accent
              />
              <KpiBox
                label="Monthly MRR"
                value={`${formatGbp(overview.mrrGbp)}/mo`}
                sub={`${overview.activeStandingOrders} active standing order`}
                accent
              />
            </div>

            {/* 2 Live ECharts Visualizations */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-subtle">
                      Pipeline Velocity
                    </p>
                    <h2 className="font-serif text-xl text-fg">Acquisition & Conversion Funnel</h2>
                  </div>
                  <span className="rounded-md border border-line bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-fg-muted">
                    UK / IE Trades
                  </span>
                </div>
                <div className="h-64 w-full">
                  {hasPipelineActivity ? (
                    <EChart option={funnelChartOption} />
                  ) : (
                    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-line px-6 text-center text-xs text-fg-muted">
                      Funnel is empty — it fills in as leads are tracked and outreach goes out.
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-subtle">
                      Dual-Service Ledger
                    </p>
                    <h2 className="font-serif text-xl text-fg">GBP Revenue & MRR Forecast</h2>
                  </div>
                  <span className="rounded-md border border-line bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-accent">
                    ARR Run-Rate {formatGbp(overview.projectedAnnualGbp)}
                  </span>
                </div>
                <div className="h-64 w-full">
                  {hasRevenueActivity ? (
                    <EChart option={revenueChartOption} />
                  ) : (
                    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-line px-6 text-center text-xs text-fg-muted">
                      £0 collected — revenue &amp; MRR appear after your first GBP invoice.
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Agent & Service Health Monitor Grid */}
            <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-subtle">
                    $0-Cost Infrastructure Telemetry
                  </p>
                  <h2 className="font-serif text-xl text-fg">Agent & Service Health Monitor</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: 'autonomous-cycle', label: 'Run Full Cloud Cycle' },
                    { key: 'leads-scout', label: 'Scout UK City' },
                    { key: 'previews', label: 'Build Previews' },
                    { key: 'outreach', label: 'Draft Outbox' },
                    { key: 'send-emails', label: 'Send Ltd Emails' },
                  ].map(({ key: taskKey, label }) => (
                    <button
                      key={taskKey}
                      type="button"
                      disabled={Boolean(busyTask)}
                      onClick={() => handleRunAgent(taskKey)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] disabled:opacity-50',
                        taskKey === 'autonomous-cycle'
                          ? 'border-accent bg-accent text-white hover:opacity-90'
                          : 'border-line bg-surface-subtle text-fg hover:border-accent/50 hover:text-accent'
                      )}
                    >
                      <Play className="h-3 w-3" />
                      {busyTask === taskKey ? 'Running…' : label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                {/* Cloud API Card */}
                <ServiceStatusCard
                  icon={Cloud}
                  title="Autonomous Cloud API"
                  online={Boolean(services?.monitorApi?.online)}
                  detail={
                    services?.monitorApi?.detail ||
                    (services?.monitorApi?.online
                      ? `Online · v${services.monitorApi.version || '2.0.0'}`
                      : 'Offline — fallback to IndexedDB')
                  }
                  meta={`Last Sync: ${formatTime(overview.lastSyncAt)}`}
                />

                {/* Serverless 24/7 AI Receptionist Card */}
                <ServiceStatusCard
                  icon={Radio}
                  title="24/7 Cloud Receptionist"
                  online={Boolean(services?.receptionistBot?.online)}
                  detail={services?.receptionistBot?.detail || 'Serverless Active'}
                  meta="POST /api/receptionist/chat + WhatsApp"
                />

                {/* Cloud Email + Telegram Mobile Control Card */}
                <ServiceStatusCard
                  icon={Smartphone}
                  title="Mobile Bot & Email Engine"
                  online={Boolean(services?.telegramBot?.online || services?.mailerService?.online)}
                  detail={`${services?.telegramBot?.online ? 'Telegram Bot Active' : 'Telegram Unset'} · ${services?.mailerService?.detail || 'Mailer Unset'}`}
                  meta={`Last Cron Cycle: ${formatTime(services?.lastAutonomousCycleAt)}`}
                />

                {/* Free LLM Router & Companies House Keys */}
                <div className="rounded-lg border border-line bg-surface-subtle/60 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-accent" />
                      <span className="text-xs font-semibold text-fg">Free API Keys</span>
                    </div>
                    <span className="font-mono text-[10px] text-fg-muted">
                      {services?.configuredProvidersCount || 0}/5 set
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { k: 'GEMINI_API_KEY', label: 'Gemini' },
                      { k: 'GROQ_API_KEY', label: 'Groq' },
                      { k: 'OPENROUTER_API_KEY', label: 'OpenRouter' },
                      { k: 'HF_TOKEN', label: 'HF' },
                      { k: 'COMPANIES_HOUSE_API_KEY', label: 'UK CH' },
                    ].map(({ k, label }) => {
                      const active = Boolean(services?.llmKeys?.[k]);
                      return (
                        <span
                          key={k}
                          className={cn(
                            'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px]',
                            active
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'border-line bg-surface text-fg-subtle'
                          )}
                        >
                          <span className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-emerald-500' : 'bg-zinc-400')} />
                          {label}
                        </span>
                      );
                    })}
                  </div>
                  <p className="font-mono text-[10px] text-fg-subtle">
                    Booleans only · secrets never exposed
                  </p>
                </div>
              </div>

              {/* Latest CLI Run Timestamps Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-line">
                {[
                  { key: 'autonomous-cycle', label: 'Last Full Cycle' },
                  { key: 'leads-scout', label: 'Last City Scout' },
                  { key: 'previews-builder', label: 'Last Preview Build' },
                  { key: 'outreach-sequencer', label: 'Last Sales Sequence' },
                ].map((item) => (
                  <div key={item.key} className="rounded-md bg-surface-subtle/50 px-3 py-2">
                    <div className="font-mono text-[10px] uppercase text-fg-subtle">{item.label}</div>
                    <div className="mt-0.5 font-mono text-xs text-fg tabular-nums">
                      {formatTime(services?.lastAgentRuns?.[item.key])}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Live Event Activity Stream */}
            <section className="rounded-xl border border-line bg-surface p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-subtle">
                    Real-Time Audit Log
                  </p>
                  <h2 className="font-serif text-xl text-fg">Live Event Activity Stream</h2>
                </div>
                <span className="font-mono text-[11px] text-fg-muted">{events.length} events</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-line border border-line rounded-lg">
                {events.length === 0 ? (
                  <div className="p-6 text-center text-xs text-fg-muted">Activity stream is quiet — live events (leads, outreach, payments, briefs) will appear here as they happen.</div>
                ) : (
                  events.slice(0, 40).map((ev) => (
                    <div key={ev.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                        <span
                          className={cn(
                            'mt-1 sm:mt-0 h-2 w-2 shrink-0 rounded-full',
                            ev.severity === 'success' && 'bg-emerald-500',
                            ev.severity === 'warning' && 'bg-amber-500',
                            ev.severity === 'error' && 'bg-rose-500',
                            (!ev.severity || ev.severity === 'info') && 'bg-accent'
                          )}
                        />
                        <span className="shrink-0 rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] uppercase text-fg-muted">
                          {ev.source || ev.type}
                        </span>
                        <span className="text-fg truncate sm:whitespace-normal">{ev.message}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-fg-subtle tabular-nums">
                        {formatTime(ev.timestamp)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: LEAD PIPELINE                                         */}
        {/* ============================================================ */}
        {activeTab === 'leads' && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
                  <input
                    type="text"
                    value={leadQuery}
                    onChange={(e) => setLeadQuery(e.target.value)}
                    placeholder="Search UK/IE business, city, postcode, trade…"
                    className="w-full rounded-lg border border-line bg-surface pl-9 pr-3 py-2 text-xs text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none"
                  />
                </div>
                <select
                  value={leadEntityFilter}
                  onChange={(e) => setLeadEntityFilter(e.target.value)}
                  className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-fg focus:border-accent focus:outline-none"
                >
                  <option value="all">All Entities (PECR)</option>
                  <option value="corporate_ltd">Ltd · Email OK</option>
                  <option value="sole_trader">Sole Trader · HITL Only</option>
                </select>
                <select
                  value={leadStageFilter}
                  onChange={(e) => setLeadStageFilter(e.target.value)}
                  className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-fg focus:border-accent focus:outline-none"
                >
                  <option value="all">All Stages</option>
                  <option value="qualified">Qualified</option>
                  <option value="preview_ready">Preview Ready</option>
                  <option value="outreach_sent">Outreach Sent</option>
                  <option value="replied">Replied</option>
                  <option value="booked">Booked</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => setShowAddLead((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-fg hover:bg-surface-subtle"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Trade Lead
              </button>
            </div>

            {showAddLead && (
              <form
                onSubmit={handleCreateLead}
                className="rounded-xl border border-line bg-surface p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              >
                <input
                  required
                  placeholder="Business Name (e.g. Sheffield Heat Ltd)"
                  value={newLeadForm.businessName}
                  onChange={(e) => setNewLeadForm({ ...newLeadForm, businessName: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-fg"
                />
                <input
                  placeholder="Trade (e.g. Plumbing & Heating)"
                  value={newLeadForm.trade}
                  onChange={(e) => setNewLeadForm({ ...newLeadForm, trade: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-fg"
                />
                <input
                  placeholder="City (e.g. Sheffield)"
                  value={newLeadForm.city}
                  onChange={(e) => setNewLeadForm({ ...newLeadForm, city: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-fg"
                />
                <select
                  value={newLeadForm.entityType}
                  onChange={(e) => setNewLeadForm({ ...newLeadForm, entityType: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-fg"
                >
                  <option value="corporate_ltd">Corporate Ltd · Email OK</option>
                  <option value="sole_trader">Sole Trader · HITL Only</option>
                </select>
                <input
                  type="number"
                  placeholder="Estimated Annual £"
                  value={newLeadForm.estimatedAnnualGbp}
                  onChange={(e) => setNewLeadForm({ ...newLeadForm, estimatedAnnualGbp: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-fg"
                />
                <select
                  value={newLeadForm.gapBadge}
                  onChange={(e) => setNewLeadForm({ ...newLeadForm, gapBadge: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-fg"
                >
                  <option value="No Website">No Website</option>
                  <option value="Broken Site">Broken Site</option>
                  <option value="No AI Agent">No AI Agent</option>
                </select>
                <input
                  placeholder="Email (Ltd only)"
                  disabled={newLeadForm.entityType !== 'corporate_ltd'}
                  value={newLeadForm.email}
                  onChange={(e) => setNewLeadForm({ ...newLeadForm, email: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-fg disabled:opacity-40"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="flex-1 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                  >
                    Save Lead
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddLead(false)}
                    className="rounded-md border border-line px-2.5 py-1.5 text-xs text-fg-muted"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {/* Lead Pipeline Table */}
            <div className="overflow-x-auto rounded-xl border border-line bg-surface">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle/60 font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                    <th className="py-3 px-4">Business & Patch</th>
                    <th className="py-3 px-3">Revenue-Proxy</th>
                    <th className="py-3 px-3">Digital Gap</th>
                    <th className="py-3 px-3">PECR Entity</th>
                    <th className="py-3 px-3">Stage</th>
                    <th className="py-3 px-4 text-right">Preview & Studio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-xs">
                  {filteredLeads.map((lead) => {
                    const isLtd = lead.entityType === 'corporate_ltd';
                    return (
                      <tr key={lead.id} className="hover:bg-surface-subtle/40 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-fg flex items-center gap-2">
                            <span>{lead.businessName}</span>
                            {lead.previewLive && (
                              <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] text-accent">
                                Live
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-fg-muted">
                            {lead.trade} · {lead.city} {lead.postcodeArea ? `(${lead.postcodeArea})` : ''} · SIC {lead.sicCode}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono font-semibold text-fg tabular-nums">
                            {formatGbpCompact(lead.estimatedAnnualGbp)}/yr
                          </div>
                          <span
                            className={cn(
                              'mt-0.5 inline-block rounded border px-1.5 py-0.5 font-mono text-[10px]',
                              lead.inTargetBand
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'border-line bg-surface-subtle text-fg-subtle'
                            )}
                          >
                            {lead.revenueBand || '£8k–£400k'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                'inline-flex rounded border px-2 py-0.5 font-mono text-[10px] font-medium',
                                lead.gapBadge === 'No Website' &&
                                  'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
                                lead.gapBadge === 'Broken Site' &&
                                  'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
                                lead.gapBadge === 'No AI Agent' &&
                                  'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                              )}
                            >
                              {lead.gapBadge}
                            </span>
                            <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                              {lead.gapScore}/100
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium',
                              isLtd
                                ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            )}
                          >
                            {isLtd ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                            {isLtd ? 'Ltd · Email OK' : 'Sole Trader · HITL Only'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <select
                            value={lead.stage}
                            onChange={(e) => handleLeadStageChange(lead.id, e.target.value)}
                            className="rounded-md border border-line bg-canvas px-2 py-1 font-mono text-[11px] text-fg"
                          >
                            <option value="qualified">Qualified</option>
                            <option value="preview_ready">Preview Ready</option>
                            <option value="outreach_sent">Outreach Sent</option>
                            <option value="replied">Replied</option>
                            <option value="booked">Booked</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              to={`/sites/${lead.slug}`}
                              className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-fg hover:border-accent hover:text-accent"
                            >
                              <Globe className="h-3 w-3" />
                              Preview
                            </Link>
                            <Link
                              to={`/studio?slug=${encodeURIComponent(lead.slug)}`}
                              className="inline-flex items-center gap-1 rounded-md bg-accent-soft border border-accent/30 px-2.5 py-1 text-[11px] font-medium text-accent hover:opacity-90"
                            >
                              <Sparkles className="h-3 w-3" />
                              Studio
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredLeads.length === 0 && (
                leads.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    title="No leads tracked yet"
                    body={<>Run <code className="font-mono">npm run agent:leads -- --mode=overpass --city=Manchester</code> then click Sync CLI Data, or add a trade lead manually.</>}
                    actions={
                      <button type="button" onClick={() => setShowAddLead(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90">
                        <Plus className="h-3.5 w-3.5" /> Add Trade Lead
                      </button>
                    }
                  />
                ) : (
                  <div className="p-8 text-center text-xs text-fg-muted">No leads match current filters.</div>
                )
              )}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: HITL SOCIAL OUTBOX & GDPR                             */}
        {/* ============================================================ */}
        {activeTab === 'outbox' && (
          <div className="space-y-5">
            {/* PECR Compliance Header Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent-soft/60 px-4 py-3 text-xs">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-fg">UK PECR & GDPR Art. 14 Guardrails Active:</span>{' '}
                  <span className="text-fg-muted">
                    Sole traders are restricted to human-in-the-loop (HITL) social DMs (`m.me/`, `ig.me/`, `wa.me/`).
                    Corporate Ltd emails include mandatory Art. 14 transparency & 1-click suppression.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {['all', 'queued', 'sent', 'replied', 'booked', 'opted_out'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOutboxFilter(st)}
                    className={cn(
                      'rounded-md border px-2 py-1 font-mono text-[10px] uppercase',
                      outboxFilter === st
                        ? 'border-accent bg-accent text-white'
                        : 'border-line bg-surface text-fg-muted hover:text-fg'
                    )}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => openLogModal('sent')} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90">
                <Plus className="h-3.5 w-3.5" /> Log Email / Outreach
              </button>
              <button type="button" onClick={() => openLogModal('replied')} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg hover:bg-surface-subtle">
                <Mail className="h-3.5 w-3.5" /> Record Response
              </button>
            </div>
            {/* Outbox Cards */}
            <div className="grid grid-cols-1 gap-4">
              {filteredOutbox.length === 0 && (
                <EmptyState
                  icon={Send}
                  title={outbox.length === 0 ? 'No emails or DMs queued yet' : 'No outbox items match this filter'}
                  body="Drafts from the outreach agent land here for human review. You can also log real emails or DMs you send by hand to track replies."
                  actions={
                    <button type="button" onClick={() => openLogModal('sent')} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90">
                      <Plus className="h-3.5 w-3.5" /> Log Email / Outreach
                    </button>
                  }
                />
              )}
              {filteredOutbox.map((item) => {
                const isLtd = item.entityType === 'corporate_ltd';
                const selectedChannel =
                  channelByCard[item.id] ||
                  (isLtd && item.b2bEmail ? 'b2bEmail' : 'facebookDm');
                const statusMeta = OUTBOX_STATUS_META[item.status] || OUTBOX_STATUS_META.queued;
                const isSuppressed = item.status === 'opted_out';

                const activeCopy =
                  selectedChannel === 'facebookDm'
                    ? item.facebookDm
                    : selectedChannel === 'instagramDm'
                      ? item.instagramDm
                      : selectedChannel === 'whatsappMsg'
                        ? item.whatsappMsg
                        : item.b2bEmail
                          ? `Subject: ${item.b2bEmail.subject}\n\n${item.b2bEmail.body}`
                          : '';

                const activeLink =
                  selectedChannel === 'facebookDm'
                    ? item.deepLinks?.facebook
                    : selectedChannel === 'instagramDm'
                      ? item.deepLinks?.instagram
                      : selectedChannel === 'whatsappMsg'
                        ? item.deepLinks?.whatsapp
                        : item.deepLinks?.mailto;

                return (
                  <article
                    key={item.id}
                    className={cn(
                      'rounded-xl border border-line bg-surface p-5 space-y-4',
                      isSuppressed && 'opacity-70'
                    )}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-sm text-fg">{item.businessName}</h3>
                          <span className={cn('rounded-full border px-2 py-0.5 font-mono text-[10px]', statusMeta.cls)}>
                            {statusMeta.label}
                          </span>
                          <span
                            className={cn(
                              'rounded-full border px-2 py-0.5 font-mono text-[10px]',
                              isLtd
                                ? 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            )}
                          >
                            {isLtd ? 'Ltd · B2B Email OK' : 'Sole Trader · Email Blocked (PECR)'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-fg-muted">
                          {item.trade} · {item.city} · Preview: <span className="font-mono">{item.previewUrl}</span>
                        </p>
                      </div>

                      {/* Channel Switcher */}
                      <div className="flex flex-wrap items-center gap-1">
                        {[
                          { key: 'facebookDm', label: 'Facebook DM' },
                          { key: 'instagramDm', label: 'Instagram DM' },
                          { key: 'whatsappMsg', label: 'WhatsApp' },
                          { key: 'b2bEmail', label: isLtd ? 'Ltd Email' : 'Email Locked' },
                        ].map((ch) => {
                          const locked = ch.key === 'b2bEmail' && (!isLtd || !item.b2bEmail);
                          return (
                            <button
                              key={ch.key}
                              type="button"
                              disabled={locked}
                              onClick={() => setChannelByCard((prev) => ({ ...prev, [item.id]: ch.key }))}
                              className={cn(
                                'rounded-md border px-2.5 py-1 text-[11px] font-medium transition',
                                selectedChannel === ch.key
                                  ? 'border-accent bg-accent-soft text-accent'
                                  : 'border-line bg-surface-subtle text-fg-muted hover:text-fg',
                                locked && 'opacity-40 cursor-not-allowed line-through'
                              )}
                            >
                              {ch.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Message Draft Preview */}
                    <div className="rounded-lg border border-line bg-surface-subtle/60 p-3.5 space-y-2">
                      <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-fg">
                        {activeCopy || 'No draft configured for this channel.'}
                      </pre>
                      <div className="border-t border-line pt-2 font-mono text-[10px] text-fg-subtle flex items-center gap-1.5">
                        <ShieldCheck className="h-3 w-3 text-accent shrink-0" />
                        <span>{item.gdprFooter}</span>
                      </div>
                    </div>

                    {/* Actions Row */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isSuppressed}
                          onClick={() => handleCopyAndOpen(item, selectedChannel, activeCopy, activeLink)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40"
                        >
                          {copiedId === `${item.id}:${selectedChannel}` ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          Copy & Open {activeLink ? 'Deep Link' : 'Message'}
                          {activeLink && <ExternalLink className="h-3 w-3" />}
                        </button>
                        {isLtd && item.b2bEmail?.to && (
                          <button
                            type="button"
                            disabled={isSuppressed || Boolean(busyTask)}
                            onClick={() => handleSendOutboxEmail(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-accent bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-white disabled:opacity-40 transition-colors"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            {busyTask === `send:${item.id}` ? 'Sending…' : '1-Tap Cloud Send'}
                          </button>
                        )}
                        <Link
                          to={`/sites/${item.slug}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-fg-muted hover:text-fg"
                        >
                          Preview <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { st: 'sent', label: 'Mark Sent' },
                          { st: 'follow_up_1', label: 'Follow-Up 1' },
                          { st: 'follow_up_2', label: 'Follow-Up 2' },
                          { st: 'replied', label: 'Replied' },
                          { st: 'booked', label: 'Booked' },
                        ].map((btn) => (
                          <button
                            key={btn.st}
                            type="button"
                            disabled={isSuppressed}
                            onClick={() => handleOutboxStatus(item, btn.st)}
                            className={cn(
                              'rounded-md border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-40',
                              item.status === btn.st
                                ? 'border-accent bg-accent-soft text-accent'
                                : 'border-line bg-surface text-fg-muted hover:text-fg'
                            )}
                          >
                            {btn.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={isSuppressed}
                          onClick={() => handleOutboxStatus(item, 'opted_out')}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-40 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                        >
                          <Ban className="h-3 w-3" />
                          Suppress / Opt-Out
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Collapsible Global Suppression List Manager */}
            <section className="rounded-xl border border-line bg-surface overflow-hidden">
              <button
                type="button"
                onClick={() => setShowSuppression((v) => !v)}
                className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-surface-subtle/50"
              >
                <div className="flex items-center gap-2.5">
                  <Ban className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  <div>
                    <span className="text-sm font-semibold text-fg">
                      Global GDPR / PECR Suppression List (Do-Not-Contact)
                    </span>
                    <span className="ml-2 rounded-full bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-fg-muted">
                      {suppression.length} suppressed
                    </span>
                  </div>
                </div>
                {showSuppression ? <ChevronUp className="h-4 w-4 text-fg-muted" /> : <ChevronDown className="h-4 w-4 text-fg-muted" />}
              </button>

              {showSuppression && (
                <div className="border-t border-line p-5 space-y-4">
                  <form onSubmit={handleAddSuppression} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      placeholder="Business Name or Slug"
                      value={newSupForm.businessName}
                      onChange={(e) => setNewSupForm({ ...newSupForm, businessName: e.target.value })}
                      className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-fg"
                    />
                    <input
                      placeholder="Email (optional)"
                      value={newSupForm.email}
                      onChange={(e) => setNewSupForm({ ...newSupForm, email: e.target.value })}
                      className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-fg"
                    />
                    <input
                      placeholder="Reason (e.g. Replied STOP)"
                      value={newSupForm.reason}
                      onChange={(e) => setNewSupForm({ ...newSupForm, reason: e.target.value })}
                      className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-fg"
                    />
                    <button
                      type="submit"
                      className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                    >
                      Add & Auto-Suppress Outbox
                    </button>
                  </form>

                  <div className="divide-y divide-line rounded-lg border border-line">
                    {suppression.length === 0 ? (
                      <div className="p-4 text-xs text-fg-muted">No suppressed contacts recorded.</div>
                    ) : (
                      suppression.map((s) => (
                        <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                          <div>
                            <div className="font-semibold text-fg">
                              {s.businessName}{' '}
                              {s.email && <span className="font-mono text-fg-muted">({s.email})</span>}
                            </div>
                            <div className="text-[11px] text-fg-subtle">
                              {s.reason} · Added {formatTime(s.createdAt)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveSuppression(s.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-[11px] text-fg-muted hover:text-rose-600"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 4: STUDIO BUILD QUEUE                                    */}
        {/* ============================================================ */}
        {activeTab === 'studio' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl text-fg">Vision Studio Build Queue</h2>
                <p className="text-xs text-fg-muted">
                  Prospect website + AI receptionist blueprints submitted from the 150-template{' '}
                  <Link to="/studio" className="text-accent underline">
                    /studio
                  </Link>{' '}
                  customizer.
                </p>
              </div>
              <Link
                to="/studio"
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg hover:border-accent hover:text-accent"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Open Vision Studio
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {submissions.length === 0 && (
                <div className="lg:col-span-2">
                  <EmptyState
                    icon={Layers}
                    title="No Vision Studio build briefs yet"
                    body={<>Share <code className="font-mono">https://aivanguardd.com/studio</code> with prospects — their website + AI receptionist briefs appear here.</>}
                  />
                </div>
              )}
              {submissions.map((brief) => {
                const stMeta = SUBMISSION_STATUS_META[brief.status] || SUBMISSION_STATUS_META.new;
                return (
                  <article key={brief.id} className="rounded-xl border border-line bg-surface p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-accent font-semibold">{brief.id}</span>
                            <span className="rounded border border-line bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-fg">
                              {brief.templateId}
                            </span>
                            <span className={cn('rounded-full border px-2 py-0.5 font-mono text-[10px]', stMeta.cls)}>
                              {stMeta.label}
                            </span>
                          </div>
                          <h3 className="mt-1 font-serif text-xl text-fg">{brief.businessName}</h3>
                          <p className="text-xs text-fg-muted">
                            {brief.trade} · {brief.city} {brief.postcodeArea ? `(${brief.postcodeArea})` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono text-sm font-semibold text-fg tabular-nums">
                            {formatGbp(brief.monthlyGbp)}/mo
                          </div>
                          <div className="font-mono text-[10px] uppercase text-fg-subtle">
                            {brief.plan} tier
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg border border-line bg-surface-subtle/50 p-3 text-[11px]">
                        <div>
                          <span className="text-fg-subtle">Owner:</span>{' '}
                          <span className="font-medium text-fg">{brief.ownerName || 'Not specified'}</span>
                        </div>
                        <div>
                          <span className="text-fg-subtle">Email:</span>{' '}
                          <span className="font-mono text-fg">{brief.contactEmail || '—'}</span>
                        </div>
                        <div>
                          <span className="text-fg-subtle">WhatsApp:</span>{' '}
                          <span className="font-mono text-fg">{brief.whatsapp || '—'}</span>
                        </div>
                        <div>
                          <span className="text-fg-subtle">Submitted:</span>{' '}
                          <span className="font-mono text-fg">{formatTime(brief.createdAt)}</span>
                        </div>
                      </div>

                      {brief.customNote && (
                        <div className="rounded-lg border border-line bg-canvas p-3 text-xs text-fg">
                          <div className="font-mono text-[10px] uppercase text-fg-subtle mb-1">
                            Custom Build Brief Notes
                          </div>
                          {brief.customNote}
                        </div>
                      )}

                      {Array.isArray(brief.customizations?.services) && brief.customizations.services.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {brief.customizations.services.map((srv, idx) => (
                            <span
                              key={idx}
                              className="rounded-md border border-line bg-surface-subtle px-2 py-0.5 text-[11px] text-fg-muted"
                            >
                              {srv}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line">
                      <select
                        value={brief.status}
                        onChange={(e) => handleSubmissionStatus(brief.id, e.target.value)}
                        className="rounded-md border border-line bg-canvas px-2.5 py-1.5 font-mono text-[11px] text-fg"
                      >
                        <option value="new">Status: New</option>
                        <option value="reviewing">Status: Reviewing</option>
                        <option value="building">Status: Building</option>
                        <option value="live">Status: Live</option>
                      </select>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => downloadJsonFile(brief, `blueprint-${brief.slug || brief.id}.json`)}
                          className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-fg hover:bg-surface-subtle"
                        >
                          <FileCode2 className="h-3.5 w-3.5" />
                          Blueprint JSON
                        </button>
                        <Link
                          to={`/studio?template=${encodeURIComponent(brief.templateId)}&slug=${encodeURIComponent(brief.slug || '')}`}
                          className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-fg hover:border-accent hover:text-accent"
                        >
                          Inspect
                        </Link>
                        <button
                          type="button"
                          disabled={Boolean(busyTask)}
                          onClick={() => handleFulfillBrief(brief)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                        >
                          <Globe className="h-3.5 w-3.5" />
                          {busyTask === `fulfill:${brief.id}` ? 'Provisioning…' : 'Auto-Fulfill Live Site'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGenerateInvoiceFromBrief(brief)}
                          className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Generate GBP Invoice
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 5: GBP INVOICES & PAYMENTS                               */}
        {/* ============================================================ */}
        {activeTab === 'whitelabel' && <WhiteLabelAppsPanel />}

        {activeTab === 'invoices' && overview && (
          <div className="space-y-5">
            {/* Summary + Payment Rails */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <KpiBox label="Collected" value={formatGbp(overview.collectedGbp)} sub="Paid GBP invoices" accent />
                <KpiBox label="Pending" value={formatGbp(overview.pendingGbp)} sub="Sent / Draft" />
                <KpiBox label="Overdue" value={formatGbp(overview.overdueGbp)} sub="Follow-up needed" />
                <KpiBox
                  label="Standing Orders"
                  value={`${formatGbp(overview.mrrGbp)}/mo`}
                  sub={`${overview.activeStandingOrders} active monthly`}
                  accent
                />
              </div>

              <div className="rounded-xl border border-line bg-surface p-4 space-y-2 text-xs">
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
                  GBP Settlement Rails
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-medium text-fg">Primary: UK Bank Transfer</span>
                  <span className="font-mono text-[10px] text-fg-muted">FPS / Standing Order</span>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-line">
                  <span className="font-medium text-fg">Secondary: Skrill Quick</span>
                  <span className="font-mono text-[11px] text-accent">{SKRILL_ACCOUNT_EMAIL}</span>
                </div>
                <div className="pt-1 font-mono text-[10px] text-fg-subtle">
                  Refs: AIV-SPRINT-160 · AIV-TRD-149 · AIV-TRD-249
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-xl text-fg">GBP Invoices & Standing Order Ledger</h2>
              <button
                type="button"
                onClick={() => setShowCreateInvoice((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                New GBP Invoice
              </button>
            </div>

            {/* Create Invoice Form */}
            {showCreateInvoice && (
              <form
                onSubmit={handleCreateInvoice}
                className="rounded-xl border border-line bg-surface p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              >
                <select
                  value={invoiceForm.service}
                  onChange={(e) => {
                    const svc = e.target.value;
                    setInvoiceForm({
                      ...invoiceForm,
                      service: svc,
                      plan: svc === 'csv' ? 'sprint' : 'starter',
                      amountGbp: svc === 'csv' ? 160 : 149,
                    });
                  }}
                  className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-fg"
                >
                  <option value="trades">AI Vanguard Trades (£149 / £249 mo)</option>
                  <option value="csv">48-Hour CSV Sprint (£160 flat)</option>
                </select>

                {invoiceForm.service === 'trades' ? (
                  <select
                    value={invoiceForm.plan}
                    onChange={(e) => {
                      const plan = e.target.value;
                      setInvoiceForm({
                        ...invoiceForm,
                        plan,
                        amountGbp: plan === 'growth' ? 249 : 149,
                      });
                    }}
                    className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-fg"
                  >
                    <option value="starter">Starter Tier (£149/mo)</option>
                    <option value="growth">Growth Tier (£249/mo)</option>
                  </select>
                ) : (
                  <div className="rounded-md border border-line bg-surface-subtle px-3 py-2 font-mono text-xs text-fg-muted">
                    Flat One-Off · £160 GBP
                  </div>
                )}

                <input
                  required
                  placeholder="Client Business Name"
                  value={invoiceForm.clientName}
                  onChange={(e) => setInvoiceForm({ ...invoiceForm, clientName: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-fg"
                />
                <input
                  type="email"
                  placeholder="Client Billing Email"
                  value={invoiceForm.clientEmail}
                  onChange={(e) => setInvoiceForm({ ...invoiceForm, clientEmail: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-fg"
                />

                <input
                  type="number"
                  required
                  value={invoiceForm.amountGbp}
                  onChange={(e) => setInvoiceForm({ ...invoiceForm, amountGbp: Number(e.target.value) })}
                  className="rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-fg"
                />

                <select
                  value={invoiceForm.paymentMethod}
                  onChange={(e) => setInvoiceForm({ ...invoiceForm, paymentMethod: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-fg"
                >
                  <option value="bank_transfer">Bank Transfer (Primary)</option>
                  <option value="skrill">Skrill Quick Transfer (Secondary)</option>
                </select>

                <input
                  placeholder="Invoice Notes / Reference"
                  value={invoiceForm.notes}
                  onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })}
                  className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-fg"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="flex-1 rounded-md bg-accent px-3 py-2 text-xs font-medium text-white hover:opacity-90"
                  >
                    Issue GBP Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateInvoice(false)}
                    className="rounded-md border border-line px-3 py-2 text-xs text-fg-muted"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {/* Invoices Table */}
            <div className="overflow-x-auto rounded-xl border border-line bg-surface">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle/60 font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-3">Client & Service</th>
                    <th className="py-3 px-3">Amount (GBP)</th>
                    <th className="py-3 px-3">Payment Rail</th>
                    <th className="py-3 px-3">Renewal / Standing Order</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">PDF / Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-xs">
                  {invoices.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-4">
                        <EmptyState
                          icon={Receipt}
                          title="No GBP invoices yet"
                          body={<>Click <strong>New GBP Invoice</strong> when you close your first client.</>}
                        />
                      </td>
                    </tr>
                  )}
                  {invoices.map((inv) => {
                    const stMeta = INVOICE_STATUS_META[inv.status] || INVOICE_STATUS_META.draft;
                    return (
                      <tr key={inv.id} className="hover:bg-surface-subtle/40">
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-fg">{inv.invoiceNumber}</div>
                          <div className="font-mono text-[10px] text-fg-subtle">{formatTime(inv.issuedAt)}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-fg">{inv.clientName}</div>
                          <div className="text-[11px] text-fg-muted">
                            {inv.service === 'csv' ? 'CSV-to-Dashboard Sprint' : `Trades (${inv.plan})`} ·{' '}
                            {inv.clientEmail || 'No email'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono text-sm font-semibold text-fg tabular-nums">
                            {formatGbp(inv.amountGbp)}
                          </div>
                          <div className="font-mono text-[10px] text-fg-subtle">{inv.billingCycle}</div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex rounded border border-line bg-surface-subtle px-2 py-0.5 font-mono text-[10px] text-fg">
                            {inv.paymentMethod === 'skrill' ? `Skrill (${inv.skrillRef})` : 'Bank Transfer (UK)'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {inv.recurring ? (
                            <div className="space-y-1">
                              <button
                                type="button"
                                onClick={() => handleToggleStandingOrder(inv)}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px]',
                                  inv.standingOrderActive
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'border-line bg-surface-subtle text-fg-muted'
                                )}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                {inv.standingOrderActive ? 'Standing Order ON' : 'Standing Order Off'}
                              </button>
                              {inv.nextRenewalDate && (
                                <div className="font-mono text-[10px] text-fg-subtle">
                                  Next: {inv.nextRenewalDate}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="font-mono text-[10px] text-fg-subtle">One-Off Flat</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <select
                            value={inv.status}
                            onChange={(e) => handleInvoiceStatus(inv.id, e.target.value)}
                            className={cn(
                              'rounded-md border px-2 py-1 font-mono text-[11px] font-medium',
                              stMeta.cls
                            )}
                          >
                            <option value="draft">Draft</option>
                            <option value="sent">Sent</option>
                            <option value="paid">Paid</option>
                            <option value="overdue">Overdue</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {inv.clientEmail && (
                              <button
                                type="button"
                                disabled={Boolean(busyTask)}
                                onClick={() => handleEmailInvoice(inv)}
                                className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1.5 text-[11px] font-medium text-fg hover:border-accent hover:text-accent disabled:opacity-50"
                                title="Send Invoice or Paid Receipt via Cloud Mailer"
                              >
                                <Mail className="h-3.5 w-3.5" />
                                <span>{busyTask === `inv-email:${inv.id}` ? 'Sending…' : 'Email'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPrintInvoice(inv)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-fg hover:border-accent hover:text-accent"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Print / PDF
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {showLogModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4 no-print" onClick={() => setShowLogModal(false)}>
          <form
            onSubmit={handleLogOutreach}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-line bg-surface p-5 space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl text-fg">{logForm.kind === 'replied' ? 'Record Response' : 'Log Email / Outreach'}</h2>
              <button type="button" onClick={() => setShowLogModal(false)} className="text-fg-muted hover:text-fg">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex gap-1.5">
              {[
                { k: 'sent', l: 'Sent outreach' },
                { k: 'replied', l: 'Got a response' },
              ].map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  onClick={() => setLogForm({ ...logForm, kind: opt.k })}
                  className={cn(
                    'flex-1 rounded-md border px-2.5 py-1.5 text-xs font-medium',
                    logForm.kind === opt.k ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-fg-muted'
                  )}
                >
                  {opt.l}
                </button>
              ))}
            </div>
            <input
              required
              autoFocus
              placeholder="Business name"
              value={logForm.businessName}
              onChange={(e) => setLogForm({ ...logForm, businessName: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-fg"
            />
            <select
              value={logForm.channel}
              onChange={(e) => setLogForm({ ...logForm, channel: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-fg"
            >
              <option value="b2bEmail">Email</option>
              <option value="facebookDm">Facebook DM</option>
              <option value="instagramDm">Instagram DM</option>
              <option value="whatsappMsg">WhatsApp</option>
            </select>
            <input
              placeholder="Email / handle / phone (optional)"
              value={logForm.contact}
              onChange={(e) => setLogForm({ ...logForm, contact: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-fg"
            />
            <input
              placeholder="Notes (optional)"
              value={logForm.notes}
              onChange={(e) => setLogForm({ ...logForm, notes: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-fg"
            />
            <button type="submit" className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90">
              Save
            </button>
          </form>
        </div>
      )}

      {/* ============================================================ */}
      {/* PRINTABLE / SAVE-AS-PDF GBP INVOICE MODAL                    */}
      {/* ============================================================ */}
      {printInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-xl border border-line bg-white text-zinc-950 shadow-2xl overflow-hidden print-card">
            {/* Modal Controls (hidden on print) */}
            <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-5 py-3 no-print">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-700">
                <FileText className="h-4 w-4 text-teal-700" />
                Formal GBP Invoice · {printInvoice.invoiceNumber}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPrintInvoice(null)}
                  className="rounded-md border border-zinc-300 p-1.5 text-zinc-600 hover:bg-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Clean Printable Invoice Body */}
            <div className="p-8 space-y-6">
              <div className="flex items-start justify-between border-b border-zinc-200 pb-5">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-teal-700">
                    AI VANGUARD · UNITED KINGDOM
                  </div>
                  <h2 className="mt-1 font-serif text-3xl text-zinc-950">INVOICE</h2>
                  <p className="mt-1 text-xs text-zinc-500">aivanguardd.com · GBP (£) Settlement</p>
                </div>
                <div className="text-right font-mono text-xs space-y-1">
                  <div className="font-bold text-zinc-950">{printInvoice.invoiceNumber}</div>
                  <div className="text-zinc-600">Issued: {formatTime(printInvoice.issuedAt)}</div>
                  <div className="text-zinc-600">Due: {formatTime(printInvoice.dueAt)}</div>
                  <div className="inline-block rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-800">
                    Status: {printInvoice.status}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 text-xs">
                <div>
                  <div className="font-mono text-[10px] uppercase text-zinc-500">Bill To</div>
                  <div className="mt-1 font-semibold text-sm text-zinc-950">{printInvoice.clientName}</div>
                  {printInvoice.clientEmail && (
                    <div className="font-mono text-zinc-600">{printInvoice.clientEmail}</div>
                  )}
                </div>
                <div className="text-right">
                  <div className="font-mono text-[10px] uppercase text-zinc-500">Billing Cycle</div>
                  <div className="mt-1 font-semibold text-zinc-950 uppercase">{printInvoice.billingCycle}</div>
                  {printInvoice.nextRenewalDate && (
                    <div className="font-mono text-zinc-600">Next Renewal: {printInvoice.nextRenewalDate}</div>
                  )}
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-zinc-200 font-mono text-[10px] uppercase text-zinc-500">
                    <th className="py-2.5">Description</th>
                    <th className="py-2.5 text-right">Amount (GBP)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-zinc-200">
                    <td className="py-4 pr-4 text-zinc-900">{printInvoice.description}</td>
                    <td className="py-4 text-right font-mono font-semibold text-zinc-950 tabular-nums">
                      £{Number(printInvoice.amountGbp).toFixed(2)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-60 space-y-1.5 text-xs">
                  <div className="flex justify-between text-zinc-600">
                    <span>Subtotal</span>
                    <span className="font-mono">£{Number(printInvoice.amountGbp).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between border-t border-zinc-200 pt-2 text-sm font-bold text-zinc-950">
                    <span>Total Due (GBP)</span>
                    <span className="font-mono">£{Number(printInvoice.amountGbp).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Payment Instructions: Primary Bank Transfer + Secondary Skrill */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs">
                <div>
                  <div className="font-mono text-[10px] uppercase font-semibold text-teal-800">
                    Option 1 — Bank Transfer (Primary)
                  </div>
                  <p className="mt-1 text-zinc-700">
                    Rail: <strong>{printInvoice.bankDetails?.rail || 'UK Faster Payments / Standing Order'}</strong>
                  </p>
                  <p className="text-zinc-700">
                    Beneficiary: <strong>AI Vanguard</strong>
                  </p>
                  <p className="font-mono text-zinc-800 mt-1">
                    Reference: <strong>{printInvoice.invoiceNumber}</strong>
                  </p>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase font-semibold text-zinc-700">
                    Option 2 — Skrill Quick Transfer (Secondary)
                  </div>
                  <p className="mt-1 text-zinc-700">
                    Skrill Account: <strong className="font-mono">{SKRILL_ACCOUNT_EMAIL}</strong>
                  </p>
                  <p className="font-mono text-zinc-800 mt-1">
                    Payment Ref: <strong>{printInvoice.skrillRef}</strong>
                  </p>
                </div>
              </div>

              {printInvoice.notes && (
                <p className="text-[11px] text-zinc-500">Notes: {printInvoice.notes}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* iOS / Browser Install on Phone Modal */}
      {showInstallModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-4 no-print">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/icons/icon-192.png"
                  alt="AI Vanguard"
                  className="h-11 w-11 rounded-xl border border-line"
                />
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
                    Mobile App Install
                  </p>
                  <h3 className="font-serif text-lg text-fg">Add AI Vanguard to Home Screen</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="rounded-lg p-1 text-fg-muted hover:bg-surface-subtle hover:text-fg"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <a
              href="/api/android/download"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90"
            >
              <Download className="h-4 w-4" />
              <span>Download Native Android App (.apk)</span>
            </a>

            <ol className="space-y-2.5 text-xs text-fg-muted">
              <li className="flex items-start gap-2.5 rounded-lg border border-line bg-surface-subtle/60 p-3">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-mono font-semibold text-white">
                  1
                </span>
                <div>
                  <div className="font-medium text-fg flex items-center gap-1.5">
                    Tap the <Share className="h-3.5 w-3.5 text-accent inline" /> Share button
                  </div>
                  <p className="mt-0.5 text-[11px] text-fg-muted">
                    In iOS Safari (bottom bar) or Chrome menu (top-right ⋮ on Android).
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg border border-line bg-surface-subtle/60 p-3">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-mono font-semibold text-white">
                  2
                </span>
                <div>
                  <div className="font-medium text-fg flex items-center gap-1.5">
                    Tap <PlusSquare className="h-3.5 w-3.5 text-accent inline" /> Add to Home Screen
                  </div>
                  <p className="mt-0.5 text-[11px] text-fg-muted">
                    Launches full-screen straight into <span className="font-mono">/ops</span> with live telemetry.
                  </p>
                </div>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowInstallModal(false)}
              className="w-full rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white transition hover:opacity-90"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation Bar (1-Thumb Phone Switching) */}
      <nav
        aria-label="Mobile Ops Navigation"
        className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t border-line bg-surface/95 backdrop-blur pb-[env(safe-area-inset-bottom)] no-print"
      >
        <div className="grid grid-cols-5 h-14">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const count = tabCounts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition',
                  isActive ? 'text-accent' : 'text-fg-muted hover:text-fg'
                )}
              >
                <div className="relative">
                  <Icon className="h-4 w-4" />
                  {count > 0 && (
                    <span
                      className={cn(
                        'absolute -top-1.5 -right-2.5 min-w-[14px] rounded-full px-1 text-center font-mono text-[9px] leading-[14px] tabular-nums',
                        isActive
                          ? 'bg-accent text-white'
                          : 'bg-surface-subtle text-fg-muted border border-line'
                      )}
                    >
                      {count > 99 ? '99+' : count}
                    </span>
                  )}
                </div>
                <span className="truncate">{tab.shortLabel}</span>
                {isActive && (
                  <span className="absolute top-0 inset-x-3 h-0.5 rounded-b-full bg-accent" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function EmptyState({ icon: Icon, title, body, actions }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-surface p-8 text-center space-y-3">
      {Icon ? (
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Icon className="h-5 w-5" />
        </div>
      ) : null}
      <h3 className="font-serif text-lg text-fg">{title}</h3>
      <p className="mx-auto max-w-xl text-xs text-fg-muted leading-relaxed">{body}</p>
      {actions ? <div className="flex flex-wrap items-center justify-center gap-2 pt-1">{actions}</div> : null}
    </div>
  );
}

function KpiBox({ label, value, sub, accent = false }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-subtle">{label}</div>
      <div
        className={cn(
          'mt-1.5 font-mono text-2xl font-semibold tabular-nums',
          accent ? 'text-accent' : 'text-fg'
        )}
      >
        {value}
      </div>
      {sub && <div className="mt-1 text-[11px] text-fg-muted">{sub}</div>}
    </div>
  );
}

function ServiceStatusCard({ icon: Icon, title, online, detail, meta }) {
  return (
    <div className="rounded-lg border border-line bg-surface-subtle/60 p-3.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className="h-4 w-4 text-accent shrink-0" />
          <span className="text-xs font-semibold text-fg truncate">{title}</span>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium shrink-0',
            online
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
          )}
        >
          <span className={cn('h-1.5 w-1.5 rounded-full', online ? 'bg-emerald-500' : 'bg-zinc-400')} />
          {online ? 'Online' : 'Offline'}
        </span>
      </div>
      <div className="text-[11px] text-fg-muted">{detail}</div>
      <div className="font-mono text-[10px] text-fg-subtle truncate">{meta}</div>
    </div>
  );
}

export default OperatorDashboard;
