export type PageId =
  | 'overview'
  | 'explorer'
  | 'quality'
  | 'excel'
  | 'sql'
  | 'regional'
  | 'products'
  | 'customers'
  | 'kpi'
  | 'insights'
  | 'reports'
  | 'docs';

export interface SalesRecord {
  rowId: number;
  orderId: string;
  orderDate: string; // YYYY-MM-DD normalized
  rawOrderDate: string;
  orderPriority: string;
  orderQuantity: number;
  sales: number;
  discount: number;
  shipMode: string;
  profit: number;
  unitPrice: number;
  shippingCost: number;
  customerName: string;
  province: string;
  region: string;
  customerSegment: string;
  productCategory: string;
  productSubCategory: string;
  productName: string;
  productContainer: string;
  productBaseMargin: number | null;
  shipDate: string; // YYYY-MM-DD normalized
  rawShipDate: string;
  // Relational derived IDs
  customerId: string;
  productId: string;
  // Calculated fields
  profitMargin: number;
}

export interface RawRow {
  [key: string]: string;
}

export interface GlobalFilters {
  dateStart: string; // YYYY-MM-DD or ''
  dateEnd: string;   // YYYY-MM-DD or ''
  regions: string[];
  categories: string[];
  segments: string[];
  search: string;
}

export type ComparisonMode = 'none' | 'previous_period' | 'region_vs_region' | 'category_vs_category';

export interface ColumnProfile {
  name: string;
  dataType: 'number' | 'date' | 'string';
  totalCount: number;
  missingCount: number;
  uniqueCount: number;
  min?: string | number;
  max?: string | number;
  mean?: number;
  median?: number;
  topValues: { value: string; count: number }[];
  histogram?: { label: string; count: number }[];
}

export interface QualityIssueSummary {
  missingValues: { column: string; count: number; samples: number[] }[];
  duplicateRows: number;
  duplicateRowIndices: number[];
  invalidDates: { column: string; count: number; samples: { row: number; value: string }[] }[];
  invalidNumerics: { column: string; count: number; samples: { row: number; value: string }[] }[];
  inconsistentRegions: { raw: string; suggested: string; count: number }[];
  whitespaceOrEncodingIssues: number;
  blankCells: number;
  negativeProfitCount: number;
  outliers: { column: string; lowerBound: number; upperBound: number; count: number; samples: { row: number; value: number; orderId: string }[] }[];
  totalRows: number;
  validRows: number;
  problematicRows: number;
  qualityScore: number;
}

export type CleaningActionId =
  | 'standardize_regions'
  | 'impute_margin_median'
  | 'trim_standardize_text'
  | 'remove_duplicates'
  | 'normalize_dates'
  | 'coerce_numerics';

export interface CleaningHistoryEntry {
  id: string;
  actionId: CleaningActionId;
  label: string;
  timestamp: string;
  affectedCells: number;
  affectedRows: number;
  details: string;
  snapshot: RawRow[];
}

export interface RelationalCustomer {
  customerId: string;
  customerName: string;
  region: string;
  segment: string;
  regionCount: number;
  segmentCount: number;
}

export interface RelationalProduct {
  productId: string;
  productName: string;
  productCategory: string;
  productSubCategory: string;
  productContainer: string;
  avgUnitPrice: number;
}

export interface RelationalOrder {
  orderLineId: number;
  orderId: string;
  orderDate: string;
  customerId: string;
  productId: string;
  productCategory: string;
  region: string;
  segment: string;
  sales: number;
  quantity: number;
  profit: number;
  discount: number;
  shippingCost: number;
  shipMode: string;
  orderPriority: string;
}

export interface KPIMetrics {
  totalSales: number;
  totalProfit: number;
  totalOrders: number;
  totalRows: number;
  totalCustomers: number;
  totalQuantity: number;
  profitMargin: number; // fraction e.g. 0.102
  avgOrderValue: number;
  avgDiscount: number;
  negativeProfitRows: number;
  totalShippingCost: number;
}

export interface KPIDeltas {
  salesPct: number | null;
  profitPct: number | null;
  ordersPct: number | null;
  customersPct: number | null;
  marginPts: number | null;
  aovPct: number | null;
  prevPeriodLabel: string;
}

export interface DatasetMeta {
  name: string;
  source: string;
  license: string;
  loadedAt: string;
  isCustomUpload: boolean;
  encodingNote: string;
  headers: string[];
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  type: 'info' | 'success' | 'warning';
  read: boolean;
}

export interface SQLQueryPreset {
  id: string;
  task: 'Task 1' | 'Task 2';
  title: string;
  category: 'Aggregation' | 'Trend' | 'Ranking' | 'Margin' | 'Discount' | 'JOIN';
  description: string;
  explanation: string;
  sql: string;
}

export interface SQLHistoryEntry {
  id: string;
  sql: string;
  timestamp: string;
  durationMs: number;
  rowCount: number;
  error?: string;
}
