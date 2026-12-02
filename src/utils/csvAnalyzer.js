import Papa from 'papaparse';

const ID_COLUMN_REGEX =
  /^(id|.*_id|.*id|order.?no|order.?number|invoice|inv.?no|sku|zip|postal|phone|tel|code|ref|reference|year)$/i;

const PRIORITY_METRIC_REGEX =
  /(revenue|sales|amount|total|profit|mrr|arr|value|income|donation|grant|budget|spend|price|cost|net|gross|arr|payout|balance)/i;

const PRIORITY_DATE_REGEX =
  /(date|time|timestamp|created|order_date|day|month|period|posted|closed|updated)/i;

const CURRENCY_SYMBOLS = ['$', '€', '£', '¥', '₹', 'R', 'P'];
const CURRENCY_CODES = /\b(USD|EUR|GBP|ZAR|BWP|CAD|AUD|NGN|KES)\b/i;
const MISSING_TOKENS = new Set(['-', '--', '—', 'n/a', 'na', 'null', 'none', 'nan', 'nil']);

function isMissingCell(val) {
  if (val === null || val === undefined) return true;
  const s = String(val).trim().toLowerCase();
  return s === '' || MISSING_TOKENS.has(s);
}

/**
 * Parses a raw cell into a numeric value if possible.
 * Supports currencies ($1,250.50, €400, BWP 3,500, R 1200), percentages (14.5%),
 * thousands separators, and accounting negatives like ($1,200.00).
 */
export function parseNumericValue(raw) {
  if (raw === null || raw === undefined) {
    return { value: null, format: 'number', currencySymbol: '' };
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw)
      ? { value: raw, format: 'number', currencySymbol: '' }
      : { value: null, format: 'number', currencySymbol: '' };
  }

  let str = String(raw).trim();
  if (!str || str === '-' || str === '--' || str.toLowerCase() === 'n/a' || str.toLowerCase() === 'null') {
    return { value: null, format: 'number', currencySymbol: '' };
  }

  let isNegative = false;
  if (str.startsWith('(') && str.endsWith(')')) {
    isNegative = true;
    str = str.slice(1, -1).trim();
  }

  let format = 'number';
  let currencySymbol = '';

  if (str.endsWith('%')) {
    format = 'percent';
    str = str.slice(0, -1).trim();
  }

  // Detect currency code (USD, BWP, ZAR, etc.)
  const codeMatch = str.match(CURRENCY_CODES);
  if (codeMatch) {
    format = 'currency';
    const code = codeMatch[1].toUpperCase();
    currencySymbol = code === 'USD' ? '$' : code === 'EUR' ? '€' : code === 'GBP' ? '£' : `${code} `;
    str = str.replace(CURRENCY_CODES, '').trim();
  }

  // Detect leading/trailing currency symbols
  for (const sym of CURRENCY_SYMBOLS) {
    if (str.startsWith(sym) && (sym.length === 1 && (sym !== 'R' && sym !== 'P' || /^([RP])\s*[-+]?\d/.test(str)))) {
      format = 'currency';
      currencySymbol = sym === 'P' ? 'P' : sym === 'R' ? 'R' : sym;
      str = str.slice(sym.length).trim();
      break;
    }
    if (str.startsWith(`-${sym}`)) {
      isNegative = true;
      format = 'currency';
      currencySymbol = sym;
      str = str.slice(sym.length + 1).trim();
      break;
    }
  }

  // Handle K/M/B shorthand only if cleanly formatted like 12.5K
  let multiplier = 1;
  if (/^[-+]?\d[\d,\s]*(\.\d+)?[kKmMbB]$/.test(str)) {
    const suffix = str.slice(-1).toLowerCase();
    str = str.slice(0, -1);
    if (suffix === 'k') multiplier = 1e3;
    if (suffix === 'm') multiplier = 1e6;
    if (suffix === 'b') multiplier = 1e9;
  }

  // Strip commas and spaces
  const cleaned = str.replace(/,/g, '').replace(/\s+/g, '');
  if (!/^[-+]?\d*(\.\d+)?$/.test(cleaned) || cleaned === '' || cleaned === '-' || cleaned === '+' || cleaned === '.') {
    return { value: null, format: 'number', currencySymbol: '' };
  }

  const num = Number(cleaned) * multiplier;
  if (!Number.isFinite(num)) {
    return { value: null, format: 'number', currencySymbol: '' };
  }

  return {
    value: isNegative ? -Math.abs(num) : num,
    format,
    currencySymbol,
  };
}

