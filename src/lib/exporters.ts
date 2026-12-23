import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import JSZip from 'jszip';
import type {
  DatasetMeta,
  QualityIssueSummary,
  RawRow,
  RelationalCustomer,
  RelationalOrder,
  RelationalProduct,
  SalesRecord,
} from '../types/bi';
import {
  computeBusinessInsights,
  computeKPIs,
} from './dataEngine';
import {
  downloadBlob,
  downloadText,
  escapeCsvCell,
  formatCurrency,
  formatPercent,
} from './formatters';
import { SQL_PRESETS } from './sqliteEngine';
import { DATA_DICTIONARY_ROWS, POWER_BI_DAX_MEASURES } from './powerBiDocs';

export function buildCsvString<T extends Record<string, string | number | null | undefined>>(
  rows: T[],
  columns: string[]
): string {
  const header = columns.map(escapeCsvCell).join(',');
  const lines = rows.map((r) => columns.map((c) => escapeCsvCell(r[c])).join(','));
  return [header, ...lines].join('\n');
}

export function rawRowsToCsv(rows: RawRow[], headers: string[]): string {
  const header = headers.map(escapeCsvCell).join(',');
  const lines = rows.map((r) => headers.map((h) => escapeCsvCell(r[h] ?? '')).join(','));
  return [header, ...lines].join('\n');
}

export function buildOrdersCsv(orders: RelationalOrder[]): string {
  const cols = [
    'Order_Line_ID', 'Order_ID', 'Order_Date', 'Customer_ID', 'Product_ID',
    'Product_Category', 'Region', 'Segment', 'Sales', 'Quantity', 'Profit',
    'Discount', 'Shipping_Cost', 'Ship_Mode', 'Order_Priority',
  ];
  const mapped = orders.map((o) => ({
    Order_Line_ID: o.orderLineId,
    Order_ID: o.orderId,
    Order_Date: o.orderDate,
    Customer_ID: o.customerId,
    Product_ID: o.productId,
    Product_Category: o.productCategory,
    Region: o.region,
    Segment: o.segment,
    Sales: Number(o.sales.toFixed(2)),
    Quantity: o.quantity,
    Profit: Number(o.profit.toFixed(2)),
    Discount: Number(o.discount.toFixed(4)),
    Shipping_Cost: Number(o.shippingCost.toFixed(2)),
    Ship_Mode: o.shipMode,
    Order_Priority: o.orderPriority,
  }));
  return buildCsvString(mapped, cols);
}

export function buildCustomersCsv(customers: RelationalCustomer[]): string {
  const cols = ['Customer_ID', 'Customer_Name', 'Region', 'Segment'];
  const mapped = customers.map((c) => ({
    Customer_ID: c.customerId,
    Customer_Name: c.customerName,
    Region: c.region,
    Segment: c.segment,
  }));
  return buildCsvString(mapped, cols);
}

export function buildProductsCsv(products: RelationalProduct[]): string {
  const cols = ['Product_ID', 'Product_Name', 'Product_Category', 'Sub_Category', 'Product_Container', 'Avg_Unit_Price'];
  const mapped = products.map((p) => ({
    Product_ID: p.productId,
    Product_Name: p.productName,
    Product_Category: p.productCategory,
    Sub_Category: p.productSubCategory,
    Product_Container: p.productContainer,
    Avg_Unit_Price: p.avgUnitPrice,
  }));
  return buildCsvString(mapped, cols);
}

