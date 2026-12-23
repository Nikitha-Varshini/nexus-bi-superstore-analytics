export const POWER_BI_DAX_MEASURES = `/* =====================================================================
 * NEXUS BI — POWER BI DAX MEASURES & DATA MODEL GUIDE
 * Dataset: Superstore Sales (curran/data public mirror)
 * Note: Import orders.csv, customers.csv, and products.csv into Power BI
 *       Desktop before creating these measures in a dedicated _Measures table.
 * ===================================================================== */

// 1. CORE REVENUE & VOLUME MEASURES
Total Sales =
    SUM ( 'orders'[Sales] )

Total Profit =
    SUM ( 'orders'[Profit] )

Total Orders =
    DISTINCTCOUNT ( 'orders'[Order_ID] )

Total Order Lines =
    COUNTROWS ( 'orders' )

Total Quantity =
    SUM ( 'orders'[Quantity] )

Total Customers =
    DISTINCTCOUNT ( 'orders'[Customer_ID] )

Total Shipping Cost =
    SUM ( 'orders'[Shipping_Cost] )

// 2. RATIO & MARGIN MEASURES
Profit Margin =
    DIVIDE ( [Total Profit], [Total Sales], 0 )

Average Order Value =
    DIVIDE ( [Total Sales], [Total Orders], 0 )

Average Discount =
    AVERAGE ( 'orders'[Discount] )

Loss Making Lines =
    CALCULATE ( COUNTROWS ( 'orders' ), 'orders'[Profit] < 0 )

Loss Rate =
    DIVIDE ( [Loss Making Lines], [Total Order Lines], 0 )

// 3. TIME INTELLIGENCE (requires a Date Table marked as Date Table)
DateTable =
    ADDCOLUMNS (
        CALENDAR ( MIN ( 'orders'[Order_Date] ), MAX ( 'orders'[Order_Date] ) ),
        "Year", YEAR ( [Date] ),
        "Quarter", "Q" & QUARTER ( [Date] ),
        "Month Number", MONTH ( [Date] ),
        "Month Name", FORMAT ( [Date], "MMM" ),
        "Year-Month", FORMAT ( [Date], "YYYY-MM" )
    )

Sales YTD =
    TOTALYTD ( [Total Sales], 'DateTable'[Date] )

Sales PY =
    CALCULATE ( [Total Sales], SAMEPERIODLASTYEAR ( 'DateTable'[Date] ) )

Sales YoY Growth % =
    DIVIDE ( [Total Sales] - [Sales PY], [Sales PY], BLANK () )

Profit PY =
    CALCULATE ( [Total Profit], SAMEPERIODLASTYEAR ( 'DateTable'[Date] ) )

Profit YoY Growth % =
    DIVIDE ( [Total Profit] - [Profit PY], [Profit PY], BLANK () )

// 4. CONTRIBUTION & RANKING MEASURES
% of Total Sales =
    DIVIDE (
        [Total Sales],
        CALCULATE ( [Total Sales], ALL ( 'orders' ) ),
        0
    )

Customer Rank =
    RANKX ( ALL ( 'customers'[Customer_Name] ), [Total Sales], , DESC, Dense )

Region Sales Share =
    DIVIDE (
        [Total Sales],
        CALCULATE ( [Total Sales], ALL ( 'orders'[Region] ) ),
        0
    )

/* =====================================================================
 * STAR SCHEMA RELATIONSHIP GUIDE (Model View)
 * ---------------------------------------------------------------------
 *   customers[Customer_ID] (1)  --->  (*) orders[Customer_ID]
 *       Cross-filter: Single | Active: Yes
 *
 *   products[Product_ID]   (1)  --->  (*) orders[Product_ID]
 *       Cross-filter: Single | Active: Yes
 *
 *   DateTable[Date]        (1)  --->  (*) orders[Order_Date]
 *       Cross-filter: Single | Active: Yes
 *
 * Note on Region / Segment:
 *   Some customers in the raw Superstore CSV placed orders across more
 *   than one region or segment. Transaction-level Region and Segment are
 *   preserved on 'orders' for exact historical slicing, while 'customers'
 *   holds each customer's primary (most frequent) Region and Segment.
 * ===================================================================== */
`;

