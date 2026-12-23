import React, { useState } from 'react';
import {
  Archive,
  Database,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Table2,
} from 'lucide-react';
import { useBI } from '../context/BIContext';
import { PageHeader } from '../components/ui/SharedUI';
import {
  buildAdvancedJoinsSql,
  buildCustomersCsv,
  buildFullDatabaseSql,
  buildOrdersCsv,
  buildProductsCsv,
  buildSalesAnalysisSql,
  downloadCleanedExcel,
  downloadDataDictionary,
  downloadFullProjectZip,
  generateDashboardSnapshotPng,
  generateReadme,
  generateTaskPdfBlob,
  rawRowsToCsv,
} from '../lib/exporters';
import { POWER_BI_DAX_MEASURES } from '../lib/powerBiDocs';
import { downloadBlob, downloadText, formatCurrency, formatPercent } from '../lib/formatters';

interface ExportItem {
  id: string;
  title: string;
  filename: string;
  category: 'Spreadsheets & Data' | 'Relational CSVs' | 'SQL & Power BI' | 'PDF & Visual Reports';
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void | Promise<void>;
}

export const ReportsDownloadsPage: React.FC = () => {
  const {
    originalRows,
    currentRows,
    headers,
    records,
    customers,
    products,
    orders,
    rawQuality,
    currentQuality,
    meta,
    kpis,
    showToast,
  } = useBI();

  const [zipping, setZipping] = useState(false);

  const handleDownloadZip = async () => {
    try {
      setZipping(true);
      await downloadFullProjectZip({
        rawRows: originalRows,
        cleanedRows: currentRows,
        headers,
        records,
        customers,
        products,
        orders,
        rawQuality,
        currentQuality,
        meta,
      });
      showToast('Downloaded NEXUS_BI_Project_Deliverables.zip (15 files).');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ZIP export failed.', 'error');
    } finally {
      setZipping(false);
    }
  };

  const kpiSummaryCsv = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Dataset Name', meta.name],
      ['Source URL', meta.source],
      ['Total Records', kpis.totalRows],
      ['Distinct Orders', kpis.totalOrders],
      ['Total Customers', kpis.totalCustomers],
      ['Total Quantity', kpis.totalQuantity],
      ['Total Sales', formatCurrency(kpis.totalSales, 2)],
      ['Total Profit', formatCurrency(kpis.totalProfit, 2)],
      ['Profit Margin', formatPercent(kpis.profitMargin, 2)],
      ['Average Order Value', formatCurrency(kpis.avgOrderValue, 2)],
      ['Negative Profit Lines', kpis.negativeProfitRows],
    ];
    return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  };

  const items: ExportItem[] = [
    {
      id: 'xlsx_cleaned',
      title: 'Cleaned Excel Workbook',
      filename: 'cleaned_sales_data.xlsx',
      category: 'Spreadsheets & Data',
      description: 'Multi-sheet workbook: KPIs, Cleaned Data, Region/Category/Month pivots, Top Customers, Top Products, and Quality Audit.',
      icon: FileSpreadsheet,
      action: () => {
        downloadCleanedExcel(records, rawQuality, currentQuality, meta);
        showToast('Downloaded cleaned_sales_data.xlsx');
      },
    },
    {
      id: 'xlsx_dict',
      title: 'Data Dictionary Workbook',
      filename: 'data_dictionary.xlsx',
      category: 'Spreadsheets & Data',
      description: 'Complete field catalog detailing table membership, data types, nullability, and key relationships.',
      icon: FileSpreadsheet,
      action: () => {
        downloadDataDictionary();
        showToast('Downloaded data_dictionary.xlsx');
      },
    },
    {
      id: 'csv_raw',
      title: 'Original Raw CSV Snapshot',
      filename: 'raw_superstore_sales.csv',
      category: 'Spreadsheets & Data',
      description: 'Untouched original source CSV preserving initial raw values prior to any cleaning operations.',
      icon: Table2,
      action: () => {
        downloadText(rawRowsToCsv(originalRows, headers), 'raw_superstore_sales.csv', 'text/csv;charset=utf-8');
        showToast('Downloaded raw_superstore_sales.csv');
      },
    },
    {
      id: 'csv_cleaned',
      title: 'Cleaned CSV Dataset',
      filename: 'cleaned_superstore_sales.csv',
      category: 'Spreadsheets & Data',
      description: `Current working dataset (${currentRows.length.toLocaleString()} rows) reflecting all applied Data Quality Lab actions.`,
      icon: Table2,
      action: () => {
        downloadText(rawRowsToCsv(currentRows, headers), 'cleaned_superstore_sales.csv', 'text/csv;charset=utf-8');
        showToast('Downloaded cleaned_superstore_sales.csv');
      },
    },
    {
      id: 'csv_kpi',
      title: 'Executive KPI Summary CSV',
      filename: 'kpi_summary.csv',
      category: 'Spreadsheets & Data',
      description: 'Calculated portfolio KPIs alongside source dataset provenance metadata.',
      icon: Table2,
      action: () => {
        downloadText(kpiSummaryCsv(), 'kpi_summary.csv', 'text/csv;charset=utf-8');
        showToast('Downloaded kpi_summary.csv');
      },
    },
    {
      id: 'csv_orders',
      title: 'Normalized Orders Fact Table',
      filename: 'orders.csv',
      category: 'Relational CSVs',
      description: `${orders.length.toLocaleString()} order line records linked by Customer_ID and Product_ID foreign keys.`,
      icon: Database,
      action: () => {
        downloadText(buildOrdersCsv(orders), 'orders.csv', 'text/csv;charset=utf-8');
        showToast('Downloaded orders.csv');
      },
    },
    {
      id: 'csv_customers',
      title: 'Normalized Customers Dimension',
      filename: 'customers.csv',
      category: 'Relational CSVs',
      description: `${customers.length.toLocaleString()} unique customer records with primary Region and Segment.`,
      icon: Database,
      action: () => {
        downloadText(buildCustomersCsv(customers), 'customers.csv', 'text/csv;charset=utf-8');
        showToast('Downloaded customers.csv');
      },
    },
    {
      id: 'csv_products',
      title: 'Normalized Products Dimension',
      filename: 'products.csv',
      category: 'Relational CSVs',
      description: `${products.length.toLocaleString()} unique products with Category, Sub-Category, Container, and Avg Unit Price.`,
      icon: Database,
      action: () => {
        downloadText(buildProductsCsv(products), 'products.csv', 'text/csv;charset=utf-8');
        showToast('Downloaded products.csv');
      },
    },
    {
      id: 'sql_t1',
      title: 'Task 1 SQL Extraction Script',
      filename: 'sales_analysis.sql',
      category: 'SQL & Power BI',
      description: 'SQLite-compatible DDL and all Task 1 analytical aggregation queries with comments.',
      icon: FileCode2,
      action: () => {
        downloadText(buildSalesAnalysisSql(), 'sales_analysis.sql', 'application/sql;charset=utf-8');
        showToast('Downloaded sales_analysis.sql');
      },
    },
    {
      id: 'sql_t2',
      title: 'Task 2 SQL JOINs & KPI Script',
      filename: 'advanced_sql_joins.sql',
      category: 'SQL & Power BI',
      description: 'Normalized PK/FK schema with INNER JOIN, LEFT JOIN, RIGHT JOIN equivalent, and KPI queries.',
      icon: FileCode2,
      action: () => {
        downloadText(buildAdvancedJoinsSql(), 'advanced_sql_joins.sql', 'application/sql;charset=utf-8');
        showToast('Downloaded advanced_sql_joins.sql');
      },
    },
    {
      id: 'sql_db',
      title: 'Relational Database SQL Script',
      filename: 'sales_database.sql',
      category: 'SQL & Power BI',
      description: 'Full DDL schema plus sample INSERT statements for immediate SQLite testing.',
      icon: FileCode2,
      action: () => {
        downloadText(buildFullDatabaseSql(customers, products, orders), 'sales_database.sql', 'application/sql;charset=utf-8');
        showToast('Downloaded sales_database.sql');
      },
    },
    {
      id: 'dax_txt',
      title: 'Power BI DAX Measures & Model Guide',
      filename: 'power_bi_dax_measures.txt',
      category: 'SQL & Power BI',
      description: 'Production-ready DAX formulas for core KPIs, YoY time intelligence, and Star Schema relationships.',
      icon: FileText,
      action: () => {
        downloadText(POWER_BI_DAX_MEASURES, 'power_bi_dax_measures.txt', 'text/plain;charset=utf-8');
        showToast('Downloaded power_bi_dax_measures.txt');
      },
    },
    {
      id: 'pdf_t1',
      title: 'Task 1 Business Insights Report',
      filename: 'task1_business_insights_report.pdf',
      category: 'PDF & Visual Reports',
      description: 'Executive PDF report covering cleaning audit, KPIs, category margin, 5 calculated insights, and actions.',
      icon: FileText,
      action: () => {
        downloadBlob(generateTaskPdfBlob('task1', records, rawQuality, currentQuality, meta), 'task1_business_insights_report.pdf');
        showToast('Downloaded task1_business_insights_report.pdf');
      },
    },
    {
      id: 'pdf_t2',
      title: 'Task 2 Executive Summary Report',
      filename: 'task2_business_summary_report.pdf',
      category: 'PDF & Visual Reports',
      description: 'Executive PDF summarizing relational modeling, regional performance, category margins, and recommendations.',
      icon: FileText,
      action: () => {
        downloadBlob(generateTaskPdfBlob('task2', records, rawQuality, currentQuality, meta), 'task2_business_summary_report.pdf');
        showToast('Downloaded task2_business_summary_report.pdf');
      },
    },
    {
      id: 'png_dash',
      title: 'Executive Dashboard Snapshot PNG',
      filename: 'dashboard_snapshot.png',
      category: 'PDF & Visual Reports',
      description: 'High-resolution 1600×960 dark-theme visual snapshot rendered directly from live dataset KPIs and charts.',
      icon: ImageIcon,
      action: async () => {
        const blob = await generateDashboardSnapshotPng(records, meta);
        downloadBlob(blob, 'dashboard_snapshot.png');
        showToast('Downloaded dashboard_snapshot.png');
      },
    },
    {
      id: 'readme_md',
      title: 'Project README & Setup Guide',
      filename: 'README.md',
      category: 'PDF & Visual Reports',
      description: 'Complete local run instructions, Excel import guide, SQLite CLI import, and Power BI setup checklist.',
      icon: FileText,
      action: () => {
        downloadText(generateReadme(meta, records), 'README.md', 'text/markdown;charset=utf-8');
        showToast('Downloaded README.md');
      },
    },
  ];

  const categories = ['Spreadsheets & Data', 'Relational CSVs', 'SQL & Power BI', 'PDF & Visual Reports'] as const;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Download Center"
        subtitle={`Every file below is generated dynamically in your browser from ${meta.name} (${records.length.toLocaleString()} records). Zero dummy buttons.`}
        actions={
          <button
            type="button"
            disabled={zipping}
            onClick={handleDownloadZip}
            className="h-10 px-4 rounded-lg inline-flex items-center gap-2 text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Archive className="w-4 h-4" />
            {zipping ? 'Building ZIP Package...' : 'Download All Deliverables (.ZIP)'}
          </button>
        }
      />

      <div className="bi-card rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <div className="font-semibold text-slate-900 dark:text-white">Active Dataset Source</div>
          <div className="text-slate-500 dark:text-slate-400 break-all">{meta.source}</div>
        </div>
        <div className="text-slate-500 dark:text-slate-400 shrink-0">
          Note: Power BI Desktop <span className="font-mono">.pbix</span> files are binary proprietary files; use the included CSVs + <span className="font-mono">power_bi_dax_measures.txt</span> guide to assemble your PBIX in Power BI Desktop.
        </div>
      </div>

      {categories.map((cat) => (
        <section key={cat} className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{cat}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {items
              .filter((i) => i.category === cat)
              .map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.id} className="bi-card rounded-xl p-4 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                            {item.title}
                          </h3>
                          <div className="text-[11px] font-mono text-[#4C8DFF] mt-0.5 truncate">
                            {item.filename}
                          </div>
                        </div>
                        <Icon className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={item.action}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#4C8DFF] hover:text-[#4C8DFF] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  </div>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
};