function buildAggregationTables(records: SalesRecord[]) {
  const regMap = new Map<string, { sales: number; profit: number; orders: Set<string>; qty: number }>();
  const catMap = new Map<string, { sales: number; profit: number; orders: Set<string>; qty: number }>();
  const monMap = new Map<string, { sales: number; profit: number; orders: Set<string> }>();
  const custMap = new Map<string, { sales: number; profit: number; orders: Set<string>; region: string; segment: string }>();
  const prodMap = new Map<string, { sales: number; profit: number; qty: number; category: string }>();

  for (const r of records) {
    const rg = regMap.get(r.region) || { sales: 0, profit: 0, orders: new Set(), qty: 0 };
    rg.sales += r.sales; rg.profit += r.profit; rg.orders.add(r.orderId); rg.qty += r.orderQuantity;
    regMap.set(r.region, rg);

    const ct = catMap.get(r.productCategory) || { sales: 0, profit: 0, orders: new Set(), qty: 0 };
    ct.sales += r.sales; ct.profit += r.profit; ct.orders.add(r.orderId); ct.qty += r.orderQuantity;
    catMap.set(r.productCategory, ct);

    if (r.orderDate) {
      const ym = r.orderDate.slice(0, 7);
      const mn = monMap.get(ym) || { sales: 0, profit: 0, orders: new Set() };
      mn.sales += r.sales; mn.profit += r.profit; mn.orders.add(r.orderId);
      monMap.set(ym, mn);
    }

    const cs = custMap.get(r.customerName) || { sales: 0, profit: 0, orders: new Set(), region: r.region, segment: r.customerSegment };
    cs.sales += r.sales; cs.profit += r.profit; cs.orders.add(r.orderId);
    custMap.set(r.customerName, cs);

    const pr = prodMap.get(r.productName) || { sales: 0, profit: 0, qty: 0, category: r.productCategory };
    pr.sales += r.sales; pr.profit += r.profit; pr.qty += r.orderQuantity;
    prodMap.set(r.productName, pr);
  }

  return {
    byRegion: Array.from(regMap.entries())
      .map(([Region, v]) => ({
        Region,
        Orders: v.orders.size,
        Quantity: v.qty,
        Sales: Number(v.sales.toFixed(2)),
        Profit: Number(v.profit.toFixed(2)),
        Profit_Margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.Sales - a.Sales),
    byCategory: Array.from(catMap.entries())
      .map(([Category, v]) => ({
        Category,
        Orders: v.orders.size,
        Quantity: v.qty,
        Sales: Number(v.sales.toFixed(2)),
        Profit: Number(v.profit.toFixed(2)),
        Profit_Margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.Profit - a.Profit),
    byMonth: Array.from(monMap.entries())
      .map(([Year_Month, v]) => ({
        Year_Month,
        Orders: v.orders.size,
        Sales: Number(v.sales.toFixed(2)),
        Profit: Number(v.profit.toFixed(2)),
      }))
      .sort((a, b) => a.Year_Month.localeCompare(b.Year_Month)),
    topCustomers: Array.from(custMap.entries())
      .map(([Customer_Name, v]) => ({
        Customer_Name,
        Region: v.region,
        Segment: v.segment,
        Orders: v.orders.size,
        Sales: Number(v.sales.toFixed(2)),
        Profit: Number(v.profit.toFixed(2)),
      }))
      .sort((a, b) => b.Sales - a.Sales)
      .slice(0, 10),
    topProducts: Array.from(prodMap.entries())
      .map(([Product_Name, v]) => ({
        Product_Name,
        Category: v.category,
        Quantity: v.qty,
        Sales: Number(v.sales.toFixed(2)),
        Profit: Number(v.profit.toFixed(2)),
      }))
      .sort((a, b) => b.Sales - a.Sales)
      .slice(0, 5),
  };
}

export function buildCleanedExcelArrayBuffer(
  records: SalesRecord[],
  rawQuality: QualityIssueSummary,
  currentQuality: QualityIssueSummary,
  meta: DatasetMeta
): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const kpis = computeKPIs(records);
  const aggs = buildAggregationTables(records);

  const summaryRows = [
    { Metric: 'Dataset Name', Value: meta.name },
    { Metric: 'Source URL', Value: meta.source },
    { Metric: 'Total Records', Value: kpis.totalRows },
    { Metric: 'Distinct Orders', Value: kpis.totalOrders },
    { Metric: 'Total Customers', Value: kpis.totalCustomers },
    { Metric: 'Total Quantity Sold', Value: kpis.totalQuantity },
    { Metric: 'Total Sales (USD)', Value: Number(kpis.totalSales.toFixed(2)) },
    { Metric: 'Total Profit (USD)', Value: Number(kpis.totalProfit.toFixed(2)) },
    { Metric: 'Profit Margin (%)', Value: Number((kpis.profitMargin * 100).toFixed(2)) },
    { Metric: 'Average Order Value (USD)', Value: Number(kpis.avgOrderValue.toFixed(2)) },
    { Metric: 'Negative Profit Lines (Preserved)', Value: kpis.negativeProfitRows },
    { Metric: 'Quality Score (Before Cleaning)', Value: rawQuality.qualityScore },
    { Metric: 'Quality Score (After Cleaning)', Value: currentQuality.qualityScore },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary_KPIs');

  const cleanedRows = records.map((r) => ({
    Row_ID: r.rowId,
    Order_ID: r.orderId,
    Order_Date: r.orderDate,
    Order_Priority: r.orderPriority,
    Order_Quantity: r.orderQuantity,
    Sales: Number(r.sales.toFixed(2)),
    Discount: Number(r.discount.toFixed(4)),
    Ship_Mode: r.shipMode,
    Profit: Number(r.profit.toFixed(2)),
    Profit_Margin: Number(r.profitMargin.toFixed(4)),
    Unit_Price: Number(r.unitPrice.toFixed(2)),
    Shipping_Cost: Number(r.shippingCost.toFixed(2)),
    Customer_ID: r.customerId,
    Customer_Name: r.customerName,
    Province: r.province,
    Region: r.region,
    Customer_Segment: r.customerSegment,
    Product_ID: r.productId,
    Product_Category: r.productCategory,
    Product_Sub_Category: r.productSubCategory,
    Product_Name: r.productName,
    Product_Container: r.productContainer,
    Product_Base_Margin: r.productBaseMargin,
    Ship_Date: r.shipDate,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cleanedRows), 'Cleaned_Sales_Data');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(aggs.byRegion), 'Sales_By_Region');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(aggs.byCategory), 'Profit_By_Category');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(aggs.byMonth), 'Monthly_Sales');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(aggs.topCustomers), 'Top_10_Customers');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(aggs.topProducts), 'Top_5_Products');

  const qualityRows = [
    { Check: 'Data Quality Score', Before: rawQuality.qualityScore, After: currentQuality.qualityScore },
    { Check: 'Valid Rows', Before: rawQuality.validRows, After: currentQuality.validRows },
    { Check: 'Problematic Rows', Before: rawQuality.problematicRows, After: currentQuality.problematicRows },
    { Check: 'Blank Cells', Before: rawQuality.blankCells, After: currentQuality.blankCells },
    { Check: 'Exact Duplicate Rows', Before: rawQuality.duplicateRows, After: currentQuality.duplicateRows },
    { Check: 'Inconsistent Region Names', Before: rawQuality.inconsistentRegions.reduce((s, x) => s + x.count, 0), After: currentQuality.inconsistentRegions.reduce((s, x) => s + x.count, 0) },
    { Check: 'Invalid Dates', Before: rawQuality.invalidDates.reduce((s, x) => s + x.count, 0), After: currentQuality.invalidDates.reduce((s, x) => s + x.count, 0) },
    { Check: 'Negative Profit Rows (Preserved)', Before: rawQuality.negativeProfitCount, After: currentQuality.negativeProfitCount },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(qualityRows), 'Data_Quality_Audit');

  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

export function downloadCleanedExcel(
  records: SalesRecord[],
  rawQuality: QualityIssueSummary,
  currentQuality: QualityIssueSummary,
  meta: DatasetMeta
) {
  const ab = buildCleanedExcelArrayBuffer(records, rawQuality, currentQuality, meta);
  downloadBlob(
    new Blob([ab], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'cleaned_sales_data.xlsx'
  );
}

export function buildDataDictionaryArrayBuffer(): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(DATA_DICTIONARY_ROWS), 'Data_Dictionary');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

export function downloadDataDictionary() {
  const ab = buildDataDictionaryArrayBuffer();
  downloadBlob(
    new Blob([ab], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'data_dictionary.xlsx'
  );
}

export function buildExcelPivotExport(
  title: string,
  rows: Record<string, string | number>[]
) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), title.slice(0, 31));
  const ab = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  downloadBlob(
    new Blob([ab], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.xlsx`
  );
}

export function buildSalesAnalysisSql(): string {
  const task1 = SQL_PRESETS.filter((p) => p.task === 'Task 1');
  return `-- =====================================================================
-- NEXUS BI — TASK 1: SQL DATA EXTRACTION (SQLite Compatible)
-- Dataset: Superstore Sales (https://raw.githubusercontent.com/curran/data/gh-pages/superstoreSales/superstoreSales.csv)
-- =====================================================================

CREATE TABLE IF NOT EXISTS sales (
  row_id INTEGER PRIMARY KEY,
  order_id TEXT NOT NULL,
  order_date TEXT,
  customer_name TEXT NOT NULL,
  region TEXT NOT NULL,
  province TEXT,
  segment TEXT,
  category TEXT NOT NULL,
  sub_category TEXT,
  product_name TEXT,
  sales REAL NOT NULL,
  quantity INTEGER NOT NULL,
  profit REAL NOT NULL,
  discount REAL NOT NULL,
  shipping_cost REAL,
  product_base_margin REAL
);

-- Import via SQLite CLI:
-- .mode csv
-- .import cleaned_superstore_sales.csv sales

${task1
  .map((q) => `-- ---------------------------------------------------------------------\n-- ${q.title}\n-- ${q.description}\n-- ---------------------------------------------------------------------\n${q.sql}\n`)
  .join('\n')}
`;
}

export function buildAdvancedJoinsSql(): string {
  const task2 = SQL_PRESETS.filter((p) => p.task === 'Task 2');
  return `-- =====================================================================
-- NEXUS BI — TASK 2: RELATIONAL SCHEMA, SQL JOINS & KPI QUERIES
-- Engine: SQLite 3.x (PRAGMA foreign_keys = ON)
-- =====================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS customers (
  customer_id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL,
  region TEXT NOT NULL,
  segment TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  product_id TEXT PRIMARY KEY,
  product_name TEXT NOT NULL,
  product_category TEXT NOT NULL,
  sub_category TEXT NOT NULL,
  product_container TEXT,
  avg_unit_price REAL
);

CREATE TABLE IF NOT EXISTS orders (
  order_line_id INTEGER PRIMARY KEY,
  order_id TEXT NOT NULL,
  order_date TEXT,
  customer_id TEXT NOT NULL,
  product_id TEXT,
  product_category TEXT NOT NULL,
  region TEXT NOT NULL,
  segment TEXT NOT NULL,
  sales REAL NOT NULL,
  quantity INTEGER NOT NULL,
  profit REAL NOT NULL,
  discount REAL NOT NULL,
  shipping_cost REAL,
  ship_mode TEXT,
  order_priority TEXT,
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
  FOREIGN KEY (product_id) REFERENCES products(product_id)
);

-- Overall KPI Summary
SELECT
  ROUND(SUM(sales), 2) AS Total_Sales,
  ROUND(SUM(profit), 2) AS Total_Profit,
  COUNT(DISTINCT order_id) AS Total_Orders,
  COUNT(DISTINCT customer_id) AS Total_Customers,
  SUM(quantity) AS Total_Quantity,
  ROUND(SUM(sales) / NULLIF(COUNT(DISTINCT order_id), 0), 2) AS Average_Order_Value,
  ROUND((SUM(profit) * 100.0) / NULLIF(SUM(sales), 0), 2) AS Overall_Profit_Margin_Pct
FROM orders;

${task2
  .map((q) => `-- ---------------------------------------------------------------------\n-- ${q.title}\n-- ${q.description}\n-- ---------------------------------------------------------------------\n${q.sql}\n`)
  .join('\n')}
`;
}

export function buildFullDatabaseSql(
  customers: RelationalCustomer[],
  products: RelationalProduct[],
  orders: RelationalOrder[]
): string {
  const esc = (s: string) => `'${String(s ?? '').replace(/'/g, "''")}'`;
  const custSample = customers.slice(0, 50).map(
    (c) => `INSERT INTO customers VALUES (${esc(c.customerId)}, ${esc(c.customerName)}, ${esc(c.region)}, ${esc(c.segment)});`
  );
  const prodSample = products.slice(0, 50).map(
    (p) => `INSERT INTO products VALUES (${esc(p.productId)}, ${esc(p.productName)}, ${esc(p.productCategory)}, ${esc(p.productSubCategory)}, ${esc(p.productContainer)}, ${p.avgUnitPrice});`
  );
  const orderSample = orders.slice(0, 50).map(
    (o) => `INSERT INTO orders VALUES (${o.orderLineId}, ${esc(o.orderId)}, ${esc(o.orderDate)}, ${esc(o.customerId)}, ${esc(o.productId)}, ${esc(o.productCategory)}, ${esc(o.region)}, ${esc(o.segment)}, ${o.sales.toFixed(2)}, ${o.quantity}, ${o.profit.toFixed(2)}, ${o.discount.toFixed(4)}, ${o.shippingCost.toFixed(2)}, ${esc(o.shipMode)}, ${esc(o.orderPriority)});`
  );

  return `${buildAdvancedJoinsSql()}
-- =====================================================================
-- SAMPLE DATA PREVIEW (first 50 rows per table; import full CSVs for all ${orders.length} rows)
-- =====================================================================
BEGIN TRANSACTION;
${custSample.join('\n')}
${prodSample.join('\n')}
${orderSample.join('\n')}
COMMIT;
`;
}