export const DATA_DICTIONARY_ROWS = [
  { Column: 'Row ID', Table: 'sales / raw', Data_Type: 'Integer (PK)', Nullable: 'No', Description: 'Unique line-item identifier from the source CSV.' },
  { Column: 'Order ID', Table: 'sales / orders', Data_Type: 'Text', Nullable: 'No', Description: 'Order header identifier (multiple lines may share an Order ID).' },
  { Column: 'Order Date', Table: 'sales / orders', Data_Type: 'Date (YYYY-MM-DD)', Nullable: 'No', Description: 'Date the customer order was placed.' },
  { Column: 'Order Priority', Table: 'sales / orders', Data_Type: 'Text', Nullable: 'No', Description: 'Urgency tier (Low, Medium, High, Critical, Not Specified).' },
  { Column: 'Order Quantity', Table: 'sales / orders', Data_Type: 'Integer', Nullable: 'No', Description: 'Number of units ordered on the line item.' },
  { Column: 'Sales', Table: 'sales / orders', Data_Type: 'Decimal (USD)', Nullable: 'No', Description: 'Gross line revenue before shipping adjustment.' },
  { Column: 'Discount', Table: 'sales / orders', Data_Type: 'Decimal (0–1)', Nullable: 'No', Description: 'Fractional discount applied (e.g. 0.05 = 5%).' },
  { Column: 'Ship Mode', Table: 'sales / orders', Data_Type: 'Text', Nullable: 'No', Description: 'Fulfillment method (Regular Air, Express Air, Delivery Truck).' },
  { Column: 'Profit', Table: 'sales / orders', Data_Type: 'Decimal (USD)', Nullable: 'No', Description: 'Net line profit or loss. Negative values are valid business losses.' },
  { Column: 'Unit Price', Table: 'sales / products', Data_Type: 'Decimal (USD)', Nullable: 'No', Description: 'Per-unit list price of the product.' },
  { Column: 'Shipping Cost', Table: 'sales / orders', Data_Type: 'Decimal (USD)', Nullable: 'No', Description: 'Freight cost incurred to deliver the line item.' },
  { Column: 'Customer_ID', Table: 'orders (FK) / customers (PK)', Data_Type: 'Text (CUST-XXXX)', Nullable: 'No', Description: 'Surrogate key derived deterministically from unique Customer Name.' },
  { Column: 'Customer Name', Table: 'sales / customers', Data_Type: 'Text', Nullable: 'No', Description: 'Full name of the purchasing customer.' },
  { Column: 'Province', Table: 'sales / raw', Data_Type: 'Text', Nullable: 'No', Description: 'Canadian province or territory.' },
  { Column: 'Region', Table: 'sales / orders / customers', Data_Type: 'Text', Nullable: 'No', Description: 'Sales region. Note: raw file spells "Prarie" (1,706 rows); standardized to "Prairie" during cleaning.' },
  { Column: 'Customer Segment', Table: 'sales / orders / customers', Data_Type: 'Text', Nullable: 'No', Description: 'Account tier: Consumer, Corporate, Home Office, or Small Business.' },
  { Column: 'Product_ID', Table: 'orders (FK) / products (PK)', Data_Type: 'Text (PROD-XXXX)', Nullable: 'No', Description: 'Surrogate key derived from unique Product Name + Category + Sub-Category.' },
  { Column: 'Product Category', Table: 'sales / orders / products', Data_Type: 'Text', Nullable: 'No', Description: 'Top-level category: Technology, Furniture, or Office Supplies.' },
  { Column: 'Product Sub-Category', Table: 'sales / products', Data_Type: 'Text', Nullable: 'No', Description: 'Detailed product family (17 sub-categories).' },
  { Column: 'Product Name', Table: 'sales / products', Data_Type: 'Text', Nullable: 'No', Description: 'Full SKU / product title.' },
  { Column: 'Product Container', Table: 'sales / products', Data_Type: 'Text', Nullable: 'No', Description: 'Packaging format used for shipping.' },
  { Column: 'Product Base Margin', Table: 'sales / raw', Data_Type: 'Decimal (0–1)', Nullable: 'Yes (63 raw blanks)', Description: 'Baseline margin before discounts/freight; imputed by sub-category median in Data Quality Lab.' },
  { Column: 'Ship Date', Table: 'sales / raw', Data_Type: 'Date (YYYY-MM-DD)', Nullable: 'No', Description: 'Date the order line was dispatched.' },
];

export const REQUIREMENT_CHECKLIST = [
  { task: 'Task 1', item: 'Import public Superstore dataset (curran/data CSV)', status: 'Complete', module: 'Data Explorer & API' },
  { task: 'Task 1', item: 'Inspect raw data, detect missing values, duplicates, blank cells, invalid dates', status: 'Complete', module: 'Data Quality Lab' },
  { task: 'Task 1', item: 'Standardize region names ("Prarie" → "Prairie") & preserve negative-profit rows', status: 'Complete', module: 'Data Quality Lab' },
  { task: 'Task 1', item: 'Export cleaned_sales_data.xlsx + before/after quality report', status: 'Complete', module: 'Reports & Downloads' },
  { task: 'Task 1', item: 'Excel KPIs + SUM, AVERAGE, COUNT, IF, SUMIF, SUMIFS, COUNTIFS demos', status: 'Complete', module: 'Excel Analytics' },
  { task: 'Task 1', item: 'PivotTables: Region, Category, Month, Top 10 Customers, Top 5 Products', status: 'Complete', module: 'Excel Analytics' },
  { task: 'Task 1', item: 'SQLite SQL extraction queries + explanations + downloadable .sql file', status: 'Complete', module: 'SQL Query Studio' },
  { task: 'Task 1', item: 'Dashboard KPIs, Region bar, Monthly line, Category pie, Top Customers + filters', status: 'Complete', module: 'Overview & KPI Center' },
  { task: 'Task 2', item: 'Normalized relational schema: orders, customers, products with PK/FK', status: 'Complete', module: 'SQL Studio & Exports' },
  { task: 'Task 2', item: 'Downloadable orders.csv, customers.csv, products.csv, sales_database.sql', status: 'Complete', module: 'Reports & Downloads' },
  { task: 'Task 2', item: 'Real SQLite JOINs: INNER JOIN, LEFT JOIN, RIGHT JOIN equivalent, Products JOIN', status: 'Complete', module: 'SQL Query Studio' },
  { task: 'Task 2', item: 'KPI SQL queries: Region Sales, Category Margin, Monthly Trend, Top 5 Customers', status: 'Complete', module: 'SQL Query Studio' },
  { task: 'Task 2', item: 'Advanced Excel PivotTables + calculated columns (Profit Margin, AOV)', status: 'Complete', module: 'Excel Analytics' },
  { task: 'Task 2', item: 'Cross-filtering Power BI-style KPI Command Center with 4 slicers', status: 'Complete', module: 'KPI Command Center' },
  { task: 'Task 2', item: '5 Evidence-backed Business Insights (observed vs explanation + actions)', status: 'Complete', module: 'Business Insights' },
  { task: 'Task 2', item: 'Power BI DAX measures, Star Schema guide, PDF reports & ZIP package', status: 'Complete', module: 'Docs & Downloads' },
];
