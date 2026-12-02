import { toPng } from 'html-to-image';
import Papa from 'papaparse';

function sanitizeFilename(name) {
  return String(name || 'dashboard-report')
    .replace(/\.csv$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'dashboard-report';
}

/**
 * 1) 1-Click Executive PNG Snapshot (ready to paste directly into LinkedIn/X/Reddit DMs)
 */
export async function exportExecutivePng(element, fileName, isDark = false) {
  if (!element) throw new Error('Snapshot container not found.');

  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: isDark ? '#09090b' : '#fafafa',
    filter: (node) => {
      if (node?.dataset?.exportIgnore === 'true') return false;
      return true;
    },
  });

  const link = document.createElement('a');
  link.download = `${sanitizeFilename(fileName)}-executive-snapshot.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * 2) Vector-sharp Print / Save-as-PDF report layout via @media print CSS
 */
export function exportPrintPdf() {
  window.print();
}

/**
 * 3) Filtered CSV Download
 */
export function exportFilteredCsv(rows, headers, fileName) {
  const csv = Papa.unparse({
    fields: headers,
    data: rows.map((row) => headers.map((h) => row[h] ?? '')),
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeFilename(fileName)}-filtered.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
