import type {
  CleaningActionId,
  CleaningHistoryEntry,
  QualityIssueSummary,
  RawRow,
} from '../types/bi';
import { parseDateToISO, parseNumeric } from './dataEngine';

const REGION_CORRECTIONS: Record<string, string> = {
  prarie: 'Prairie',
  praries: 'Prairie',
  praire: 'Prairie',
  'nw territories': 'Northwest Territories',
  nwt: 'Northwest Territories',
  atl: 'Atlantic',
};

const NUMERIC_COLUMNS = [
  'Row ID',
  'Order Quantity',
  'Sales',
  'Discount',
  'Profit',
  'Unit Price',
  'Shipping Cost',
  'Product Base Margin',
];

const DATE_COLUMNS = ['Order Date', 'Ship Date'];

export function suggestRegionName(raw: string): string {
  const trimmed = raw.trim();
  const key = trimmed.toLowerCase().replace(/\s+/g, ' ');
  if (REGION_CORRECTIONS[key]) return REGION_CORRECTIONS[key];
  // Title case check
  return trimmed
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

function getColumnValues(rows: RawRow[], col: string): number[] {
  return rows
    .map((r) => parseNumeric(r[col]))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
}

function computeIQR(sorted: number[]): { q1: number; q3: number; lower: number; upper: number } {
  if (sorted.length < 4) return { q1: 0, q3: 0, lower: -Infinity, upper: Infinity };
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  const iqr = q3 - q1;
  return {
    q1,
    q3,
    lower: q1 - 1.5 * iqr,
    upper: q3 + 1.5 * iqr,
  };
}

export function auditDataQuality(rows: RawRow[], headers: string[]): QualityIssueSummary {
  const missingValues: { column: string; count: number; samples: number[] }[] = [];
  let blankCells = 0;
  let whitespaceOrEncodingIssues = 0;

  for (const col of headers) {
    const samples: number[] = [];
    let count = 0;
    for (let i = 0; i < rows.length; i++) {
      const val = rows[i][col];
      if (val === undefined || val === null || val.trim() === '') {
        count++;
        blankCells++;
        if (samples.length < 5) samples.push(i + 1);
      } else {
        if (val !== val.trim() || /\s{2,}/.test(val) || val.includes('\uFFFD')) {
          whitespaceOrEncodingIssues++;
        }
      }
    }
    if (count > 0) {
      missingValues.push({ column: col, count, samples });
    }
  }

  // Duplicate row detection (exact match across all headers excluding nothing)
  const seen = new Set<string>();
  const duplicateRowIndices: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const sig = headers.map((h) => (rows[i][h] ?? '').trim()).join('\x1f');
    if (seen.has(sig)) duplicateRowIndices.push(i);
    else seen.add(sig);
  }

  // Invalid date detection
  const invalidDates: { column: string; count: number; samples: { row: number; value: string }[] }[] = [];
  for (const col of DATE_COLUMNS) {
    if (!headers.includes(col)) continue;
    let count = 0;
    const samples: { row: number; value: string }[] = [];
    for (let i = 0; i < rows.length; i++) {
      const v = (rows[i][col] ?? '').trim();
      if (v && !parseDateToISO(v)) {
        count++;
        if (samples.length < 5) samples.push({ row: i + 1, value: v });
      }
    }
    if (count > 0) invalidDates.push({ column: col, count, samples });
  }

  // Invalid numeric detection
  const invalidNumerics: { column: string; count: number; samples: { row: number; value: string }[] }[] = [];
  for (const col of NUMERIC_COLUMNS) {
    if (!headers.includes(col)) continue;
    let count = 0;
    const samples: { row: number; value: string }[] = [];
    for (let i = 0; i < rows.length; i++) {
      const v = (rows[i][col] ?? '').trim();
      if (v && !Number.isFinite(parseNumeric(v))) {
        count++;
        if (samples.length < 5) samples.push({ row: i + 1, value: v });
      }
    }
    if (count > 0) invalidNumerics.push({ column: col, count, samples });
  }

  // Inconsistent region naming detection
  const regionMap = new Map<string, number>();
  if (headers.includes('Region')) {
    for (const r of rows) {
      const raw = r['Region'] ?? '';
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const suggested = suggestRegionName(raw);
      if (suggested !== raw) {
        regionMap.set(raw, (regionMap.get(raw) || 0) + 1);
      }
    }
  }
  const inconsistentRegions = Array.from(regionMap.entries()).map(([raw, count]) => ({
    raw,
    suggested: suggestRegionName(raw),
    count,
  }));

  // Negative profit count (informational — VALID business records, never deleted!)
  let negativeProfitCount = 0;
  if (headers.includes('Profit')) {
    for (const r of rows) {
      const p = parseNumeric(r['Profit']);
      if (Number.isFinite(p) && p < 0) negativeProfitCount++;
    }
  }

  // Numeric outliers (IQR method on Sales, Profit, Discount, Shipping Cost)
  const outliers: QualityIssueSummary['outliers'] = [];
  for (const col of ['Sales', 'Profit', 'Discount', 'Shipping Cost']) {
    if (!headers.includes(col)) continue;
    const sorted = getColumnValues(rows, col);
    const { lower, upper } = computeIQR(sorted);
    let count = 0;
    const samples: { row: number; value: number; orderId: string }[] = [];
    for (let i = 0; i < rows.length; i++) {
      const n = parseNumeric(rows[i][col]);
      if (Number.isFinite(n) && (n < lower || n > upper)) {
        count++;
        if (samples.length < 5) {
          samples.push({ row: i + 1, value: n, orderId: rows[i]['Order ID'] || String(i + 1) });
        }
      }
    }
    outliers.push({
      column: col,
      lowerBound: Number.isFinite(lower) ? Number(lower.toFixed(2)) : 0,
      upperBound: Number.isFinite(upper) ? Number(upper.toFixed(2)) : 0,
      count,
      samples,
    });
  }

  // Compute problematic rows (rows with missing cell, duplicate, invalid date/num, or misspelled region)
  const problematicSet = new Set<number>(duplicateRowIndices);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (headers.some((h) => !r[h] || r[h].trim() === '')) problematicSet.add(i);
    if (headers.includes('Region')) {
      const raw = r['Region'] ?? '';
      if (raw && suggestRegionName(raw) !== raw) problematicSet.add(i);
    }
    for (const col of DATE_COLUMNS) {
      if (headers.includes(col) && r[col]?.trim() && !parseDateToISO(r[col])) problematicSet.add(i);
    }
    for (const col of NUMERIC_COLUMNS) {
      if (headers.includes(col) && r[col]?.trim() && !Number.isFinite(parseNumeric(r[col]))) {
        problematicSet.add(i);
      }
    }
  }

  const totalRows = rows.length;
  const problematicRows = problematicSet.size;
  const validRows = Math.max(0, totalRows - problematicRows);
  const totalCells = Math.max(1, totalRows * Math.max(1, headers.length));

  // Weighted quality score (penalizes blanks, dupes, bad dates, bad types, misspelled regions)
  const regionPenalty = inconsistentRegions.reduce((s, r) => s + r.count, 0) / totalRows;
  const missingPenalty = blankCells / totalCells;
  const dupPenalty = duplicateRowIndices.length / Math.max(1, totalRows);
  const badDatePenalty =
    invalidDates.reduce((s, d) => s + d.count, 0) / Math.max(1, totalRows);
  const badNumPenalty =
    invalidNumerics.reduce((s, d) => s + d.count, 0) / Math.max(1, totalRows);
  const wsPenalty = Math.min(0.05, (whitespaceOrEncodingIssues / totalCells) * 5);

  const score = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        (1 -
          Math.min(0.35, missingPenalty * 40) -
          Math.min(0.25, regionPenalty * 0.45) -
          Math.min(0.2, dupPenalty * 2) -
          Math.min(0.15, badDatePenalty * 2) -
          Math.min(0.15, badNumPenalty * 2) -
          wsPenalty) *
          1000
      ) / 10
    )
  );

  return {
    missingValues,
    duplicateRows: duplicateRowIndices.length,
    duplicateRowIndices,
    invalidDates,
    invalidNumerics,
    inconsistentRegions,
    whitespaceOrEncodingIssues,
    blankCells,
    negativeProfitCount,
    outliers,
    totalRows,
    validRows,
    problematicRows,
    qualityScore: score,
  };
}

