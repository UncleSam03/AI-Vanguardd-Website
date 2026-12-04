import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Camera,
  Printer,
  Download,
  Trash2,
  Upload,
  ChevronDown,
  Check,
  CheckCircle2,
  ArrowRight,
  X,
  Database,
} from 'lucide-react';
import CsvDropzone from '../components/CsvDropzone';
import KpiCard from '../components/dashboard/KpiCard';
import ChartSection from '../components/dashboard/ChartSection';
import FilterBar from '../components/dashboard/FilterBar';
import DataTable from '../components/dashboard/DataTable';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '../components/ui/primitives';
import {
  parseCsvText,
  analyzeDataset,
  filterDatasetRows,
} from '../utils/csvAnalyzer';
import {
  saveActiveDataset,
  loadActiveDataset,
  clearActiveDataset,
} from '../db/datasetStore';
import {
  exportExecutivePng,
  exportPrintPdf,
  exportFilteredCsv,
} from '../utils/exporters';
import { SAMPLE_DATASETS } from '../data/sampleDatasets';
import { CLIENT_CONFIG } from '../config/client';
import { OFFER_CONFIG } from '../config/offer';
import { useTheme } from '../context/ThemeContext';

function buildDefaultKpis(schema) {
  const pm = schema.defaults.primaryMetric;
  const sm = schema.defaults.secondaryMetric;
  const pc = schema.defaults.primaryCategory;

  return [
    { aggregation: 'count', column: '' },
    pm
      ? { aggregation: 'sum', column: pm }
      : { aggregation: 'count', column: '' },
    pm
      ? { aggregation: 'avg', column: pm }
      : sm
      ? { aggregation: 'sum', column: sm }
      : { aggregation: 'count', column: '' },
    pc
      ? { aggregation: 'top_category', column: pc }
      : pm
      ? { aggregation: 'max', column: pm }
      : { aggregation: 'count', column: '' },
  ];
}

function buildDefaultChartConfig(schema) {
  return {
    dateColumn: schema.defaults.dateColumn,
    trendMetric: schema.defaults.primaryMetric,
    trendAgg: schema.defaults.primaryMetric ? 'sum' : 'count',
    granularity: 'auto',
    barCategory: schema.defaults.primaryCategory,
    barMetric: schema.defaults.primaryMetric,
    barAgg: schema.defaults.primaryMetric ? 'sum' : 'count',
    donutCategory: schema.defaults.secondaryCategory || schema.defaults.primaryCategory,
    donutMetric: schema.defaults.primaryMetric,
    donutAgg: schema.defaults.primaryMetric ? 'sum' : 'count',
  };
}

