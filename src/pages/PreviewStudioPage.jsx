import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Eye,
  LayoutGrid,
  Monitor,
  Palette,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Send,
  Sliders,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  DESIGN_ARCHETYPES,
  TRADE_CATEGORIES,
  TRADE_TEMPLATES,
  filterTemplates,
  getTemplateById,
  matchCategoryIdFromTrade,
} from '../data/tradeTemplates';
import { getSamplePreviewBySlug } from '../data/sampleTradePreviews';
import TradeSiteCanvas, { mergeTemplateWithCustomization } from '../components/TradeSiteCanvas';
import TradeChatWidget from '../components/TradeChatWidget';
import { cn } from '../lib/cn';

const MONITOR_API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MONITOR_API_URL) ||
  'http://localhost:4310/api';

const LOCAL_SUBMISSIONS_KEY = 'aiv_studio_submissions';

const ACCENT_SWATCHES = [
  { label: 'Teal', hex: '#0F766E' },
  { label: 'Signal Red', hex: '#DC2626' },
  { label: 'Amber', hex: '#F59E0B' },
  { label: 'Cobalt', hex: '#1D4ED8' },
  { label: 'Forest', hex: '#14532D' },
  { label: 'Terracotta', hex: '#C2410C' },
  { label: 'Hi-Vis Yellow', hex: '#EAB308' },
  { label: 'Gold', hex: '#D4AF37' },
];

const PROMPT_EXAMPLES = [
  'Make it dark industrial with 24/7 emergency callout banner for Leeds boiler repairs',
  'Clean Nordic trust style for Bristol solar & EV installs with teal accent',
  'Bold hi-vis tradesman look for Dublin emergency electrician',
  'Luxury minimalist finish for Bath bespoke carpentry & joinery',
];

const UK_IE_CITIES = [
  { city: 'Manchester', postcode: 'M1–M45' },
  { city: 'Dublin', postcode: 'D1–D24' },
  { city: 'Bristol', postcode: 'BS1–BS49' },
  { city: 'Leeds', postcode: 'LS1–LS29' },
  { city: 'Birmingham', postcode: 'B1–B48' },
  { city: 'London', postcode: 'E1–SW20' },
  { city: 'Edinburgh', postcode: 'EH1–EH55' },
  { city: 'Glasgow', postcode: 'G1–G78' },
  { city: 'Liverpool', postcode: 'L1–L40' },
  { city: 'Sheffield', postcode: 'S1–S36' },
  { city: 'York', postcode: 'YO1–YO62' },
  { city: 'Bath', postcode: 'BA1–BA22' },
  { city: 'Cardiff', postcode: 'CF1–CF83' },
  { city: 'Nottingham', postcode: 'NG1–NG34' },
  { city: 'Brighton', postcode: 'BN1–BN45' },
  { city: 'Newcastle', postcode: 'NE1–NE40' },
  { city: 'Belfast', postcode: 'BT1–BT29' },
  { city: 'Oxford', postcode: 'OX1–OX29' },
  { city: 'Cambridge', postcode: 'CB1–CB25' },
  { city: 'Cork', postcode: 'T12–T45' },
];

function parseVisionPrompt(promptText, currentTemplate) {
  const lower = promptText.toLowerCase();
  const changes = [];

  // 1. Detect trade vertical
  let categoryId = currentTemplate.categoryId;
  const matchedCat = matchCategoryIdFromTrade(lower);
  const tradeKeywordsPresent = [
    'plumb', 'boiler', 'heat', 'electr', 'spark', 'roof', 'gutter', 'hvac', 'air con',
    'lock', 'landscap', 'paving', 'carpent', 'joiner', 'paint', 'decor', 'build', 'extens',
    'auto', 'mech', 'mot', 'drain', 'jet', 'solar', 'ev ', 'clean', 'pest', 'wasp', 'handy',
  ].some((kw) => lower.includes(kw));

  if (tradeKeywordsPresent) {
    categoryId = matchedCat;
    const catObj = TRADE_CATEGORIES.find((c) => c.id === categoryId);
    if (catObj) changes.push(`Vertical → ${catObj.name}`);
  }

  // 2. Detect design archetype
  let archetypeId = currentTemplate.archetypeId;
  if (lower.includes('dark industrial') || lower.includes('industrial') || lower.includes('dark')) {
    archetypeId = 'dark-industrial';
  } else if (lower.includes('dispatch') || lower.includes('telemetry') || lower.includes('command')) {
    archetypeId = 'dispatch-command';
  } else if (lower.includes('hi-vis') || lower.includes('hivis') || lower.includes('yellow') || lower.includes('bold')) {
    archetypeId = 'hivis-tradesman';
  } else if (lower.includes('luxury') || lower.includes('gold') || lower.includes('bespoke') || lower.includes('obsidian')) {
    archetypeId = 'luxury-finish';
  } else if (lower.includes('editorial') || lower.includes('heritage') || lower.includes('craft') || lower.includes('serif')) {
    archetypeId = 'editorial-craft';
  } else if (lower.includes('nordic') || lower.includes('clean') || lower.includes('minimal')) {
    archetypeId = 'nordic-trust';
  } else if (lower.includes('family') || lower.includes('warm') || lower.includes('friendly')) {
    archetypeId = 'family-warmth';
  } else if (lower.includes('quote') || lower.includes('calculator') || lower.includes('conversion')) {
    archetypeId = 'quote-first';
  } else if (lower.includes('commercial') || lower.includes('corporate') || lower.includes('contractor')) {
    archetypeId = 'commercial-pro';
  } else if (lower.includes('emergency') || lower.includes('rapid') || lower.includes('urgent')) {
    archetypeId = 'emergency-split';
  }

  if (archetypeId !== currentTemplate.archetypeId) {
    const archObj = DESIGN_ARCHETYPES.find((a) => a.id === archetypeId);
    if (archObj) changes.push(`Style → ${archObj.shortName}`);
  }

  // 3. Find matching template from the 150
  const targetTemplate =
    TRADE_TEMPLATES.find((t) => t.categoryId === categoryId && t.archetypeId === archetypeId) ||
    currentTemplate;

  // 4. Extract city & postcode
  const customUpdates = {};
  const foundCity = UK_IE_CITIES.find((c) => lower.includes(c.city.toLowerCase()));
  if (foundCity) {
    customUpdates.city = foundCity.city;
    customUpdates.postcodeArea = foundCity.postcode;
    changes.push(`Location → ${foundCity.city} (${foundCity.postcode})`);
  }

  // 5. Extract accent color override
  const colorMap = [
    { kw: 'teal', hex: '#0F766E' },
    { kw: 'crimson', hex: '#DC2626' },
    { kw: 'red', hex: '#DC2626' },
    { kw: 'amber', hex: '#F59E0B' },
    { kw: 'orange', hex: '#EA580C' },
    { kw: 'cobalt', hex: '#1D4ED8' },
    { kw: 'blue', hex: '#1D4ED8' },
    { kw: 'emerald', hex: '#059669' },
    { kw: 'green', hex: '#15803D' },
    { kw: 'gold', hex: '#D4AF37' },
    { kw: 'yellow', hex: '#EAB308' },
  ];
  const matchedColor = colorMap.find((c) => lower.includes(c.kw));
  if (matchedColor) {
    customUpdates.accentColor = matchedColor.hex;
    changes.push(`Accent → ${matchedColor.hex}`);
  }

  // 6. Feature & tone flags
  const sectionUpdates = {};
  if (lower.includes('24/7') || lower.includes('emergency') || lower.includes('callout') || lower.includes('banner')) {
    sectionUpdates.emergencyBanner = true;
    customUpdates.aiTone = 'urgent';
    changes.push('24/7 Emergency Banner ON');
  }
  if (lower.includes('no faq') || lower.includes('hide faq')) {
    sectionUpdates.faq = false;
    changes.push('FAQ Hidden');
  }
  if (lower.includes('no review') || lower.includes('hide review')) {
    sectionUpdates.reviews = false;
    changes.push('Reviews Hidden');
  }

  return {
    targetTemplate,
    customUpdates,
    sectionUpdates,
    summary: changes.length > 0 ? changes.join(' · ') : `Refined ${targetTemplate.name}`,
  };
}

