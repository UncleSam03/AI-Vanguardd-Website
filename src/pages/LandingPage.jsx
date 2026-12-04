import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronDown,
  PhoneMissed,
  Sparkles,
  Wrench,
  FileSpreadsheet,
  ExternalLink,
  MessageSquare,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import CsvDropzone from '../components/CsvDropzone';
import { EChart, getChartThemeTokens } from '../components/ui/EChart';
import { useTheme } from '../context/ThemeContext';
import { OFFER_CONFIG } from '../config/offer';
import { SAMPLE_DATASETS } from '../data/sampleDatasets';
import {
  parseCsvText,
  analyzeDataset,
  buildTimeSeriesData,
  buildCategoryAggregation,
  computeKpiMetric,
} from '../utils/csvAnalyzer';
import { cn } from '../lib/cn';

const WORKBENCH_METRICS = [
  { id: 'Revenue', label: 'Revenue', prefix: '£' },
  { id: 'Units Sold', label: 'Units', prefix: '' },
];

const BREAKDOWN_DIMENSIONS = [
  { id: 'Region', label: 'Region' },
  { id: 'Product Category', label: 'Category' },
  { id: 'Channel', label: 'Channel' },
];

function formatCompactGbp(val) {
  if (val >= 1000) {
    return `£${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k`;
  }
  return `£${Math.round(val)}`;
}

function formatGbpWhole(val) {
  return `£${Math.round(val).toLocaleString('en-GB')}`;
}