export function generateTaskPdfBlob(
  task: 'task1' | 'task2',
  records: SalesRecord[],
  rawQuality: QualityIssueSummary,
  currentQuality: QualityIssueSummary,
  meta: DatasetMeta
): Blob {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const kpis = computeKPIs(records);
  const aggs = buildAggregationTables(records);
  const insights = computeBusinessInsights(records);

  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(8, 13, 27);
  doc.rect(0, 0, pageW, 92, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text('NEXUS BI — SUPERSTORE SALES ANALYTICS & BUSINESS INTELLIGENCE SYSTEM', 40, 32);
  doc.setFontSize(20);
  doc.text(
    task === 'task1'
      ? 'Task 1: Data Cleaning, EDA & Insights Report'
      : 'Task 2: Relational SQL, JOINs & Executive KPI Summary',
    40,
    58
  );
  doc.setFontSize(9);
  doc.setTextColor(180, 198, 224);
  doc.text(`Dataset: ${meta.name} | Source: ${meta.source}`, 40, 76);

  let y = 116;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.text('1. Executive KPI Summary', 40, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    head: [['Metric', 'Calculated Value', 'Metric', 'Calculated Value']],
    body: [
      ['Total Sales', formatCurrency(kpis.totalSales, 2), 'Total Orders', kpis.totalOrders.toLocaleString()],
      ['Total Profit', formatCurrency(kpis.totalProfit, 2), 'Total Customers', kpis.totalCustomers.toLocaleString()],
      ['Profit Margin', formatPercent(kpis.profitMargin, 2), 'Average Order Value', formatCurrency(kpis.avgOrderValue, 2)],
      ['Total Quantity', kpis.totalQuantity.toLocaleString(), 'Negative Profit Rows', kpis.negativeProfitRows.toLocaleString()],
    ],
    theme: 'grid',
    headStyles: { fillColor: [16, 25, 43], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 40, right: 40 },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;

  doc.setFontSize(13);
  doc.text(task === 'task1' ? '2. Data Cleaning Audit (Before vs After)' : '2. Regional Performance Summary', 40, y);
  y += 8;

  if (task === 'task1') {
    autoTable(doc, {
      startY: y,
      head: [['Quality Dimension', 'Before Cleaning', 'After Cleaning', 'Methodology']],
      body: [
        ['Data Quality Score', `${rawQuality.qualityScore}/100`, `${currentQuality.qualityScore}/100`, 'Weighted completeness & validity'],
        ['Blank Cells', rawQuality.blankCells.toLocaleString(), currentQuality.blankCells.toLocaleString(), 'Sub-category median imputation'],
        ['Inconsistent Region Names', rawQuality.inconsistentRegions.reduce((s, x) => s + x.count, 0).toLocaleString(), currentQuality.inconsistentRegions.reduce((s, x) => s + x.count, 0).toLocaleString(), 'Standardized "Prarie" -> "Prairie"'],
        ['Exact Duplicate Rows', rawQuality.duplicateRows.toLocaleString(), currentQuality.duplicateRows.toLocaleString(), 'Exact signature deduplication'],
        ['Negative Profit Lines', rawQuality.negativeProfitCount.toLocaleString(), currentQuality.negativeProfitCount.toLocaleString(), 'Preserved (valid business losses)'],
      ],
      theme: 'striped',
      headStyles: { fillColor: [76, 141, 255], textColor: 255, fontSize: 9 },
      bodyStyles: { fontSize: 8.5 },
      margin: { left: 40, right: 40 },
    });
  } else {
    autoTable(doc, {
      startY: y,
      head: [['Region', 'Orders', 'Quantity', 'Total Sales', 'Total Profit', 'Margin %']],
      body: aggs.byRegion.map((r) => [
        r.Region,
        r.Orders.toLocaleString(),
        r.Quantity.toLocaleString(),
        formatCurrency(r.Sales, 2),
        formatCurrency(r.Profit, 2),
        `${r.Profit_Margin.toFixed(2)}%`,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [76, 141, 255], textColor: 255, fontSize: 9 },
      bodyStyles: { fontSize: 8.5 },
      margin: { left: 40, right: 40 },
    });
  }

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  doc.setFontSize(13);
  doc.text('3. Category Profitability Breakdown', 40, y);
  y += 8;
  autoTable(doc, {
    startY: y,
    head: [['Category', 'Orders', 'Quantity', 'Sales', 'Profit', 'Margin %']],
    body: aggs.byCategory.map((c) => [
      c.Category,
      c.Orders.toLocaleString(),
      c.Quantity.toLocaleString(),
      formatCurrency(c.Sales, 2),
      formatCurrency(c.Profit, 2),
      `${c.Profit_Margin.toFixed(2)}%`,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [53, 214, 232], textColor: [8, 13, 27], fontSize: 9 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 40, right: 40 },
  });

  doc.addPage();
  doc.setFillColor(8, 13, 27);
  doc.rect(0, 0, pageW, 50, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text('4. Calculated Business Insights & Recommendations', 40, 31);

  let y2 = 72;
  doc.setTextColor(15, 23, 42);
  for (const ins of insights) {
    if (y2 > 710) {
      doc.addPage();
      y2 = 50;
    }
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(`${ins.questionNumber}. ${ins.question}`, 40, y2);
    y2 += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    const findingLines = doc.splitTextToSize(`Finding: ${ins.finding}`, pageW - 80);
    doc.text(findingLines, 40, y2);
    y2 += findingLines.length * 12 + 3;
    const evLines = doc.splitTextToSize(`Evidence: ${ins.observedEvidence}`, pageW - 80);
    doc.setTextColor(71, 85, 105);
    doc.text(evLines, 40, y2);
    y2 += evLines.length * 11 + 3;
    const recLines = doc.splitTextToSize(`Recommendation: ${ins.recommendation}`, pageW - 80);
    doc.setTextColor(30, 64, 175);
    doc.text(recLines, 40, y2);
    doc.setTextColor(15, 23, 42);
    y2 += recLines.length * 11 + 16;
  }

  // Conclusion footer
  if (y2 < 740) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Conclusion & Methodology Note', 40, y2);
    y2 += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const concl = doc.splitTextToSize(
      `All figures in this report were calculated dynamically in NEXUS BI from ${kpis.totalRows.toLocaleString()} transaction records (${meta.source}). Observed metrics are explicitly separated from interpretive explanations. SQL queries were validated via an in-browser SQLite WebAssembly engine.`,
      pageW - 80
    );
    doc.text(concl, 40, y2);
  }

  return doc.output('blob');
}

export function generateReadme(meta: DatasetMeta, records: SalesRecord[]): string {
  const kpis = computeKPIs(records);
  return `# NEXUS BI — Superstore Sales Analytics & Business Intelligence System

A complete, end-to-end Business Intelligence project covering **Task 1** (Data Cleaning, EDA, SQLite Extraction & Insights) and **Task 2** (Normalized Relational Schema, SQL JOINs, KPI Dashboard & Executive Summary).

## Dataset Source & Provenance
- **Name**: ${meta.name}
- **Public URL**: ${meta.source}
- **License**: ${meta.license}
- **Records Analyzed**: ${kpis.totalRows.toLocaleString()} line items | ${kpis.totalOrders.toLocaleString()} distinct orders | ${kpis.totalCustomers.toLocaleString()} customers
- **Total Sales**: ${formatCurrency(kpis.totalSales, 2)}
- **Total Profit**: ${formatCurrency(kpis.totalProfit, 2)} (${formatPercent(kpis.profitMargin, 2)} margin)
- **Preserved Negative-Profit Rows**: ${kpis.negativeProfitRows.toLocaleString()} (valid business losses, never deleted)

## Included Deliverables
1. \`cleaned_sales_data.xlsx\` — Multi-sheet Excel workbook with Cleaned Data, KPIs, Region/Category/Month pivots, Top 10 Customers, Top 5 Products, and Data Quality Audit
2. \`data_dictionary.xlsx\` — Full schema and field descriptions
3. \`raw_superstore_sales.csv\` & \`cleaned_superstore_sales.csv\`
4. \`orders.csv\`, \`customers.csv\`, \`products.csv\` — Normalized star-schema tables
5. \`sales_analysis.sql\` — Task 1 SQLite DDL and analytical queries
6. \`advanced_sql_joins.sql\` — Task 2 relational DDL (PK/FK), INNER/LEFT/RIGHT JOIN equivalents & KPI SQL
7. \`sales_database.sql\` — Schema + sample INSERT preview
8. \`power_bi_dax_measures.txt\` — Ready-to-paste DAX measures & Star Schema instructions
9. \`task1_business_insights_report.pdf\` & \`task2_business_summary_report.pdf\`

## How to Run Locally
\`\`\`bash
npm install
npm run dev
\`\`\`

## How to Import into SQLite
\`\`\`bash
sqlite3 superstore.db
.read advanced_sql_joins.sql
.mode csv
.import --skip 1 customers.csv customers
.import --skip 1 products.csv products
.import --skip 1 orders.csv orders
\`\`\`

## How to Build the Power BI Desktop Dashboard
1. Open **Power BI Desktop** -> **Get Data** -> **Text/CSV** and load \`orders.csv\`, \`customers.csv\`, and \`products.csv\`.
2. Switch to **Model View** and link:
   - \`customers[Customer_ID]\` (1) → \`orders[Customer_ID]\` (*)
   - \`products[Product_ID]\` (1) → \`orders[Product_ID]\` (*)
3. Add a \`DateTable\` using the DAX formula inside \`power_bi_dax_measures.txt\` and link \`DateTable[Date]\` (1) → \`orders[Order_Date]\` (*).
4. Create a \`_Measures\` table and paste the KPI measures from \`power_bi_dax_measures.txt\`.
5. Build visuals: 4 KPI cards, Sales by Region horizontal bar chart, Profit by Category column chart, Monthly Sales line chart, Segment donut chart, Top Customers table, and 4 slicers (Region, Category, Date, Segment).
`;
}

// Crisp high-res PNG Executive Dashboard Snapshot drawn on HTML5 Canvas (immune to Tailwind v4 oklch parsing!)
export function generateDashboardSnapshotPng(records: SalesRecord[], meta: DatasetMeta): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const kpis = computeKPIs(records);
    const aggs = buildAggregationTables(records);
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return reject(new Error('Canvas context unavailable'));

    // Midnight navy canvas
    ctx.fillStyle = '#080D1B';
    ctx.fillRect(0, 0, 1600, 960);

    // Subtle header bar
    ctx.fillStyle = '#10192B';
    ctx.fillRect(48, 40, 1504, 96);
    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.strokeRect(48, 40, 1504, 96);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('NEXUS BI — Executive Performance Snapshot', 80, 86);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 16px "Manrope", system-ui, sans-serif';
    ctx.fillText(`${meta.name}  ·  ${kpis.totalRows.toLocaleString()} records  ·  Generated ${new Date().toLocaleDateString()}`, 80, 114);

    // 4 KPI Cards
    const cards = [
      { label: 'TOTAL SALES', value: formatCurrency(kpis.totalSales, 0), sub: `${kpis.totalOrders.toLocaleString()} distinct orders`, accent: '#4C8DFF' },
      { label: 'TOTAL PROFIT', value: formatCurrency(kpis.totalProfit, 0), sub: `${kpis.negativeProfitRows.toLocaleString()} loss lines preserved`, accent: '#10B981' },
      { label: 'PROFIT MARGIN', value: formatPercent(kpis.profitMargin, 2), sub: `Avg Order Value ${formatCurrency(kpis.avgOrderValue, 0)}`, accent: '#35D6E8' },
      { label: 'TOTAL CUSTOMERS', value: kpis.totalCustomers.toLocaleString(), sub: `${kpis.totalQuantity.toLocaleString()} units sold`, accent: '#9B8CFF' },
    ];
    cards.forEach((c, idx) => {
      const x = 48 + idx * 382;
      ctx.fillStyle = '#10192B';
      ctx.fillRect(x, 168, 358, 138);
      ctx.strokeStyle = 'rgba(148,163,184,0.16)';
      ctx.strokeRect(x, 168, 358, 138);
      ctx.fillStyle = c.accent;
      ctx.fillRect(x, 168, 358, 3);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 13px "Manrope", system-ui, sans-serif';
      ctx.fillText(c.label, x + 28, 206);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 36px "JetBrains Mono", monospace';
      ctx.fillText(c.value, x + 28, 254);
      ctx.fillStyle = '#64748B';
      ctx.font = '400 14px "Manrope", system-ui, sans-serif';
      ctx.fillText(c.sub, x + 28, 284);
    });

    // Left panel: Sales by Region horizontal bars
    ctx.fillStyle = '#10192B';
    ctx.fillRect(48, 338, 740, 560);
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.strokeRect(48, 338, 740, 560);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Sales by Region', 80, 382);

    const maxReg = Math.max(...aggs.byRegion.map((r) => r.Sales), 1);
    aggs.byRegion.slice(0, 8).forEach((r, i) => {
      const y = 432 + i * 54;
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 15px "Manrope", system-ui, sans-serif';
      ctx.fillText(r.Region, 80, y + 18);
      const barW = Math.max(8, (r.Sales / maxReg) * 360);
      ctx.fillStyle = i === 0 ? '#4C8DFF' : '#35D6E8';
      ctx.fillRect(280, y + 3, barW, 20);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '500 14px "JetBrains Mono", monospace';
      ctx.fillText(formatCurrency(r.Sales, 0), 292 + barW, y + 18);
    });

    // Right panel: Profit by Category + Monthly Trend sparkline
    ctx.fillStyle = '#10192B';
    ctx.fillRect(816, 338, 736, 268);
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.strokeRect(816, 338, 736, 268);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Profit by Category', 848, 382);

    const maxCat = Math.max(...aggs.byCategory.map((c) => Math.abs(c.Profit)), 1);
    aggs.byCategory.forEach((c, i) => {
      const colX = 888 + i * 210;
      const barH = Math.max(12, (c.Profit / maxCat) * 130);
      ctx.fillStyle = i === 0 ? '#4C8DFF' : i === 1 ? '#35D6E8' : '#9B8CFF';
      ctx.fillRect(colX, 535 - barH, 110, barH);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 15px "JetBrains Mono", monospace';
      ctx.fillText(formatCurrency(c.Profit, 0), colX, 525 - barH);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 15px "Manrope", system-ui, sans-serif';
      ctx.fillText(c.Category, colX, 562);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '400 13px "JetBrains Mono", monospace';
      ctx.fillText(`${c.Profit_Margin.toFixed(1)}% margin`, colX, 582);
    });

    // Bottom right: Monthly Sales Trend
    ctx.fillStyle = '#10192B';
    ctx.fillRect(816, 634, 736, 264);
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.strokeRect(816, 634, 736, 264);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Monthly Sales Trend', 848, 678);

    const mon = aggs.byMonth;
    if (mon.length > 1) {
      const maxM = Math.max(...mon.map((m) => m.Sales), 1);
      const minM = 0;
      ctx.beginPath();
      ctx.strokeStyle = '#4C8DFF';
      ctx.lineWidth = 3;
      mon.forEach((m, i) => {
        const px = 856 + (i / (mon.length - 1)) * 656;
        const py = 846 - ((m.Sales - minM) / (maxM - minM)) * 138;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = '400 13px "JetBrains Mono", monospace';
      ctx.fillText(mon[0].Year_Month, 856, 874);
      ctx.fillText(mon[mon.length - 1].Year_Month, 1450, 874);
    }

    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to render PNG snapshot'));
    }, 'image/png');
  });
}

export async function downloadFullProjectZip(params: {
  rawRows: RawRow[];
  cleanedRows: RawRow[];
  headers: string[];
  records: SalesRecord[];
  customers: RelationalCustomer[];
  products: RelationalProduct[];
  orders: RelationalOrder[];
  rawQuality: QualityIssueSummary;
  currentQuality: QualityIssueSummary;
  meta: DatasetMeta;
}) {
  const zip = new JSZip();
  zip.file('cleaned_sales_data.xlsx', buildCleanedExcelArrayBuffer(params.records, params.rawQuality, params.currentQuality, params.meta));
  zip.file('data_dictionary.xlsx', buildDataDictionaryArrayBuffer());
  zip.file('raw_superstore_sales.csv', rawRowsToCsv(params.rawRows, params.headers));
  zip.file('cleaned_superstore_sales.csv', rawRowsToCsv(params.cleanedRows, params.headers));
  zip.file('orders.csv', buildOrdersCsv(params.orders));
  zip.file('customers.csv', buildCustomersCsv(params.customers));
  zip.file('products.csv', buildProductsCsv(params.products));
  zip.file('sales_analysis.sql', buildSalesAnalysisSql());
  zip.file('advanced_sql_joins.sql', buildAdvancedJoinsSql());
  zip.file('sales_database.sql', buildFullDatabaseSql(params.customers, params.products, params.orders));
  zip.file('power_bi_dax_measures.txt', POWER_BI_DAX_MEASURES);
  zip.file('task1_business_insights_report.pdf', generateTaskPdfBlob('task1', params.records, params.rawQuality, params.currentQuality, params.meta));
  zip.file('task2_business_summary_report.pdf', generateTaskPdfBlob('task2', params.records, params.rawQuality, params.currentQuality, params.meta));
  zip.file('dashboard_snapshot.png', await generateDashboardSnapshotPng(params.records, params.meta));
  zip.file('README.md', generateReadme(params.meta, params.records));

  const content = await zip.generateAsync({ type: 'blob' });
  downloadBlob(content, 'NEXUS_BI_Project_Deliverables.zip');
}

export { downloadBlob, downloadText };
