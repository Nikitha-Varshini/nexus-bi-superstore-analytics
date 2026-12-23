import initSqlJs, { type Database } from 'sql.js';
import type { RelationalCustomer, RelationalOrder, RelationalProduct, SalesRecord, SQLQueryPreset } from '../types/bi';

let sqlInstancePromise: Promise<import('sql.js').SqlJsStatic> | null = null;

async function getSqlStatic() {
  if (!sqlInstancePromise) {
    sqlInstancePromise = initSqlJs({
      locateFile: (file: string) => `/wasm/${file}`,
    });
  }
  return sqlInstancePromise;
}

export async function buildSqliteDatabase(
  records: SalesRecord[],
  customers: RelationalCustomer[],
  products: RelationalProduct[],
  orders: RelationalOrder[]
): Promise<Database> {
  const SQL = await getSqlStatic();
  const db = new SQL.Database();

  db.run(`PRAGMA foreign_keys = ON;`);

  // Task 1 flat sales table (exact required columns + helpful extended columns)
  db.run(`
    CREATE TABLE sales (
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
  `);

  // Task 2 normalized relational tables
  db.run(`
    CREATE TABLE customers (
      customer_id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      region TEXT NOT NULL,
      segment TEXT NOT NULL
    );
  `);

  db.run(`
    CREATE TABLE products (
      product_id TEXT PRIMARY KEY,
      product_name TEXT NOT NULL,
      product_category TEXT NOT NULL,
      sub_category TEXT NOT NULL,
      product_container TEXT,
      avg_unit_price REAL
    );
  `);

  db.run(`
    CREATE TABLE orders (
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
  `);

  db.run('BEGIN TRANSACTION;');
  const salesStmt = db.prepare(`
    INSERT INTO sales VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?);
  `);
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    salesStmt.run([
      r.rowId || i + 1,
      r.orderId,
      r.orderDate,
      r.customerName,
      r.region,
      r.province,
      r.customerSegment,
      r.productCategory,
      r.productSubCategory,
      r.productName,
      Number(r.sales.toFixed(2)),
      r.orderQuantity,
      Number(r.profit.toFixed(2)),
      Number(r.discount.toFixed(4)),
      Number(r.shippingCost.toFixed(2)),
      r.productBaseMargin,
    ]);
  }
  salesStmt.free();

  const custStmt = db.prepare(`INSERT INTO customers VALUES (?,?,?,?);`);
  for (const c of customers) {
    custStmt.run([c.customerId, c.customerName, c.region, c.segment]);
  }
  custStmt.free();

  const prodStmt = db.prepare(`INSERT INTO products VALUES (?,?,?,?,?,?);`);
  for (const p of products) {
    prodStmt.run([
      p.productId,
      p.productName,
      p.productCategory,
      p.productSubCategory,
      p.productContainer,
      p.avgUnitPrice,
    ]);
  }
  prodStmt.free();

  const ordStmt = db.prepare(`INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?);`);
  for (const o of orders) {
    ordStmt.run([
      o.orderLineId,
      o.orderId,
      o.orderDate,
      o.customerId,
      o.productId,
      o.productCategory,
      o.region,
      o.segment,
      Number(o.sales.toFixed(2)),
      o.quantity,
      Number(o.profit.toFixed(2)),
      Number(o.discount.toFixed(4)),
      Number(o.shippingCost.toFixed(2)),
      o.shipMode,
      o.orderPriority,
    ]);
  }
  ordStmt.free();
  db.run('COMMIT;');

  return db;
}

export interface SQLQueryResult {
  columns: string[];
  rows: (string | number | null | Uint8Array)[][];
  durationMs: number;
  error?: string;
}