export interface CleaningActionPreview {
  actionId: CleaningActionId;
  label: string;
  description: string;
  affectedCells: number;
  affectedRows: number;
  sampleChanges: { row: number; column: string; before: string; after: string }[];
  nextRows: RawRow[];
}

export function previewCleaningAction(
  rows: RawRow[],
  headers: string[],
  actionId: CleaningActionId
): CleaningActionPreview {
  const sampleChanges: { row: number; column: string; before: string; after: string }[] = [];
  let affectedCells = 0;
  const affectedRowsSet = new Set<number>();

  if (actionId === 'standardize_regions') {
    const nextRows = rows.map((r, idx) => {
      const raw = r['Region'] ?? '';
      if (!raw) return r;
      const fixed = suggestRegionName(raw);
      if (fixed !== raw) {
        affectedCells++;
        affectedRowsSet.add(idx);
        if (sampleChanges.length < 8) {
          sampleChanges.push({ row: idx + 1, column: 'Region', before: raw, after: fixed });
        }
        return { ...r, Region: fixed };
      }
      return r;
    });
    return {
      actionId,
      label: 'Standardize Region Names',
      description: 'Corrects misspelled regions (e.g. "Prarie" → "Prairie") and normalizes spacing/casing.',
      affectedCells,
      affectedRows: affectedRowsSet.size,
      sampleChanges,
      nextRows,
    };
  }

  if (actionId === 'impute_margin_median') {
    const col = 'Product Base Margin';
    // Calculate median by Product Sub-Category, with overall median fallback
    const overallSorted = getColumnValues(rows, col);
    const overallMedian = overallSorted.length > 0 ? overallSorted[Math.floor(overallSorted.length / 2)] : 0.5;
    const subGroups = new Map<string, number[]>();
    for (const r of rows) {
      const sub = r['Product Sub-Category'] || 'All';
      const val = parseNumeric(r[col]);
      if (Number.isFinite(val)) {
        const arr = subGroups.get(sub) || [];
        arr.push(val);
        subGroups.set(sub, arr);
      }
    }
    const subMedians = new Map<string, number>();
    subGroups.forEach((arr, k) => {
      const sorted = arr.sort((a, b) => a - b);
      subMedians.set(k, sorted[Math.floor(sorted.length / 2)]);
    });

    const nextRows = rows.map((r, idx) => {
      const val = (r[col] ?? '').trim();
      if (val === '' || !Number.isFinite(parseNumeric(val))) {
        const sub = r['Product Sub-Category'] || 'All';
        const imputed = (subMedians.get(sub) ?? overallMedian).toFixed(2);
        affectedCells++;
        affectedRowsSet.add(idx);
        if (sampleChanges.length < 8) {
          sampleChanges.push({
            row: idx + 1,
            column: col,
            before: val || '(blank)',
            after: `${imputed} (median)`,
          });
        }
        return { ...r, [col]: imputed };
      }
      return r;
    });
    return {
      actionId,
      label: 'Impute Missing Base Margins',
      description: 'Fills blank Product Base Margin cells with the median margin of each Product Sub-Category (preserves all negative-profit rows).',
      affectedCells,
      affectedRows: affectedRowsSet.size,
      sampleChanges,
      nextRows,
    };
  }

  if (actionId === 'trim_standardize_text') {
    const nextRows = rows.map((r, idx) => {
      let changed = false;
      const copy = { ...r };
      for (const h of headers) {
        const orig = r[h] ?? '';
        const cleaned = orig.replace(/\uFFFD/g, '').replace(/\s+/g, ' ').trim();
        if (cleaned !== orig) {
          copy[h] = cleaned;
          changed = true;
          affectedCells++;
          if (sampleChanges.length < 8) {
            sampleChanges.push({ row: idx + 1, column: h, before: orig, after: cleaned });
          }
        }
      }
      if (changed) affectedRowsSet.add(idx);
      return copy;
    });
    return {
      actionId,
      label: 'Trim Whitespace & Clean Text',
      description: 'Strips leading/trailing whitespace, collapses double spaces, and removes stray replacement characters.',
      affectedCells,
      affectedRows: affectedRowsSet.size,
      sampleChanges,
      nextRows,
    };
  }

  if (actionId === 'remove_duplicates') {
    const seen = new Set<string>();
    const nextRows: RawRow[] = [];
    rows.forEach((r, idx) => {
      const sig = headers.map((h) => (r[h] ?? '').trim()).join('\x1f');
      if (seen.has(sig)) {
        affectedRowsSet.add(idx);
        affectedCells += headers.length;
        if (sampleChanges.length < 8) {
          sampleChanges.push({
            row: idx + 1,
            column: 'Row',
            before: r['Order ID'] || `Row ${idx + 1}`,
            after: '(removed duplicate)',
          });
        }
      } else {
        seen.add(sig);
        nextRows.push(r);
      }
    });
    return {
      actionId,
      label: 'Remove Exact Duplicates',
      description: 'Drops identical duplicate records while keeping the first occurrence intact.',
      affectedCells,
      affectedRows: affectedRowsSet.size,
      sampleChanges,
      nextRows,
    };
  }

  if (actionId === 'normalize_dates') {
    const nextRows = rows.map((r, idx) => {
      let changed = false;
      const copy = { ...r };
      for (const col of DATE_COLUMNS) {
        if (!headers.includes(col)) continue;
        const orig = (r[col] ?? '').trim();
        const iso = parseDateToISO(orig);
        if (iso && iso !== orig) {
          copy[col] = iso;
          changed = true;
          affectedCells++;
          if (sampleChanges.length < 8) {
            sampleChanges.push({ row: idx + 1, column: col, before: orig, after: iso });
          }
        }
      }
      if (changed) affectedRowsSet.add(idx);
      return copy;
    });
    return {
      actionId,
      label: 'Standardize Dates to ISO-8601',
      description: 'Converts Order Date and Ship Date strings (e.g. 10/13/2010) to unambiguous YYYY-MM-DD format.',
      affectedCells,
      affectedRows: affectedRowsSet.size,
      sampleChanges,
      nextRows,
    };
  }

  // coerce_numerics
  const nextRows = rows.map((r, idx) => {
    let changed = false;
    const copy = { ...r };
    for (const col of NUMERIC_COLUMNS) {
      if (!headers.includes(col)) continue;
      const orig = (r[col] ?? '').trim();
      if (!orig) continue;
      const n = parseNumeric(orig);
      if (Number.isFinite(n)) {
        const formatted = ['Order ID', 'Row ID', 'Order Quantity'].includes(col)
          ? String(Math.round(n))
          : String(Number(n.toFixed(4)));
        if (formatted !== orig) {
          copy[col] = formatted;
          changed = true;
          affectedCells++;
          if (sampleChanges.length < 8) {
            sampleChanges.push({ row: idx + 1, column: col, before: orig, after: formatted });
          }
        }
      }
    }
    if (changed) affectedRowsSet.add(idx);
    return copy;
  });
  return {
    actionId,
    label: 'Normalize Numeric Formatting',
    description: 'Strips stray symbols and standardizes numeric columns to clean decimal/integer types.',
    affectedCells,
    affectedRows: affectedRowsSet.size,
    sampleChanges,
    nextRows,
  };
}