/**
 * Parses common date/timestamp strings safely without false positives on numbers/IDs.
 */
export function parseDateValue(raw) {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;

  const str = String(raw).trim();
  if (!str || str.length < 6 || str.length > 35) return null;

  // Reject pure numbers (e.g., 202601, 100045, 45.23)
  if (/^[-+$€£]?\d[\d,.\s]*%?$/.test(str)) return null;

  // ISO YYYY-MM-DD or YYYY/MM/DD or YYYY-MM
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?(?:[T\s].*)?$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = isoMatch[3] ? Number(isoMatch[3]) : 1;
    if (year >= 1970 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(year, month - 1, day));
    }
    return null;
  }

  // Slash or dash dates: MM/DD/YYYY or DD/MM/YYYY
  const slashMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\s.*)?$/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (year < 1970 || year > 2100) return null;

    // Disambiguate DD/MM vs MM/DD: if first part > 12, treat as DD/MM
    let month = a;
    let day = b;
    if (a > 12 && b <= 12) {
      day = a;
      month = b;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(year, month - 1, day));
    }
    return null;
  }

  // Textual month formats like "Oct 15, 2026" or "15 Oct 2026"
  if (/[a-zA-Z]{3,}/.test(str) && /\d{4}/.test(str)) {
    const ts = Date.parse(str);
    if (!Number.isNaN(ts)) {
      const d = new Date(ts);
      const y = d.getUTCFullYear();
      if (y >= 1970 && y <= 2100) return d;
    }
  }

  return null;
}

/**
 * Parses CSV text or File via PapaParse with robust header cleanup & error handling.
 */
export function parseCsvText(csvText) {
  const result = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
    transformHeader: (header) => (header ? header.replace(/^\uFEFF/, '').trim() : ''),
  });

  // Filter out completely empty rows or fatal structural issues
  const rawFields = (result.meta?.fields || []).filter((f) => f && f.trim() !== '');
  const seen = new Map();
  const headers = rawFields.map((h, idx) => {
    const base = h || `Column_${idx + 1}`;
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });

  const rows = (result.data || []).filter((row) => {
    if (!row || typeof row !== 'object') return false;
    return headers.some((h) => {
      const val = row[h];
      return val !== undefined && val !== null && String(val).trim() !== '';
    });
  });

  const nonFatalErrors = (result.errors || []).filter(
    (e) => e.code !== 'TooFewFields' && e.code !== 'TooManyFields'
  );

  return {
    headers,
    rows,
    warnings: nonFatalErrors.map((e) => e.message),
    totalRawRows: rows.length,
  };
}

/**
 * Infers schema (column types, formats, cardinality) and recommends default dashboard configuration.
 */
