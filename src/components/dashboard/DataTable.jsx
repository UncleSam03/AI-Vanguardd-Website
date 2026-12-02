import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  useTable,
  tableFeatures,
  rowSortingFeature,
  columnVisibilityFeature,
  createCoreRowModel,
  createSortedRowModel,
  flexRender,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ChevronUp,
  ChevronDown,
  Columns3,
  Search,
  X,
} from 'lucide-react';
import {
  parseNumericValue,
  parseDateValue,
  formatMetricValue,
} from '../../utils/csvAnalyzer';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
} from '../ui/primitives';
import { cn } from '../../lib/cn';

const ROW_HEIGHT = 38;
const PRINT_ROW_LIMIT = 25;

// Static TanStack Table v9 feature bundle (verified against @tanstack/react-table@9.3.1)
const gridFeatures = tableFeatures({
  rowSortingFeature,
  columnVisibilityFeature,
  coreRowModel: createCoreRowModel(),
  sortedRowModel: createSortedRowModel(),
});

export default function DataTable({ rows = [], schema, primaryColor }) {
  const scrollContainerRef = useRef(null);
  const [sorting, setSorting] = useState([]);
  const [columnVisibility, setColumnVisibility] = useState({});
  const [columnSearch, setColumnSearch] = useState('');

  const headers = schema?.headers || [];
  const headersKey = headers.join('\u0000');

  // Reset sorting, visibility, local search, and scroll offset when a new dataset schema loads
  useEffect(() => {
    setSorting([]);
    setColumnVisibility({});
    setColumnSearch('');
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [headersKey]);

  // Return to top when filtered rows, sort order, or inline column search changes
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [rows, sorting, columnSearch]);

  const primaryMetric = schema?.defaults?.primaryMetric || null;

  // Max absolute value of primary numeric metric for proportional data-bar backgrounds
  const primaryMetricMaxAbs = useMemo(() => {
    if (!primaryMetric || !rows.length) return 0;
    let maxAbs = 0;
    for (let i = 0; i < rows.length; i++) {
      const parsed = parseNumericValue(rows[i][primaryMetric]);
      if (parsed.value !== null) {
        const abs = Math.abs(parsed.value);
        if (abs > maxAbs) maxAbs = abs;
      }
    }
    return maxAbs;
  }, [rows, primaryMetric]);

  // Fast table-local filter across currently visible columns
  const visibleHeaders = useMemo(
    () => headers.filter((h) => columnVisibility[h] !== false),
    [headers, columnVisibility]
  );

  const displayRows = useMemo(() => {
    const q = columnSearch.trim().toLowerCase();
    if (!q) return rows;
    const colsToCheck = visibleHeaders.length ? visibleHeaders : headers;
    return rows.filter((row) => {
      for (let i = 0; i < colsToCheck.length; i++) {
        const cell = row[colsToCheck[i]];
        if (cell !== undefined && cell !== null && String(cell).toLowerCase().includes(q)) {
          return true;
        }
      }
      return false;
    });
  }, [rows, columnSearch, visibleHeaders, headers]);

  const columns = useMemo(() => {
    return headers.map((header) => {
      const meta = schema?.columns?.[header];
      const isNumeric = meta?.type === 'numeric';
      const isDate = meta?.type === 'date';
      const isPrimaryMetric = primaryMetric && header === primaryMetric && isNumeric;

      let sortFn;
      if (isNumeric) {
        sortFn = (rowA, rowB, colId) => {
          const a = parseNumericValue(rowA.getValue(colId)).value;
          const b = parseNumericValue(rowB.getValue(colId)).value;
          if (a === null && b === null) return 0;
          if (a === null) return -1;
          if (b === null) return 1;
          return a - b;
        };
      } else if (isDate) {
        sortFn = (rowA, rowB, colId) => {
          const a = parseDateValue(rowA.getValue(colId))?.getTime() ?? null;
          const b = parseDateValue(rowB.getValue(colId))?.getTime() ?? null;
          if (a === null && b === null) return 0;
          if (a === null) return -1;
          if (b === null) return 1;
          return a - b;
        };
      } else {
        sortFn = (rowA, rowB, colId) => {
          const a = String(rowA.getValue(colId) ?? '').trim();
          const b = String(rowB.getValue(colId) ?? '').trim();
          return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
        };
      }

      return {
        id: header,
        accessorFn: (row) => row[header],
        header,
        sortFn,
        sortDescFirst: isNumeric || isDate,
        meta: {
          colMeta: meta,
          isNumeric,
          isDate,
          isPrimaryMetric,
        },
        cell: (info) => {
          const raw = info.getValue();
          const hasRaw = raw !== undefined && raw !== null && String(raw).trim() !== '';

          if (isNumeric) {
            if (!hasRaw) return <span className="text-fg-subtle">—</span>;
            const parsed = parseNumericValue(raw);
            if (parsed.value === null) {
              return <span>{String(raw)}</span>;
            }
            const formatted = meta?.isIdLike
              ? String(raw).trim()
              : formatMetricValue(parsed.value, meta);

            if (isPrimaryMetric && primaryMetricMaxAbs > 0) {
              const pct = Math.min(100, Math.max(2, (Math.abs(parsed.value) / primaryMetricMaxAbs) * 100));
              return (
                <div className="relative flex items-center justify-end">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 rounded-[2px]"
                    style={{
                      width: `${pct.toFixed(1)}%`,
                      backgroundColor: primaryColor || 'var(--accent)',
                      opacity: 0.12,
                    }}
                  />
                  <span className="relative z-10 px-1 font-medium text-fg">
                    {formatted}
                  </span>
                </div>
              );
            }

            return <span className="text-fg">{formatted}</span>;
          }

          if (!hasRaw) return <span className="text-fg-subtle">—</span>;
          return <span>{String(raw)}</span>;
        },
      };
    });
  }, [headers, schema?.columns, primaryMetric, primaryMetricMaxAbs, primaryColor]);

  const table = useTable({
    features: gridFeatures,
    data: displayRows,
    columns,
    state: {
      sorting,
      columnVisibility,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    enableMultiSort: true,
  });

  const sortedRows = table.getRowModel().rows;
  const headerGroups = table.getHeaderGroups();
  const allLeafColumns = table.getAllLeafColumns();
  const visibleLeafColumns = table.getVisibleLeafColumns();
  const hiddenColumnCount = allLeafColumns.length - visibleLeafColumns.length;

  const rowVirtualizer = useVirtualizer({
    count: sortedRows.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  const virtualRows = rowVirtualizer.getVirtualItems();
  const totalSize = rowVirtualizer.getTotalSize();
  const paddingTop = virtualRows.length > 0 ? virtualRows[0].start : 0;
  const paddingBottom =
    virtualRows.length > 0
      ? Math.max(0, totalSize - virtualRows[virtualRows.length - 1].end)
      : 0;

  const printRows = useMemo(
    () => sortedRows.slice(0, PRINT_ROW_LIMIT),
    [sortedRows]
  );

  const handleToggleColumn = (column, nextChecked) => {
    // Always preserve at least 1 visible column
    if (!nextChecked && visibleLeafColumns.length <= 1) return;
    column.toggleVisibility(Boolean(nextChecked));
  };

  return (
    <section className="print-card overflow-hidden rounded-lg border border-line bg-surface">
      {/* Compact Swiss Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-sm font-semibold tracking-tight text-fg">
            Records
          </h3>
          <span className="font-mono text-xs tabular-nums text-fg-muted">
            {columnSearch.trim()
              ? `${sortedRows.length.toLocaleString()} / ${rows.length.toLocaleString()}`
              : sortedRows.length.toLocaleString()}
          </span>

          {sorting.length > 0 && (
            <button
              type="button"
              onClick={() => setSorting([])}
              className="no-print inline-flex items-center gap-1 rounded border border-line bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium text-fg-muted transition-colors hover:text-fg"
              title="Clear column sorting"
            >
              <span>
                Sorted ({sorting.length})
              </span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {/* Subtle Search-Within-Visible-Columns Input */}
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2 h-3 w-3 text-fg-subtle" />
            <input
              type="text"
              value={columnSearch}
              onChange={(e) => setColumnSearch(e.target.value)}
              placeholder={
                hiddenColumnCount > 0
                  ? `Search ${visibleLeafColumns.length} visible cols...`
                  : 'Search columns...'
              }
              aria-label="Search within visible columns"
              className="w-40 rounded-md border border-line bg-surface-subtle py-1 pl-6 pr-6 text-xs text-fg placeholder:text-fg-subtle transition-colors focus:border-line-strong focus:bg-surface focus:outline-none sm:w-48"
            />
            {columnSearch && (
              <button
                type="button"
                onClick={() => setColumnSearch('')}
                aria-label="Clear column search"
                className="absolute right-1.5 text-fg-subtle hover:text-fg"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Radix DropdownMenu for Column Visibility */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg"
              >
                <Columns3 className="h-3.5 w-3.5" />
                <span>Columns</span>
                {hiddenColumnCount > 0 && (
                  <span className="font-mono text-[10px] tabular-nums text-accent">
                    {visibleLeafColumns.length}/{allLeafColumns.length}
                  </span>
                )}
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="max-h-72 w-56 overflow-y-auto">
              <div className="flex items-center justify-between px-2.5 py-1.5">
                <DropdownMenuLabel className="p-0">
                  Visible columns
                </DropdownMenuLabel>
                {hiddenColumnCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setColumnVisibility({})}
                    className="text-[11px] font-medium text-accent hover:underline"
                  >
                    Show all
                  </button>
                )}
              </div>
              <DropdownMenuSeparator />
              {allLeafColumns.map((column) => {
                const isVisible = column.getIsVisible();
                const isLastVisible = isVisible && visibleLeafColumns.length <= 1;
                return (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={isVisible}
                    disabled={isLastVisible}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(checked) => handleToggleColumn(column, checked)}
                  >
                    <span className="truncate" title={column.id}>
                      {column.id}
                    </span>
                  </DropdownMenuCheckboxItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Screen View: 60fps Virtualized Scroll Container with Sticky Header */}
      <div
        ref={scrollContainerRef}
        className="max-h-[460px] overflow-auto print:hidden"
      >
        <table className="w-full border-separate border-spacing-0 text-left text-xs">
          <thead className="sticky top-0 z-10 bg-surface-subtle">
            {headerGroups.map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const colMeta = header.column.columnDef.meta;
                  const isNumeric = Boolean(colMeta?.isNumeric);
                  const sorted = header.column.getIsSorted();
                  const sortIndex = header.column.getSortIndex();
                  const toggleSorting = header.column.getToggleSortingHandler();

                  return (
                    <th
                      key={header.id}
                      scope="col"
                      onClick={toggleSorting}
                      title="Click to sort · Shift+click to multi-sort"
                      className={cn(
                        'group cursor-pointer select-none whitespace-nowrap border-b border-line bg-surface-subtle px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle transition-colors hover:text-fg',
                        isNumeric ? 'text-right' : 'text-left'
                      )}
                    >
                      <div
                        className={cn(
                          'inline-flex items-center gap-1',
                          isNumeric && 'flex-row-reverse'
                        )}
                      >
                        <span>
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                        </span>
                        <span className="inline-flex items-center">
                          {sorted === 'asc' ? (
                            <ChevronUp className="h-3.5 w-3.5 text-fg" />
                          ) : sorted === 'desc' ? (
                            <ChevronDown className="h-3.5 w-3.5 text-fg" />
                          ) : (
                            <ChevronDown className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-40" />
                          )}
                          {sorting.length > 1 && sortIndex >= 0 && (
                            <span className="ml-0.5 font-mono text-[9px] tabular-nums text-accent">
                              {sortIndex + 1}
                            </span>
                          )}
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>

          <tbody className="bg-surface">
            {sortedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(1, visibleLeafColumns.length)}
                  className="px-4 py-10 text-center text-xs text-fg-subtle"
                >
                  No records match your current filter criteria.
                </td>
              </tr>
            ) : (
              <>
                {paddingTop > 0 && (
                  <tr aria-hidden="true">
                    <td
                      colSpan={Math.max(1, visibleLeafColumns.length)}
                      style={{ height: `${paddingTop}px`, padding: 0, border: 0 }}
                    />
                  </tr>
                )}

                {virtualRows.map((virtualRow) => {
                  const row = sortedRows[virtualRow.index];
                  return (
                    <tr
                      key={row.id}
                      style={{ height: `${ROW_HEIGHT}px` }}
                      className="transition-colors hover:bg-surface-subtle"
                    >
                      {row.getVisibleCells().map((cell) => {
                        const colMeta = cell.column.columnDef.meta;
                        const isNumeric = Boolean(colMeta?.isNumeric);
                        const rawVal = cell.getValue();
                        const titleText =
                          rawVal !== undefined && rawVal !== null
                            ? String(rawVal)
                            : '';

                        return (
                          <td
                            key={cell.id}
                            title={titleText}
                            className={cn(
                              'max-w-[260px] truncate whitespace-nowrap border-b border-line px-3.5 py-2 text-fg-muted',
                              isNumeric && 'text-right font-mono tabular-nums text-fg'
                            )}
                          >
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext()
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {paddingBottom > 0 && (
                  <tr aria-hidden="true">
                    <td
                      colSpan={Math.max(1, visibleLeafColumns.length)}
                      style={{ height: `${paddingBottom}px`, padding: 0, border: 0 }}
                    />
                  </tr>
                )}
              </>
            )}
          </tbody>
        </table>
      </div>

      {/* Subtle Bottom Status Strip (Screen Only) */}
      <div className="no-print flex items-center justify-between border-t border-line bg-surface-subtle px-4 py-1.5 text-[11px] text-fg-subtle">
        <span className="font-mono tabular-nums">
          {visibleLeafColumns.length} of {allLeafColumns.length} columns
        </span>
        <span>Click header to sort · Shift+click for multi-sort</span>
      </div>

      {/* Crisp Print Fallback (unclipped, no scrollbars, top 25 sorted rows) */}
      <div className="hidden print:block">
        <table className="w-full border-collapse text-left text-[11px]">
          <thead>
            {headerGroups.map((headerGroup) => (
              <tr key={`print-hg-${headerGroup.id}`}>
                {headerGroup.headers.map((header) => {
                  const isNumeric = Boolean(header.column.columnDef.meta?.isNumeric);
                  return (
                    <th
                      key={`print-th-${header.id}`}
                      className={cn(
                        'whitespace-nowrap border-b border-line-strong bg-surface-subtle px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-fg-subtle',
                        isNumeric ? 'text-right' : 'text-left'
                      )}
                    >
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {printRows.map((row) => (
              <tr key={`print-row-${row.id}`} className="border-b border-line">
                {row.getVisibleCells().map((cell) => {
                  const isNumeric = Boolean(cell.column.columnDef.meta?.isNumeric);
                  return (
                    <td
                      key={`print-cell-${cell.id}`}
                      className={cn(
                        'max-w-[200px] truncate whitespace-nowrap px-2.5 py-1.5 text-fg',
                        isNumeric && 'text-right font-mono tabular-nums'
                      )}
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {sortedRows.length > PRINT_ROW_LIMIT && (
          <p className="border-t border-line px-3 py-1.5 font-mono text-[10px] tabular-nums text-fg-subtle">
            Showing first {PRINT_ROW_LIMIT} of {sortedRows.length.toLocaleString()} records in print view.
          </p>
        )}
      </div>
    </section>
  );
}
