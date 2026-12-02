import React, { useMemo } from 'react';
import { SlidersHorizontal, Check } from 'lucide-react';
import { computeKpiMetric, buildTimeSeriesData } from '../../utils/csvAnalyzer';
import { useTheme } from '../../context/ThemeContext';
import { EChart, getChartThemeTokens } from '../ui/EChart';
import { Popover, PopoverTrigger, PopoverContent } from '../ui/primitives';
import { cn } from '../../lib/cn';

const AGG_OPTIONS = [
  { value: 'sum', label: 'Sum' },
  { value: 'avg', label: 'Avg' },
  { value: 'max', label: 'Max' },
  { value: 'min', label: 'Min' },
  { value: 'count', label: 'Count' },
  { value: 'top_category', label: 'Top Cat' },
];

const AGG_DISPLAY = {
  sum: 'Sum',
  avg: 'Avg',
  max: 'Max',
  min: 'Min',
  count: 'Total Records',
  top_category: 'Top Category',
};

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

export default function KpiCard({ index, config, rows, schema, onChange, accentColor }) {
  const { isDark } = useTheme();
  const tokens = useMemo(
    () => getChartThemeTokens(isDark, resolveAccent(isDark, accentColor)),
    [isDark, accentColor]
  );

  const isTopCat = config.aggregation === 'top_category';
  const isCount = config.aggregation === 'count';

  const metricResult = useMemo(
    () => computeKpiMetric(rows, config.column, config.aggregation, schema),
    [rows, config.column, config.aggregation, schema]
  );

  const columnChoices = isTopCat
    ? schema?.categoricalColumns || []
    : schema?.numericColumns || [];

  const titleLabel = isCount
    ? 'Total Records'
    : isTopCat
    ? `Top ${config.column || 'Category'}`
    : `${AGG_DISPLAY[config.aggregation] || config.aggregation} · ${config.column || 'Metric'}`;

  const dateCol = schema?.defaults?.dateColumn;

  const sparklineData = useMemo(() => {
    if (isTopCat || !dateCol || !rows?.length) return [];
    const sparkAgg = isCount
      ? 'count'
      : config.aggregation === 'avg'
      ? 'avg'
      : 'sum';
    const result = buildTimeSeriesData(
      rows,
      dateCol,
      isCount ? null : config.column,
      sparkAgg,
      'auto'
    );
    return result.data.length >= 3 ? result.data : [];
  }, [isTopCat, isCount, dateCol, rows, config.column, config.aggregation]);

  const sparklineOption = useMemo(() => {
    if (sparklineData.length < 3) return null;
    const values = sparklineData.map((d) => d.value);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const pad = maxVal === minVal ? Math.max(Math.abs(maxVal) * 0.1, 1) : (maxVal - minVal) * 0.12;

    return {
      animation: false,
      grid: { left: 1, right: 1, top: 4, bottom: 2, containLabel: false },
      tooltip: { show: false },
      xAxis: {
        type: 'category',
        show: false,
        boundaryGap: false,
        data: sparklineData.map((d) => d.label),
      },
      yAxis: {
        type: 'value',
        show: false,
        min: minVal - pad,
        max: maxVal + pad,
      },
      series: [
        {
          type: 'line',
          data: values,
          smooth: 0.2,
          showSymbol: false,
          silent: true,
          lineStyle: {
            width: 1.5,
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
                { offset: 0, color: hexToRgba(tokens.accent, isDark ? 0.2 : 0.13) },
                { offset: 1, color: hexToRgba(tokens.accent, 0) },
              ],
            },
          },
        },
      ],
    };
  }, [sparklineData, tokens.accent, isDark]);

  const handleAggregationChange = (nextAgg) => {
    let nextCol = config.column;
    if (nextAgg === 'top_category') {
      nextCol =
        schema?.defaults?.primaryCategory ||
        schema?.categoricalColumns?.[0] ||
        '';
    } else if (
      nextAgg !== 'count' &&
      !(schema?.numericColumns || []).includes(nextCol)
    ) {
      nextCol =
        schema?.defaults?.primaryMetric ||
        schema?.numericColumns?.[0] ||
        '';
    } else if (nextAgg === 'count') {
      nextCol = '';
    }
    onChange?.({ aggregation: nextAgg, column: nextCol });
  };

  return (
    <div
      className={cn(
        'print-break-avoid relative flex flex-col justify-between bg-surface p-4 sm:p-5',
        index >= 2 && 'sm:border-t sm:border-line lg:border-t-0'
      )}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <p
            className="min-w-0 truncate text-[11px] font-medium uppercase tracking-wider text-fg-subtle"
            title={titleLabel}
          >
            {titleLabel}
          </p>

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                data-export-ignore="true"
                aria-label={`Configure KPI ${index + 1}`}
                className="no-print flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-surface-subtle hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-line-strong"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-3">
              <div className="space-y-3">
                <div>
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
                    Aggregation
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {AGG_OPTIONS.map((opt) => {
                      const active = config.aggregation === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleAggregationChange(opt.value)}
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

                {!isCount && columnChoices.length > 0 && (
                  <div className="border-t border-line pt-2.5">
                    <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">
                      {isTopCat ? 'Category Column' : 'Metric Column'}
                    </p>
                    <div className="max-h-44 space-y-0.5 overflow-y-auto pr-0.5">
                      {columnChoices.map((col) => {
                        const selected = config.column === col;
                        return (
                          <button
                            key={col}
                            type="button"
                            onClick={() => onChange?.({ ...config, column: col })}
                            className={cn(
                              'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors',
                              selected
                                ? 'bg-surface-subtle font-medium text-fg'
                                : 'text-fg-muted hover:bg-surface-subtle/60 hover:text-fg'
                            )}
                          >
                            <span className="truncate">{col}</span>
                            {selected && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <p
          className={cn(
            'mt-2 font-semibold tracking-tight text-fg',
            isTopCat
              ? 'line-clamp-2 text-xl leading-snug sm:text-2xl'
              : 'truncate tabular-nums text-2xl sm:text-3xl'
          )}
          title={String(metricResult.display)}
        >
          {metricResult.display}
        </p>

        <p className="mt-1 truncate text-xs tabular-nums text-fg-muted">
          {metricResult.subtitle}
        </p>
      </div>

      {sparklineOption && (
        <div className="mt-3 h-9 w-full" aria-hidden="true">
          <EChart option={sparklineOption} />
        </div>
      )}
    </div>
  );
}