function createReceiptId() {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `AIV-BLD-2026-${rand}`;
}

export default function PreviewStudioPage({ onOpenBooking }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const slugParam = searchParams.get('slug');
  const templateParam = searchParams.get('template');

  // Core studio state
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    () => getTemplateById(templateParam)?.id || 'tpl-001'
  );
  const [leftTab, setLeftTab] = useState('templates'); // 'templates' | 'customize' | 'submit'
  const [canvasMode, setCanvasMode] = useState('preview'); // 'preview' | 'code' | 'agent'
  const [viewport, setViewport] = useState('desktop'); // 'desktop' | 'tablet' | 'mobile'

  // Template browser filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedArchetype, setSelectedArchetype] = useState('all');

  // Customization state
  const [loadedSlug, setLoadedSlug] = useState(null);
  const [customization, setCustomization] = useState({
    businessName: '',
    city: '',
    postcodeArea: '',
    phone: '',
    whatsapp: '',
    email: '',
    tagline: '',
    heroHeadline: '',
    heroSubheadline: '',
    accentColor: '',
    services: null,
    accreditations: null,
    reviews: null,
    aiReceptionist: {
      tone: '',
      emergencyFeeGbp: null,
      hours: '',
      greeting: '',
    },
    sections: {
      emergencyBanner: undefined,
      trustBar: true,
      services: true,
      coverage: true,
      reviews: true,
      faq: true,
      aiChat: true,
    },
  });

  // Guided prompt box state
  const [visionPrompt, setVisionPrompt] = useState('');
  const [promptFeedback, setPromptFeedback] = useState(null);

  // Blueprint copy feedback
  const [copiedCode, setCopiedCode] = useState(false);

  // Agent tester lead capture log
  const [capturedLeads, setCapturedLeads] = useState([]);

  // Submit Build Brief form state
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerWhatsapp, setOwnerWhatsapp] = useState('');
  const [selectedPlan, setSelectedPlan] = useState('starter'); // 'starter' (£149) | 'growth' (£249)
  const [buildNotes, setBuildNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);

  const selectedTemplate = useMemo(
    () => getTemplateById(selectedTemplateId) || TRADE_TEMPLATES[0],
    [selectedTemplateId]
  );

  // Preload from ?slug= or ?template=
  useEffect(() => {
    let active = true;
    if (templateParam) {
      const matched = getTemplateById(templateParam);
      if (matched) setSelectedTemplateId(matched.id);
    }

    if (!slugParam) return undefined;

    async function loadProspectSlug() {
      let data = null;
      try {
        const res = await fetch(`/previews/${encodeURIComponent(slugParam)}.json`);
        if (res.ok) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            data = await res.json();
          }
        }
      } catch {
        // Fallback below
      }

      if (!data) {
        data = getSamplePreviewBySlug(slugParam);
      }

      if (!active || !data) return;

      const tpl = getTemplateById(data.templateId) || TRADE_TEMPLATES[0];
      setSelectedTemplateId(tpl.id);
      setLoadedSlug(slugParam);
      setCustomization({
        businessName: data.businessName || '',
        city: data.city || '',
        postcodeArea: data.postcodeArea || '',
        phone: data.phone || '',
        whatsapp: data.whatsapp || data.phone || '',
        email: data.email || '',
        tagline: data.tagline || '',
        heroHeadline: data.heroHeadline || '',
        heroSubheadline: data.heroSubheadline || '',
        accentColor: data.accentColor || '',
        services: Array.isArray(data.services) ? data.services : null,
        accreditations: Array.isArray(data.accreditations) ? data.accreditations : null,
        reviews: Array.isArray(data.reviews) ? data.reviews : null,
        aiReceptionist: {
          tone: data.aiReceptionist?.tone || '',
          emergencyFeeGbp: data.aiReceptionist?.emergencyFeeGbp ?? null,
          hours: data.aiReceptionist?.hours || '',
          greeting: data.aiReceptionist?.greeting || '',
        },
        sections: {
          emergencyBanner: undefined,
          trustBar: true,
          services: true,
          coverage: true,
          reviews: true,
          faq: true,
          aiChat: true,
        },
      });
      setLeftTab('customize');
    }

    loadProspectSlug();
    return () => {
      active = false;
    };
  }, [slugParam, templateParam]);

  const filteredTemplates = useMemo(
    () =>
      filterTemplates({
        query: searchQuery,
        category: selectedCategory,
        archetype: selectedArchetype,
      }),
    [searchQuery, selectedCategory, selectedArchetype]
  );

  // Merged live preview config (used for Blueprint Code & Test AI Agent)
  const mergedLive = useMemo(
    () => mergeTemplateWithCustomization(selectedTemplate, customization),
    [selectedTemplate, customization]
  );

  const blueprintPayload = useMemo(
    () => ({
      schemaVersion: '1.0',
      currency: 'GBP',
      templateId: selectedTemplate.id,
      templateName: selectedTemplate.name,
      category: selectedTemplate.categoryName,
      archetype: selectedTemplate.archetypeName,
      slug: loadedSlug || selectedTemplate.slug,
      businessName: mergedLive.business.businessName,
      trade: mergedLive.business.trade,
      city: mergedLive.business.city,
      postcodeArea: mergedLive.business.postcodeArea,
      phone: mergedLive.business.phone,
      whatsapp: mergedLive.business.whatsapp,
      email: mergedLive.business.email,
      customizations: {
        accentColor: mergedLive.palette.accent,
        heroHeadline: mergedLive.business.heroHeadline,
        heroSubheadline: mergedLive.business.heroSubheadline,
        tagline: mergedLive.business.tagline,
        sections: mergedLive.sections,
        services: mergedLive.business.services.map((s) => ({
          name: s.name,
          priceGbp: s.priceGbp,
          priceLabel: s.priceLabel,
        })),
      },
      aiConfig: {
        agentName: mergedLive.business.aiReceptionist.agentName,
        tone: mergedLive.business.aiReceptionist.tone,
        emergencyFeeGbp: mergedLive.business.aiReceptionist.emergencyFeeGbp,
        hours: mergedLive.business.aiReceptionist.hours,
        greeting: mergedLive.business.aiReceptionist.greeting,
      },
    }),
    [selectedTemplate, loadedSlug, mergedLive]
  );

  const blueprintJsonString = useMemo(
    () => JSON.stringify(blueprintPayload, null, 2),
    [blueprintPayload]
  );

  const handleSelectTemplate = (tpl) => {
    setSelectedTemplateId(tpl.id);
    // If user switches to a different trade vertical, clear custom service/headline overrides so new trade's realistic services show
    if (tpl.categoryId !== selectedTemplate.categoryId) {
      setCustomization((prev) => ({
        ...prev,
        heroHeadline: '',
        heroSubheadline: '',
        services: null,
        accreditations: null,
        reviews: null,
        aiReceptionist: { ...prev.aiReceptionist, greeting: '', emergencyFeeGbp: null },
      }));
    }
  };

  const handleApplyPrompt = (e) => {
    e?.preventDefault();
    if (!visionPrompt.trim()) return;
    const parsed = parseVisionPrompt(visionPrompt, selectedTemplate);
    handleSelectTemplate(parsed.targetTemplate);
    setCustomization((prev) => ({
      ...prev,
      ...(parsed.customUpdates.city ? { city: parsed.customUpdates.city } : {}),
      ...(parsed.customUpdates.postcodeArea ? { postcodeArea: parsed.customUpdates.postcodeArea } : {}),
      ...(parsed.customUpdates.accentColor ? { accentColor: parsed.customUpdates.accentColor } : {}),
      aiReceptionist: {
        ...prev.aiReceptionist,
        ...(parsed.customUpdates.aiTone ? { tone: parsed.customUpdates.aiTone } : {}),
      },
      sections: {
        ...prev.sections,
        ...parsed.sectionUpdates,
      },
    }));
    setPromptFeedback(parsed.summary);
  };

  const handleResetCustomizations = () => {
    setLoadedSlug(null);
    setCustomization({
      businessName: '',
      city: '',
      postcodeArea: '',
      phone: '',
      whatsapp: '',
      email: '',
      tagline: '',
      heroHeadline: '',
      heroSubheadline: '',
      accentColor: '',
      services: null,
      accreditations: null,
      reviews: null,
      aiReceptionist: { tone: '', emergencyFeeGbp: null, hours: '', greeting: '' },
      sections: {
        emergencyBanner: undefined,
        trustBar: true,
        services: true,
        coverage: true,
        reviews: true,
        faq: true,
        aiChat: true,
      },
    });
    setPromptFeedback('Reset to template defaults');
    if (slugParam) {
      setSearchParams({});
    }
  };

  const activeServicesForEdit = customization.services || selectedTemplate.services;

  const handleUpdateService = (index, field, value) => {
    const next = activeServicesForEdit.map((svc, i) => {
      if (i !== index) return svc;
      if (field === 'priceGbp') {
        const numeric = Number(value) || 0;
        return { ...svc, priceGbp: numeric, priceLabel: `From £${numeric}` };
      }
      return { ...svc, [field]: value };
    });
    setCustomization((prev) => ({ ...prev, services: next }));
  };

  const handleAddService = () => {
    const next = [
      ...activeServicesForEdit,
      {
        name: 'Custom Trade Service',
        priceGbp: 120,
        priceLabel: 'From £120',
        duration: 'Same/Next Day',
        description: 'Transparent fixed GBP quote provided upfront before work begins.',
        emergency: false,
      },
    ];
    setCustomization((prev) => ({ ...prev, services: next }));
  };

  const handleRemoveService = (index) => {
    if (activeServicesForEdit.length <= 1) return;
    const next = activeServicesForEdit.filter((_, i) => i !== index);
    setCustomization((prev) => ({ ...prev, services: next }));
  };

  const handleCopyBlueprint = async () => {
    try {
      await navigator.clipboard.writeText(blueprintJsonString);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadBlueprint = () => {
    const blob = new Blob([blueprintJsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${blueprintPayload.slug || selectedTemplate.id}-blueprint.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitBuildBrief = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    const receiptId = createReceiptId();
    const monthlyGbp = selectedPlan === 'growth' ? 249 : 149;

    const submissionRecord = {
      id: receiptId,
      receiptId,
      templateId: selectedTemplate.id,
      templateName: selectedTemplate.name,
      businessName: mergedLive.business.businessName,
      city: mergedLive.business.city,
      postcodeArea: mergedLive.business.postcodeArea,
      trade: mergedLive.business.trade,
      ownerName: ownerName.trim() || 'Trade Owner',
      ownerEmail: ownerEmail.trim(),
      ownerWhatsapp: ownerWhatsapp.trim() || mergedLive.business.whatsapp,
      plan: selectedPlan,
      monthlyGbp,
      currency: 'GBP',
      notes: buildNotes.trim(),
      customizations: blueprintPayload.customizations,
      aiConfig: blueprintPayload.aiConfig,
      status: 'new',
      createdAt: new Date().toISOString(),
    };

    // Always persist to localStorage so /ops Browser Offline Mode sees it immediately
    try {
      const existing = JSON.parse(localStorage.getItem(LOCAL_SUBMISSIONS_KEY) || '[]');
      const updated = [submissionRecord, ...(Array.isArray(existing) ? existing : [])];
      localStorage.setItem(LOCAL_SUBMISSIONS_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors
    }

    // Attempt live backend POST to http://localhost:4310/api/submissions
    let deliveryMode = 'Local Browser Storage';
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(`${MONITOR_API_BASE}/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(submissionRecord),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        deliveryMode = 'AI Vanguard Ops Server (:4310)';
      }
    } catch {
      // Graceful offline fallback already saved to localStorage
    }

    setSubmitting(false);
    setReceipt({ ...submissionRecord, deliveryMode });
  };

  const triggerPaymentModal = () => {
    if (!onOpenBooking) return;
    const planKey = selectedPlan === 'growth' ? 'growth' : 'starter';
    onOpenBooking({
      tab: 'invoice',
      service: 'trades',
      plan: planKey,
      businessName: mergedLive.business.businessName,
      templateId: selectedTemplate.id,
      customNote: `Vision Studio Receipt ${receipt?.receiptId || 'DIRECT'} · ${selectedTemplate.name} (${
        mergedLive.business.city
      })${buildNotes ? ` · ${buildNotes}` : ''}`,
    });
  };

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-canvas text-fg">
      {/* Top Studio IDE Toolbar */}
      <header className="h-14 px-3 sm:px-4 border-b border-line bg-surface flex items-center justify-between gap-2 shrink-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-fg px-2 py-1.5 rounded-md border border-line hover:bg-surface-subtle transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">aivanguardd.com</span>
          </Link>

          <div className="h-5 w-px bg-line hidden sm:block" />

          <div className="min-w-0 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-accent/10 text-accent font-mono text-[11px] font-semibold shrink-0">
              <Sparkles className="w-3 h-3" />
              {selectedTemplate.id}
            </span>
            <div className="min-w-0 hidden md:block">
              <div className="text-xs font-semibold truncate">{mergedLive.business.businessName}</div>
              <div className="text-[10px] text-fg-muted truncate">
                {selectedTemplate.name} · {selectedTemplate.archetypeName}
              </div>
            </div>
          </div>
        </div>

        {/* Center Mode Tabs + Viewport Switcher */}
        <div className="flex items-center gap-2">
          <div className="flex items-center p-0.5 rounded-lg border border-line bg-surface-subtle">
            {[
              { id: 'preview', label: 'Live Preview', icon: Eye },
              { id: 'code', label: 'Blueprint Code', icon: Code2 },
              { id: 'agent', label: 'Test AI Agent', icon: Bot },
            ].map((mode) => {
              const Icon = mode.icon;
              const active = canvasMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setCanvasMode(mode.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors',
                    active
                      ? 'bg-surface text-fg shadow-sm'
                      : 'text-fg-muted hover:text-fg'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{mode.label}</span>
                </button>
              );
            })}
          </div>

          {canvasMode === 'preview' && (
            <div className="hidden xl:flex items-center p-0.5 rounded-lg border border-line bg-surface-subtle">
              {[
                { id: 'desktop', icon: Monitor, label: 'Desktop' },
                { id: 'tablet', icon: Tablet, label: 'Tablet' },
                { id: 'mobile', icon: Smartphone, label: 'Mobile' },
              ].map((vp) => {
                const Icon = vp.icon;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    title={vp.label}
                    onClick={() => setViewport(vp.id)}
                    className={cn(
                      'p-1.5 rounded-md transition-colors',
                      viewport === vp.id
                        ? 'bg-surface text-fg shadow-sm'
                        : 'text-fg-muted hover:text-fg'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLeftTab('submit')}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-md text-xs font-semibold bg-accent text-white hover:opacity-95 transition-opacity"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>Submit Build Brief (£149/mo)</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* LEFT SPLIT PANE */}
        <aside className="w-full lg:w-[400px] xl:w-[430px] border-b lg:border-b-0 lg:border-r border-line bg-surface flex flex-col shrink-0 max-h-[46vh] lg:max-h-none">
          {/* 3 Pane Tabs */}
          <div className="grid grid-cols-3 border-b border-line bg-surface-subtle/60 p-1 gap-1 shrink-0">
            {[
              { id: 'templates', label: 'Templates (150)', icon: LayoutGrid },
              { id: 'customize', label: 'Customize', icon: Sliders },
              { id: 'submit', label: 'Submit Build', icon: Send },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = leftTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLeftTab(tab.id)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold transition-colors',
                    active
                      ? 'bg-surface text-fg border border-line shadow-sm'
                      : 'text-fg-muted hover:text-fg'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: TEMPLATES (150) */}
          {leftTab === 'templates' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="p-3 border-b border-line space-y-2.5 shrink-0">
                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search 150 templates (plumber, dark, roof, tpl-042)..."
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-md border border-line bg-canvas text-fg placeholder:text-fg-subtle outline-none focus:border-accent"
                  />
                </div>

                {/* Archetype Filter Select + Count */}
                <div className="flex items-center gap-2">
                  <select
                    value={selectedArchetype}
                    onChange={(e) => setSelectedArchetype(e.target.value)}
                    className="flex-1 text-xs px-2.5 py-1.5 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent"
                  >
                    <option value="all">All 10 Design Archetypes</option>
                    {DESIGN_ARCHETYPES.map((arch) => (
                      <option key={arch.id} value={arch.id}>
                        {arch.name}
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] font-mono text-fg-muted shrink-0">
                    {filteredTemplates.length}/150
                  </span>
                </div>

                {/* Category Filter Pills */}
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={cn(
                      'shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors',
                      selectedCategory === 'all'
                        ? 'bg-accent text-white border-accent'
                        : 'bg-canvas border-line text-fg-muted hover:text-fg'
                    )}
                  >
                    All Trades (15)
                  </button>
                  {TRADE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={cn(
                        'shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors',
                        selectedCategory === cat.id
                          ? 'bg-accent text-white border-accent'
                          : 'bg-canvas border-line text-fg-muted hover:text-fg'
                      )}
                    >
                      {cat.shortName}
                    </button>
                  ))}
                </div>
              </div>

              {/* Template Swatch Cards List */}
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {filteredTemplates.map((tpl) => {
                  const isSelected = tpl.id === selectedTemplate.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl)}
                      className={cn(
                        'w-full text-left p-3 rounded-lg border transition-all group',
                        isSelected
                          ? 'border-accent bg-accent/5 ring-1 ring-accent'
                          : 'border-line bg-canvas hover:border-line-strong'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-fg-muted">
                              {tpl.id}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-subtle text-fg-muted font-medium">
                              {tpl.shortCategory}
                            </span>
                            {tpl.isDark && (
                              <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-200 border border-zinc-700">
                                Dark
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-bold mt-1 truncate">{tpl.name}</div>
                        </div>

                        {/* Palette Mini Swatch Preview */}
                        <div className="flex items-center gap-0.5 p-1 rounded border border-line bg-surface shrink-0">
                          <span
                            className="w-3 h-3 rounded-sm"
                            style={{ backgroundColor: tpl.palette.heroBg }}
                            title="Hero background"
                          />
                          <span
                            className="w-3 h-3 rounded-sm"
                            style={{ backgroundColor: tpl.palette.accent }}
                            title="Primary accent"
                          />
                          <span
                            className="w-3 h-3 rounded-sm border border-black/10"
                            style={{ backgroundColor: tpl.palette.bg }}
                            title="Page background"
                          />
                        </div>
                      </div>

                      <p className="text-[11px] text-fg-muted line-clamp-2 leading-relaxed">
                        {tpl.description}
                      </p>

                      <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-fg-subtle">
                        <span>{tpl.shortArchetype}</span>
                        <span className={isSelected ? 'text-accent font-semibold' : ''}>
                          {isSelected ? '● Active in Canvas' : 'Click to preview →'}
                        </span>
                      </div>
                    </button>
                  );
                })}

                {filteredTemplates.length === 0 && (
                  <div className="p-8 text-center text-xs text-fg-muted">
                    No templates match that filter. Try clearing search or picking “All Trades”.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: CUSTOMIZE & PROMPT */}
          {leftTab === 'customize' && (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
              {/* Guided AI Vision Prompt Box */}
              <div className="p-3.5 rounded-lg border border-accent/30 bg-accent/5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-fg">
                    <Wand2 className="w-3.5 h-3.5 text-accent" />
                    <span>Guided Vision Prompt</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetCustomizations}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-fg-muted hover:text-fg"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Reset
                  </button>
                </div>

                <form onSubmit={handleApplyPrompt} className="space-y-2">
                  <textarea
                    rows={2}
                    value={visionPrompt}
                    onChange={(e) => setVisionPrompt(e.target.value)}
                    placeholder='e.g. "Make it dark industrial with 24/7 emergency callout banner for Leeds boiler repairs"'
                    className="w-full text-xs p-2.5 rounded-md border border-line bg-surface text-fg placeholder:text-fg-subtle outline-none focus:border-accent resize-none"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 px-3 rounded-md text-xs font-semibold bg-accent text-white hover:opacity-95 inline-flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Apply Vision Prompt to Canvas
                  </button>
                </form>

                <div className="flex flex-wrap gap-1">
                  {PROMPT_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setVisionPrompt(ex)}
                      className="text-[10px] text-left px-2 py-1 rounded border border-line bg-surface hover:border-accent text-fg-muted hover:text-fg transition-colors truncate max-w-full"
                    >
                      “{ex}”
                    </button>
                  ))}
                </div>

                {promptFeedback && (
                  <div className="text-[11px] font-mono text-accent flex items-center gap-1.5 pt-1">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{promptFeedback}</span>
                  </div>
                )}
              </div>

              {/* Business Details Inputs */}
              <div className="space-y-3">
                <div className="text-[11px] font-mono uppercase tracking-wider text-fg-muted font-semibold">
                  Business Profile
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-fg-muted mb-1">
                    Business Name
                  </label>
                  <input
                    type="text"
                    value={customization.businessName}
                    onChange={(e) =>
                      setCustomization((prev) => ({ ...prev, businessName: e.target.value }))
                    }
                    placeholder={selectedTemplate.defaultBusiness.businessName}
                    className="w-full text-xs px-3 py-2 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">
                      City / Town
                    </label>
                    <input
                      type="text"
                      value={customization.city}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, city: e.target.value }))
                      }
                      placeholder={selectedTemplate.defaultBusiness.city}
                      className="w-full text-xs px-3 py-2 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">
                      Postcodes Covered
                    </label>
                    <input
                      type="text"
                      value={customization.postcodeArea}
                      onChange={(e) =>
                        setCustomization((prev) => ({ ...prev, postcodeArea: e.target.value }))
                      }
                      placeholder={selectedTemplate.defaultBusiness.postcodeArea}
                      className="w-full text-xs px-3 py-2 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">
                      Phone / WhatsApp
                    </label>
                    <input
                      type="text"
                      value={customization.phone}
                      onChange={(e) =>
                        setCustomization((prev) => ({
                          ...prev,
                          phone: e.target.value,
                          whatsapp: e.target.value,
                        }))
                      }
                      placeholder={selectedTemplate.defaultBusiness.phone}
                      className="w-full text-xs px-3 py-2 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">
                      Emergency Fee (£ GBP)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={customization.aiReceptionist.emergencyFeeGbp ?? ''}
                      onChange={(e) =>
                        setCustomization((prev) => ({
                          ...prev,
                          aiReceptionist: {
                            ...prev.aiReceptionist,
                            emergencyFeeGbp: e.target.value ? Number(e.target.value) : null,
                          },
                        }))
                      }
                      placeholder={String(selectedTemplate.aiReceptionist.emergencyFeeGbp)}
                      className="w-full text-xs px-3 py-2 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-fg-muted mb-1">
                    Tagline / Guarantee Line
                  </label>
                  <input
                    type="text"
                    value={customization.tagline}
                    onChange={(e) =>
                      setCustomization((prev) => ({ ...prev, tagline: e.target.value }))
                    }
                    placeholder="Fixed GBP quotes upfront · Zero hidden callout fees"
                    className="w-full text-xs px-3 py-2 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-fg-muted mb-1">
                    Hero Headline Override
                  </label>
                  <input
                    type="text"
                    value={customization.heroHeadline}
                    onChange={(e) =>
                      setCustomization((prev) => ({ ...prev, heroHeadline: e.target.value }))
                    }
                    placeholder={mergedLive.business.heroHeadline}
                    className="w-full text-xs px-3 py-2 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Accent Color Override */}
              <div className="space-y-2.5 pt-2 border-t border-line">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-fg-muted font-semibold">
                    <Palette className="w-3.5 h-3.5" />
                    <span>Accent Color Override</span>
                  </div>
                  {customization.accentColor && (
                    <button
                      type="button"
                      onClick={() => setCustomization((prev) => ({ ...prev, accentColor: '' }))}
                      className="text-[10px] text-accent hover:underline"
                    >
                      Use Template Default
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_SWATCHES.map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.label}
                      onClick={() =>
                        setCustomization((prev) => ({ ...prev, accentColor: swatch.hex }))
                      }
                      className={cn(
                        'w-6 h-6 rounded-full border-2 transition-transform hover:scale-110',
                        customization.accentColor === swatch.hex
                          ? 'border-fg scale-110'
                          : 'border-transparent'
                      )}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={customization.accentColor || selectedTemplate.palette.accent}
                    onChange={(e) =>
                      setCustomization((prev) => ({ ...prev, accentColor: e.target.value }))
                    }
                    title="Custom Hex Color"
                    className="w-7 h-7 rounded cursor-pointer border border-line bg-transparent"
                  />
                </div>
              </div>

              {/* AI Receptionist Tone */}
              <div className="space-y-2 pt-2 border-t border-line">
                <div className="text-[11px] font-mono uppercase tracking-wider text-fg-muted font-semibold">
                  AI Receptionist Tone
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {['urgent', 'friendly', 'technical', 'consultative', 'direct', 'commercial'].map(
                    (tone) => {
                      const active = (customization.aiReceptionist.tone || selectedTemplate.aiReceptionist.tone) === tone;
                      return (
                        <button
                          key={tone}
                          type="button"
                          onClick={() =>
                            setCustomization((prev) => ({
                              ...prev,
                              aiReceptionist: { ...prev.aiReceptionist, tone },
                            }))
                          }
                          className={cn(
                            'py-1.5 px-2 rounded text-[11px] font-medium capitalize border transition-colors',
                            active
                              ? 'border-accent bg-accent/10 text-accent font-semibold'
                              : 'border-line bg-canvas text-fg-muted hover:text-fg'
                          )}
                        >
                          {tone}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Services Quick Editor */}
              <div className="space-y-2.5 pt-2 border-t border-line">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-fg-muted font-semibold">
                    Services & GBP (£) Guide Rates
                  </div>
                  <button
                    type="button"
                    onClick={handleAddService}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
                  >
                    <Plus className="w-3 h-3" />
                    Add Service
                  </button>
                </div>

                <div className="space-y-2">
                  {activeServicesForEdit.slice(0, 8).map((svc, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={svc.name}
                        onChange={(e) => handleUpdateService(idx, 'name', e.target.value)}
                        className="flex-1 text-xs px-2.5 py-1.5 rounded border border-line bg-canvas text-fg outline-none focus:border-accent"
                      />
                      <div className="relative w-20 shrink-0">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs font-mono text-fg-muted">
                          £
                        </span>
                        <input
                          type="number"
                          value={svc.priceGbp}
                          onChange={(e) => handleUpdateService(idx, 'priceGbp', e.target.value)}
                          className="w-full pl-5 pr-1.5 py-1.5 text-xs font-mono rounded border border-line bg-canvas text-fg outline-none focus:border-accent"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveService(idx)}
                        aria-label="Remove service"
                        className="p-1.5 text-fg-subtle hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section Toggles */}
              <div className="space-y-2 pt-2 border-t border-line pb-4">
                <div className="text-[11px] font-mono uppercase tracking-wider text-fg-muted font-semibold">
                  Section Visibility
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { key: 'emergencyBanner', label: 'Emergency Banner' },
                    { key: 'trustBar', label: 'Accreditations Bar' },
                    { key: 'services', label: 'Services & £ Rates' },
                    { key: 'coverage', label: 'Postcode Coverage' },
                    { key: 'reviews', label: 'Local Reviews' },
                    { key: 'faq', label: 'Trade FAQs' },
                    { key: 'aiChat', label: '24/7 AI Chat Widget' },
                  ].map((item) => {
                    const checked = mergedLive.sections[item.key];
                    return (
                      <label
                        key={item.key}
                        className="flex items-center gap-2 p-2 rounded border border-line bg-canvas cursor-pointer text-xs select-none"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(checked)}
                          onChange={(e) =>
                            setCustomization((prev) => ({
                              ...prev,
                              sections: { ...prev.sections, [item.key]: e.target.checked },
                            }))
                          }
                          className="accent-teal-600 rounded"
                        />
                        <span className="truncate">{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SUBMIT BUILD BRIEF */}
          {leftTab === 'submit' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {receipt ? (
                <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-4">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-bold text-fg">Build Blueprint Submitted!</div>
                      <div className="text-xs text-fg-muted mt-0.5">
                        Delivered via <span className="font-mono">{receipt.deliveryMode}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-surface border border-line text-xs space-y-1.5 font-mono">
                    <div className="flex justify-between">
                      <span className="text-fg-muted">Receipt ID:</span>
                      <span className="font-bold text-accent">{receipt.receiptId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-fg-muted">Template:</span>
                      <span>{receipt.templateId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-fg-muted">Business:</span>
                      <span className="truncate max-w-[180px]">{receipt.businessName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-fg-muted">Selected Tier:</span>
                      <span className="font-bold">£{receipt.monthlyGbp}/mo GBP</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={triggerPaymentModal}
                      className="w-full py-2.5 px-4 rounded-lg text-xs font-bold bg-accent text-white hover:opacity-95 transition-opacity"
                    >
                      Pay via Bank Transfer Invoice / Skrill (£{receipt.monthlyGbp}/mo)
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadBlueprint}
                      className="w-full py-2 px-4 rounded-lg text-xs font-semibold border border-line bg-surface hover:bg-surface-subtle inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Blueprint JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceipt(null)}
                      className="w-full py-1.5 text-[11px] text-fg-muted hover:text-fg"
                    >
                      Edit or Submit Another Brief
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitBuildBrief} className="space-y-4">
                  <div>
                    <div className="text-sm font-bold">Submit Your Live Vision Blueprint</div>
                    <p className="text-xs text-fg-muted mt-1 leading-relaxed">
                      We launch your exact customized site + 24/7 Web & WhatsApp AI Receptionist on
                      your domain in 48 hours. £0 setup fee promo.
                    </p>
                  </div>

                  {/* Active Blueprint Summary */}
                  <div className="p-3 rounded-lg border border-line bg-canvas text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-fg-muted">Selected Template:</span>
                      <span className="font-mono font-semibold text-accent">
                        {selectedTemplate.id} · {selectedTemplate.shortArchetype}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-fg-muted">Trade & Area:</span>
                      <span className="font-medium truncate max-w-[200px]">
                        {mergedLive.business.businessName} ({mergedLive.business.city})
                      </span>
                    </div>
                  </div>

                  {/* Tier Selection */}
                  <div className="space-y-2">
                    <label className="block text-[11px] font-mono uppercase tracking-wider text-fg-muted font-semibold">
                      Choose Monthly Tier (GBP £)
                    </label>
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPlan('starter')}
                        className={cn(
                          'p-3 rounded-lg border text-left transition-all',
                          selectedPlan === 'starter'
                            ? 'border-accent bg-accent/5 ring-1 ring-accent'
                            : 'border-line bg-canvas hover:border-line-strong'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">Starter — Trades Website + 24/7 AI</span>
                          <span className="font-mono text-xs font-extrabold text-accent">£149/mo</span>
                        </div>
                        <p className="text-[11px] text-fg-muted mt-1">
                          Custom trade website, 24/7 Web & WhatsApp AI Receptionist, missed-job lead
                          capture, £0 setup promo.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedPlan('growth')}
                        className={cn(
                          'p-3 rounded-lg border text-left transition-all',
                          selectedPlan === 'growth'
                            ? 'border-accent bg-accent/5 ring-1 ring-accent'
                            : 'border-line bg-canvas hover:border-line-strong'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">Growth — Full AI Booking + Reviews</span>
                          <span className="font-mono text-xs font-extrabold text-accent">£249/mo</span>
                        </div>
                        <p className="text-[11px] text-fg-muted mt-1">
                          Everything in Starter + Automated Calendar Booking, Voice-Note Replies &
                          Google Review Booster.
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Owner Contact Inputs */}
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-fg-muted mb-1">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="e.g. Dave Thompson"
                        className="w-full text-xs px-3 py-2 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-fg-muted mb-1">
                        Email Address (for GBP Invoice & Domain Setup) *
                      </label>
                      <input
                        type="email"
                        required
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        placeholder="dave@yourtrade.co.uk"
                        className="w-full text-xs px-3 py-2 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-fg-muted mb-1">
                        WhatsApp / Mobile Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={ownerWhatsapp}
                        onChange={(e) => setOwnerWhatsapp(e.target.value)}
                        placeholder="+44 7700 900123"
                        className="w-full text-xs px-3 py-2 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-fg-muted mb-1">
                        Custom Domain or Extra Notes (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={buildNotes}
                        onChange={(e) => setBuildNotes(e.target.value)}
                        placeholder="Existing domain, logo colours, Gas Safe/NICEIC number, or special areas..."
                        className="w-full text-xs p-2.5 rounded-md border border-line bg-canvas text-fg outline-none focus:border-accent resize-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-lg text-xs font-bold bg-accent text-white hover:opacity-95 disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  >
                    <Rocket className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'Packaging Blueprint...'
                        : `Submit Build Brief (£${selectedPlan === 'growth' ? 249 : 149}/mo)`}
                    </span>
                  </button>

                  {onOpenBooking && (
                    <button
                      type="button"
                      onClick={triggerPaymentModal}
                      className="w-full py-2 px-3 rounded-lg text-xs font-semibold border border-line bg-canvas hover:bg-surface-subtle text-fg-muted hover:text-fg"
                    >
                      Skip Directly to Bank Transfer Invoice / Skrill →
                    </button>
                  )}
                </form>
              )}
            </div>
          )}
        </aside>

        {/* RIGHT CANVAS AREA */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-surface-subtle/70 overflow-hidden">
          {/* MODE 1: LIVE PREVIEW */}
          {canvasMode === 'preview' && (
            <div className="flex-1 overflow-auto p-2 sm:p-4 flex justify-center items-start">
              <div
                className={cn(
                  'bg-surface border border-line shadow-2xl overflow-hidden transition-all duration-300 flex flex-col',
                  viewport === 'desktop'
                    ? 'w-full rounded-xl'
                    : viewport === 'tablet'
                    ? 'w-[768px] max-w-full rounded-2xl ring-4 ring-zinc-800/15'
                    : 'w-[390px] max-w-full rounded-[28px] ring-8 ring-zinc-900/20'
                )}
              >
                {/* Simulated Browser Chrome Bar */}
                <div className="h-9 px-3 border-b border-line bg-surface-subtle flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-400/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
                  </div>
                  <div className="px-3 py-0.5 rounded bg-surface border border-line text-[11px] font-mono text-fg-muted truncate max-w-[320px]">
                    https://aivanguardd.com/sites/{blueprintPayload.slug}
                  </div>
                  <span className="text-[10px] font-mono text-fg-subtle uppercase hidden sm:inline">
                    {viewport}
                  </span>
                </div>

                {/* Live Rendered Website */}
                <div className="w-full overflow-y-auto max-h-[calc(100vh-124px)]">
                  <TradeSiteCanvas
                    template={selectedTemplate}
                    customization={customization}
                    embeddedInStudio={true}
                    compactViewport={viewport === 'mobile'}
                  />
                </div>
              </div>
            </div>
          )}

          {/* MODE 2: BLUEPRINT CODE */}
          {canvasMode === 'code' && (
            <div className="flex-1 flex flex-col min-h-0 p-4 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 shrink-0">
                <div>
                  <h2 className="text-sm font-bold font-mono">
                    {blueprintPayload.slug}.json · Live Build Blueprint
                  </h2>
                  <p className="text-xs text-fg-muted">
                    Exact JSON manifest sent to AI Vanguard Ops & Preview Engine (`/sites/:slug`).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyBlueprint}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-line bg-surface text-xs font-semibold hover:bg-surface-subtle"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCode ? 'Copied!' : 'Copy JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadBlueprint}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-semibold hover:opacity-95"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .json
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto rounded-xl border border-zinc-800 bg-[#0B0D12] text-zinc-100 p-4 font-mono text-xs leading-relaxed">
                <pre>{blueprintJsonString}</pre>
              </div>
            </div>
          )}

          {/* MODE 3: TEST AI AGENT */}
          {canvasMode === 'agent' && (
            <div className="flex-1 min-h-0 p-4 overflow-auto">
              <div className="max-w-5xl mx-auto grid lg:grid-cols-12 gap-4 h-full min-h-[540px]">
                <div className="lg:col-span-7 h-[560px] lg:h-full">
                  <TradeChatWidget
                    business={mergedLive.business}
                    palette={mergedLive.palette}
                    mode="embedded"
                    onLeadCaptured={(ctx) =>
                      setCapturedLeads((prev) => [
                        { ...ctx, timestamp: new Date().toLocaleTimeString() },
                        ...prev,
                      ])
                    }
                  />
                </div>

                <div className="lg:col-span-5 flex flex-col gap-4">
                  <div className="p-4 rounded-xl border border-line bg-surface space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider font-mono text-accent">
                        Active AI Receptionist Config
                      </span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        Live Sandbox
                      </span>
                    </div>

                    <div className="text-xs space-y-2">
                      <div className="flex justify-between">
                        <span className="text-fg-muted">Business:</span>
                        <span className="font-semibold">{mergedLive.business.businessName}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-fg-muted">Coverage Area:</span>
                        <span className="font-mono">{mergedLive.business.postcodeArea}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-fg-muted">Tone Profile:</span>
                        <span className="capitalize font-semibold">
                          {mergedLive.business.aiReceptionist.tone}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-fg-muted">Emergency Fee:</span>
                        <span className="font-mono font-bold">
                          £{mergedLive.business.aiReceptionist.emergencyFeeGbp} GBP
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-fg-muted pt-2 border-t border-line leading-relaxed">
                      Try typing an emergency (e.g. “No hot water in M20, urgent today”), ask for a
                      service quote, or tap a time slot to see how leads are structured for WhatsApp
                      dispatch.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-line bg-surface flex-1 flex flex-col">
                    <div className="text-xs font-bold mb-2">
                      Captured Lead & Owner WhatsApp Alerts ({capturedLeads.length})
                    </div>
                    {capturedLeads.length === 0 ? (
                      <div className="flex-1 flex items-center justify-center text-center p-4 text-xs text-fg-muted border border-dashed border-line rounded-lg">
                        Reserve a slot or enter a mobile number in the chat on the left to preview
                        the instant owner dispatch alert.
                      </div>
                    ) : (
                      <div className="space-y-2 overflow-y-auto max-h-[260px]">
                        {capturedLeads.map((lead, i) => (
                          <div
                            key={`${lead.bookingRef || i}-${lead.timestamp}`}
                            className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 text-xs space-y-1 font-mono"
                          >
                            <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400">
                              <span>{lead.bookingRef || 'NEW-LEAD'}</span>
                              <span>{lead.timestamp}</span>
                            </div>
                            <div>Urgency: {lead.urgency}</div>
                            {lead.postcode && <div>Postcode: {lead.postcode}</div>}
                            {lead.selectedSlot && <div>Slot: {lead.selectedSlot}</div>}
                            {lead.estimatedGbp && <div>Est. Value: £{lead.estimatedGbp} GBP</div>}
                            {lead.phone && <div>Caller: {lead.phone}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
