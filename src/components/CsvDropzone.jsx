import React, { useRef, useState } from 'react';
import { Upload, Lock, AlertCircle, ArrowUpRight, FileSpreadsheet } from 'lucide-react';
import { SAMPLE_DATASETS } from '../data/sampleDatasets';
import { cn } from '../lib/cn';

export default function CsvDropzone({
  onCsvLoaded,
  compact = false,
  hideSamples = false,
  title = 'Drop any CSV file to inspect your data',
  subtitle = 'Automatically detects dates, currencies, percentages, and categories in under 2 seconds.',
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');
  const [loadingName, setLoadingName] = useState('');

  const handleFile = (file) => {
    setError('');
    if (!file) return;

    const isCsv =
      file.name.toLowerCase().endsWith('.csv') ||
      file.type === 'text/csv' ||
      file.type === 'application/vnd.ms-excel' ||
      file.type === 'text/plain';

    if (!isCsv) {
      setError('Please upload a valid .csv file (export from Excel, Google Sheets, Stripe, or QuickBooks as CSV).');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setError('File exceeds 25 MB browser limit. Try filtering or exporting a smaller date range.');
      return;
    }

    setLoadingName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      setLoadingName('');
      const text = typeof evt.target?.result === 'string' ? evt.target.result : '';
      if (!text.trim()) {
        setError('That CSV file appears to be empty.');
        return;
      }
      onCsvLoaded({ csvText: text, fileName: file.name, source: 'upload' });
    };
    reader.onerror = () => {
      setLoadingName('');
      setError('Unable to read the file. Please check file permissions and try again.');
    };
    reader.readAsText(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  };

  const handleSampleClick = (sample) => {
    setError('');
    onCsvLoaded({ csvText: sample.csv, fileName: sample.fileName, source: `sample:${sample.id}` });
  };

  return (
    <div className="w-full space-y-3">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'group relative cursor-pointer rounded-lg border border-dashed transition-colors focus:outline-none focus:ring-2 focus:ring-fg/20',
          compact ? 'px-5 py-6 sm:px-6' : 'px-6 py-9 sm:px-8 sm:py-10',
          isDragging
            ? 'border-accent bg-accent-soft/50'
            : 'border-line-strong bg-surface hover:border-fg-subtle hover:bg-surface-subtle/50'
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = '';
          }}
        />

        <div
          className={cn(
            'flex flex-col items-center text-center',
            compact && 'sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:text-left'
          )}
        >
          <div className={cn('flex flex-col items-center', compact && 'sm:flex-row sm:items-center sm:gap-4')}>
            <div className="mb-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle text-fg-muted transition-colors group-hover:border-line-strong group-hover:text-fg sm:mb-0">
              <Upload className="h-4 w-4" />
            </div>

            <div>
              <h3 className="text-sm font-medium text-fg sm:text-[15px]">
                {loadingName ? `Parsing ${loadingName}…` : title}
              </h3>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-fg-muted">{subtitle}</p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-fg-subtle">
                <Lock className="h-3 w-3 shrink-0" />
                <span>Runs 100% locally in browser · Max 25 MB .csv</span>
              </p>
            </div>
          </div>

          <div className={cn('mt-4 shrink-0', compact && 'sm:mt-0')}>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-fg px-3.5 py-2 text-xs font-medium text-canvas transition-opacity group-hover:opacity-90">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Select CSV File
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-300/80 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!hideSamples && (
        <div>
          <div className="mb-2 flex items-center justify-between text-[11px] text-fg-subtle">
            <span>Or load a sample dataset</span>
            <span className="font-mono tabular-nums">{SAMPLE_DATASETS.length} CSVs ready</span>
          </div>

          <div className="grid divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {SAMPLE_DATASETS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleSampleClick(sample)}
                className="group flex flex-col items-start p-3.5 text-left transition-colors hover:bg-surface-subtle focus:outline-none focus:ring-2 focus:ring-inset focus:ring-fg/15"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-fg-subtle">{sample.badge}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-fg-subtle transition-colors group-hover:text-fg" />
                </div>
                <span className="mt-1 text-[13px] font-medium text-fg">{sample.name}</span>
                <span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-fg-muted">
                  {sample.description}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
