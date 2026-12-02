import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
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
  { id: 'Revenue', label: 'Revenue', prefix: '$' },
  { id: 'Units Sold', label: 'Units', prefix: '' },
];

const BREAKDOWN_DIMENSIONS = [
  { id: 'Region', label: 'Region' },
  { id: 'Product Category', label: 'Category' },
  { id: 'Channel', label: 'Channel' },
];

function formatCompactCurrency(val) {
  if (val >= 1000) {
    return `$${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k`;
  }
  return `$${Math.round(val)}`;
}

export default function LandingPage({ onOpenBooking }) {
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const [openFaq, setOpenFaq] = useState(0);
  const [heroMetric, setHeroMetric] = useState('Revenue');
  const [breakdownDim, setBreakdownDim] = useState('Region');

  const sample = SAMPLE_DATASETS[0];

  // Parse the real E-Commerce sample dataset once for both the hero workbench and before/after proof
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
      revKpi,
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

  // Hero interactive ECharts time-series option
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
            ? `$${Number(item.value).toLocaleString()}`
            : `${Number(item.value).toLocaleString()} units`;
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
          formatter: (val) => (isCurrency ? formatCompactCurrency(val) : `${val}`),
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

  // Before -> After interactive regional/category/channel ECharts bar option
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
                  <div style="font-family:${tokens.monoFontFamily};font-size:13px;font-weight:600;color:${tokens.fg};">$${val.toLocaleString()} <span style="font-weight:400;color:${tokens.fgMuted};">(${pct}%)</span></div>`;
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
            formatter: (params) => `$${(Number(params.value) / 1000).toFixed(1)}k`,
          },
        },
      ],
    };
  }, [breakdownDim, dataset.breakdowns, isDark, tokens]);

  // Instant handoff: dropping any CSV or clicking a sample on `/` opens `/app` already rendered
  const handleInstantHandoff = (payload) => {
    navigate('/app', { state: { incomingCsv: payload } });
  };

  const { brand, offer, demo, faqs, contact } = OFFER_CONFIG;

  return (
    <div className="min-h-screen bg-canvas text-fg">
      {/* ASYMMETRIC ABOVE-THE-FOLD HERO */}
      <section className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Column: Editorial Headline + CTAs + 4-Stat Hairline Ledger */}
            <div className="lg:col-span-6">
              <div className="flex items-center gap-2.5 font-mono text-xs text-fg-subtle">
                <span className="inline-block h-px w-5 bg-accent" aria-hidden="true" />
                <span>{offer.badge}</span>
              </div>

              <h1 className="mt-4 font-serif text-5xl leading-[1.06] tracking-tight text-fg sm:text-6xl">
                Turn raw CSVs into an{' '}
                <span className="italic">executive dashboard</span> in 48 hours.
              </h1>

              <p className="mt-5 max-w-xl text-sm leading-relaxed text-fg-muted sm:text-[15px]">
                {offer.subheadline}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenBooking('invoice')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-fg px-5 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <span>Book 48h Sprint — {offer.priceFormatted}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <Link
                  to="/app"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-surface-subtle"
                >
                  Open Live Engine
                </Link>
              </div>

              <div className="mt-3.5">
                <button
                  type="button"
                  onClick={() => onOpenBooking('preview')}
                  className="text-xs font-medium text-fg-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
                >
                  Want proof on your own data first? Request a Free 3-Chart Preview →
                </button>
              </div>

              {/* Hairline 4-Stat Ledger Strip */}
              <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 sm:grid-cols-4">
                {[
                  { value: '48h', label: 'Turnaround' },
                  { value: '$0/mo', label: 'Hosting' },
                  { value: '100%', label: 'Local Privacy' },
                  { value: 'Global', label: 'Skrill · Wire · Invoice' },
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

            {/* Right Column: Live Interactive ECharts Mini Executive Workbench */}
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-xl border border-line bg-surface">
                {/* Workbench Top Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle/60 px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono text-[11px] font-medium text-fg">
                      {sample.fileName}
                    </span>
                    <span className="hidden font-mono text-[11px] text-fg-subtle sm:inline">
                      · {dataset.rows.length} rows
                    </span>
                  </div>

                  {/* Interactive Metric Switcher */}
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
                </div>

                {/* Hairline KPI Strip */}
                <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
                  <div className="px-4 py-3">
                    <p className="text-[11px] text-fg-subtle">
                      {heroMetric === 'Revenue' ? 'Total Revenue' : 'Units Sold'}
                    </p>
                    <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-fg sm:text-lg">
                      {heroMetric === 'Revenue'
                        ? dataset.revKpi.display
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
                      Weekly {heroMetric}
                    </p>
                    <span className="font-mono text-[11px] text-fg-subtle">
                      Sep – Nov 2026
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
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* INTERACTIVE PROOF SECTION */}
      <section id="live-proof" className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs text-fg-subtle">01 / Live Proof</p>
              <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
                Test the engine with your own CSV
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-fg-muted">
                Drop any raw spreadsheet below or load one of three sample exports. You will jump
                directly into the full interactive dashboard with auto-inferred KPIs, cross-filters,
                and 2x PNG / vector PDF export.
              </p>
            </div>
            <Link
              to="/app"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-fg underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-fg"
            >
              Open fullscreen workspace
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

      {/* WALKTHROUGH / BEFORE → AFTER COMPARISON */}
      <section id="demo-video" className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs text-fg-subtle">
                {demo.loomEmbedUrl ? '02 / Walkthrough' : '02 / Before & After'}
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
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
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
            <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-12 lg:divide-x lg:divide-y-0">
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
              <div className="flex flex-col lg:col-span-7">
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
                      {dataset.revKpi.display}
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
      <section id="process" className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <p className="font-mono text-xs text-fg-subtle">03 / Process</p>
            <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
              How the 48-hour sprint works
            </h2>
          </div>

          <div className="grid divide-y divide-line border-y border-line md:grid-cols-3 md:divide-x md:divide-y-0">
            {[
              {
                step: '01',
                title: 'Send Your CSV & KPIs',
                desc: 'Share your raw CSV export (sales, donor logs, inventory, or finance) and brand assets—or request a free 3-chart preview first to inspect the layout.',
              },
              {
                step: '02',
                title: '48-Hour Custom Build',
                desc: 'We tailor KPI definitions, brand colors, cross-filtering charts, and print-ready PDF/PNG export views—deployed statically on your private Vercel URL.',
              },
              {
                step: '03',
                title: 'Private Handoff & Self-Refresh',
                desc: 'Receive your live URL with $0/month database fees. Next month, drag and drop your updated CSV onto the page to recalculate every metric locally in under 2 seconds.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="py-7 md:px-7 md:first:pl-0 md:last:pr-0"
              >
                <span className="font-mono text-xs font-medium text-fg-subtle">
                  {item.step}
                </span>
                <h3 className="mt-3 text-base font-semibold text-fg">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PRICING LEDGER */}
      <section id="pricing" className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8">
            <p className="font-mono text-xs text-fg-subtle">04 / Pricing</p>
            <h2 className="mt-1.5 font-serif text-3xl text-fg sm:text-4xl">
              One flat rate. Zero monthly licenses.
            </h2>
          </div>

          <div className="grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface md:grid-cols-12 md:divide-x md:divide-y-0">
            {/* Left: Deliverables & Guarantee */}
            <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-7">
              <div>
                <h3 className="text-lg font-semibold text-fg">{offer.title}</h3>
                <p className="mt-1 font-mono text-xs text-fg-subtle">
                  One-time engagement · Full ownership of your static Vercel build
                </p>

                <ul className="mt-6 space-y-3">
                  {offer.deliverables.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm leading-snug text-fg-muted"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-fg-muted">
                <span className="font-medium text-fg">Turnaround Guarantee:</span>{' '}
                {offer.guarantee}
              </p>
            </div>

            {/* Right: Rate, Payment Channels & CTAs */}
            <div className="flex flex-col justify-between gap-6 bg-surface-subtle/40 p-6 sm:p-8 md:col-span-5">
              <div>
                <p className="font-mono text-[11px] text-fg-subtle">Flat Project Rate</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-mono text-5xl font-semibold tracking-tight tabular-nums text-fg">
                    {offer.priceFormatted}
                  </span>
                  <span className="text-xs text-fg-subtle">USD / flat</span>
                </div>
                <p className="mt-2 text-xs text-fg-muted">
                  Delivered in {offer.turnaround} · $0/mo static hosting
                </p>

                <div className="mt-6">
                  <p className="mb-2 font-mono text-[11px] text-fg-subtle">
                    Accepted Worldwide
                  </p>
                  <div className="divide-y divide-line border-y border-line text-xs">
                    <div className="flex items-center justify-between py-2">
                      <span className="text-fg">International / Local Bank Wire</span>
                      <span className="font-mono text-[11px] text-fg-subtle">On Invoice</span>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <span className="text-fg">Skrill Quick Transfer</span>
                      <span className="font-mono text-[11px] text-fg-subtle">Instant</span>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <span className="text-fg">Formal B2B / NGO Invoice</span>
                      <span className="font-mono text-[11px] text-fg-subtle">Global</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onOpenBooking('invoice')}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
                >
                  <span>Book 48h Sprint — {offer.priceFormatted}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenBooking('skrill')}
                  className="flex w-full items-center justify-center rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-fg transition-colors hover:border-line-strong hover:bg-surface-subtle"
                >
                  Pay Directly via Skrill
                </button>

                <button
                  type="button"
                  onClick={() => onOpenBooking('preview')}
                  className="block w-full py-1 text-center text-xs font-medium text-fg-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
                >
                  Or request a Free 3-Chart Preview first
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ HAIRLINE ACCORDION */}
      <section id="faq" className="border-b border-line bg-surface">
        <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="mb-8">
            <p className="font-mono text-xs text-fg-subtle">05 / FAQ</p>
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
      <footer className="bg-canvas">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-fg-subtle sm:flex-row sm:px-6 lg:px-8">
          <p className="text-center sm:text-left">
            <span className="font-medium text-fg">{brand.name}</span>
            <span className="mx-2 text-line-strong">/</span>
            <span>{brand.location}</span>
          </p>

          <div className="flex flex-wrap items-center justify-center gap-5">
            <Link to="/app" className="transition-colors hover:text-fg">
              Live Engine
            </Link>
            <button
              type="button"
              onClick={() => onOpenBooking('preview')}
              className="transition-colors hover:text-fg"
            >
              Free 3-Chart Preview
            </button>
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
