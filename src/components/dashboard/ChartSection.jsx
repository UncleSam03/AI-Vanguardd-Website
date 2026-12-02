import React, { useMemo, useRef } from 'react';
import { SlidersHorizontal, Download, Check, X } from 'lucide-react';
import {
  buildTimeSeriesData,
  buildNumericDistributionData,
  buildCategoryAggregation,
  formatMetricValue,
} from '../../utils/csvAnalyzer';
import { useTheme } from '../../context/ThemeContext';
import { EChart, getChartThemeTokens } from '../ui/EChart';
import { Popover, PopoverTrigger, PopoverContent } from '../ui/primitives';
import { cn } from '../../lib/cn';

const TREND_AGG_OPTIONS = [
  { value: 'sum', label: 'Sum' },
  { value: 'avg', label: 'Avg' },
  { value: 'count', label: 'Count' },
];

const GRANULARITY_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

const AGG_LABELS = {
  sum: 'Sum',
  avg: 'Average',
  count: 'Record Count',
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hexToRgba(hex, alpha) {
  if (!hex || typeof hex !== 'string') return `rgba(15, 118, 110, ${alpha})`;
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  if (full.length !== 6) return `rgba(15, 118, 110, ${alpha})`;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(15, 118, 110, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resolveAccent(isDark, color) {
  if (!color) return undefined;
  if (isDark && color.toLowerCase() === '#0f766e') return undefined;
  return color;
}

function downloadChartPng(chartRef, slug, backgroundColor) {
  const url = chartRef.current?.getDataURL({
    type: 'png',
    pixelRatio: 2,
    backgroundColor: backgroundColor || '#FFFFFF',
  });
  if (!url) return;
  const safeSlug = String(slug || 'chart')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeSlug || 'chart'}-2x.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function ConfigOptionList({ label, options, value, onSelect }) {
  if (!options?.length) return null;
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
        {label}
      </p>
      <div className="max-h-40 space-y-0.5 overflow-y-auto pr-0.5">
        {options.map((opt) => {
          const optValue = typeof opt === 'string' ? opt : opt.value;
          const optLabel = typeof opt === 'string' ? opt : opt.label;
          const selected = value === optValue;
          return (
            <button
              key={optValue}
              type="button"
              onClick={() => onSelect(optValue)}
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors',
                selected
                  ? 'bg-surface-subtle font-medium text-fg'
                  : 'text-fg-muted hover:bg-surface-subtle/60 hover:text-fg'
              )}
            >
              <span className="truncate">{optLabel}</span>
              {selected && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ConfigSegmented({ label, options, value, onSelect }) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
        {label}
      </p>
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelect(opt.value)}
              className={cn(
                'rounded-md border px-2 py-1 text-[11px] font-medium transition-colors',
                active
                  ? 'border-line-strong bg-surface-subtle text-fg'
                  : 'border-transparent text-fg-muted hover:bg-surface-subtle/60 hover:text-fg'
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function ChartSection({
  rows,
  schema,
  chartConfig,
  onChartConfigChange,
  primaryColor,
  activeCategoryFilter,
  onCategoryClick,
}) {
  const { isDark } = useTheme();
  const tokens = useMemo(
    () => getChartThemeTokens(isDark, resolveAccent(isDark, primaryColor)),
    [isDark, primaryColor]
  );

  const trendChartRef = useRef(null);
  const donutChartRef = useRef(null);

  const hasDateColumn =
    (schema?.dateColumns?.length || 0) > 0 && Boolean(chartConfig.dateColumn);

  const trendMetricMeta = chartConfig.trendMetric
    ? schema?.columns?.[chartConfig.trendMetric]
    : null;
  const barMetricMeta = chartConfig.barMetric
    ? schema?.columns?.[chartConfig.barMetric]
    : null;
  const donutMetricMeta = chartConfig.donutMetric
    ? schema?.columns?.[chartConfig.donutMetric]
    : null;

  const isTrendCount = chartConfig.trendAgg === 'count' || !chartConfig.trendMetric;
  const isBarCount = chartConfig.barAgg === 'count' || !chartConfig.barMetric;
  const isDonutCount = chartConfig.donutAgg === 'count' || !chartConfig.donutMetric;

  // Panel 1 Data: Time-Series OR No-Date Numeric Distribution Histogram
  const timeSeriesResult = useMemo(() => {
    if (!hasDateColumn) return { data: [], granularity: 'day' };
    return buildTimeSeriesData(
      rows,
      chartConfig.dateColumn,
      chartConfig.trendMetric,
      chartConfig.trendAgg,
      chartConfig.granularity
    );
  }, [
    rows,
    hasDateColumn,
    chartConfig.dateColumn,
    chartConfig.trendMetric,
    chartConfig.trendAgg,
    chartConfig.granularity,
  ]);

  const fallbackDistData = useMemo(() => {
    if (hasDateColumn) return [];
    if (chartConfig.trendMetric) {
      return buildNumericDistributionData(
        rows,
        chartConfig.trendMetric,
        trendMetricMeta,
        8
      );
    }
    if (schema?.defaults?.primaryCategory) {
      return buildCategoryAggregation(
        rows,
        schema.defaults.primaryCategory,
        null,
        'count',
        8
      ).map((d) => ({
        label: d.name,
        value: d.value,
      }));
    }
    return [];
  }, [
    hasDateColumn,
    rows,
    chartConfig.trendMetric,
    trendMetricMeta,
    schema?.defaults?.primaryCategory,
  ]);

  // Panel 2 Data: Top Categories Ranked BarList
  const { barData, barMax, barGrandTotal } = useMemo(() => {
    const allGroups = buildCategoryAggregation(
      rows,
      chartConfig.barCategory,
      chartConfig.barMetric,
      chartConfig.barAgg,
      10000
    );
    const top = allGroups.slice(0, 8);
    const max = top.reduce((m, item) => Math.max(m, Math.max(0, item.value)), 0);
    const total = allGroups.reduce((s, item) => s + Math.max(0, item.value), 0);
    return { barData: top, barMax: max, barGrandTotal: total };
  }, [rows, chartConfig.barCategory, chartConfig.barMetric, chartConfig.barAgg]);

  // Panel 3 Data: Segment Share Donut
  const { donutData, donutTotal } = useMemo(() => {
    const raw = buildCategoryAggregation(
      rows,
      chartConfig.donutCategory,
      chartConfig.donutMetric,
      chartConfig.donutAgg,
      5,
      { foldOthers: true }
    );
    const hasExplicitOther =
      chartConfig.donutCategory &&
      rows.some(
        (r) => String(r[chartConfig.donutCategory] ?? '').trim() === 'Other'
      );
    const enriched = raw.map((item, idx) => {
      const isFoldedOther =
        item.name === 'Other' && idx === 5 && !hasExplicitOther;
      return {
        ...item,
        isFoldedOther,
        color: isFoldedOther
          ? isDark
            ? '#3F3F46'
            : '#D4D4D8'
          : tokens.palette[idx % tokens.palette.length],
      };
    });
    const total = enriched.reduce((sum, item) => sum + Math.max(0, item.value), 0);
    return { donutData: enriched, donutTotal: total };
  }, [
    rows,
    chartConfig.donutCategory,
    chartConfig.donutMetric,
    chartConfig.donutAgg,
    tokens.palette,
    isDark,
  ]);

  const activeFilterCol = activeCategoryFilter?.column || '';
  const activeFilterVal =
    activeCategoryFilter?.value && activeCategoryFilter.value !== '__ALL__'
      ? activeCategoryFilter.value
      : '';

  const isBarFiltered = Boolean(
    activeFilterVal && activeFilterCol === chartConfig.barCategory
  );
  const isDonutFiltered = Boolean(
    activeFilterVal && activeFilterCol === chartConfig.donutCategory
  );

  // Panel 1 ECharts Option
  const trendChartOption = useMemo(() => {
    if (hasDateColumn) {
      const data = timeSeriesResult.data;
      if (!data.length) return null;
      const showZoom = data.length >= 10;

      return {
        animationDuration: 280,
        color: [tokens.accent],
        grid: {
          top: 16,
          right: 16,
          left: 10,
          bottom: showZoom ? 54 : 14,
          containLabel: true,
        },
        tooltip: {
          trigger: 'axis',
          ...tokens.tooltip,
          axisPointer: {
            type: 'line',
            lineStyle: {
              color: tokens.borderStrong,
              width: 1,
              type: 'dashed',
            },
          },
          formatter: (params) => {
            const point = Array.isArray(params) ? params[0] : params;
            if (!point) return '';
            const item = data[point.dataIndex];
            const val = item?.value ?? point.value;
            const formatted = isTrendCount
              ? `${Number(val).toLocaleString()} records`
              : formatMetricValue(val, trendMetricMeta);
            const rowLine =
              !isTrendCount && item?.count !== undefined
                ? `<div style="margin-top:2px;font-size:11px;color:${tokens.fgMuted};font-variant-numeric:tabular-nums;">${item.count.toLocaleString()} rows</div>`
                : '';
            return `
              <div style="font-family:${tokens.fontFamily};min-width:128px;">
                <div style="font-size:11px;font-weight:500;color:${tokens.fgMuted};margin-bottom:4px;">${escapeHtml(item?.label || point.name)}</div>
                <div style="font-family:${tokens.monoFontFamily};font-size:13px;font-weight:600;color:${tokens.fg};font-variant-numeric:tabular-nums;">${escapeHtml(formatted)}</div>
                ${rowLine}
              </div>
            `;
          },
        },
        xAxis: {
          type: 'category',
          boundaryGap: false,
          data: data.map((d) => d.label),
          axisLine: tokens.axisLineStyle,
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: {
            ...tokens.axisLabelStyle,
            margin: 10,
            hideOverlap: true,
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
            margin: 12,
            formatter: (v) =>
              isTrendCount
                ? Number(v).toLocaleString()
                : formatMetricValue(v, trendMetricMeta, { compact: true }),
          },
        },
        ...(showZoom
          ? {
              dataZoom: [
                {
                  type: 'inside',
                  start: 0,
                  end: 100,
                  zoomOnMouseWheel: false,
                  moveOnMouseMove: true,
                },
                {
                  type: 'slider',
                  height: 18,
                  bottom: 6,
                  borderColor: tokens.border,
                  backgroundColor: tokens.surfaceSubtle,
                  fillerColor: hexToRgba(tokens.accent, isDark ? 0.24 : 0.14),
                  handleSize: '100%',
                  handleStyle: {
                    color: tokens.surface,
                    borderColor: tokens.borderStrong,
                    borderWidth: 1,
                  },
                  moveHandleSize: 0,
                  dataBackground: {
                    lineStyle: { color: tokens.borderStrong, width: 1 },
                    areaStyle: { color: hexToRgba(tokens.fgSubtle, 0.08) },
                  },
                  selectedDataBackground: {
                    lineStyle: { color: tokens.accent, width: 1 },
                    areaStyle: { color: hexToRgba(tokens.accent, 0.14) },
                  },
                  textStyle: {
                    color: tokens.fgSubtle,
                    fontFamily: tokens.monoFontFamily,
                    fontSize: 10,
                  },
                },
              ],
            }
          : {}),
        series: [
          {
            name: isTrendCount ? 'Records' : chartConfig.trendMetric || 'Value',
            type: 'line',
            data: data.map((d) => d.value),
            smooth: 0.18,
            showSymbol: data.length <= 2,
            symbol: 'circle',
            symbolSize: 6,
            emphasis: {
              scale: true,
              itemStyle: {
                color: tokens.accent,
                borderColor: tokens.surface,
                borderWidth: 2,
              },
            },
            itemStyle: {
              color: tokens.accent,
              borderColor: tokens.surface,
              borderWidth: 2,
            },
            lineStyle: {
              width: 2,
              color: tokens.accent,
            },
            areaStyle: {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  {
                    offset: 0,
                    color: hexToRgba(tokens.accent, isDark ? 0.22 : 0.14),
                  },
                  { offset: 1, color: hexToRgba(tokens.accent, 0) },
                ],
              },
            },
          },
        ],
      };
    }

    // Graceful No-Date Fallback: Monochrome Numeric Distribution Histogram
    if (!fallbackDistData.length) return null;
    return {
      animationDuration: 280,
      color: [tokens.accent],
      grid: {
        top: 16,
        right: 16,
        left: 10,
        bottom: 14,
        containLabel: true,
      },
      tooltip: {
        trigger: 'axis',
        ...tokens.tooltip,
        axisPointer: {
          type: 'shadow',
          shadowStyle: {
            color: hexToRgba(tokens.fgSubtle, isDark ? 0.12 : 0.06),
          },
        },
        formatter: (params) => {
          const point = Array.isArray(params) ? params[0] : params;
          if (!point) return '';
          return `
            <div style="font-family:${tokens.fontFamily};min-width:120px;">
              <div style="font-size:11px;font-weight:500;color:${tokens.fgMuted};margin-bottom:4px;">${escapeHtml(point.name)}</div>
              <div style="font-family:${tokens.monoFontFamily};font-size:13px;font-weight:600;color:${tokens.fg};font-variant-numeric:tabular-nums;">${Number(point.value).toLocaleString()} records</div>
            </div>
          `;
        },
      },
      xAxis: {
        type: 'category',
        data: fallbackDistData.map((d) => d.label),
        axisLine: tokens.axisLineStyle,
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: {
          ...tokens.axisLabelStyle,
          margin: 10,
          hideOverlap: true,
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
          margin: 12,
          formatter: (v) => Number(v).toLocaleString(),
        },
      },
      series: [
        {
          name: 'Records',
          type: 'bar',
          data: fallbackDistData.map((d) => d.value),
          barMaxWidth: 44,
          itemStyle: {
            color: tokens.accent,
            borderRadius: [3, 3, 0, 0],
          },
        },
      ],
    };
  }, [
    hasDateColumn,
    timeSeriesResult.data,
    fallbackDistData,
    tokens,
    isDark,
    isTrendCount,
    trendMetricMeta,
    chartConfig.trendMetric,
  ]);

  // Panel 3 ECharts Option: Segment Share Donut
  const donutChartOption = useMemo(() => {
    if (!donutData.length) return null;
    return {
      animationDuration: 280,
      tooltip: {
        trigger: 'item',
        ...tokens.tooltip,
        formatter: (params) => {
          const item = donutData[params.dataIndex];
          if (!item) return '';
          const formatted = isDonutCount
            ? `${Number(item.value).toLocaleString()} records`
            : formatMetricValue(item.value, donutMetricMeta);
          const pct =
            donutTotal > 0
              ? ((Math.max(0, item.value) / donutTotal) * 100).toFixed(1)
              : '0.0';
          return `
            <div style="font-family:${tokens.fontFamily};min-width:132px;">
              <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
                <span style="display:inline-block;width:8px;height:8px;border-radius:9999px;background:${item.color};"></span>
                <span style="font-size:11px;font-weight:500;color:${tokens.fgMuted};">${escapeHtml(item.name)}</span>
              </div>
              <div style="font-family:${tokens.monoFontFamily};font-size:13px;font-weight:600;color:${tokens.fg};font-variant-numeric:tabular-nums;">${escapeHtml(formatted)}</div>
              <div style="margin-top:2px;font-family:${tokens.monoFontFamily};font-size:11px;color:${tokens.fgMuted};font-variant-numeric:tabular-nums;">${pct}% share</div>
            </div>
          `;
        },
      },
      series: [
        {
          name: chartConfig.donutCategory || 'Segment',
          type: 'pie',
          radius: ['58%', '82%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: true,
          padAngle: 1.5,
          itemStyle: {
            borderRadius: 3,
            borderColor: tokens.surface,
            borderWidth: 2,
          },
          label: { show: false },
          labelLine: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 4,
          },
          data: donutData.map((item) => {
            const isSelected = isDonutFiltered && activeFilterVal === item.name;
            return {
              name: item.name,
              value: Math.max(0, item.value),
              itemStyle: {
                color: item.color,
                opacity: isDonutFiltered ? (isSelected ? 1 : 0.3) : 1,
              },
            };
          }),
        },
      ],
    };
  }, [
    donutData,
    donutTotal,
    tokens,
    isDonutCount,
    donutMetricMeta,
    chartConfig.donutCategory,
    isDonutFiltered,
    activeFilterVal,
  ]);

  const handleDonutChartClick = (params) => {
    if (!chartConfig.donutCategory || !onCategoryClick) return;
    const item = donutData[params?.dataIndex];
    if (!item || item.isFoldedOther) return;
    onCategoryClick(chartConfig.donutCategory, item.name);
  };

  const formattedDonutTotal = useMemo(() => {
    if (isDonutCount) return donutTotal.toLocaleString();
    return formatMetricValue(donutTotal, donutMetricMeta, {
      compact: Math.abs(donutTotal) >= 10_000,
    });
  }, [isDonutCount, donutTotal, donutMetricMeta]);

  const actionBtnClass =
    'inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[11px] font-medium text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-line-strong';

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* PANEL 1 (lg:col-span-12): Time-Series Trend OR No-Date Distribution Histogram */}
      <section className="print-card print-break-avoid rounded-lg border border-line bg-surface p-5 lg:col-span-12">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold tracking-tight text-fg">
              {hasDateColumn
                ? `${isTrendCount ? 'Record Volume' : chartConfig.trendMetric} Over Time`
                : `${chartConfig.trendMetric || 'Record'} Distribution`}
            </h3>
            <p className="mt-0.5 truncate text-xs text-fg-muted">
              {hasDateColumn
                ? `${AGG_LABELS[chartConfig.trendAgg] || chartConfig.trendAgg} by ${timeSeriesResult.granularity} (${chartConfig.dateColumn})`
                : 'No date column detected — showing numeric value frequency across bins'}
            </p>
          </div>

          <div
            data-export-ignore="true"
            className="no-print flex shrink-0 items-center gap-1.5"
          >
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Configure trend chart"
                  className={actionBtnClass}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>Configure</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-3">
                <div className="space-y-3">
                  {hasDateColumn && (
                    <>
                      <ConfigSegmented
                        label="Aggregation"
                        options={TREND_AGG_OPTIONS}
                        value={chartConfig.trendAgg}
                        onSelect={(v) => onChartConfigChange({ trendAgg: v })}
                      />
                      <div className="border-t border-line pt-2.5">
                        <ConfigSegmented
                          label="Period"
                          options={GRANULARITY_OPTIONS}
                          value={chartConfig.granularity}
                          onSelect={(v) => onChartConfigChange({ granularity: v })}
                        />
                      </div>
                    </>
                  )}

                  {(schema?.numericColumns?.length || 0) > 0 && (
                    <div className={cn(hasDateColumn && 'border-t border-line pt-2.5')}>
                      <ConfigOptionList
                        label="Metric Column"
                        options={schema.numericColumns}
                        value={chartConfig.trendMetric || ''}
                        onSelect={(v) =>
                          onChartConfigChange({
                            trendMetric: v,
                            ...(chartConfig.trendAgg === 'count' ? { trendAgg: 'sum' } : {}),
                          })
                        }
                      />
                    </div>
                  )}

                  {(schema?.dateColumns?.length || 0) > 1 && (
                    <div className="border-t border-line pt-2.5">
                      <ConfigOptionList
                        label="Date Column"
                        options={schema.dateColumns}
                        value={chartConfig.dateColumn || ''}
                        onSelect={(v) => onChartConfigChange({ dateColumn: v })}
                      />
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>

            <button
              type="button"
              onClick={() =>
                downloadChartPng(
                  trendChartRef,
                  hasDateColumn
                    ? `${chartConfig.trendMetric || 'records'}-trend`
                    : `${chartConfig.trendMetric || 'records'}-distribution`,
                  tokens.surface
                )
              }
              disabled={!trendChartOption}
              title="Download 2x Retina PNG"
              aria-label="Download trend chart as 2x PNG"
              className={cn(actionBtnClass, 'px-2 disabled:opacity-40')}
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="h-72 w-full">
          {trendChartOption ? (
            <EChart ref={trendChartRef} option={trendChartOption} />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-fg-subtle">
              {hasDateColumn
                ? 'No dated records match the current filters.'
                : 'Not enough numeric data points to render distribution.'}
            </div>
          )}
        </div>
      </section>

      {/* PANEL 2 (lg:col-span-7): Top Categories Ranked BarList (Tremor-inspired) */}
      <section className="print-card print-break-avoid flex flex-col rounded-lg border border-line bg-surface p-5 lg:col-span-7">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold tracking-tight text-fg">
              Top {chartConfig.barCategory || 'Categories'}
            </h3>
            <p className="mt-0.5 truncate text-xs text-fg-muted">
              Ranked by {isBarCount ? 'Record Count' : `${AGG_LABELS[chartConfig.barAgg] || 'Sum'} of ${chartConfig.barMetric}`}
              {onCategoryClick && barData.length > 0 ? ' · Click a row to cross-filter' : ''}
            </p>
          </div>

          <div
            data-export-ignore="true"
            className="no-print flex shrink-0 items-center gap-1.5"
          >
            {isBarFiltered && onCategoryClick && (
              <button
                type="button"
                onClick={() => onCategoryClick(chartConfig.barCategory, activeFilterVal)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-accent-soft px-2 text-[11px] font-medium text-accent transition-colors hover:border-line-strong"
                title="Clear cross-filter"
              >
                <span className="max-w-[96px] truncate">{activeFilterVal}</span>
                <X className="h-3 w-3 shrink-0" />
              </button>
            )}

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Configure ranked bar list"
                  className={actionBtnClass}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>Configure</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-3">
                <div className="space-y-3">
                  <ConfigSegmented
                    label="Aggregation"
                    options={TREND_AGG_OPTIONS}
                    value={chartConfig.barAgg}
                    onSelect={(v) => onChartConfigChange({ barAgg: v })}
                  />

                  {(schema?.categoricalColumns?.length || 0) > 0 && (
                    <div className="border-t border-line pt-2.5">
                      <ConfigOptionList
                        label="Category Column"
                        options={schema.categoricalColumns}
                        value={chartConfig.barCategory || ''}
                        onSelect={(v) => onChartConfigChange({ barCategory: v })}
                      />
                    </div>
                  )}

                  {(schema?.numericColumns?.length || 0) > 0 && (
                    <div className="border-t border-line pt-2.5">
                      <ConfigOptionList
                        label="Metric Column"
                        options={schema.numericColumns}
                        value={chartConfig.barMetric || ''}
                        onSelect={(v) =>
                          onChartConfigChange({
                            barMetric: v,
                            ...(chartConfig.barAgg === 'count' ? { barAgg: 'sum' } : {}),
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {barData.length > 0 ? (
          <div className="flex-1 space-y-1.5">
            {barData.map((item, idx) => {
              const widthPct =
                barMax > 0
                  ? Math.max(2, (Math.max(0, item.value) / barMax) * 100)
                  : 0;
              const sharePct =
                chartConfig.barAgg !== 'avg' && barGrandTotal > 0
                  ? (Math.max(0, item.value) / barGrandTotal) * 100
                  : null;
              const isSelected = isBarFiltered && activeFilterVal === item.name;
              const formattedValue = isBarCount
                ? item.value.toLocaleString()
                : formatMetricValue(item.value, barMetricMeta, {
                    compact: Math.abs(item.value) >= 1_000_000,
                  });

              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() =>
                    chartConfig.barCategory &&
                    onCategoryClick?.(chartConfig.barCategory, item.name)
                  }
                  aria-pressed={isSelected}
                  className={cn(
                    'group block w-full rounded-md border px-2.5 py-2 text-left transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-line-strong',
                    isSelected
                      ? 'border-line-strong bg-accent-soft/70'
                      : 'border-transparent hover:bg-surface-subtle/70'
                  )}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-4 shrink-0 font-mono text-[11px] tabular-nums text-fg-subtle">
                        {idx + 1}
                      </span>
                      {isSelected && (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: tokens.accent }}
                        />
                      )}
                      <span
                        className={cn(
                          'truncate text-xs',
                          isSelected
                            ? 'font-semibold text-fg'
                            : isBarFiltered
                            ? 'font-medium text-fg-muted'
                            : 'font-medium text-fg'
                        )}
                        title={item.name}
                      >
                        {item.name}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-baseline gap-2.5 font-mono tabular-nums">
                      <span className="text-xs font-semibold text-fg">
                        {formattedValue}
                      </span>
                      <span className="w-11 text-right text-[11px] text-fg-subtle">
                        {sharePct !== null
                          ? `${sharePct.toFixed(1)}%`
                          : `${item.count}r`}
                      </span>
                    </div>
                  </div>

                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: tokens.accent,
                        opacity: isSelected ? 1 : isBarFiltered ? 0.3 : 0.85,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex h-64 items-center justify-center text-xs text-fg-subtle">
            No categorical breakdown available for this CSV.
          </div>
        )}
      </section>

      {/* PANEL 3 (lg:col-span-5): Segment Share Donut (Apache ECharts) */}
      <section className="print-card print-break-avoid flex flex-col rounded-lg border border-line bg-surface p-5 lg:col-span-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold tracking-tight text-fg">
              Share by {chartConfig.donutCategory || 'Segment'}
            </h3>
            <p className="mt-0.5 truncate text-xs text-fg-muted">
              {isDonutCount
                ? 'Proportion of records'
                : `Proportion of ${chartConfig.donutMetric}`}
            </p>
          </div>

          <div
            data-export-ignore="true"
            className="no-print flex shrink-0 items-center gap-1.5"
          >
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Configure donut chart"
                  className={actionBtnClass}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>Configure</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-3">
                <div className="space-y-3">
                  <ConfigSegmented
                    label="Aggregation"
                    options={[
                      { value: 'sum', label: 'Sum' },
                      { value: 'count', label: 'Count' },
                    ]}
                    value={chartConfig.donutAgg === 'count' ? 'count' : 'sum'}
                    onSelect={(v) => onChartConfigChange({ donutAgg: v })}
                  />

                  {(schema?.categoricalColumns?.length || 0) > 0 && (
                    <div className="border-t border-line pt-2.5">
                      <ConfigOptionList
                        label="Segment Column"
                        options={schema.categoricalColumns}
                        value={chartConfig.donutCategory || ''}
                        onSelect={(v) => onChartConfigChange({ donutCategory: v })}
                      />
                    </div>
                  )}

                  {(schema?.numericColumns?.length || 0) > 0 && (
                    <div className="border-t border-line pt-2.5">
                      <ConfigOptionList
                        label="Metric Column"
                        options={schema.numericColumns}
                        value={chartConfig.donutMetric || ''}
                        onSelect={(v) =>
                          onChartConfigChange({
                            donutMetric: v,
                            ...(chartConfig.donutAgg === 'count'
                              ? { donutAgg: 'sum' }
                              : {}),
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>

            <button
              type="button"
              onClick={() =>
                downloadChartPng(
                  donutChartRef,
                  `${chartConfig.donutCategory || 'segment'}-share`,
                  tokens.surface
                )
              }
              disabled={!donutChartOption}
              title="Download 2x Retina PNG"
              aria-label="Download donut chart as 2x PNG"
              className={cn(actionBtnClass, 'px-2 disabled:opacity-40')}
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {donutData.length > 0 && donutChartOption ? (
          <div className="flex flex-1 flex-col justify-between gap-4">
            <div className="relative mx-auto h-52 w-full max-w-[260px]">
              <EChart
                ref={donutChartRef}
                option={donutChartOption}
                onChartClick={handleDonutChartClick}
              />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                <span className="text-[10px] font-medium uppercase tracking-wider text-fg-subtle">
                  {isDonutCount ? 'Records' : 'Total'}
                </span>
                <span
                  className="mt-0.5 max-w-full truncate font-mono text-base font-semibold tabular-nums tracking-tight text-fg"
                  title={formattedDonutTotal}
                >
                  {formattedDonutTotal}
                </span>
              </div>
            </div>

            <div className="divide-y divide-line border-t border-line">
              {donutData.map((item) => {
                const pct =
                  donutTotal > 0
                    ? ((Math.max(0, item.value) / donutTotal) * 100).toFixed(1)
                    : '0.0';
                const formattedVal = isDonutCount
                  ? item.value.toLocaleString()
                  : formatMetricValue(item.value, donutMetricMeta, {
                      compact: Math.abs(item.value) >= 100_000,
                    });
                const isSelected = isDonutFiltered && activeFilterVal === item.name;
                const clickable = Boolean(
                  !item.isFoldedOther && chartConfig.donutCategory && onCategoryClick
                );

                return (
                  <button
                    key={item.name}
                    type="button"
                    disabled={!clickable}
                    onClick={() =>
                      clickable &&
                      onCategoryClick(chartConfig.donutCategory, item.name)
                    }
                    className={cn(
                      'flex w-full items-center justify-between gap-2 px-1.5 py-1.5 text-left text-xs transition-colors',
                      clickable && 'hover:bg-surface-subtle/70',
                      !clickable && 'cursor-default',
                      isSelected && 'bg-accent-soft/70'
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor: item.color,
                          opacity: isDonutFiltered ? (isSelected ? 1 : 0.35) : 1,
                        }}
                      />
                      <span
                        className={cn(
                          'truncate',
                          isSelected
                            ? 'font-semibold text-fg'
                            : 'font-medium text-fg-muted'
                        )}
                        title={item.name}
                      >
                        {item.name}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-baseline gap-2.5 font-mono tabular-nums">
                      <span className="text-[11px] font-medium text-fg">
                        {formattedVal}
                      </span>
                      <span className="w-10 text-right text-[11px] text-fg-subtle">
                        {pct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex h-56 items-center justify-center text-xs text-fg-subtle">
            No distribution segments found.
          </div>
        )}
      </section>
    </div>
  );
}