export function runSqliteQuery(db: Database, sql: string): SQLQueryResult {
  const start = performance.now();
  try {
    const trimmed = sql.trim();
    if (!trimmed) {
      return { columns: [], rows: [], durationMs: 0, error: 'Query editor is empty. Enter a valid SQL statement.' };
    }
    const res = db.exec(trimmed);
    const durationMs = Number((performance.now() - start).toFixed(2));
    if (!res || res.length === 0) {
      return { columns: [], rows: [], durationMs };
    }
    const last = res[res.length - 1];
    return {
      columns: last.columns,
      rows: last.values,
      durationMs,
    };
  } catch (err) {
    const durationMs = Number((performance.now() - start).toFixed(2));
    return {
      columns: [],
      rows: [],
      durationMs,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export const SQL_PRESETS: SQLQueryPreset[] = [
  {
    id: 'q1_sales_region',
    task: 'Task 1',
    title: 'Total Sales by Region',
    category: 'Aggregation',
    description: 'Ranks all regions by revenue, profit, order count, and margin.',
    explanation:
      'Groups all line items from the sales table by region, calculates SUM(sales), SUM(profit), distinct order count via COUNT(DISTINCT order_id), and computes profit margin as SUM(profit) / SUM(sales).',
    sql: `-- Task 1: Total Sales & Profit by Region
SELECT
  region AS Region,
  COUNT(DISTINCT order_id) AS Orders,
  ROUND(SUM(sales), 2) AS Total_Sales,
  ROUND(SUM(profit), 2) AS Total_Profit,
  ROUND((SUM(profit) * 100.0) / NULLIF(SUM(sales), 0), 2) AS Profit_Margin_Pct
FROM sales
GROUP BY region
ORDER BY Total_Sales DESC;`,
  },
  {
    id: 'q2_profit_category',
    task: 'Task 1',
    title: 'Total Profit by Category',
    category: 'Aggregation',
    description: 'Summarizes sales, units sold, and total profit per product category.',
    explanation:
      'Aggregates revenue, quantity, and net profit grouped by product category, sorted from most profitable to least profitable.',
    sql: `-- Task 1: Total Profit by Category
SELECT
  category AS Category,
  COUNT(*) AS Line_Items,
  SUM(quantity) AS Total_Quantity,
  ROUND(SUM(sales), 2) AS Total_Sales,
  ROUND(SUM(profit), 2) AS Total_Profit
FROM sales
GROUP BY category
ORDER BY Total_Profit DESC;`,
  },
  {
    id: 'q3_monthly_trend',
    task: 'Task 1',
    title: 'Monthly Sales Trend',
    category: 'Trend',
    description: 'Extracts year-month buckets for longitudinal revenue tracking.',
    explanation:
      'Uses SQLite strftime/substr on ISO-8601 order_date (YYYY-MM) to track monthly sales, profit, and distinct orders chronologically.',
    sql: `-- Task 1 & 2: Monthly Sales Trend
SELECT
  substr(order_date, 1, 7) AS Year_Month,
  COUNT(DISTINCT order_id) AS Distinct_Orders,
  ROUND(SUM(sales), 2) AS Monthly_Sales,
  ROUND(SUM(profit), 2) AS Monthly_Profit
FROM sales
WHERE order_date IS NOT NULL AND order_date != ''
GROUP BY Year_Month
ORDER BY Year_Month ASC;`,
  },
  {
    id: 'q4_top5_customers',
    task: 'Task 2',
    title: 'Top 5 Customers by Revenue',
    category: 'Ranking',
    description: 'Identifies the five highest-revenue customers using Orders JOIN Customers.',
    explanation:
      'Joins orders to customers on customer_id, aggregates total revenue, profit, and order count per customer, and returns the top 5 rows.',
    sql: `-- Task 2: Top 5 Customers by Revenue
SELECT
  c.customer_id AS Customer_ID,
  c.customer_name AS Customer_Name,
  c.segment AS Primary_Segment,
  COUNT(DISTINCT o.order_id) AS Orders,
  ROUND(SUM(o.sales), 2) AS Total_Revenue,
  ROUND(SUM(o.profit), 2) AS Total_Profit
FROM orders o
INNER JOIN customers c ON o.customer_id = c.customer_id
GROUP BY c.customer_id, c.customer_name, c.segment
ORDER BY Total_Revenue DESC
LIMIT 5;`,
  },
  {
    id: 'q5_margin_category',
    task: 'Task 2',
    title: 'Profit Margin by Category',
    category: 'Margin',
    description: 'Calculates SUM(Profit) / SUM(Sales) across every category and sub-category.',
    explanation:
      'Demonstrates safe division using NULLIF to prevent divide-by-zero errors and surfaces which sub-categories drag down overall profitability.',
    sql: `-- Task 2: Profit Margin by Category & Sub-Category
SELECT
  category AS Category,
  sub_category AS Sub_Category,
  ROUND(SUM(sales), 2) AS Total_Sales,
  ROUND(SUM(profit), 2) AS Total_Profit,
  ROUND((SUM(profit) * 100.0) / NULLIF(SUM(sales), 0), 2) AS Profit_Margin_Pct
FROM sales
GROUP BY category, sub_category
ORDER BY Profit_Margin_Pct DESC;`,
  },
  {
    id: 'q6_discount_impact',
    task: 'Task 1',
    title: 'Average Discount Impact',
    category: 'Discount',
    description: 'Buckets discount levels to measure average profit erosion.',
    explanation:
      'Uses a CASE expression to group transactions into 5 discount bands and measures average profit, margin percentage, and negative-profit count in each tier.',
    sql: `-- Task 1: Discount Impact on Average Profit
SELECT
  CASE
    WHEN discount = 0 THEN '0% (No Discount)'
    WHEN discount <= 0.03 THEN '1% - 3%'
    WHEN discount <= 0.06 THEN '4% - 6%'
    WHEN discount <= 0.09 THEN '7% - 9%'
    ELSE '10%+'
  END AS Discount_Band,
  COUNT(*) AS Transactions,
  ROUND(AVG(profit), 2) AS Avg_Profit,
  ROUND(SUM(profit), 2) AS Total_Profit,
  ROUND((SUM(profit) * 100.0) / NULLIF(SUM(sales), 0), 2) AS Margin_Pct,
  SUM(CASE WHEN profit < 0 THEN 1 ELSE 0 END) AS Loss_Rows
FROM sales
GROUP BY Discount_Band
ORDER BY Avg_Profit DESC;`,
  },
  {
    id: 'q7_inner_join',
    task: 'Task 2',
    title: 'INNER JOIN: Orders & Customers',
    category: 'JOIN',
    description: 'Returns only matching transactions between orders and customers.',
    explanation:
      'Demonstrates a relational INNER JOIN linking the fact table (orders) to the dimension table (customers) using the foreign key customer_id.',
    sql: `-- Task 2: INNER JOIN Orders & Customers (+ Products preview)
SELECT
  o.order_id,
  o.order_date,
  c.customer_name,
  c.segment AS customer_primary_segment,
  o.region AS order_region,
  p.product_name,
  ROUND(o.sales, 2) AS sales,
  ROUND(o.profit, 2) AS profit
FROM orders o
INNER JOIN customers c ON o.customer_id = c.customer_id
INNER JOIN products p ON o.product_id = p.product_id
ORDER BY o.sales DESC
LIMIT 25;`,
  },
  {
    id: 'q8_left_join',
    task: 'Task 2',
    title: 'LEFT JOIN: Orders & Customers',
    category: 'JOIN',
    description: 'Preserves all orders even if a customer record were missing.',
    explanation:
      'LEFT JOIN guarantees every row from orders is returned, populating NULL for unmatched customer attributes — critical for auditing referential integrity.',
    sql: `-- Task 2: LEFT JOIN Orders & Customers (Referential Integrity Check)
SELECT
  c.customer_id,
  c.customer_name,
  c.region AS primary_region,
  COUNT(o.order_line_id) AS order_lines,
  ROUND(COALESCE(SUM(o.sales), 0), 2) AS total_sales,
  ROUND(COALESCE(SUM(o.profit), 0), 2) AS total_profit
FROM customers c
LEFT JOIN orders o ON c.customer_id = o.customer_id
GROUP BY c.customer_id, c.customer_name, c.region
ORDER BY total_sales DESC
LIMIT 25;`,
  },
  {
    id: 'q9_right_join',
    task: 'Task 2',
    title: 'RIGHT JOIN (SQLite 3.39+ / Equivalent)',
    category: 'JOIN',
    description: 'Reverses table order via LEFT JOIN to emulate RIGHT JOIN portably.',
    explanation:
      'Classic SQLite versions (< 3.39) do not support RIGHT OUTER JOIN natively. Swapping the FROM/JOIN tables in a LEFT JOIN produces the exact mathematically equivalent result.',
    sql: `-- Task 2: RIGHT JOIN Equivalent (Customers RIGHT JOIN Orders -> Orders LEFT JOIN Customers)
SELECT
  o.order_id,
  o.order_date,
  COALESCE(c.customer_name, 'Unmatched Customer') AS customer_name,
  o.product_category,
  o.region,
  ROUND(o.sales, 2) AS sales,
  ROUND(o.profit, 2) AS profit
FROM orders o
LEFT JOIN customers c ON o.customer_id = c.customer_id
WHERE o.sales > 2000
ORDER BY o.sales DESC
LIMIT 25;`,
  },
  {
    id: 'q10_region_segment',
    task: 'Task 2',
    title: 'Region & Customer Segment Matrix',
    category: 'Aggregation',
    description: 'Cross-tabulates revenue and profit margin across region and segment.',
    explanation:
      'Uses multi-column GROUP BY (region, segment) on the joined orders table to expose high-performing commercial pockets by geography.',
    sql: `-- Task 2: Regional & Customer Segment Comparison
SELECT
  o.region AS Region,
  o.segment AS Customer_Segment,
  COUNT(DISTINCT o.customer_id) AS Customers,
  ROUND(SUM(o.sales), 2) AS Total_Sales,
  ROUND(SUM(o.profit), 2) AS Total_Profit,
  ROUND((SUM(o.profit) * 100.0) / NULLIF(SUM(o.sales), 0), 2) AS Margin_Pct
FROM orders o
GROUP BY o.region, o.segment
ORDER BY Total_Sales DESC;`,
  },
];

export const DATABASE_SCHEMA_DOCS = [
  {
    table: 'sales',
    role: 'Task 1 Flat Table',
    columns: [
      { name: 'row_id', type: 'INTEGER PK' },
      { name: 'order_id', type: 'TEXT' },
      { name: 'order_date', type: 'TEXT (ISO)' },
      { name: 'customer_name', type: 'TEXT' },
      { name: 'region', type: 'TEXT' },
      { name: 'province', type: 'TEXT' },
      { name: 'segment', type: 'TEXT' },
      { name: 'category', type: 'TEXT' },
      { name: 'sub_category', type: 'TEXT' },
      { name: 'product_name', type: 'TEXT' },
      { name: 'sales', type: 'REAL' },
      { name: 'quantity', type: 'INTEGER' },
      { name: 'profit', type: 'REAL' },
      { name: 'discount', type: 'REAL' },
      { name: 'shipping_cost', type: 'REAL' },
      { name: 'product_base_margin', type: 'REAL' },
    ],
  },
  {
    table: 'orders',
    role: 'Task 2 Fact Table',
    columns: [
      { name: 'order_line_id', type: 'INTEGER PK' },
      { name: 'order_id', type: 'TEXT' },
      { name: 'order_date', type: 'TEXT (ISO)' },
      { name: 'customer_id', type: 'TEXT FK → customers' },
      { name: 'product_id', type: 'TEXT FK → products' },
      { name: 'product_category', type: 'TEXT' },
      { name: 'region', type: 'TEXT' },
      { name: 'segment', type: 'TEXT' },
      { name: 'sales', type: 'REAL' },
      { name: 'quantity', type: 'INTEGER' },
      { name: 'profit', type: 'REAL' },
      { name: 'discount', type: 'REAL' },
      { name: 'shipping_cost', type: 'REAL' },
      { name: 'ship_mode', type: 'TEXT' },
      { name: 'order_priority', type: 'TEXT' },
    ],
  },
  {
    table: 'customers',
    role: 'Task 2 Dimension',
    columns: [
      { name: 'customer_id', type: 'TEXT PK' },
      { name: 'customer_name', type: 'TEXT' },
      { name: 'region', type: 'TEXT (primary)' },
      { name: 'segment', type: 'TEXT (primary)' },
    ],
  },
  {
    table: 'products',
    role: 'Task 2 Dimension',
    columns: [
      { name: 'product_id', type: 'TEXT PK' },
      { name: 'product_name', type: 'TEXT' },
      { name: 'product_category', type: 'TEXT' },
      { name: 'sub_category', type: 'TEXT' },
      { name: 'product_container', type: 'TEXT' },
      { name: 'avg_unit_price', type: 'REAL' },
    ],
  },
];
