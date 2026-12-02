import React, { useMemo, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Calendar,
  X,
  Check,
  RotateCcw,
  ChevronDown,
} from 'lucide-react';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '../ui/primitives';
import { cn } from '../../lib/cn';

/**
 * Subtracts N days from a YYYY-MM-DD date string using UTC math to avoid timezone drift.
 */
function subtractDaysISO(isoDate, days) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

function formatShortDate(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default function FilterBar({
  schema,
  allRows = [],
  filteredCount = 0,
  filters,
  onFilterChange,
  onReset,
}) {
  const [catOpen, setCatOpen] = useState(false);
  const [catSearch, setCatSearch] = useState('');
  const [dateOpen, setDateOpen] = useState(false);

  const categoricalColumns = schema?.categoricalColumns || [];
  const activeCategoryColumn =
    filters?.categoryColumn && categoricalColumns.includes(filters.categoryColumn)
      ? filters.categoryColumn
      : categoricalColumns[0] || '';

  const categoryOptions = useMemo(() => {
    if (!activeCategoryColumn) return [];
    const counts = new Map();
    for (const row of allRows) {
      const raw = row[activeCategoryColumn];
      const val =
        raw !== undefined && raw !== null && String(raw).trim() !== ''
          ? String(raw).trim()
          : 'Unspecified';
      counts.set(val, (counts.get(val) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
      .slice(0, 200);
  }, [allRows, activeCategoryColumn]);

  const filteredCategoryOptions = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return categoryOptions;
    return categoryOptions.filter((opt) => opt.value.toLowerCase().includes(q));
  }, [categoryOptions, catSearch]);

  const dateColumn = schema?.defaults?.dateColumn || null;
  const minDateBound = schema?.dateBounds?.min || '';
  const maxDateBound = schema?.dateBounds?.max || '';

  const preset30Start = useMemo(
    () => (maxDateBound ? subtractDaysISO(maxDateBound, 30) : ''),
    [maxDateBound]
  );
  const preset90Start = useMemo(
    () => (maxDateBound ? subtractDaysISO(maxDateBound, 90) : ''),
    [maxDateBound]
  );

  const searchQuery = filters?.searchQuery || '';
  const categoryValue = filters?.categoryValue || '__ALL__';
  const startDate = filters?.startDate || '';
  const endDate = filters?.endDate || '';

  const hasCategoryFilter = Boolean(activeCategoryColumn && categoryValue && categoryValue !== '__ALL__');
  const hasDateFilter = Boolean(startDate || endDate);
  const hasSearchFilter = Boolean(searchQuery.trim());
  const hasActiveFilters = hasSearchFilter || hasCategoryFilter || hasDateFilter;

  const activeDatePreset = useMemo(() => {
    if (!startDate && !endDate) return 'all';
    if (
      preset30Start &&
      startDate === preset30Start &&
      (!endDate || endDate === maxDateBound)
    ) {
      return '30d';
    }
    if (
      preset90Start &&
      startDate === preset90Start &&
      (!endDate || endDate === maxDateBound)
    ) {
      return '90d';
    }
    return 'custom';
  }, [startDate, endDate, preset30Start, preset90Start, maxDateBound]);

  const handleDatePreset = (preset) => {
    if (preset === 'all') {
      onFilterChange({ startDate: '', endDate: '' });
    } else if (preset === '30d' && preset30Start) {
      onFilterChange({ startDate: preset30Start, endDate: maxDateBound });
    } else if (preset === '90d' && preset90Start) {
      onFilterChange({ startDate: preset90Start, endDate: maxDateBound });
    }
  };

  const dateChipLabel = useMemo(() => {
    if (activeDatePreset === '30d') return 'Last 30d';
    if (activeDatePreset === '90d') return 'Last 90d';
    if (startDate && endDate) {
      return `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`;
    }
    if (startDate) return `From ${formatShortDate(startDate)}`;
    if (endDate) return `Until ${formatShortDate(endDate)}`;
    return '';
  }, [activeDatePreset, startDate, endDate]);

  return (
    <div className="no-print rounded-lg border border-line bg-surface px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* Minimal Borderless Search Input */}
        <div className="relative flex min-w-[180px] flex-1 items-center">
          <Search className="pointer-events-none h-3.5 w-3.5 shrink-0 text-fg-subtle" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onFilterChange({ searchQuery: e.target.value })}
            placeholder="Search records across all columns..."
            aria-label="Search records"
            className="w-full bg-transparent py-1 pl-2 pr-6 text-xs text-fg placeholder:text-fg-subtle focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onFilterChange({ searchQuery: '' })}
              aria-label="Clear search"
              className="absolute right-0.5 rounded p-0.5 text-fg-subtle transition-colors hover:bg-surface-subtle hover:text-fg"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Hairline Divider */}
        {(categoricalColumns.length > 0 || dateColumn) && (
          <div className="hidden h-4 w-px bg-line sm:block" aria-hidden="true" />
        )}

        {/* Category Filter Popover */}
        {categoricalColumns.length > 0 && (
          <Popover
            open={catOpen}
            onOpenChange={(open) => {
              setCatOpen(open);
              if (!open) setCatSearch('');
            }}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                  hasCategoryFilter
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line bg-surface text-fg-muted hover:bg-surface-subtle hover:text-fg'
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filter</span>
                {hasCategoryFilter && (
                  <span className="max-w-[110px] truncate font-semibold">
                    · {categoryValue}
                  </span>
                )}
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>
            </PopoverTrigger>

            <PopoverContent align="start" className="w-72 p-0">
              {/* Column Picker */}
              <div className="border-b border-line px-3 py-2">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                  Dimension
                </p>
                <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
                  {categoricalColumns.map((col) => {
                    const isSelected = col === activeCategoryColumn;
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => {
                          onFilterChange({
                            categoryColumn: col,
                            categoryValue: '__ALL__',
                          });
                          setCatSearch('');
                        }}
                        className={cn(
                          'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                          isSelected
                            ? 'bg-fg text-surface'
                            : 'bg-surface-subtle text-fg-muted hover:text-fg'
                        )}
                      >
                        {col}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Search within dimension values */}
              <div className="relative border-b border-line px-2.5 py-1.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle" />
                <input
                  type="text"
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  placeholder={`Filter ${activeCategoryColumn} values...`}
                  className="w-full bg-transparent py-0.5 pl-6 pr-5 text-xs text-fg placeholder:text-fg-subtle focus:outline-none"
                />
                {catSearch && (
                  <button
                    type="button"
                    onClick={() => setCatSearch('')}
                    aria-label="Clear value search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-subtle hover:text-fg"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Scrollable Options List */}
              <div className="max-h-52 overflow-y-auto p-1">
                {!catSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      onFilterChange({
                        categoryColumn: activeCategoryColumn,
                        categoryValue: '__ALL__',
                      });
                      setCatOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface-subtle',
                      categoryValue === '__ALL__'
                        ? 'font-semibold text-fg'
                        : 'text-fg-muted'
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Check
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          categoryValue === '__ALL__' ? 'opacity-100 text-accent' : 'opacity-0'
                        )}
                      />
                      <span>All {activeCategoryColumn}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-fg-subtle">
                      {allRows.length.toLocaleString()}
                    </span>
                  </button>
                )}

                {filteredCategoryOptions.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-fg-subtle">
                    No matching values
                  </p>
                ) : (
                  filteredCategoryOptions.map((opt) => {
                    const isSelected = categoryValue === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onFilterChange({
                            categoryColumn: activeCategoryColumn,
                            categoryValue: opt.value,
                          });
                          setCatOpen(false);
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface-subtle',
                          isSelected ? 'font-semibold text-fg' : 'text-fg-muted'
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Check
                            className={cn(
                              'h-3.5 w-3.5 shrink-0',
                              isSelected ? 'opacity-100 text-accent' : 'opacity-0'
                            )}
                          />
                          <span className="truncate" title={opt.value}>
                            {opt.value}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-fg-subtle">
                          {opt.count.toLocaleString()}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </PopoverContent>
          </Popover>
        )}

        {/* Quick Date Range Segmented Bar + Custom Date Popover */}
        {dateColumn && (
          <div className="inline-flex items-center rounded-md border border-line bg-surface-subtle p-0.5">
            {maxDateBound && (
              <>
                {[
                  { id: 'all', label: 'All' },
                  { id: '30d', label: '30d' },
                  { id: '90d', label: '90d' },
                ].map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => handleDatePreset(seg.id)}
                    className={cn(
                      'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                      activeDatePreset === seg.id
                        ? 'bg-surface text-fg shadow-sm'
                        : 'text-fg-muted hover:text-fg'
                    )}
                  >
                    {seg.label}
                  </button>
                ))}
              </>
            )}

            <Popover open={dateOpen} onOpenChange={setDateOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                    activeDatePreset === 'custom'
                      ? 'bg-surface text-accent shadow-sm'
                      : 'text-fg-muted hover:text-fg'
                  )}
                >
                  <Calendar className="h-3 w-3" />
                  <span>Custom</span>
                </button>
              </PopoverTrigger>

              <PopoverContent align="end" className="w-64 p-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                    {dateColumn}
                  </span>
                  {hasDateFilter && (
                    <button
                      type="button"
                      onClick={() => onFilterChange({ startDate: '', endDate: '' })}
                      className="text-[11px] font-medium text-fg-muted transition-colors hover:text-fg"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="filter-start-date"
                      className="mb-1 block text-[11px] font-medium text-fg-muted"
                    >
                      Start date
                    </label>
                    <input
                      id="filter-start-date"
                      type="date"
                      value={startDate}
                      min={minDateBound || undefined}
                      max={endDate || maxDateBound || undefined}
                      onChange={(e) => onFilterChange({ startDate: e.target.value })}
                      className="w-full rounded-md border border-line bg-surface-subtle px-2.5 py-1.5 font-mono text-xs tabular-nums text-fg focus:border-line-strong focus:outline-none [color-scheme:light] dark:[color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="filter-end-date"
                      className="mb-1 block text-[11px] font-medium text-fg-muted"
                    >
                      End date
                    </label>
                    <input
                      id="filter-end-date"
                      type="date"
                      value={endDate}
                      min={startDate || minDateBound || undefined}
                      max={maxDateBound || undefined}
                      onChange={(e) => onFilterChange({ endDate: e.target.value })}
                      className="w-full rounded-md border border-line bg-surface-subtle px-2.5 py-1.5 font-mono text-xs tabular-nums text-fg focus:border-line-strong focus:outline-none [color-scheme:light] dark:[color-scheme:dark]"
                    />
                  </div>
                </div>

                {minDateBound && maxDateBound && (
                  <p className="mt-2.5 border-t border-line pt-2 font-mono text-[10px] tabular-nums text-fg-subtle">
                    Range: {minDateBound} → {maxDateBound}
                  </p>
                )}
              </PopoverContent>
            </Popover>
          </div>
        )}

        {/* Right-Aligned Row Counter & Quiet Reset */}
        <div className="ml-auto flex items-center gap-2">
          <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-fg-muted">
            <strong className="font-semibold text-fg">
              {filteredCount.toLocaleString()}
            </strong>
            <span className="text-fg-subtle">
              {' '}
              / {allRows.length.toLocaleString()} rows
            </span>
          </span>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Removable Filter Chips (cross-filter + date + search visibility) */}
      {(hasCategoryFilter || hasDateFilter || hasSearchFilter) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line pt-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
            Active:
          </span>

          {hasCategoryFilter && (
            <span className="inline-flex items-center gap-1 rounded-md border border-accent bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
              <span className="text-fg-muted">{activeCategoryColumn}:</span>
              <span className="max-w-[180px] truncate font-semibold" title={categoryValue}>
                {categoryValue}
              </span>
              <button
                type="button"
                onClick={() => onFilterChange({ categoryValue: '__ALL__' })}
                aria-label={`Remove ${activeCategoryColumn} filter`}
                className="ml-0.5 rounded p-0.5 transition-colors hover:bg-surface"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {hasDateFilter && (
            <span className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-fg">
              <span className="text-fg-muted">{dateColumn || 'Date'}:</span>
              <span className="font-mono tabular-nums">{dateChipLabel}</span>
              <button
                type="button"
                onClick={() => onFilterChange({ startDate: '', endDate: '' })}
                aria-label="Remove date filter"
                className="ml-0.5 rounded p-0.5 text-fg-subtle transition-colors hover:bg-surface hover:text-fg"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {hasSearchFilter && (
            <span className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-fg">
              <span className="text-fg-muted">Search:</span>
              <span className="max-w-[160px] truncate">&ldquo;{searchQuery.trim()}&rdquo;</span>
              <button
                type="button"
                onClick={() => onFilterChange({ searchQuery: '' })}
                aria-label="Remove search filter"
                className="ml-0.5 rounded p-0.5 text-fg-subtle transition-colors hover:bg-surface hover:text-fg"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