export function createHistoryEntry(
  preview: CleaningActionPreview,
  previousRows: RawRow[]
): CleaningHistoryEntry {
  return {
    id: `${preview.actionId}-${Date.now()}`,
    actionId: preview.actionId,
    label: preview.label,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    affectedCells: preview.affectedCells,
    affectedRows: preview.affectedRows,
    details: `${preview.affectedCells.toLocaleString()} cells across ${preview.affectedRows.toLocaleString()} rows updated`,
    snapshot: previousRows,
  };
}

export const CLEANING_ACTIONS: { id: CleaningActionId; label: string; short: string }[] = [
  { id: 'standardize_regions', label: 'Standardize Region Names', short: 'Fix "Prarie" → "Prairie" & casing' },
  { id: 'impute_margin_median', label: 'Impute Missing Base Margins', short: 'Fill blanks by sub-category median' },
  { id: 'normalize_dates', label: 'Standardize Dates (ISO-8601)', short: 'Convert M/D/YYYY → YYYY-MM-DD' },
  { id: 'trim_standardize_text', label: 'Trim & Clean Text Fields', short: 'Remove stray spaces & control chars' },
  { id: 'coerce_numerics', label: 'Correct Numeric Formatting', short: 'Clean currency/symbol strings' },
  { id: 'remove_duplicates', label: 'Remove Exact Duplicates', short: 'Deduplicate identical transaction rows' },
];