export default function LandingPage({ onOpenBooking }) {
  const navigate = useNavigate();
  const { isDark } = useTheme();

  const [openFaq, setOpenFaq] = useState(0);
  const [heroWorkbench, setHeroWorkbench] = useState('csv'); // 'csv' | 'trades'
  const [heroMetric, setHeroMetric] = useState('Revenue');
  const [breakdownDim, setBreakdownDim] = useState('Region');

  // Interactive Missed-Call Leak Calculator (GBP £)
  const [missedPerWeek, setMissedPerWeek] = useState(5);
  const [avgJobGbp, setAvgJobGbp] = useState(340);
  const [closeRatePct, setCloseRatePct] = useState(45);

  const leakStats = useMemo(() => {
    const monthlyEnquiries = missedPerWeek * 4.33;
    const lostJobsMonthly = monthlyEnquiries * (closeRatePct / 100);
    const monthlyLeak = lostJobsMonthly * avgJobGbp;
    const annualLeak = monthlyLeak * 12;
    const starterCost = OFFER_CONFIG.trades.tiers.starter.priceGbp;
    const roiMultiple = monthlyLeak / starterCost;
    return {
      lostJobsMonthly: lostJobsMonthly.toFixed(1),
      monthlyLeak,
      annualLeak,
      roiMultiple: roiMultiple.toFixed(1),
    };
  }, [missedPerWeek, avgJobGbp, closeRatePct]);

  const sample = SAMPLE_DATASETS[0];

  // Parse the real sample CSV once for both the hero workbench and before/after proof
  const dataset = useMemo(() => {
    const parsed = parseCsvText(sample.csv);
    const schema = analyzeDataset(parsed.rows, parsed.headers);
    const revKpi = computeKpiMetric(parsed.rows, 'Revenue', 'sum', schema);
    const unitsKpi = computeKpiMetric(parsed.rows, 'Units Sold', 'sum', schema);
    const marginKpi = computeKpiMetric(parsed.rows, 'Gross Margin', 'avg', schema);
    const topRegion = computeKpiMetric(parsed.rows, 'Region', 'top_category', schema);
    const revTrend = buildTimeSeriesData(parsed.rows, 'Order Date', 'Revenue', 'sum', 'week');
    const unitsTrend = buildTimeSeriesData(parsed.rows, 'Order Date', 'Units Sold', 'sum', 'week');
    const rawLines = sample.csv.trim().split('\n').slice(0, 10);

    return {
      rows: parsed.rows,
      headers: parsed.headers,
      schema,
      revDisplayGbp: String(revKpi.display || '').replace(/\$/g, '£'),
      unitsKpi,
      marginKpi,
      topRegion,
      trends: {
        Revenue: revTrend.data,
        'Units Sold': unitsTrend.data,
      },
      breakdowns: {
        Region: buildCategoryAggregation(parsed.rows, 'Region', 'Revenue', 'sum', 6),
        'Product Category': buildCategoryAggregation(parsed.rows, 'Product Category', 'Revenue', 'sum', 6),
        Channel: buildCategoryAggregation(parsed.rows, 'Channel', 'Revenue', 'sum', 6),
      },
      rawLines,
    };
  }, [sample]);

  const tokens = useMemo(() => getChartThemeTokens(isDark), [isDark]);

  // Hero interactive ECharts time-series option (GBP £)
  const heroChartOption = useMemo(() => {
    const seriesData = dataset.trends[heroMetric] || [];
    const isCurrency = heroMetric === 'Revenue';

    return {
      animationDuration: 360,
      grid: { top: 14, right: 12, bottom: 26, left: 48 },
      tooltip: {
        ...tokens.tooltip,
        trigger: 'axis',
        axisPointer: {
          type: 'line',
          lineStyle: { color: tokens.borderStrong, width: 1, type: 'solid' },
        },
        formatter: (params) => {
          const item = params?.[0];
          if (!item) return '';
          const formatted = isCurrency
            ? `£${Number(item.value).toLocaleString('en-GB')}`
            : `${Number(item.value).toLocaleString('en-GB')} units`;
          return `<div style="font-family:${tokens.fontFamily};font-size:11px;color:${tokens.fgMuted};margin-bottom:2px;">Week of ${item.axisValue}</div>
                  <div style="font-family:${tokens.monoFontFamily};font-size:13px;font-weight:600;color:${tokens.fg};">${formatted}</div>`;
        },
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: seriesData.map((d) => d.label),
        axisLine: tokens.axisLineStyle,
        axisTick: { show: false },
        axisLabel: {
          ...tokens.axisLabelStyle,
          interval: 2,
          margin: 10,
        },
      },
      yAxis: {
        type: 'value',
        splitNumber: 4,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: tokens.splitLine,
        axisLabel: {
          ...tokens.axisLabelStyle,
          formatter: (val) => (isCurrency ? formatCompactGbp(val) : `${val}`),
        },
      },
      series: [
        {
          name: heroMetric,
          type: 'line',
          smooth: false,
          symbol: 'circle',
          symbolSize: 5,
          showSymbol: false,
          lineStyle: {
            color: tokens.accent,
            width: 2,
          },
          itemStyle: {
            color: tokens.accent,
            borderColor: tokens.surface,
            borderWidth: 1.5,
          },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: isDark ? 'rgba(20, 184, 166, 0.22)' : 'rgba(15, 118, 110, 0.14)' },
                { offset: 1, color: isDark ? 'rgba(20, 184, 166, 0.01)' : 'rgba(15, 118, 110, 0.01)' },
              ],
            },
          },
          data: seriesData.map((d) => d.value),
        },
      ],
    };
  }, [dataset.trends, heroMetric, isDark, tokens]);

  // Before -> After interactive regional/category/channel ECharts bar option (GBP £)
  const comparisonChartOption = useMemo(() => {
    const items = [...(dataset.breakdowns[breakdownDim] || [])].reverse();
    const total = items.reduce((acc, d) => acc + d.value, 0) || 1;

    return {
      animationDuration: 340,
      grid: { top: 8, right: 64, bottom: 16, left: 108 },
      tooltip: {
        ...tokens.tooltip,
        trigger: 'axis',
        axisPointer: { type: 'none' },
        formatter: (params) => {
          const item = params?.[0];
          if (!item) return '';
          const val = Number(item.value);
          const pct = ((val / total) * 100).toFixed(1);
          return `<div style="font-family:${tokens.fontFamily};font-size:11px;color:${tokens.fgMuted};margin-bottom:2px;">${item.name}</div>
                  <div style="font-family:${tokens.monoFontFamily};font-size:13px;font-weight:600;color:${tokens.fg};">£${val.toLocaleString('en-GB')} <span style="font-weight:400;color:${tokens.fgMuted};">(${pct}%)</span></div>`;
        },
      },
      xAxis: {
        type: 'value',
        show: false,
      },
      yAxis: {
        type: 'category',
        data: items.map((d) => d.name),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: tokens.fg,
          fontFamily: tokens.fontFamily,
          fontSize: 12,
          margin: 12,
        },
      },
      series: [
        {
          type: 'bar',
          barWidth: 18,
          data: items.map((d, idx) => ({
            value: d.value,
            itemStyle: {
              color: idx === items.length - 1 ? tokens.accent : isDark ? '#3F3F46' : '#D4D4D8',
              borderRadius: [0, 3, 3, 0],
            },
          })),
          label: {
            show: true,
            position: 'right',
            distance: 8,
            color: tokens.fgMuted,
            fontFamily: tokens.monoFontFamily,
            fontSize: 11,
            formatter: (params) => `£${(Number(params.value) / 1000).toFixed(1)}k`,
          },
        },
      ],
    };
  }, [breakdownDim, dataset.breakdowns, isDark, tokens]);

  // Instant handoff: dropping any CSV or clicking a sample on `/` opens `/app` already rendered
  const handleInstantHandoff = (payload) => {
    navigate('/app', { state: { incomingCsv: payload } });
  };

  const { brand, offer, trades, demo, faqs, contact } = OFFER_CONFIG;

  return (
    <div className="min-h-screen bg-canvas text-fg">
      {/* ASYMMETRIC DUAL-SERVICE ABOVE-THE-FOLD HERO */}
      <section className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
          <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-10">
            {/* Left Column: Dual-Service Editorial Headline + Overview Cards */}
            <div className="lg:col-span-6">
              <div className="flex items-center gap-2.5 font-mono text-xs text-fg-subtle">
                <span className="inline-block h-px w-5 bg-accent" aria-hidden="true" />
                <span>AI Vanguard (aivanguardd.com) · Dual-Service Studio · GBP (£)</span>
              </div>

              <h1 className="mt-4 font-serif text-4xl leading-[1.06] tracking-tight text-fg sm:text-5xl lg:text-[54px]">
                Turn raw CSVs into dashboards — or{' '}
                <span className="italic">missed trade calls</span> into booked jobs.
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-fg-muted sm:text-[15px]">
                Two fixed-scope systems priced cleanly in British Pounds (£): a{' '}
                <span className="font-medium text-fg">£160 flat 48-hour CSV Dashboard Sprint</span>{' '}
                for operations teams, and{' '}
                <span className="font-medium text-fg">
                  AI Vanguard Trades (£149/mo)
                </span>{' '}
                — live trade websites with 24/7 Web &amp; WhatsApp AI Receptionists across 150
                customizable templates.
              </p>

              {/* Crisp Dual-Service Overview / Switcher Cards Above the Fold */}
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {/* Card 01: CSV Sprint */}
                <div
                  onClick={() => setHeroWorkbench('csv')}
                  className={cn(
                    'flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition-colors',
                    heroWorkbench === 'csv'
                      ? 'border-fg bg-surface'
                      : 'border-line bg-surface/60 hover:border-line-strong'
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-accent">
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        Service 01
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-fg">
                        {offer.priceFormatted} flat
                      </span>
                    </div>
                    <h2 className="mt-2 text-sm font-semibold text-fg">
                      48-Hour CSV Dashboard Sprint
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-fg-muted">
                      Branded Vercel dashboard from your CSV. £0/mo hosting &amp; 100% browser-local
                      privacy.
                    </p>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenBooking({ tab: 'preview', service: 'csv' });
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-fg px-2.5 py-1.5 text-[11px] font-medium text-canvas transition-opacity hover:opacity-90"
                      >
                        Free 3-Chart Preview
                        <ArrowRight className="h-3 w-3" />
                      </button>
                      <Link
                        to="/demo"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[11px] font-medium text-fg transition-colors hover:border-line-strong"
                      >
                        Try Live Demo
                      </Link>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenBooking({ tab: 'invoice', service: 'csv' });
                      }}
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-fg-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
                    >
                      Or book 48h Sprint ({offer.priceFormatted} flat)
                    </button>
                  </div>
                </div>

                {/* Card 02: AI Vanguard Trades */}
                <div
                  onClick={() => setHeroWorkbench('trades')}
                  className={cn(
                    'flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition-colors',
                    heroWorkbench === 'trades'
                      ? 'border-fg bg-surface'
                      : 'border-line bg-surface/60 hover:border-line-strong'
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-accent">
                        <Wrench className="h-3.5 w-3.5" />
                        Service 02
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-fg">
                        £149/mo
                      </span>
                    </div>
                    <h2 className="mt-2 text-sm font-semibold text-fg">
                      Trades Website + 24/7 AI Receptionist
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-fg-muted">
                      For UK &amp; EU plumbers, sparkies &amp; roofers. 150-template Vision Studio ·
                      £0 setup promo.
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Link
                      to="/studio"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 rounded-md bg-fg px-2.5 py-1.5 text-[11px] font-medium text-canvas transition-opacity hover:opacity-90"
                    >
                      150 Templates
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                    <Link
                      to="/trades"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[11px] font-medium text-fg transition-colors hover:border-line-strong"
                    >
                      Test AI Bot
                    </Link>
                  </div>
                </div>
              </div>

              {/* Zero-Risk Guarantee Micro-Strip */}
              <div className="mt-5 flex items-start gap-2 rounded-lg border border-line bg-surface/70 px-3.5 py-2.5 text-xs text-fg-muted">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                <p className="leading-relaxed">
                  <span className="font-medium text-fg">48-Hour Delivery Guarantee: </span>
                  {offer.guarantee}
                </p>
              </div>

              {/* Hairline 4-Stat Ledger Strip */}
              <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 sm:grid-cols-4">
                {[
                  { value: '£160', label: 'CSV Sprint Flat' },
                  { value: '£0/mo', label: 'CSV Hosting' },
                  { value: '150', label: 'Trade Templates' },
                  { value: '24/7', label: 'AI Receptionist' },
                ].map((stat) => (
                  <div key={stat.label}>
                    <dt className="text-[11px] text-fg-subtle">{stat.label}</dt>
                    <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-fg">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Right Column: Dual-Mode Interactive Workbench (Live CSV ECharts + Live Trade AI Preview) */}
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-xl border border-line bg-surface">
                {/* Workbench Mode Switcher Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle/60 px-4 py-2.5">
                  <div
                    className="inline-flex rounded-md border border-line bg-surface p-0.5"
                    role="tablist"
                    aria-label="Hero workbench preview"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={heroWorkbench === 'csv'}
                      onClick={() => setHeroWorkbench('csv')}
                      className={cn(
                        'rounded px-2.5 py-1 text-[11px] font-medium transition-colors',
                        heroWorkbench === 'csv'
                          ? 'bg-fg text-canvas'
                          : 'text-fg-muted hover:text-fg'
                      )}
                    >
                      01 · Live CSV Engine
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={heroWorkbench === 'trades'}
                      onClick={() => setHeroWorkbench('trades')}
                      className={cn(
                        'rounded px-2.5 py-1 text-[11px] font-medium transition-colors',
                        heroWorkbench === 'trades'
                          ? 'bg-fg text-canvas'
                          : 'text-fg-muted hover:text-fg'
                      )}
                    >
                      02 · Trades AI Receptionist
                    </button>
                  </div>

                  {heroWorkbench === 'csv' ? (
                    <div
                      className="inline-flex rounded-md border border-line bg-surface p-0.5"
                      role="group"
                      aria-label="Preview metric"
                    >
                      {WORKBENCH_METRICS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setHeroMetric(m.id)}
                          className={cn(
                            'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                            heroMetric === m.id
                              ? 'bg-fg text-canvas'
                              : 'text-fg-muted hover:text-fg'
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="font-mono text-[11px] text-accent">
                      Live Triage · 3.2s reply
                    </span>
                  )}
                </div>

                {heroWorkbench === 'csv' ? (
                  <>
                    {/* Hairline KPI Strip */}
                    <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
                      <div className="px-4 py-3">
                        <p className="text-[11px] text-fg-subtle">
                          {heroMetric === 'Revenue' ? 'Total Revenue' : 'Units Sold'}
                        </p>
                        <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-fg sm:text-lg">
                          {heroMetric === 'Revenue'
                            ? dataset.revDisplayGbp
                            : dataset.unitsKpi.display}
                        </p>
                      </div>
                      <div className="px-4 py-3">
                        <p className="text-[11px] text-fg-subtle">Avg Margin</p>
                        <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-fg sm:text-lg">
                          {dataset.marginKpi.display}
                        </p>
                      </div>
                      <div className="px-4 py-3">
                        <p className="text-[11px] text-fg-subtle">Top Region</p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-fg sm:text-base">
                          {dataset.topRegion.display}
                        </p>
                      </div>
                    </div>

                    {/* Live ECharts Canvas */}
                    <div className="px-4 pb-2 pt-4">
                      <div className="mb-1 flex items-baseline justify-between">
                        <p className="text-xs font-medium text-fg">
                          Weekly {heroMetric} ({sample.fileName})
                        </p>
                        <span className="font-mono text-[11px] text-fg-subtle">
                          {dataset.rows.length} rows · GBP (£)
                        </span>
                      </div>
                      <EChart
                        option={heroChartOption}
                        className="h-[220px] w-full sm:h-[240px]"
                      />
                    </div>

                    {/* Workbench Footer */}
                    <div className="flex items-center justify-between border-t border-line bg-surface-subtle/40 px-4 py-2.5">
                      <span className="font-mono text-[11px] text-fg-subtle">
                        Live sample · 100% browser-local
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleInstantHandoff({
                            csvText: sample.csv,
                            fileName: sample.fileName,
                            source: `sample:${sample.id}`,
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-fg transition-opacity hover:opacity-75"
                      >
                        <span>Open in Engine</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Live Trades AI Receptionist Snapshot */}
                    <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
                      <div className="px-4 py-3">
                        <p className="text-[11px] text-fg-subtle">Postcode Check</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold text-fg">M20 · Valid</p>
                      </div>
                      <div className="px-4 py-3">
                        <p className="text-[11px] text-fg-subtle">Est. Job Value</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-accent">
                          £380 – £450
                        </p>
                      </div>
                      <div className="px-4 py-3">
                        <p className="text-[11px] text-fg-subtle">Dispatch Status</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold text-fg">Slot Booked</p>
                      </div>
                    </div>

                    <div className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2 text-[11px] font-mono text-fg-subtle">
                        <span>WhatsApp + Web · Manchester Boiler &amp; Heating Ltd</span>
                        <span>19:42 GMT</span>
                      </div>

                      <div className="space-y-2.5 text-xs">
                        <div className="max-w-[88%] rounded-lg border border-line bg-surface-subtle/70 px-3 py-2 text-fg">
                          <p className="font-mono text-[10px] text-fg-subtle">Homeowner (M20)</p>
                          <p className="mt-0.5 leading-relaxed">
                            Our Worcester combi boiler dropped to 0 bar and there is no heating or
                            hot water. Can anyone come out first thing tomorrow?
                          </p>
                        </div>

                        <div className="ml-auto max-w-[90%] rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-fg">
                          <p className="font-mono text-[10px] text-accent">
                            AI Vanguard Receptionist · 3.2s reply
                          </p>
                          <p className="mt-0.5 leading-relaxed">
                            We cover Didsbury (M20) with Gas Safe engineers. Diagnostic callout is
                            £95 (parts/repair quoted upfront, typically £180–£380). I have an
                            08:30–10:30 slot tomorrow — reply with your street address to lock it
                            in.
                          </p>
                        </div>

                        <div className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2 text-[11px]">
                          <span className="flex items-center gap-1.5 font-medium text-fg">
                            <Calendar className="h-3.5 w-3.5 text-accent" />
                            Confirmed · 08:30 AM · Owner WhatsApp Alert Sent
                          </span>
                          <span className="font-mono text-accent">Captured</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-subtle/40 px-4 py-2.5">
                      <Link
                        to="/trades"
                        className="text-xs font-medium text-fg-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
                      >
                        Try interactive simulator
                      </Link>
                      <Link
                        to="/studio"
                        className="inline-flex items-center gap-1 text-xs font-medium text-fg transition-opacity hover:opacity-75"
                      >
                        <span>Open 150-Template Studio</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SERVICE 02: AI VANGUARD TRADES — MISSED-CALL LEAK CALCULATOR + 150-TEMPLATE STUDIO + UK PREVIEWS */}
      <section id="trades-ai" className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-10 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="font-mono text-xs text-accent">
                01 / Service 02 · AI Vanguard Trades (UK &amp; Europe)
              </p>
              <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
                {trades.headline}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-fg-muted">
                {trades.subheadline}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/studio"
                className="inline-flex items-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Open 150-Template Vision Studio</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/trades"
                className="inline-flex items-center gap-2 rounded-lg border border-line bg-canvas px-4 py-2.5 text-xs font-medium text-fg transition-colors hover:border-line-strong"
              >
                <MessageSquare className="h-3.5 w-3.5 text-accent" />
                <span>Test Live AI Simulator</span>
              </Link>
            </div>
          </div>

          {/* Interactive Missed-Call Leak Calculator (£ GBP) */}
          <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-canvas lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Left Sliders */}
            <div className="space-y-5 p-6 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PhoneMissed className="h-4 w-4 text-accent" />
                  <h3 className="text-sm font-semibold text-fg">
                    Missed-Call Revenue Leak Calculator (GBP £)
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-fg-subtle">
                  {trades.audience.split('·')[3]?.trim() || '£8k–£400k/yr trades'}
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="landing-missed" className="text-fg-muted">
                      Missed calls or slow replies per week
                    </label>
                    <span className="font-mono font-semibold tabular-nums text-fg">
                      {missedPerWeek} / week
                    </span>
                  </div>
                  <input
                    id="landing-missed"
                    type="range"
                    min={1}
                    max={20}
                    step={1}
                    value={missedPerWeek}
                    onChange={(e) => setMissedPerWeek(Number(e.target.value))}
                    className="w-full accent-[#0F766E]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="landing-jobval" className="text-fg-muted">
                      Average trade job value (boiler, rewire, repair)
                    </label>
                    <span className="font-mono font-semibold tabular-nums text-fg">
                      {formatGbpWhole(avgJobGbp)}
                    </span>
                  </div>
                  <input
                    id="landing-jobval"
                    type="range"
                    min={100}
                    max={1500}
                    step={20}
                    value={avgJobGbp}
                    onChange={(e) => setAvgJobGbp(Number(e.target.value))}
                    className="w-full accent-[#0F766E]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="landing-close" className="text-fg-muted">
                      Typical conversion rate when answered quickly
                    </label>
                    <span className="font-mono font-semibold tabular-nums text-fg">
                      {closeRatePct}%
                    </span>
                  </div>
                  <input
                    id="landing-close"
                    type="range"
                    min={20}
                    max={80}
                    step={5}
                    value={closeRatePct}
                    onChange={(e) => setCloseRatePct(Number(e.target.value))}
                    className="w-full accent-[#0F766E]"
                  />
                </div>
              </div>

              <p className="text-xs leading-relaxed text-fg-muted">
                Homeowners with a burst pipe, tripped fuseboard, or leaking roof call the next
                tradesperson on Google if nobody answers within 60 seconds. Your 24/7 AI
                Receptionist answers in under 4 seconds on Web &amp; WhatsApp.
              </p>
            </div>

            {/* Right Ledger Output */}
            <div className="flex flex-col justify-between bg-surface p-6 lg:col-span-5">
              <div className="space-y-4">
                <p className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                  Estimated Unanswered Leak
                </p>

                <div className="grid grid-cols-2 gap-4 border-y border-line py-4">
                  <div>
                    <p className="text-[11px] text-fg-subtle">Leaked per Month</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-fg">
                      {formatGbpWhole(leakStats.monthlyLeak)}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-fg-subtle">
                      ~{leakStats.lostJobsMonthly} jobs/mo
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-fg-subtle">Leaked per Year</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-accent">
                      {formatGbpWhole(leakStats.annualLeak)}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-fg-subtle">
                      {leakStats.roiMultiple}x vs £149/mo
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-fg-muted">AI Vanguard Trades Starter</span>
                  <span className="font-mono font-semibold tabular-nums text-fg">
                    £149/mo · £0 setup
                  </span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenBooking({ tab: 'invoice', service: 'trades', plan: 'starter' })
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <span>Stop the Leak — £149/mo</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenBooking({ tab: 'preview', service: 'trades' })}
                  className="inline-flex items-center justify-center rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-xs font-medium text-fg transition-colors hover:border-line-strong"
                >
                  Free Preview
                </button>
              </div>
            </div>
          </div>

          {/* Featured Live UK & Ireland Trade Previews + 150-Template Vision Studio */}
          <div className="mt-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-fg">
                  Live UK &amp; Ireland Trade Previews
                </h3>
                <p className="text-xs text-fg-muted">
                  Inspect a live trade site with an embedded AI Receptionist, or open any design in
                  the 150-Template Vision Studio.
                </p>
              </div>
              <Link
                to="/studio"
                className="inline-flex items-center gap-1 text-xs font-medium text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg"
              >
                Browse all 150 templates (15 trades × 10 styles)
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {trades.featuredPreviews.map((preview) => (
                <div
                  key={preview.slug}
                  className="flex flex-col justify-between rounded-xl border border-line bg-canvas p-5 transition-colors hover:border-line-strong"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-accent">{preview.trade}</span>
                      <span className="font-mono text-[11px] text-fg-subtle">{preview.city}</span>
                    </div>
                    <h4 className="mt-2 text-base font-semibold text-fg">{preview.name}</h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">
                      {preview.summary}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[10px] text-fg-subtle">
                      <span className="rounded border border-line bg-surface px-2 py-0.5">
                        {preview.accreditation}
                      </span>
                      <span className="rounded border border-line bg-surface px-2 py-0.5">
                        {preview.avgJob}
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-line pt-3.5">
                    <Link
                      to={`/sites/${preview.slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-fg transition-colors hover:text-accent"
                    >
                      <span>Open Live Site</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      to={`/studio?slug=${preview.slug}`}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
                    >
                      <span>Customize in Studio</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SERVICE 01 INTERACTIVE CSV PROOF SECTION */}
      <section id="csv-sprint" className="border-b border-line bg-canvas">
        <div id="live-proof" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs text-fg-subtle">
                02 / Service 01 · Live CSV Proof (£160 Flat)
              </p>
              <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
                Test the CSV engine with your own spreadsheet
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-fg-muted">
                Drop any raw CSV below or load one of three sample exports. You will jump directly
                into the full interactive dashboard with auto-inferred KPIs, cross-filters, and 2x
                PNG / vector PDF export — 100% inside your browser.
              </p>
            </div>
            <Link
              to="/demo"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-fg underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-fg"
            >
              Open preloaded live demo
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <CsvDropzone
            compact
            onCsvLoaded={handleInstantHandoff}
            title="Drop any .CSV file to launch an instant dashboard"
            subtitle="Auto-detects dates, currencies, percentages, and categories locally in your browser."
          />
        </div>
      </section>

      {/* BEFORE → AFTER CSV COMPARISON */}
      <section id="demo-video" className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs text-fg-subtle">
                {demo.loomEmbedUrl ? '03 / Walkthrough' : '03 / Before & After'}
              </p>
              <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
                {demo.loomEmbedUrl
                  ? '60-second engine walkthrough'
                  : 'Raw spreadsheet in, structured report out'}
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-fg-muted">
                {demo.loomEmbedUrl
                  ? demo.caption
                  : 'No manual reformatting. Quoted currencies, percentage strings, and ISO timestamps parse automatically into interactive visualizations.'}
              </p>
            </div>
          </div>

          {demo.loomEmbedUrl ? (
            <div className="overflow-hidden rounded-xl border border-line bg-canvas">
              <div className="relative aspect-video w-full">
                <iframe
                  src={demo.loomEmbedUrl}
                  title="AI Vanguard 60-Second CSV-to-Dashboard Walkthrough"
                  frameBorder="0"
                  allowFullScreen
                  className="absolute inset-0 h-full w-full"
                />
              </div>
            </div>
          ) : (
            <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-canvas lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Left: Raw Monospace CSV Excerpt */}
              <div className="flex flex-col lg:col-span-5">
                <div className="flex items-center justify-between border-b border-line bg-surface-subtle/60 px-4 py-2.5">
                  <span className="text-xs font-medium text-fg">Before · Raw CSV</span>
                  <span className="font-mono text-[11px] text-fg-subtle">
                    {sample.fileName}
                  </span>
                </div>

                <div className="flex-1 overflow-x-auto bg-canvas/50 p-4">
                  <pre className="font-mono text-[11px] leading-6 text-fg-muted">
                    {dataset.rawLines.map((line, i) => (
                      <div key={i} className="flex gap-3">
                        <span className="w-5 shrink-0 select-none text-right tabular-nums text-fg-subtle">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span className={i === 0 ? 'font-semibold text-fg' : ''}>{line}</span>
                      </div>
                    ))}
                  </pre>
                </div>

                <div className="border-t border-line bg-surface-subtle/40 px-4 py-2.5 font-mono text-[11px] text-fg-subtle">
                  Showing lines 01–10 of {dataset.rows.length + 1} · Uncleaned text export
                </div>
              </div>

              {/* Right: Live ECharts Regional Breakdown + Tabular Metrics */}
              <div className="flex flex-col bg-surface lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle/60 px-4 py-2.5">
                  <span className="text-xs font-medium text-fg">
                    After · Revenue by {breakdownDim}
                  </span>
                  <div
                    className="inline-flex rounded-md border border-line bg-surface p-0.5"
                    role="group"
                    aria-label="Breakdown dimension"
                  >
                    {BREAKDOWN_DIMENSIONS.map((dim) => (
                      <button
                        key={dim.id}
                        type="button"
                        onClick={() => setBreakdownDim(dim.id)}
                        className={cn(
                          'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                          breakdownDim === dim.id
                            ? 'bg-fg text-canvas'
                            : 'text-fg-muted hover:text-fg'
                        )}
                      >
                        {dim.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 px-4 py-4">
                  <EChart
                    option={comparisonChartOption}
                    className="h-[220px] w-full"
                  />
                </div>

                {/* Tabular-Nums Summary Row */}
                <div className="grid grid-cols-3 divide-x divide-line border-t border-line">
                  <div className="px-4 py-3">
                    <p className="text-[11px] text-fg-subtle">Total Revenue</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-fg sm:text-base">
                      {dataset.revDisplayGbp}
                    </p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="text-[11px] text-fg-subtle">Units Shipped</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-fg sm:text-base">
                      {dataset.unitsKpi.display}
                    </p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="text-[11px] text-fg-subtle">Schema Inferred</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-fg sm:text-base">
                      {dataset.rows.length} rows · {dataset.headers.length} cols
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-subtle/40 px-4 py-2.5">
                  <span className="font-mono text-[11px] text-fg-subtle">
                    Hover bars for share % · Click below to load your file
                  </span>
                  <Link
                    to="/app"
                    className="inline-flex items-center gap-1.5 rounded-md bg-fg px-3 py-1.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                  >
                    Test Your Own CSV
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3-STEP ARCHITECTURAL PROCESS LEDGER */}
      <section id="process" className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <p className="font-mono text-xs text-fg-subtle">04 / Process</p>
            <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
              Built and deployed in 48–72 hours
            </h2>
          </div>

          <div className="grid divide-y divide-line border-y border-line md:grid-cols-3 md:divide-x md:divide-y-0">
            {[
              {
                step: '01',
                title: 'Preview Before You Pay',
                desc: 'Drop a CSV into our live engine (or request a 3-chart preview), or pick from 150 trade designs in our Vision Studio to see your business live before paying a penny.',
              },
              {
                step: '02',
                title: '48-Hour Custom Build',
                desc: 'We deploy your branded CSV dashboard on Vercel (£0/mo hosting) OR launch your custom trade site wired to a 24/7 Web & WhatsApp AI Receptionist trained on your postcodes and rates.',
              },
              {
                step: '03',
                title: 'Zero-Friction Operations',
                desc: 'Refresh CSV dashboards locally in 2 seconds whenever you export new data. For trades, receive instant WhatsApp job alerts and booked diary slots while you stay on the tools.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="py-7 md:px-7 md:first:pl-0 md:last:pr-0"
              >
                <span className="font-mono text-xs font-medium text-accent">
                  {item.step}
                </span>
                <h3 className="mt-3 text-base font-semibold text-fg">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* DUAL GBP (£) PRICING LEDGER */}
      <section id="pricing" className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs text-fg-subtle">05 / Pricing Ledger (GBP £)</p>
              <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
                Transparent British Pound (£) pricing across both builds
              </h2>
            </div>
            <p className="font-mono text-xs text-fg-subtle">
              UK Faster Payments · SEPA / SWIFT · Skrill GBP
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Column 1: Service 01 — CSV Sprint £160 Flat */}
            <div className="flex flex-col justify-between rounded-xl border border-line bg-canvas p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-fg-subtle">Service 01 · One-Time</span>
                  <span className="rounded border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-fg-muted">
                    £0/mo hosting
                  </span>
                </div>
                <h3 className="mt-3 text-lg font-semibold text-fg">{offer.title}</h3>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-mono text-4xl font-semibold tabular-nums text-fg">
                    {offer.priceFormatted}
                  </span>
                  <span className="text-xs text-fg-subtle">GBP flat</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-fg-muted">
                  Delivered in {offer.turnaround}. Full ownership of your static Vercel build with
                  browser-local privacy.
                </p>

                <ul className="mt-5 space-y-2.5 border-t border-line pt-5">
                  {offer.deliverables.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs leading-snug text-fg-muted">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 space-y-2 border-t border-line pt-5">
                <button
                  type="button"
                  onClick={() => onOpenBooking({ tab: 'preview', service: 'csv' })}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <span>Free 3-Chart Preview (£0 Upfront)</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenBooking({ tab: 'invoice', service: 'csv' })}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-fg/40 bg-surface px-4 py-2 text-xs font-medium text-fg transition-colors hover:border-fg hover:bg-surface-subtle"
                >
                  <span>Book 48h Sprint — {offer.priceFormatted} Flat</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenBooking({ tab: 'skrill', service: 'csv' })}
                    className="rounded-lg border border-line bg-surface px-3 py-2 text-[11px] font-medium text-fg transition-colors hover:border-line-strong"
                  >
                    Skrill ({offer.skrillRef})
                  </button>
                  <Link
                    to="/demo"
                    className="flex items-center justify-center rounded-lg border border-line bg-surface px-3 py-2 text-[11px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
                  >
                    Try Live Demo
                  </Link>
                </div>
              </div>
            </div>

            {/* Column 2: Service 02 — Trades Starter £149/mo */}
            <div className="flex flex-col justify-between rounded-xl border border-line bg-canvas p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-accent">Service 02 · Trades</span>
                  <span className="rounded border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-accent">
                    £0 setup promo
                  </span>
                </div>
                <h3 className="mt-3 text-lg font-semibold text-fg">
                  Trades Starter — Site + 24/7 AI
                </h3>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-mono text-4xl font-semibold tabular-nums text-fg">
                    {trades.tiers.starter.priceFormatted}
                  </span>
                  <span className="text-xs text-fg-subtle">GBP / mo</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-fg-muted">
                  {trades.tiers.starter.summary}
                </p>

                <ul className="mt-5 space-y-2.5 border-t border-line pt-5">
                  {trades.tiers.starter.features.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs leading-snug text-fg-muted">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 space-y-2 border-t border-line pt-5">
                <button
                  type="button"
                  onClick={() =>
                    onOpenBooking({ tab: 'invoice', service: 'trades', plan: 'starter' })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <span>Start Trades AI — £149/mo</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenBooking({ tab: 'skrill', service: 'trades', plan: 'starter' })
                    }
                    className="rounded-lg border border-line bg-surface px-3 py-2 text-[11px] font-medium text-fg transition-colors hover:border-line-strong"
                  >
                    Skrill ({trades.tiers.starter.skrillRef})
                  </button>
                  <Link
                    to="/studio"
                    className="flex items-center justify-center rounded-lg border border-line bg-surface px-3 py-2 text-[11px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
                  >
                    150-Template Studio
                  </Link>
                </div>
              </div>
            </div>

            {/* Column 3: Service 02 — Trades Growth £249/mo */}
            <div className="flex flex-col justify-between rounded-xl border border-fg bg-canvas p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-accent">Service 02 · Full Auto</span>
                  <span className="rounded bg-fg px-2 py-0.5 font-mono text-[10px] text-canvas">
                    Most Popular
                  </span>
                </div>
                <h3 className="mt-3 text-lg font-semibold text-fg">
                  Trades Growth — Dispatch &amp; Reviews
                </h3>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-mono text-4xl font-semibold tabular-nums text-fg">
                    {trades.tiers.growth.priceFormatted}
                  </span>
                  <span className="text-xs text-fg-subtle">GBP / mo</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-fg-muted">
                  {trades.tiers.growth.summary}
                </p>

                <ul className="mt-5 space-y-2.5 border-t border-line pt-5">
                  {trades.tiers.growth.features.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs leading-snug text-fg-muted">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 space-y-2 border-t border-line pt-5">
                <button
                  type="button"
                  onClick={() =>
                    onOpenBooking({ tab: 'invoice', service: 'trades', plan: 'growth' })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <span>Activate Growth — £249/mo</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenBooking({ tab: 'skrill', service: 'trades', plan: 'growth' })
                    }
                    className="rounded-lg border border-line bg-surface px-3 py-2 text-[11px] font-medium text-fg transition-colors hover:border-line-strong"
                  >
                    Skrill ({trades.tiers.growth.skrillRef})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenBooking({ tab: 'preview', service: 'trades', plan: 'growth' })
                    }
                    className="rounded-lg border border-line bg-surface px-3 py-2 text-[11px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
                  >
                    Free Trade Preview
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 48-Hour Delivery Guarantee + Direct Founder Attribution */}
          <div className="mt-6 grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-canvas md:grid-cols-12 md:divide-x md:divide-y-0">
            <div className="flex items-start gap-3 p-5 md:col-span-7">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
                  48-Hour Delivery Guarantee · Zero Risk
                </p>
                <p className="mt-1 text-xs leading-relaxed text-fg-muted">{offer.guarantee}</p>
              </div>
            </div>
            <div className="flex flex-col justify-center bg-surface/50 p-5 md:col-span-5">
              <p className="font-mono text-[11px] text-fg-subtle">Direct Founder Fulfillment</p>
              <p className="mt-1 text-xs font-medium text-fg">{brand.founderAttribution}</p>
              <p className="mt-1 text-[11px] text-fg-muted">
                Start with a free £0 preview or book directly — no agency handoffs.
              </p>
            </div>
          </div>

          {/* Payment Methods Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-5 py-3.5 text-xs">
            <div className="flex items-center gap-2 text-fg">
              <ShieldCheck className="h-4 w-4 text-accent" />
              <span className="font-medium">Single Currency: British Pounds (GBP £)</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-fg-subtle">
              <span>Bank Transfer / Formal GBP Invoice (Primary)</span>
              <span>·</span>
              <span>Skrill Quick Transfer ({OFFER_CONFIG.payments.skrill.email})</span>
              {OFFER_CONFIG.payments.cardCheckout.enabled && (
                <>
                  <span>·</span>
                  <span>{OFFER_CONFIG.payments.cardCheckout.name}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ HAIRLINE ACCORDION */}
      <section id="faq" className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8">
            <p className="font-mono text-xs text-fg-subtle">06 / FAQ</p>
            <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
              Frequently asked questions
            </h2>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:text-fg"
                  >
                    <span className="text-sm font-medium text-fg sm:text-[15px]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 shrink-0 text-fg-subtle transition-transform duration-150',
                        isOpen && 'rotate-180 text-fg'
                      )}
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-4 pr-8 text-sm leading-relaxed text-fg-muted">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SINGLE-BAR FOOTER */}
      <footer className="bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-fg-subtle sm:flex-row sm:px-6 lg:px-8">
          <p className="text-center sm:text-left">
            <span className="font-medium text-fg">{brand.name}</span>
            <span className="ml-1.5 font-mono text-[11px] text-fg-muted">(aivanguardd.com)</span>
            <span className="mx-2 text-line-strong">/</span>
            <span>{brand.founderAttribution}</span>
          </p>

          <div className="flex flex-wrap items-center justify-center gap-5">
            <Link to="/demo" className="transition-colors hover:text-fg">
              Live Demo
            </Link>
            <Link to="/trades" className="transition-colors hover:text-fg">
              Trades AI
            </Link>
            <Link to="/studio" className="transition-colors hover:text-fg">
              Vision Studio (150)
            </Link>
            <Link to="/app" className="transition-colors hover:text-fg">
              Live CSV Engine
            </Link>
            <Link to="/ops" className="transition-colors hover:text-fg">
              Monitor
            </Link>
            <a
              href="/api/android/download"
              className="transition-colors hover:text-fg"
            >
              Android App (.apk)
            </a>
            <a
              href={`https://wa.me/${contact.whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-fg"
            >
              WhatsApp
            </a>
            <a
              href={`mailto:${contact.email}`}
              className="font-mono text-[11px] transition-colors hover:text-fg"
            >
              {contact.email}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