export default function DashboardApp({ onOpenBooking }) {
  const { isDark } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const snapshotRef = useRef(null);
  const toastTimerRef = useRef(null);
  const datasetRef = useRef(null);

  const isClientMode = CLIENT_CONFIG.mode === 'client';
  const primaryColor = isClientMode
    ? CLIENT_CONFIG.primaryAccent || (isDark ? '#14b8a6' : '#0f766e')
    : isDark
    ? '#14b8a6'
    : '#0f766e';

  const [dataset, setDataset] = useState(null); // { fileName, headers, rows, source, warnings }
  const [initializing, setInitializing] = useState(true);
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [parseError, setParseError] = useState('');
  const [exportStatus, setExportStatus] = useState('');
  const [isExportingPng, setIsExportingPng] = useState(false);

  const [kpiConfigs, setKpiConfigs] = useState([]);
  const [chartConfig, setChartConfig] = useState(null);
  const [filters, setFilters] = useState({
    searchQuery: '',
    categoryColumn: '',
    categoryValue: '__ALL__',
    startDate: '',
    endDate: '',
  });

  useEffect(() => {
    datasetRef.current = dataset;
  }, [dataset]);

  const isSampleDataset = Boolean(dataset?.source?.startsWith('sample:'));
  const activeSample = useMemo(
    () =>
      isSampleDataset
        ? SAMPLE_DATASETS.find((sample) => `sample:${sample.id}` === dataset?.source) || null
        : null,
    [isSampleDataset, dataset?.source]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const schema = useMemo(() => {
    if (!dataset?.rows?.length) return null;
    return analyzeDataset(
      dataset.rows,
      dataset.headers,
      isClientMode ? CLIENT_CONFIG.defaults : {}
    );
  }, [dataset, isClientMode]);

  const applyParsedDataset = useCallback(
    async ({ fileName, headers, rows, source = 'upload', warnings = [] }, persist = true) => {
      if (!headers.length || !rows.length) {
        setParseError('No valid data rows were detected in that CSV. Please check the file headers and content.');
        return;
      }
      setParseError('');
      const analyzed = analyzeDataset(rows, headers, isClientMode ? CLIENT_CONFIG.defaults : {});
      setDataset({ fileName, headers, rows, source, warnings });
      setKpiConfigs(buildDefaultKpis(analyzed));
      setChartConfig(buildDefaultChartConfig(analyzed));
      setFilters({
        searchQuery: '',
        categoryColumn: analyzed.defaults.primaryCategory || '',
        categoryValue: '__ALL__',
        startDate: '',
        endDate: '',
      });
      setShowUploadPanel(false);
      if (persist) {
        await saveActiveDataset({ fileName, headers, rows, source });
      }
    },
    [isClientMode]
  );

  const handleCsvLoaded = useCallback(
    async ({ csvText, fileName, source }) => {
      const parsed = parseCsvText(csvText);
      await applyParsedDataset({
        fileName,
        headers: parsed.headers,
        rows: parsed.rows,
        source,
        warnings: parsed.warnings,
      });
    },
    [applyParsedDataset]
  );

  // Boot sequence:
  // 1) Incoming handoff from `/`,
  // 2) Preserve active/cached user CSV,
  // 3) Auto-load `?sample=ecommerce|ngo|saas` or default E-Commerce sample on `/demo`,
  // 4) Client preloaded CSV (client mode only)
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const incoming = location.state?.incomingCsv;
        if (incoming?.csvText) {
          const parsed = parseCsvText(incoming.csvText);
          if (!cancelled) {
            await applyParsedDataset({
              fileName: incoming.fileName,
              headers: parsed.headers,
              rows: parsed.rows,
              source: incoming.source || 'handoff',
              warnings: parsed.warnings,
            });
            // Clear router state so refresh uses IndexedDB cleanly
            navigate(`${location.pathname}${location.search}`, { replace: true, state: {} });
          }
          return;
        }

        const searchParams = new URLSearchParams(location.search);
        const sampleParam = (searchParams.get('sample') || '').trim().toLowerCase();
        const requestedSample = sampleParam
          ? SAMPLE_DATASETS.find((sample) => sample.id === sampleParam) || null
          : null;
        const isDemoRoute =
          location.pathname === '/demo' || location.pathname.startsWith('/demo/');

        const current = datasetRef.current;
        const currentIsUserDataset = Boolean(
          current?.rows?.length && !String(current.source || '').startsWith('sample:')
        );
        if (currentIsUserDataset) {
          return;
        }

        const cached = await loadActiveDataset();
        if (cached?.rows?.length && !cancelled) {
          const cachedSource = cached.source || 'indexeddb';
          const cachedIsSample = String(cachedSource).startsWith('sample:');

          // Never overwrite a user's own saved CSV with a sample auto-load
          if (!cachedIsSample) {
            if (current?.fileName !== cached.fileName || current?.source !== cachedSource) {
              await applyParsedDataset(
                {
                  fileName: cached.fileName,
                  headers: cached.headers,
                  rows: cached.rows,
                  source: cachedSource,
                },
                false
              );
            }
            return;
          }

          // If a specific `?sample=` was requested, prefer it over a previously cached sample
          if (requestedSample && cachedSource !== `sample:${requestedSample.id}`) {
            if (current?.source !== `sample:${requestedSample.id}`) {
              const parsed = parseCsvText(requestedSample.csv);
              if (!cancelled) {
                await applyParsedDataset(
                  {
                    fileName: requestedSample.fileName,
                    headers: parsed.headers,
                    rows: parsed.rows,
                    source: `sample:${requestedSample.id}`,
                    warnings: parsed.warnings,
                  },
                  false
                );
              }
            }
            return;
          }

          if (current?.fileName !== cached.fileName || current?.source !== cachedSource) {
            await applyParsedDataset(
              {
                fileName: cached.fileName,
                headers: cached.headers,
                rows: cached.rows,
                source: cachedSource,
              },
              false
            );
          }
          return;
        }

        // Auto-load requested `?sample=` (on `/app` or `/demo`) or E-Commerce sample on `/demo`
        if (!isClientMode && !cancelled) {
          const autoSample =
            requestedSample ||
            (isDemoRoute
              ? SAMPLE_DATASETS.find((sample) => sample.id === 'ecommerce') || SAMPLE_DATASETS[0]
              : null);

          if (autoSample) {
            if (current?.source !== `sample:${autoSample.id}`) {
              const parsed = parseCsvText(autoSample.csv);
              if (!cancelled) {
                await applyParsedDataset(
                  {
                    fileName: autoSample.fileName,
                    headers: parsed.headers,
                    rows: parsed.rows,
                    source: `sample:${autoSample.id}`,
                    warnings: parsed.warnings,
                  },
                  false
                );
              }
            }
            return;
          }
        }

        if (isClientMode && CLIENT_CONFIG.preloadedCsvUrl && !cancelled) {
          const res = await fetch(CLIENT_CONFIG.preloadedCsvUrl);
          if (res.ok) {
            const text = await res.text();
            const parsed = parseCsvText(text);
            if (!cancelled) {
              await applyParsedDataset(
                {
                  fileName: CLIENT_CONFIG.preloadedFileName || 'Client_Data.csv',
                  headers: parsed.headers,
                  rows: parsed.rows,
                  source: 'preloaded',
                  warnings: parsed.warnings,
                },
                false
              );
            }
          }
        }
      } catch (err) {
        console.warn('Hydration warning:', err);
      } finally {
        if (!cancelled) setInitializing(false);
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, [location.pathname, location.search, location.state, isClientMode, applyParsedDataset, navigate]);

  const filteredRows = useMemo(() => {
    if (!dataset?.rows || !schema) return [];
    return filterDatasetRows(dataset.rows, schema, filters);
  }, [dataset, schema, filters]);

  const activeCategoryFilter = useMemo(
    () => ({
      column: filters.categoryColumn,
      value: filters.categoryValue,
    }),
    [filters.categoryColumn, filters.categoryValue]
  );

  const handleCategoryClick = useCallback((col, val) => {
    if (!col || !val) return;
    setFilters((prev) =>
      prev.categoryColumn === col && prev.categoryValue === val
        ? { ...prev, categoryValue: '__ALL__' }
        : { ...prev, categoryColumn: col, categoryValue: val }
    );
  }, []);

  const handleClearData = async () => {
    await clearActiveDataset();
    setDataset(null);
    setKpiConfigs([]);
    setChartConfig(null);
    setShowUploadPanel(false);
    setParseError('');
  };

  const triggerToast = useCallback((msg) => {
    setExportStatus(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setExportStatus(''), 3200);
  }, []);

  const handleExportPng = async () => {
    if (!snapshotRef.current || isExportingPng) return;
    setIsExportingPng(true);
    try {
      await exportExecutivePng(snapshotRef.current, dataset?.fileName, isDark);
      triggerToast('Executive PNG Snapshot downloaded — ready to paste into DMs or slides.');
    } catch (err) {
      console.error('PNG export failed:', err);
      triggerToast('PNG capture encountered a browser restriction. Try Print / Save as PDF.');
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleExportCsv = () => {
    if (!dataset || !schema) return;
    exportFilteredCsv(filteredRows, schema.headers, dataset.fileName);
    triggerToast(`Exported ${filteredRows.length.toLocaleString()} filtered rows as CSV.`);
  };

  if (initializing) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-7xl items-center justify-center px-4">
        <div className="flex items-center gap-2.5 text-xs font-medium text-fg-muted">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          Initializing local analytics engine…
        </div>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
      {/* Empty State: Clean Centered Swiss Workbench */}
      {!dataset || !schema ? (
        <div className="mx-auto max-w-3xl py-10 sm:py-14">
          <div className="mb-7 space-y-2">
            <p className="font-mono text-xs text-fg-subtle">
              {isClientMode ? CLIENT_CONFIG.brandName : 'Local CSV Workspace'}
            </p>
            <h1 className="font-serif text-3xl tracking-tight text-fg sm:text-4xl">
              {isClientMode
                ? CLIENT_CONFIG.subtitle || 'Load a CSV dataset to generate your report.'
                : 'Drop a CSV to inspect your numbers.'}
            </h1>
            <p className="max-w-xl text-sm text-fg-muted">
              Automatic date, currency, and category detection — parsed locally in your browser with
              zero server uploads.
            </p>
          </div>

          {parseError && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {parseError}
            </div>
          )}

          <CsvDropzone
            onCsvLoaded={handleCsvLoaded}
            hideSamples={isClientMode}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Bar 1: Slim 48px Workspace Header (no-print) */}
          <header className="no-print flex min-h-[48px] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line pb-3">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h1 className="max-w-[260px] truncate text-sm font-semibold text-fg sm:max-w-[380px]">
                {dataset.fileName}
              </h1>
              <p className="font-mono text-[11px] tabular-nums text-fg-subtle">
                {dataset.rows.length.toLocaleString()} rows
                {' · '}
                {schema.dateColumns.length} {schema.dateColumns.length === 1 ? 'date' : 'dates'}
                {' · '}
                {schema.numericColumns.length} {schema.numericColumns.length === 1 ? 'metric' : 'metrics'}
                {' · '}
                local browser session
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Compact Sample Switcher Dropdown (Storefront Demo Mode Only) */}
              {!isClientMode && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
                    >
                      <Database className="h-3.5 w-3.5 text-fg-subtle" />
                      Samples
                      <ChevronDown className="h-3.5 w-3.5 text-fg-subtle" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>Sample Datasets</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {SAMPLE_DATASETS.map((sample) => {
                      const isActive = dataset.source === `sample:${sample.id}`;
                      return (
                        <DropdownMenuItem
                          key={sample.id}
                          onSelect={() =>
                            handleCsvLoaded({
                              csvText: sample.csv,
                              fileName: sample.fileName,
                              source: `sample:${sample.id}`,
                            })
                          }
                          className="flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-fg">{sample.name}</p>
                            <p className="truncate text-[11px] font-normal text-fg-subtle">
                              {sample.badge}
                            </p>
                          </div>
                          {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {/* Unified Export Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    disabled={isExportingPng}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-fg px-3 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {isExportingPng ? 'Capturing…' : 'Export'}
                    <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>Export Report</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={handleExportPng} disabled={isExportingPng}>
                    <Camera className="h-3.5 w-3.5 text-fg-subtle" />
                    <span>Executive PNG Snapshot</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={exportPrintPdf}>
                    <Printer className="h-3.5 w-3.5 text-fg-subtle" />
                    <span>Print / Save as PDF</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={handleExportCsv} className="justify-between">
                    <span className="inline-flex items-center gap-2">
                      <Download className="h-3.5 w-3.5 text-fg-subtle" />
                      <span>Filtered CSV</span>
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-fg-subtle">
                      {filteredRows.length.toLocaleString()}
                    </span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Drop / Swap CSV Toggle */}
              <button
                type="button"
                onClick={() => setShowUploadPanel((v) => !v)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                  showUploadPanel
                    ? 'border-fg bg-surface-subtle text-fg'
                    : isSampleDataset
                    ? 'border-accent/50 bg-accent-soft/60 text-accent hover:border-accent'
                    : 'border-line bg-surface text-fg-muted hover:border-line-strong hover:text-fg'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                {isSampleDataset ? 'Drop Your Own CSV' : 'Swap CSV'}
              </button>

              {/* Subtle Clear Action */}
              <button
                type="button"
                onClick={handleClearData}
                title="Clear dataset from local browser storage"
                className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-fg-subtle transition-colors hover:bg-surface-subtle hover:text-red-600 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            </div>
          </header>

          {/* Live Demo Sample Banner: prominent 1-click switch to user's own CSV */}
          {!isClientMode && isSampleDataset && (
            <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/30 bg-accent-soft/40 px-4 py-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5 text-xs">
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-accent/30 bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  Live Demo
                </span>
                <p className="text-fg-muted">
                  Viewing{' '}
                  <span className="font-medium text-fg">
                    {activeSample?.name || dataset.fileName}
                  </span>{' '}
                  sample data — 100% browser-local (0 bytes uploaded).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadPanel((v) => !v)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-fg px-3 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
              >
                <Upload className="h-3.5 w-3.5" />
                {showUploadPanel ? 'Close CSV Dropzone' : 'Drop Your Own CSV'}
              </button>
            </div>
          )}

          {/* Export Toast Notification */}
          {exportStatus && (
            <div className="no-print flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs text-fg">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>{exportStatus}</span>
              </div>
              <button
                type="button"
                onClick={() => setExportStatus('')}
                aria-label="Dismiss notification"
                className="rounded p-0.5 text-fg-subtle hover:text-fg"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Parse Error Notice (when swapping CSV) */}
          {parseError && (
            <div className="no-print rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {parseError}
            </div>
          )}

          {/* Collapsible Swap CSV Drawer */}
          {showUploadPanel && (
            <div className="no-print relative rounded-lg border border-line bg-surface p-4">
              <button
                type="button"
                onClick={() => setShowUploadPanel(false)}
                aria-label="Close upload drawer"
                className="absolute right-3 top-3 rounded-md p-1.5 text-fg-subtle transition-colors hover:bg-surface-subtle hover:text-fg"
              >
                <X className="h-4 w-4" />
              </button>
              <CsvDropzone
                compact
                hideSamples={isClientMode}
                onCsvLoaded={handleCsvLoaded}
                title="Load a new CSV file to refresh this workspace"
              />
            </div>
          )}

          {/* Bar 2: Dynamic Cross-Filtering Toolbar */}
          <FilterBar
            schema={schema}
            allRows={dataset.rows}
            filteredCount={filteredRows.length}
            filters={filters}
            onFilterChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
            onReset={() =>
              setFilters({
                searchQuery: '',
                categoryColumn: schema.defaults.primaryCategory || '',
                categoryValue: '__ALL__',
                startDate: '',
                endDate: '',
              })
            }
          />

          {/* EXECUTIVE SNAPSHOT REGION (captured by Executive PNG Snapshot & Print/PDF) */}
          <div ref={snapshotRef} className="space-y-4">
            {/* Print-Only Executive Snapshot Header (eliminates on-screen duplication) */}
            <div className="hidden print:flex items-baseline justify-between gap-4 border-b border-line pb-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                  {isClientMode
                    ? CLIENT_CONFIG.brandName
                    : `${OFFER_CONFIG.brand.name} · Executive Snapshot`}
                </p>
                <h2 className="mt-0.5 text-lg font-semibold text-fg">
                  {dataset.fileName.replace(/\.csv$/i, '').replace(/[_-]+/g, ' ')}
                </h2>
              </div>
              <div className="text-right font-mono text-[11px] tabular-nums text-fg-subtle">
                <p className="text-fg-muted">{filteredRows.length.toLocaleString()} records analyzed</p>
                <p>
                  Generated{' '}
                  {new Date().toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
              </div>
            </div>

            {/* Hairline 4-KPI Strip */}
            <section className="grid sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-line rounded-lg border border-line bg-surface overflow-hidden print-card print-break-avoid">
              {kpiConfigs.map((cfg, idx) => (
                <KpiCard
                  key={idx}
                  index={idx}
                  config={cfg}
                  rows={filteredRows}
                  schema={schema}
                  accentColor={primaryColor}
                  onChange={(nextCfg) =>
                    setKpiConfigs((prev) => prev.map((item, i) => (i === idx ? nextCfg : item)))
                  }
                />
              ))}
            </section>

            {/* 3 Auto-Generated Responsive Charts with Click-to-Cross-Filter */}
            {chartConfig && (
              <ChartSection
                rows={filteredRows}
                schema={schema}
                chartConfig={chartConfig}
                onChartConfigChange={(patch) => setChartConfig((prev) => ({ ...prev, ...patch }))}
                primaryColor={primaryColor}
                activeCategoryFilter={activeCategoryFilter}
                onCategoryClick={handleCategoryClick}
              />
            )}
          </div>

          {/* Virtualized, Sortable Raw Data Grid */}
          <DataTable rows={filteredRows} schema={schema} primaryColor={primaryColor} />

          {/* Subtle Agency Footer Strip (storefront demo mode only, hidden in white-label client mode & print) */}
          {(!isClientMode || !CLIENT_CONFIG.hideAgencyBranding) && (
            <footer className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3">
              <p className="text-xs text-fg-muted">
                <span className="font-medium text-fg">{OFFER_CONFIG.brand.name}</span>
                {' · '}
                Custom-branded dashboard on your private URL in 48 hours (
                {OFFER_CONFIG.offer.priceFormatted} flat, $0/mo hosting).
              </p>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenBooking?.('preview')}
                  className="font-medium text-fg-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
                >
                  Free 3-Chart Preview
                </button>
                <span className="text-line-strong" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onOpenBooking?.('invoice')}
                  className="inline-flex items-center gap-1 font-medium text-fg underline-offset-4 transition-colors hover:text-accent hover:underline"
                >
                  Book 48h Sprint ({OFFER_CONFIG.offer.priceFormatted})
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </footer>
          )}
        </div>
      )}
    </main>
  );
}