export function analyzeDataset(rows, headers, overrides = {}) {
  const sampleSize = Math.min(rows.length, 500);
  const sampleStep = sampleSize > 0 ? Math.max(1, Math.floor(rows.length / sampleSize)) : 1;
  const sampledRows = [];
  for (let i = 0; i < rows.length && sampledRows.length < sampleSize; i += sampleStep) {
    sampledRows.push(rows[i]);
  }

  const columns = {};
  const dateColumns = [];
  const numericColumns = [];
  const categoricalColumns = [];

  for (const header of headers) {
    const nonEmpty = [];
    for (const row of sampledRows) {
      const val = row[header];
      if (!isMissingCell(val)) {
        nonEmpty.push(val);
      }
    }

    const totalNonEmpty = nonEmpty.length;
    if (totalNonEmpty === 0) {
      columns[header] = {
        name: header,
        type: 'categorical',
        format: 'text',
        currencySymbol: '',
        uniqueCount: 0,
        missingCount: rows.length,
        isIdLike: false,
      };
      categoricalColumns.push(header);
      continue;
    }

    let dateHits = 0;
    let numHits = 0;
    let currencyHits = 0;
    let percentHits = 0;
    const currencyCounts = {};
    const uniqueSet = new Set();

    for (const val of nonEmpty) {
      uniqueSet.add(String(val).trim());
      if (parseDateValue(val)) {
        dateHits++;
      }
      const parsedNum = parseNumericValue(val);
      if (parsedNum.value !== null) {
        numHits++;
        if (parsedNum.format === 'currency') {
          currencyHits++;
          if (parsedNum.currencySymbol) {
            currencyCounts[parsedNum.currencySymbol] = (currencyCounts[parsedNum.currencySymbol] || 0) + 1;
          }
        } else if (parsedNum.format === 'percent') {
          percentHits++;
        }
      }
    }

    const dateRatio = dateHits / totalNonEmpty;
    const numRatio = numHits / totalNonEmpty;
    const uniqueCount = uniqueSet.size;
    const cardinalityRatio = uniqueCount / totalNonEmpty;
    const isIdLike =
      ID_COLUMN_REGEX.test(header) ||
      (cardinalityRatio > 0.92 && totalNonEmpty > 20 && currencyHits === 0 && percentHits === 0 && numRatio < 0.5);

    let type = 'categorical';
    let format = 'text';
    let currencySymbol = '';

    if (dateRatio >= 0.75) {
      type = 'date';
      format = 'date';
      dateColumns.push(header);
    } else if (numRatio >= 0.8) {
      type = 'numeric';
      if (currencyHits / Math.max(1, numHits) >= 0.35) {
        format = 'currency';
        currencySymbol =
          Object.entries(currencyCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '$';
      } else if (percentHits / Math.max(1, numHits) >= 0.35) {
        format = 'percent';
      } else if (/(revenue|sales|amount|price|cost|profit|budget|donation|grant|mrr|arr|spend)/i.test(header)) {
        format = 'currency';
        currencySymbol = '$';
      } else {
        format = 'number';
      }
      numericColumns.push(header);
    } else {
      type = 'categorical';
      format = 'text';
      categoricalColumns.push(header);
    }

    columns[header] = {
      name: header,
      type,
      format,
      currencySymbol,
      uniqueCount,
      cardinalityRatio,
      isIdLike: type === 'numeric' ? ID_COLUMN_REGEX.test(header) : isIdLike,
    };
  }

  // Rank numeric columns for KPI/chart selection (non-ID currency/revenue columns first)
  const rankedNumeric = [...numericColumns].sort((a, b) => {
    const colA = columns[a];
    const colB = columns[b];
    const score = (col, name) => {
      let s = 0;
      if (!col.isIdLike) s += 100;
      if (col.format === 'currency') s += 40;
      if (PRIORITY_METRIC_REGEX.test(name)) s += 35;
      if (col.format === 'percent') s -= 10; // averages better than sums
      return s;
    };
    return score(colB, b) - score(colA, a);
  });

  // Rank date columns
  const rankedDates = [...dateColumns].sort((a, b) => {
    const scoreA = PRIORITY_DATE_REGEX.test(a) ? 10 : 0;
    const scoreB = PRIORITY_DATE_REGEX.test(b) ? 10 : 0;
    return scoreB - scoreA;
  });

  // Rank categorical columns (prefer 2 to 25 unique values, non-ID)
  const rankedCategories = [...categoricalColumns].sort((a, b) => {
    const score = (name) => {
      const col = columns[name];
      let s = 0;
      if (!col.isIdLike) s += 80;
      if (col.uniqueCount >= 2 && col.uniqueCount <= 12) s += 50;
      else if (col.uniqueCount > 12 && col.uniqueCount <= 35) s += 30;
      else if (col.uniqueCount === 1) s -= 20;
      else s -= 15;
      return s;
    };
    return score(b) - score(a);
  });

  const pickValid = (preferred, list) => (preferred && list.includes(preferred) ? preferred : list[0] || null);

  const primaryDate = pickValid(overrides.dateColumn, rankedDates);
  const primaryMetric = pickValid(overrides.primaryMetric, rankedNumeric);
  const secondaryMetric =
    (overrides.secondaryMetric && rankedNumeric.includes(overrides.secondaryMetric)
      ? overrides.secondaryMetric
      : rankedNumeric.find((c) => c !== primaryMetric)) || primaryMetric;
  const primaryCategory = pickValid(overrides.primaryCategory, rankedCategories);
  const secondaryCategory =
    (overrides.secondaryCategory && rankedCategories.includes(overrides.secondaryCategory)
      ? overrides.secondaryCategory
      : rankedCategories.find((c) => c !== primaryCategory)) || primaryCategory;

  // Compute global date min/max for the date filter
  let minDate = null;
  let maxDate = null;
  if (primaryDate) {
    for (const row of rows) {
      const d = parseDateValue(row[primaryDate]);
      if (!d) continue;
      if (!minDate || d < minDate) minDate = d;
      if (!maxDate || d > maxDate) maxDate = d;
    }
  }

  return {
    headers,
    columns,
    dateColumns: rankedDates,
    numericColumns: rankedNumeric,
    categoricalColumns: rankedCategories,
    defaults: {
      dateColumn: primaryDate,
      primaryMetric,
      secondaryMetric,
      primaryCategory,
      secondaryCategory,
    },
    dateBounds: {
      min: minDate ? minDate.toISOString().slice(0, 10) : '',
      max: maxDate ? maxDate.toISOString().slice(0, 10) : '',
    },
  };
}

/**
 * Formats numbers, currencies, and percentages cleanly for KPI cards & chart tooltips.
 */
export function formatMetricValue(value, columnMeta, { compact = false } = {}) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';

  const format = columnMeta?.format || 'number';
  const symbol = columnMeta?.currencySymbol || '$';

  if (format === 'percent') {
    return `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
  }

  const abs = Math.abs(value);
  let formatted;

  if (compact && abs >= 1_000_000_000) {
    formatted = `${(value / 1_000_000_000).toFixed(2)}B`;
  } else if (compact && abs >= 1_000_000) {
    formatted = `${(value / 1_000_000).toFixed(2)}M`;
  } else if (compact && abs >= 10_000) {
    formatted = `${(value / 1_000).toFixed(1)}K`;
  } else {
    const hasFraction = Math.abs(value - Math.round(value)) > 1e-6;
    formatted = value.toLocaleString(undefined, {
      minimumFractionDigits: format === 'currency' && hasFraction ? 2 : 0,
      maximumFractionDigits: format === 'currency' ? (hasFraction ? 2 : 0) : 2,
    });
  }

  if (format === 'currency') {
    const sign = formatted.startsWith('-') ? '-' : '';
    const unsigned = formatted.replace(/^-/, '');
    return `${sign}${symbol}${unsigned}`;
  }

  return formatted;
}

/**
 * Aggregates a single KPI card metric over the currently filtered rows.
 */
export function computeKpiMetric(rows, column, aggregation, schema) {
  if (!rows.length) {
    return { value: 0, display: '0', subtitle: 'No matching rows' };
  }

  if (aggregation === 'count') {
    return {
      value: rows.length,
      display: rows.length.toLocaleString(),
      subtitle: 'Matching records',
    };
  }

  if (aggregation === 'top_category') {
    const catCol = column || schema.defaults.primaryCategory;
    if (!catCol) {
      return { value: null, display: '—', subtitle: 'No category column' };
    }
    const metricCol = schema.defaults.primaryMetric;
    const grouped = buildCategoryAggregation(rows, catCol, metricCol, metricCol ? 'sum' : 'count', 1);
    const top = grouped[0];
    if (!top) return { value: null, display: '—', subtitle: 'No category data' };
    const colMeta = metricCol ? schema.columns[metricCol] : null;
    return {
      value: top.value,
      display: top.name,
      subtitle: metricCol
        ? `${formatMetricValue(top.value, colMeta, { compact: true })} ${metricCol}`
        : `${top.value.toLocaleString()} records`,
    };
  }

  if (!column) {
    return { value: rows.length, display: rows.length.toLocaleString(), subtitle: 'Total records' };
  }

  const colMeta = schema.columns[column];
  let sum = 0;
  let validCount = 0;
  let min = Infinity;
  let max = -Infinity;

  for (const row of rows) {
    const parsed = parseNumericValue(row[column]);
    if (parsed.value !== null) {
      sum += parsed.value;
      validCount++;
      if (parsed.value < min) min = parsed.value;
      if (parsed.value > max) max = parsed.value;
    }
  }

  if (validCount === 0) {
    return { value: null, display: '—', subtitle: 'No numeric values' };
  }

  let val = sum;
  let subtitle = `Sum across ${validCount.toLocaleString()} rows`;

  if (aggregation === 'avg') {
    val = sum / validCount;
    subtitle = `Average per record`;
  } else if (aggregation === 'max') {
    val = max;
    subtitle = `Highest single value`;
  } else if (aggregation === 'min') {
    val = min;
    subtitle = `Lowest single value`;
  }

  return {
    value: val,
    display: formatMetricValue(val, colMeta, { compact: Math.abs(val) >= 100_000 }),
    subtitle,
  };
}

/**
 * Builds sorted time-series data with smart automatic granularity (day / week / month).
 */
export function buildTimeSeriesData(rows, dateCol, metricCol, aggregation = 'sum', granularity = 'auto') {
  if (!dateCol || !rows.length) return { data: [], granularity: 'day' };

  const datedRows = [];
  let minTs = Infinity;
  let maxTs = -Infinity;

  for (const row of rows) {
    const d = parseDateValue(row[dateCol]);
    if (!d) continue;
    const ts = d.getTime();
    if (ts < minTs) minTs = ts;
    if (ts > maxTs) maxTs = ts;
    const parsed = metricCol ? parseNumericValue(row[metricCol]).value : 1;
    datedRows.push({ date: d, value: parsed });
  }

  if (!datedRows.length) return { data: [], granularity: 'day' };

  const spanDays = (maxTs - minTs) / (1000 * 60 * 60 * 24);
  const resolvedGranularity =
    granularity !== 'auto'
      ? granularity
      : spanDays <= 45
      ? 'day'
      : spanDays <= 180
      ? 'week'
      : 'month';

  const buckets = new Map();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (const item of datedRows) {
    const d = item.date;
    let key;
    let label;

    if (resolvedGranularity === 'month') {
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      key = `${y}-${String(m + 1).padStart(2, '0')}`;
      label = `${monthNames[m]} ${y}`;
    } else if (resolvedGranularity === 'week') {
      const startOfWeek = new Date(d.getTime());
      const dayOfWeek = startOfWeek.getUTCDay();
      startOfWeek.setUTCDate(startOfWeek.getUTCDate() - dayOfWeek);
      const y = startOfWeek.getUTCFullYear();
      const m = startOfWeek.getUTCMonth();
      const day = startOfWeek.getUTCDate();
      key = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      label = `${monthNames[m]} ${day}`;
    } else {
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      const day = d.getUTCDate();
      key = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      label = `${monthNames[m]} ${day}`;
    }

    if (!buckets.has(key)) {
      buckets.set(key, { key, label, sum: 0, count: 0, validCount: 0 });
    }
    const bucket = buckets.get(key);
    bucket.count += 1;
    if (item.value !== null) {
      bucket.sum += item.value;
      bucket.validCount += 1;
    }
  }

  const data = Array.from(buckets.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((b) => ({
      key: b.key,
      label: b.label,
      value:
        !metricCol || aggregation === 'count'
          ? b.count
          : aggregation === 'avg'
          ? b.validCount > 0
            ? Number((b.sum / b.validCount).toFixed(2))
            : 0
          : Number(b.sum.toFixed(2)),
      count: b.count,
    }));

  return { data, granularity: resolvedGranularity };
}

/**
 * Fallback distribution histogram when a CSV has NO date column.
 */
export function buildNumericDistributionData(rows, metricCol, colMeta, binCount = 7) {
  if (!metricCol || !rows.length) return [];

  const values = [];
  for (const row of rows) {
    const v = parseNumericValue(row[metricCol]).value;
    if (v !== null) values.push(v);
  }
  if (!values.length) return [];

  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }

  if (min === max) {
    return [{ label: formatMetricValue(min, colMeta, { compact: true }), value: values.length }];
  }

  const step = (max - min) / binCount;
  const bins = Array.from({ length: binCount }, (_, idx) => {
    const lo = min + idx * step;
    const hi = idx === binCount - 1 ? max : min + (idx + 1) * step;
    return {
      label: `${formatMetricValue(lo, colMeta, { compact: true })}–${formatMetricValue(hi, colMeta, { compact: true })}`,
      value: 0,
    };
  });

  for (const v of values) {
    const idx = Math.min(binCount - 1, Math.floor((v - min) / step));
    bins[idx].value += 1;
  }

  return bins;
}

/**
 * Groups rows by a categorical column and aggregates a numeric metric (or row count).
 */
export function buildCategoryAggregation(
  rows,
  categoryCol,
  metricCol,
  aggregation = 'sum',
  limit = 8,
  { foldOthers = false } = {}
) {
  if (!categoryCol || !rows.length) return [];

  const groups = new Map();
  for (const row of rows) {
    const rawCat = row[categoryCol];
    const name = rawCat !== undefined && rawCat !== null && String(rawCat).trim() !== ''
      ? String(rawCat).trim()
      : 'Unspecified';

    if (!groups.has(name)) {
      groups.set(name, { name, sum: 0, count: 0, validCount: 0 });
    }
    const g = groups.get(name);
    g.count += 1;
    if (metricCol) {
      const parsed = parseNumericValue(row[metricCol]).value;
      if (parsed !== null) {
        g.sum += parsed;
        g.validCount += 1;
      }
    }
  }

  const computed = Array.from(groups.values())
    .map((g) => ({
      name: g.name,
      value:
        !metricCol || aggregation === 'count'
          ? g.count
          : aggregation === 'avg'
          ? g.validCount > 0
            ? Number((g.sum / g.validCount).toFixed(2))
            : 0
          : Number(g.sum.toFixed(2)),
      count: g.count,
    }))
    .sort((a, b) => b.value - a.value);

  if (computed.length <= limit) return computed;

  const top = computed.slice(0, limit);
  if (foldOthers && aggregation !== 'avg') {
    const rest = computed.slice(limit);
    const restSum = rest.reduce((acc, item) => acc + item.value, 0);
    const restCount = rest.reduce((acc, item) => acc + item.count, 0);
    if (restSum > 0) {
      top.push({ name: 'Other', value: Number(restSum.toFixed(2)), count: restCount });
    }
  }
  return top;
}

/**
 * Filters rows by global search, category dropdown, and optional date range.
 */
export function filterDatasetRows(rows, schema, { searchQuery, categoryColumn, categoryValue, startDate, endDate }) {
  const q = (searchQuery || '').trim().toLowerCase();
  const dateCol = schema.defaults.dateColumn;
  const startTs = startDate ? Date.parse(`${startDate}T00:00:00Z`) : null;
  const endTs = endDate ? Date.parse(`${endDate}T23:59:59Z`) : null;

  return rows.filter((row) => {
    if (categoryColumn && categoryValue && categoryValue !== '__ALL__') {
      const val = row[categoryColumn] !== undefined && row[categoryColumn] !== null
        ? String(row[categoryColumn]).trim()
        : 'Unspecified';
      if (val !== categoryValue) return false;
    }

    if (dateCol && (startTs || endTs)) {
      const d = parseDateValue(row[dateCol]);
      if (d) {
        const ts = d.getTime();
        if (startTs && ts < startTs) return false;
        if (endTs && ts > endTs) return false;
      }
    }

    if (q) {
      let matched = false;
      for (const h of schema.headers) {
        const cell = row[h];
        if (cell !== undefined && cell !== null && String(cell).toLowerCase().includes(q)) {
          matched = true;
          break;
        }
      }
      if (!matched) return false;
    }

    return true;
  });
}
