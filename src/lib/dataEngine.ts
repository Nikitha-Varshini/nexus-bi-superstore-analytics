import Papa from 'papaparse';
import type {
  ColumnProfile,
  DatasetMeta,
  GlobalFilters,
  KPIDeltas,
  KPIMetrics,
  RawRow,
  RelationalCustomer,
  RelationalOrder,
  RelationalProduct,
  SalesRecord,
} from '../types/bi';

export const SUPERSTORE_PUBLIC_URL =
  'https://raw.githubusercontent.com/curran/data/gh-pages/superstoreSales/superstoreSales.csv';

export const SUPERSTORE_LOCAL_URL = '/data/superstoreSales.csv';

export const DEFAULT_DATASET_META: DatasetMeta = {
  name: 'Superstore Sales (Canada Retail)',
  source: SUPERSTORE_PUBLIC_URL,
  license: 'Public educational sample dataset (curran/data on GitHub Pages)',
  loadedAt: new Date().toISOString(),
  isCustomUpload: false,
  encodingNote:
    'Bundled mirror decoded from original MacRoman / CR line endings to UTF-8 LF without modifying cell values (preserving all 63 missing margins and 1,706 "Prarie" misspellings for live Data Quality inspection).',
  headers: [],
};

// Normalize common date strings (MM/DD/YYYY, M/D/YYYY, YYYY-MM-DD, DD-MM-YYYY fallback)
export function parseDateToISO(input: string | undefined): string {
  if (!input) return '';
  const s = input.trim();
  if (!s) return '';

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const dt = new Date(`${s}T00:00:00Z`);
    return Number.isNaN(dt.getTime()) ? '' : s;
  }

  // M/D/YYYY or MM/DD/YYYY or M-D-YYYY
  const mdy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (mdy) {
    let m = Number(mdy[1]);
    let d = Number(mdy[2]);
    const y = Number(mdy[3]);
    if (m > 12 && d <= 12) {
      // swap DD/MM/YYYY
      const tmp = m;
      m = d;
      d = tmp;
    }
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const dt = new Date(Date.UTC(y, m - 1, d));
      if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    return '';
  }

  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getUTCFullYear();
  const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const d = String(parsed.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseNumeric(val: string | undefined): number {
  if (!val) return NaN;
  const cleaned = val.replace(/[$,\s%]/g, '').trim();
  if (!cleaned) return NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

export async function parseCsvText(csvText: string): Promise<{ headers: string[]; rows: RawRow[] }> {
  return new Promise((resolve, reject) => {
    Papa.parse<RawRow>(csvText, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.replace(/^\uFEFF/, '').trim(),
      complete: (results) => {
        const headers = (results.meta.fields || []).filter((h) => h.length > 0);
        const rows = results.data.filter((row) =>
          headers.some((h) => row[h] !== undefined && String(row[h]).trim() !== '')
        );
        resolve({ headers, rows });
      },
      error: (err: Error) => reject(err),
    });
  });
}

export async function loadInitialSuperstoreDataset(): Promise<{
  headers: string[];
  rows: RawRow[];
  meta: DatasetMeta;
}> {
  // Prefer local bundled UTF-8 mirror first for instant load & clean characters
  const res = await fetch(SUPERSTORE_LOCAL_URL);
  if (!res.ok) {
    throw new Error(`Unable to load Superstore dataset (HTTP ${res.status}).`);
  }
  const text = await res.text();
  const { headers, rows } = await parseCsvText(text);
  return {
    headers,
    rows,
    meta: {
      ...DEFAULT_DATASET_META,
      loadedAt: new Date().toISOString(),
      headers,
    },
  };
}

export async function fetchLiveRemoteSuperstore(): Promise<{
  headers: string[];
  rows: RawRow[];
  meta: DatasetMeta;
}> {
  const res = await fetch(SUPERSTORE_PUBLIC_URL, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Remote GitHub CSV unavailable (HTTP ${res.status}).`);
  }
  const buf = await res.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder('macintosh').decode(buf);
  } catch {
    text = new TextDecoder('utf-8').decode(buf);
  }
  const normalized = text.replace(/\r\n|\r/g, '\n');
  const { headers, rows } = await parseCsvText(normalized);
  return {
    headers,
    rows,
    meta: {
      name: 'Superstore Sales (Live GitHub Refresh)',
      source: SUPERSTORE_PUBLIC_URL,
      license: 'Public educational sample dataset (curran/data on GitHub Pages)',
      loadedAt: new Date().toISOString(),
      isCustomUpload: false,
      encodingNote: 'Fetched live from GitHub Pages and decoded from MacRoman / CR to UTF-8 LF.',
      headers,
    },
  };
}

// Column lookup helper so custom uploaded CSVs with slight header variations work smoothly
function getField(row: RawRow, candidates: string[], fallback = ''): string {
  for (const c of candidates) {
    if (row[c] !== undefined) return String(row[c]);
  }
  const keys = Object.keys(row);
  for (const c of candidates) {
    const low = c.toLowerCase().replace(/[^a-z0-9]/g, '');
    const match = keys.find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === low);
    if (match && row[match] !== undefined) return String(row[match]);
  }
  return fallback;
}

export function buildSalesRecords(rawRows: RawRow[]): SalesRecord[] {
  const custIdMap = new Map<string, string>();
  const prodIdMap = new Map<string, string>();
  let nextCust = 1;
  let nextProd = 1;

  return rawRows.map((row, idx) => {
    const rowIdParsed = parseNumeric(getField(row, ['Row ID', 'row_id', 'ID']));
    const rowId = Number.isFinite(rowIdParsed) ? rowIdParsed : idx + 1;
    const orderId = getField(row, ['Order ID', 'order_id', 'OrderID'], `ORD-${idx + 1}`).trim();
    const rawOrderDate = getField(row, ['Order Date', 'order_date', 'OrderDate', 'Date']).trim();
    const orderDate = parseDateToISO(rawOrderDate);
    const rawShipDate = getField(row, ['Ship Date', 'ship_date', 'ShipDate']).trim();
    const shipDate = parseDateToISO(rawShipDate);

    const salesVal = parseNumeric(getField(row, ['Sales', 'sales', 'Revenue']));
    const sales = Number.isFinite(salesVal) ? salesVal : 0;
    const profitVal = parseNumeric(getField(row, ['Profit', 'profit']));
    const profit = Number.isFinite(profitVal) ? profitVal : 0;
    const qtyVal = parseNumeric(getField(row, ['Order Quantity', 'Quantity', 'quantity', 'Qty']));
    const orderQuantity = Number.isFinite(qtyVal) ? qtyVal : 0;
    const discVal = parseNumeric(getField(row, ['Discount', 'discount']));
    const discount = Number.isFinite(discVal) ? (discVal > 1 ? discVal / 100 : discVal) : 0;
    const unitPriceVal = parseNumeric(getField(row, ['Unit Price', 'unit_price']));
    const unitPrice = Number.isFinite(unitPriceVal) ? unitPriceVal : 0;
    const shipCostVal = parseNumeric(getField(row, ['Shipping Cost', 'shipping_cost']));
    const shippingCost = Number.isFinite(shipCostVal) ? shipCostVal : 0;
    const marginRaw = getField(row, ['Product Base Margin', 'product_base_margin', 'Base Margin']).trim();
    const marginParsed = marginRaw === '' ? NaN : parseNumeric(marginRaw);
    const productBaseMargin = Number.isFinite(marginParsed) ? marginParsed : null;

    const customerName = getField(row, ['Customer Name', 'customer_name', 'Customer'], 'Unknown Customer').trim() || 'Unknown Customer';
    const region = getField(row, ['Region', 'region'], 'Unspecified').trim() || 'Unspecified';
    const province = getField(row, ['Province', 'State', 'province', 'state'], 'Unspecified').trim() || 'Unspecified';
    const customerSegment = getField(row, ['Customer Segment', 'Segment', 'segment'], 'Consumer').trim() || 'Consumer';
    const productCategory = getField(row, ['Product Category', 'Category', 'category'], 'General').trim() || 'General';
    const productSubCategory = getField(row, ['Product Sub-Category', 'Sub-Category', 'sub_category'], 'General').trim() || 'General';
    const productName = getField(row, ['Product Name', 'product_name', 'Product'], 'Unnamed Product').trim() || 'Unnamed Product';
    const productContainer = getField(row, ['Product Container', 'container'], 'Standard').trim() || 'Standard';
    const shipMode = getField(row, ['Ship Mode', 'ship_mode'], 'Standard').trim() || 'Standard';
    const orderPriority = getField(row, ['Order Priority', 'priority'], 'Medium').trim() || 'Medium';

    let customerId = custIdMap.get(customerName);
    if (!customerId) {
      customerId = `CUST-${String(nextCust++).padStart(4, '0')}`;
      custIdMap.set(customerName, customerId);
    }

    const prodKey = `${productName}||${productCategory}||${productSubCategory}`;
    let productId = prodIdMap.get(prodKey);
    if (!productId) {
      productId = `PROD-${String(nextProd++).padStart(4, '0')}`;
      prodIdMap.set(prodKey, productId);
    }

    return {
      rowId,
      orderId,
      orderDate,
      rawOrderDate,
      orderPriority,
      orderQuantity,
      sales,
      discount,
      shipMode,
      profit,
      unitPrice,
      shippingCost,
      customerName,
      province,
      region,
      customerSegment,
      productCategory,
      productSubCategory,
      productName,
      productContainer,
      productBaseMargin,
      shipDate,
      rawShipDate,
      customerId,
      productId,
      profitMargin: sales !== 0 ? profit / sales : 0,
    };
  });
}

// Derive normalized relational tables from flat SalesRecord[] (preserving real data, assigning primary region/segment per customer)
export function deriveRelationalTables(records: SalesRecord[]): {
  customers: RelationalCustomer[];
  products: RelationalProduct[];
  orders: RelationalOrder[];
} {
  const custAgg = new Map<
    string,
    { name: string; regions: Map<string, number>; segments: Map<string, number> }
  >();
  const prodAgg = new Map<
    string,
    {
      name: string;
      category: string;
      subCategory: string;
      container: string;
      priceSum: number;
      count: number;
    }
  >();

  const orders: RelationalOrder[] = records.map((r, i) => {
    // Aggregate customer primary region & segment (frequency-based)
    let c = custAgg.get(r.customerId);
    if (!c) {
      c = { name: r.customerName, regions: new Map(), segments: new Map() };
      custAgg.set(r.customerId, c);
    }
    c.regions.set(r.region, (c.regions.get(r.region) || 0) + 1);
    c.segments.set(r.customerSegment, (c.segments.get(r.customerSegment) || 0) + 1);

    // Aggregate product dimension
    let p = prodAgg.get(r.productId);
    if (!p) {
      p = {
        name: r.productName,
        category: r.productCategory,
        subCategory: r.productSubCategory,
        container: r.productContainer,
        priceSum: 0,
        count: 0,
      };
      prodAgg.set(r.productId, p);
    }
    p.priceSum += r.unitPrice;
    p.count += 1;

    return {
      orderLineId: r.rowId || i + 1,
      orderId: r.orderId,
      orderDate: r.orderDate,
      customerId: r.customerId,
      productId: r.productId,
      productCategory: r.productCategory,
      region: r.region,
      segment: r.customerSegment,
      sales: r.sales,
      quantity: r.orderQuantity,
      profit: r.profit,
      discount: r.discount,
      shippingCost: r.shippingCost,
      shipMode: r.shipMode,
      orderPriority: r.orderPriority,
    };
  });

  const pickTop = (m: Map<string, number>) => {
    let best = '';
    let max = -1;
    m.forEach((cnt, key) => {
      if (cnt > max) {
        max = cnt;
        best = key;
      }
    });
    return best;
  };

  const customers: RelationalCustomer[] = Array.from(custAgg.entries())
    .map(([customerId, info]) => ({
      customerId,
      customerName: info.name,
      region: pickTop(info.regions),
      segment: pickTop(info.segments),
      regionCount: info.regions.size,
      segmentCount: info.segments.size,
    }))
    .sort((a, b) => a.customerId.localeCompare(b.customerId));

  const products: RelationalProduct[] = Array.from(prodAgg.entries())
    .map(([productId, info]) => ({
      productId,
      productName: info.name,
      productCategory: info.category,
      productSubCategory: info.subCategory,
      productContainer: info.container,
      avgUnitPrice: info.count > 0 ? Number((info.priceSum / info.count).toFixed(2)) : 0,
    }))
    .sort((a, b) => a.productId.localeCompare(b.productId));

  return { customers, products, orders };
}

export function filterRecords(records: SalesRecord[], filters: GlobalFilters): SalesRecord[] {
  const q = filters.search.trim().toLowerCase();
  const hasRegions = filters.regions.length > 0;
  const hasCategories = filters.categories.length > 0;
  const hasSegments = filters.segments.length > 0;

  return records.filter((r) => {
    if (filters.dateStart && r.orderDate && r.orderDate < filters.dateStart) return false;
    if (filters.dateEnd && r.orderDate && r.orderDate > filters.dateEnd) return false;
    if (hasRegions && !filters.regions.includes(r.region)) return false;
    if (hasCategories && !filters.categories.includes(r.productCategory)) return false;
    if (hasSegments && !filters.segments.includes(r.customerSegment)) return false;
    if (q) {
      const hay = `${r.orderId} ${r.customerName} ${r.productName} ${r.productCategory} ${r.productSubCategory} ${r.region} ${r.province} ${r.customerSegment}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeKPIs(records: SalesRecord[]): KPIMetrics {
  let totalSales = 0;
  let totalProfit = 0;
  let totalQuantity = 0;
  let totalDiscount = 0;
  let totalShippingCost = 0;
  let negativeProfitRows = 0;
  const ordersSet = new Set<string>();
  const customersSet = new Set<string>();

  for (const r of records) {
    totalSales += r.sales;
    totalProfit += r.profit;
    totalQuantity += r.orderQuantity;
    totalDiscount += r.discount;
    totalShippingCost += r.shippingCost;
    if (r.profit < 0) negativeProfitRows++;
    ordersSet.add(r.orderId);
    customersSet.add(r.customerName);
  }

  const totalOrders = ordersSet.size;
  const totalCustomers = customersSet.size;
  return {
    totalSales,
    totalProfit,
    totalOrders,
    totalRows: records.length,
    totalCustomers,
    totalQuantity,
    profitMargin: totalSales !== 0 ? totalProfit / totalSales : 0,
    avgOrderValue: totalOrders > 0 ? totalSales / totalOrders : 0,
    avgDiscount: records.length > 0 ? totalDiscount / records.length : 0,
    negativeProfitRows,
    totalShippingCost,
  };
}

export function computePeriodDeltas(
  allRecords: SalesRecord[],
  filteredRecords: SalesRecord[],
  filters: GlobalFilters
): KPIDeltas {
  const dated = filteredRecords.filter((r) => r.orderDate);
  if (dated.length === 0) {
    return {
      salesPct: null,
      profitPct: null,
      ordersPct: null,
      customersPct: null,
      marginPts: null,
      aovPct: null,
      prevPeriodLabel: 'No prior window',
    };
  }

  let startISO = filters.dateStart;
  let endISO = filters.dateEnd;
  if (!startISO || !endISO) {
    const dates = dated.map((r) => r.orderDate).sort();
    startISO = startISO || dates[0];
    endISO = endISO || dates[dates.length - 1];
  }

  const startMs = Date.parse(`${startISO}T00:00:00Z`);
  const endMs = Date.parse(`${endISO}T00:00:00Z`);
  const spanDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);

  // If the full 4-year range is selected, compare final 12 months (or last half) vs preceding half
  const hasExplicitBounds = Boolean(filters.dateStart || filters.dateEnd);
  let curSlice: SalesRecord[];
  let prevSlice: SalesRecord[];
  let label: string;

  if (hasExplicitBounds) {
    const prevEndMs = startMs - 86_400_000;
    const prevStartMs = prevEndMs - (spanDays - 1) * 86_400_000;
    const prevStartISO = new Date(prevStartMs).toISOString().slice(0, 10);
    const prevEndISO = new Date(prevEndMs).toISOString().slice(0, 10);
    curSlice = filteredRecords;
    prevSlice = filterRecords(allRecords, {
      ...filters,
      dateStart: prevStartISO,
      dateEnd: prevEndISO,
    });
    label = `vs ${prevStartISO} – ${prevEndISO}`;
  } else {
    // Compare most recent year in filtered data vs preceding year
    const maxYear = Math.max(...dated.map((r) => Number(r.orderDate.slice(0, 4))));
    const prevYear = maxYear - 1;
    curSlice = filteredRecords.filter((r) => r.orderDate.startsWith(`${maxYear}-`));
    prevSlice = filteredRecords.filter((r) => r.orderDate.startsWith(`${prevYear}-`));
    label = `${maxYear} vs ${prevYear}`;
  }

  if (prevSlice.length === 0 || curSlice.length === 0) {
    return {
      salesPct: null,
      profitPct: null,
      ordersPct: null,
      customersPct: null,
      marginPts: null,
      aovPct: null,
      prevPeriodLabel: 'No prior window',
    };
  }

  const cur = computeKPIs(curSlice);
  const prev = computeKPIs(prevSlice);

  const pct = (c: number, p: number) => (p !== 0 ? (c - p) / Math.abs(p) : null);

  return {
    salesPct: pct(cur.totalSales, prev.totalSales),
    profitPct: pct(cur.totalProfit, prev.totalProfit),
    ordersPct: pct(cur.totalOrders, prev.totalOrders),
    customersPct: pct(cur.totalCustomers, prev.totalCustomers),
    marginPts: (cur.profitMargin - prev.profitMargin) * 100, // percentage points
    aovPct: pct(cur.avgOrderValue, prev.avgOrderValue),
    prevPeriodLabel: label,
  };
}

export function getUniqueValues(records: SalesRecord[]) {
  const regions = new Set<string>();
  const categories = new Set<string>();
  const segments = new Set<string>();
  let minDate = '';
  let maxDate = '';

  for (const r of records) {
    regions.add(r.region);
    categories.add(r.productCategory);
    segments.add(r.customerSegment);
    if (r.orderDate) {
      if (!minDate || r.orderDate < minDate) minDate = r.orderDate;
      if (!maxDate || r.orderDate > maxDate) maxDate = r.orderDate;
    }
  }

  return {
    regions: Array.from(regions).sort(),
    categories: Array.from(categories).sort(),
    segments: Array.from(segments).sort(),
    minDate,
    maxDate,
  };
}

export function profileColumn(rawRows: RawRow[], colName: string): ColumnProfile {
  const values = rawRows.map((r) => (r[colName] ?? '').trim());
  const nonEmpty = values.filter((v) => v !== '');
  const missingCount = values.length - nonEmpty.length;
  const counts = new Map<string, number>();
  for (const v of nonEmpty) counts.set(v, (counts.get(v) || 0) + 1);

  // Detect data type
  const sample = nonEmpty.slice(0, 200);
  const numMatches = sample.filter((v) => Number.isFinite(parseNumeric(v))).length;
  const dateMatches = sample.filter((v) => /[\/\-]/.test(v) && parseDateToISO(v) !== '').length;

  let dataType: 'number' | 'date' | 'string' = 'string';
  if (sample.length > 0 && dateMatches / sample.length >= 0.85) dataType = 'date';
  else if (sample.length > 0 && numMatches / sample.length >= 0.85) dataType = 'number';

  const topValues = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([value, count]) => ({ value, count }));

  if (dataType === 'number') {
    const nums = nonEmpty.map(parseNumeric).filter(Number.isFinite).sort((a, b) => a - b);
    const min = nums[0] ?? 0;
    const max = nums[nums.length - 1] ?? 0;
    const mean = nums.length > 0 ? nums.reduce((s, n) => s + n, 0) / nums.length : 0;
    const median = nums.length > 0 ? nums[Math.floor(nums.length / 2)] : 0;
    // Build 8-bucket histogram
    const buckets = 8;
    const span = max - min || 1;
    const histogram = Array.from({ length: buckets }, (_, i) => {
      const lo = min + (span * i) / buckets;
      const hi = min + (span * (i + 1)) / buckets;
      return {
        label: `${Math.abs(lo) >= 1000 ? `${(lo / 1000).toFixed(1)}K` : lo.toFixed(1)}`,
        count: 0,
        lo,
        hi,
      };
    });
    for (const n of nums) {
      let bi = Math.floor(((n - min) / span) * buckets);
      if (bi >= buckets) bi = buckets - 1;
      if (bi < 0) bi = 0;
      histogram[bi].count++;
    }

    return {
      name: colName,
      dataType,
      totalCount: values.length,
      missingCount,
      uniqueCount: counts.size,
      min: Number(min.toFixed(2)),
      max: Number(max.toFixed(2)),
      mean: Number(mean.toFixed(2)),
      median: Number(median.toFixed(2)),
      topValues,
      histogram: histogram.map(({ label, count }) => ({ label, count })),
    };
  }

  if (dataType === 'date') {
    const iso = nonEmpty.map(parseDateToISO).filter(Boolean).sort();
    const byYear = new Map<string, number>();
    for (const d of iso) {
      const y = d.slice(0, 4);
      byYear.set(y, (byYear.get(y) || 0) + 1);
    }
    return {
      name: colName,
      dataType,
      totalCount: values.length,
      missingCount,
      uniqueCount: counts.size,
      min: iso[0] || '—',
      max: iso[iso.length - 1] || '—',
      topValues,
      histogram: Array.from(byYear.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([label, count]) => ({ label, count })),
    };
  }

  return {
    name: colName,
    dataType,
    totalCount: values.length,
    missingCount,
    uniqueCount: counts.size,
    topValues,
    histogram: topValues.slice(0, 8).map((t) => ({
      label: t.value.length > 14 ? `${t.value.slice(0, 12)}…` : t.value,
      count: t.count,
    })),
  };
}

export interface CalculatedInsight {
  id: string;
  questionNumber: number;
  question: string;
  finding: string;
  supportingMetric: string;
  secondaryMetric: string;
  observedEvidence: string;
  possibleExplanation: string;
  recommendation: string;
  chartType: 'bar' | 'margin' | 'discount' | 'segment' | 'seasonality';
  chartData: Record<string, string | number>[];
}

export function computeBusinessInsights(records: SalesRecord[]): CalculatedInsight[] {
  if (records.length === 0) return [];

  // 1. Highest revenue region
  const regMap = new Map<string, { sales: number; profit: number; orders: Set<string> }>();
  for (const r of records) {
    const cur = regMap.get(r.region) || { sales: 0, profit: 0, orders: new Set<string>() };
    cur.sales += r.sales;
    cur.profit += r.profit;
    cur.orders.add(r.orderId);
    regMap.set(r.region, cur);
  }
  const regionsSorted = Array.from(regMap.entries())
    .map(([name, v]) => ({
      name,
      sales: Math.round(v.sales),
      profit: Math.round(v.profit),
      margin: v.sales !== 0 ? (v.profit / v.sales) * 100 : 0,
      orders: v.orders.size,
    }))
    .sort((a, b) => b.sales - a.sales);
  const totalSales = records.reduce((s, r) => s + r.sales, 0);
  const topReg = regionsSorted[0];
  const regShare = totalSales > 0 ? (topReg.sales / totalSales) * 100 : 0;

  // 2. Highest profit margin category
  const catMap = new Map<string, { sales: number; profit: number; qty: number }>();
  for (const r of records) {
    const cur = catMap.get(r.productCategory) || { sales: 0, profit: 0, qty: 0 };
    cur.sales += r.sales;
    cur.profit += r.profit;
    cur.qty += r.orderQuantity;
    catMap.set(r.productCategory, cur);
  }
  const catsSorted = Array.from(catMap.entries())
    .map(([name, v]) => ({
      name,
      sales: Math.round(v.sales),
      profit: Math.round(v.profit),
      margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.margin - a.margin);
  const topCat = catsSorted[0];
  const lowestCat = catsSorted[catsSorted.length - 1];

  // 3. Discount impact on profitability
  const bands = [
    { label: '0%', min: -0.001, max: 0.001, profitSum: 0, salesSum: 0, count: 0 },
    { label: '1%–3%', min: 0.001, max: 0.031, profitSum: 0, salesSum: 0, count: 0 },
    { label: '4%–6%', min: 0.031, max: 0.061, profitSum: 0, salesSum: 0, count: 0 },
    { label: '7%–9%', min: 0.061, max: 0.091, profitSum: 0, salesSum: 0, count: 0 },
    { label: '10%+', min: 0.091, max: 1.5, profitSum: 0, salesSum: 0, count: 0 },
  ];
  for (const r of records) {
    const b = bands.find((x) => r.discount > x.min && r.discount <= x.max) || bands[bands.length - 1];
    b.profitSum += r.profit;
    b.salesSum += r.sales;
    b.count += 1;
  }
  const discChart = bands
    .filter((b) => b.count > 0)
    .map((b) => ({
      name: b.label,
      avgProfit: Number((b.profitSum / b.count).toFixed(2)),
      margin: b.salesSum !== 0 ? Number(((b.profitSum / b.salesSum) * 100).toFixed(2)) : 0,
      count: b.count,
    }));
  const noDisc = discChart[0];
  const highDisc = discChart[discChart.length - 1];
  const isDiscountHurting = highDisc.avgProfit < noDisc.avgProfit;

  // Pearson correlation between discount and profit
  const n = records.length;
  const meanD = records.reduce((s, r) => s + r.discount, 0) / n;
  const meanP = records.reduce((s, r) => s + r.profit, 0) / n;
  let num = 0, denD = 0, denP = 0;
  for (const r of records) {
    const dd = r.discount - meanD;
    const dp = r.profit - meanP;
    num += dd * dp;
    denD += dd * dd;
    denP += dp * dp;
  }
  const corr = denD > 0 && denP > 0 ? num / Math.sqrt(denD * denP) : 0;

  // 4. Most valuable customer segment
  const segMap = new Map<string, { sales: number; profit: number; custs: Set<string>; orders: Set<string> }>();
  for (const r of records) {
    const cur = segMap.get(r.customerSegment) || {
      sales: 0,
      profit: 0,
      custs: new Set<string>(),
      orders: new Set<string>(),
    };
    cur.sales += r.sales;
    cur.profit += r.profit;
    cur.custs.add(r.customerName);
    cur.orders.add(r.orderId);
    segMap.set(r.customerSegment, cur);
  }
  const segsSorted = Array.from(segMap.entries())
    .map(([name, v]) => ({
      name,
      sales: Math.round(v.sales),
      profit: Math.round(v.profit),
      margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(2)) : 0,
      customers: v.custs.size,
      orders: v.orders.size,
      salesPerCustomer: v.custs.size > 0 ? Math.round(v.sales / v.custs.size) : 0,
    }))
    .sort((a, b) => b.sales - a.sales);
  const topSeg = segsSorted[0];
  const segShare = totalSales > 0 ? (topSeg.sales / totalSales) * 100 : 0;

  // 5. Seasonality across calendar months (Jan-Dec)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthTotals = monthNames.map((name, i) => ({
    monthIdx: i,
    name,
    sales: 0,
    profit: 0,
    orders: 0,
  }));
  const monthOrderSets = monthNames.map(() => new Set<string>());
  for (const r of records) {
    if (!r.orderDate) continue;
    const m = Number(r.orderDate.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) {
      monthTotals[m].sales += r.sales;
      monthTotals[m].profit += r.profit;
      monthOrderSets[m].add(r.orderId);
    }
  }
  monthTotals.forEach((m, i) => {
    m.sales = Math.round(m.sales);
    m.profit = Math.round(m.profit);
    m.orders = monthOrderSets[i].size;
  });
  const peakMonth = [...monthTotals].sort((a, b) => b.sales - a.sales)[0];
  const troughMonth = [...monthTotals].sort((a, b) => a.sales - b.sales)[0];
  const avgMonth = monthTotals.reduce((s, m) => s + m.sales, 0) / 12;
  const peakLift = avgMonth > 0 ? ((peakMonth.sales - avgMonth) / avgMonth) * 100 : 0;
  const spreadPct = troughMonth.sales > 0 ? ((peakMonth.sales - troughMonth.sales) / troughMonth.sales) * 100 : 0;

  return [
    {
      id: 'region',
      questionNumber: 1,
      question: 'Which region generates the highest revenue?',
      finding: `${topReg.name} generates the highest revenue at $${topReg.sales.toLocaleString()} (${regShare.toFixed(1)}% of total sales).`,
      supportingMetric: `$${topReg.sales.toLocaleString()}`,
      secondaryMetric: `${topReg.margin.toFixed(1)}% profit margin across ${topReg.orders.toLocaleString()} orders`,
      observedEvidence: `Across the ${regionsSorted.length} regions in the filtered dataset, ${topReg.name} leads #2 ${regionsSorted[1]?.name ?? 'runner-up'} ($${(regionsSorted[1]?.sales ?? 0).toLocaleString()}) by $${(topReg.sales - (regionsSorted[1]?.sales ?? 0)).toLocaleString()}.`,
      possibleExplanation: `Higher order volume and broader regional concentration of commercial accounts may drive top-line leadership; however, freight costs and provincial mix should be audited to separate volume from pricing power.`,
      recommendation: `Protect service-level agreements in ${topReg.name} while replicating its highest-margin sub-category mix in lower-revenue territories like ${regionsSorted[regionsSorted.length - 1]?.name ?? 'smaller regions'}.`,
      chartType: 'bar',
      chartData: regionsSorted.map((r) => ({ name: r.name, sales: r.sales, profit: r.profit })),
    },
    {
      id: 'category',
      questionNumber: 2,
      question: 'Which category has the highest profit margin?',
      finding: `${topCat.name} achieves the highest profit margin at ${topCat.margin.toFixed(2)}%, outperforming ${lowestCat.name} (${lowestCat.margin.toFixed(2)}%) by ${(topCat.margin - lowestCat.margin).toFixed(2)} percentage points.`,
      supportingMetric: `${topCat.margin.toFixed(2)}%`,
      secondaryMetric: `$${topCat.profit.toLocaleString()} profit on $${topCat.sales.toLocaleString()} sales`,
      observedEvidence: `Calculated directly as SUM(Profit) / SUM(Sales): ${catsSorted.map((c) => `${c.name} (${c.margin.toFixed(2)}%)`).join(', ')}.`,
      possibleExplanation: `Lower shipping-to-price ratios and higher unit ticket values in ${topCat.name} likely cushion fulfillment costs compared to bulky, freight-intensive items in ${lowestCat.name}.`,
      recommendation: `Prioritize cross-sell bundles anchoring on ${topCat.name}, and review freight surcharges and discount floors on loss-making ${lowestCat.name} sub-categories.`,
      chartType: 'margin',
      chartData: catsSorted.map((c) => ({ name: c.name, margin: c.margin, profit: c.profit })),
    },
    {
      id: 'discount',
      questionNumber: 3,
      question: 'Are discounts reducing profitability?',
      finding: isDiscountHurting
        ? `Yes — orders in the ${highDisc.name} discount band average $${highDisc.avgProfit.toFixed(2)} profit vs $${noDisc.avgProfit.toFixed(2)} at ${noDisc.name} discount (Pearson r = ${corr.toFixed(3)}).`
        : `Discounts show a non-negative shift in the filtered slice (r = ${corr.toFixed(3)}), comparing ${noDisc.name} ($${noDisc.avgProfit.toFixed(2)} avg profit) vs ${highDisc.name} ($${highDisc.avgProfit.toFixed(2)}).`,
      supportingMetric: `r = ${corr.toFixed(3)}`,
      secondaryMetric: `${highDisc.margin.toFixed(1)}% margin at ${highDisc.name} vs ${noDisc.margin.toFixed(1)}% at ${noDisc.name}`,
      observedEvidence: `Grouped across ${n.toLocaleString()} transaction lines into ${discChart.length} discount tiers. Negative-profit transactions are preserved in full rather than filtered out.`,
      possibleExplanation: `Price reductions directly erode gross margin dollars; when combined with heavy freight containers or low base-margin SKUs, moderate-to-high discounts can push net line profit negative.`,
      recommendation: `Implement approval guardrails for discounts above 6% on sub-categories with below-average base margin, and test volume-threshold rebates instead of flat line discounts.`,
      chartType: 'discount',
      chartData: discChart,
    },
    {
      id: 'segment',
      questionNumber: 4,
      question: 'Which customer segment is most valuable?',
      finding: `${topSeg.name} is the largest revenue segment at $${topSeg.sales.toLocaleString()} (${segShare.toFixed(1)}% share), generating $${topSeg.profit.toLocaleString()} in profit (${topSeg.margin.toFixed(2)}% margin).`,
      supportingMetric: `$${topSeg.sales.toLocaleString()}`,
      secondaryMetric: `$${topSeg.salesPerCustomer.toLocaleString()} avg revenue across ${topSeg.customers.toLocaleString()} customers`,
      observedEvidence: `Segment ranking by total sales: ${segsSorted.map((s) => `${s.name} ($${s.sales.toLocaleString()}, ${s.margin.toFixed(1)}%)`).join(' · ')}.`,
      possibleExplanation: `Larger multi-line procurement orders and repeat purchasing cadence within ${topSeg.name} typically expand lifetime customer contribution relative to one-off buyers.`,
      recommendation: `Assign dedicated retention playbooks to high-value ${topSeg.name} accounts and evaluate upsell incentives targeting the second-largest segment (${segsSorted[1]?.name ?? 'secondary segment'}).`,
      chartType: 'segment',
      chartData: segsSorted.map((s) => ({ name: s.name, sales: s.sales, profit: s.profit, margin: s.margin })),
    },
    {
      id: 'seasonality',
      questionNumber: 5,
      question: 'Is there a seasonal sales trend?',
      finding: `Peak monthly revenue occurs in ${peakMonth.name} ($${peakMonth.sales.toLocaleString()}, ${peakLift >= 0 ? '+' : ''}${peakLift.toFixed(1)}% vs monthly avg), while ${troughMonth.name} is lowest ($${troughMonth.sales.toLocaleString()}).`,
      supportingMetric: `${spreadPct.toFixed(0)}% peak-to-trough`,
      secondaryMetric: `${peakMonth.name} (${peakMonth.orders.toLocaleString()} orders) vs ${troughMonth.name} (${troughMonth.orders.toLocaleString()} orders)`,
      observedEvidence: `Aggregating all years in the active filter by calendar month shows an average of $${Math.round(avgMonth).toLocaleString()} per month, with a range from $${troughMonth.sales.toLocaleString()} to $${peakMonth.sales.toLocaleString()}.`,
      possibleExplanation: `Year-end budget exhaustion, fiscal procurement cycles, and seasonal retail demand often lift Q4 and early-Q1 order volumes while mid-summer or post-holiday windows cool.`,
      recommendation: `Pre-position inventory and carrier capacity 6 weeks ahead of ${peakMonth.name}, and run targeted promotions during ${troughMonth.name} to smooth warehouse utilization.`,
      chartType: 'seasonality',
      chartData: monthTotals.map((m) => ({ name: m.name, sales: m.sales, profit: m.profit, orders: m.orders })),
    },
  ];
}
