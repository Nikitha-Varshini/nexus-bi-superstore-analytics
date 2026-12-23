import React from 'react';
import { CheckCircle2, Copy, Download } from 'lucide-react';
import { useBI } from '../context/BIContext';
import { ChartCard, PageHeader } from '../components/ui/SharedUI';
import { POWER_BI_DAX_MEASURES, REQUIREMENT_CHECKLIST } from '../lib/powerBiDocs';
import { downloadText } from '../lib/formatters';

export const ProjectDocsPage: React.FC = () => {
  const { meta, customers, products, orders, showToast } = useBI();

  const handleCopyDax = async () => {
    try {
      await navigator.clipboard.writeText(POWER_BI_DAX_MEASURES);
      showToast('Copied DAX measures to clipboard.');
    } catch {
      showToast('Unable to access clipboard; use Download button instead.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Project Documentation"
        subtitle="Architecture overview, dataset provenance, Star Schema relationship guide, Power BI Desktop build steps, SQLite CLI import guide, and Task 1 & Task 2 submission checklist."
      />

      {/* Star Schema Visual Diagram */}
      <ChartCard
        title="Relational Star Schema (Task 2 Data Model)"
        subtitle={`Derived deterministically from ${orders.length.toLocaleString()} transaction lines into ${customers.length.toLocaleString()} customers and ${products.length.toLocaleString()} products`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center py-2 text-xs">
          {/* Customers Dimension */}
          <div className="bi-surface rounded-xl p-4 space-y-2">
            <div className="font-mono font-semibold text-[#35D6E8]">customers (Dimension)</div>
            <ul className="space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
              <li><span className="text-amber-500">PK</span> customer_id</li>
              <li>customer_name</li>
              <li>region (primary)</li>
              <li>segment (primary)</li>
            </ul>
            <p className="text-[11px] text-slate-500 pt-1">
              1-to-many → orders.customer_id
            </p>
          </div>

          {/* Orders Fact Table */}
          <div className="rounded-xl p-4 border border-[#4C8DFF]/60 bg-[#4C8DFF]/8 space-y-2">
            <div className="font-mono font-semibold text-[#4C8DFF]">orders (Fact Table)</div>
            <ul className="space-y-1 font-mono text-[11px] text-slate-700 dark:text-slate-200">
              <li><span className="text-amber-500">PK</span> order_line_id</li>
              <li>order_id · order_date</li>
              <li><span className="text-[#35D6E8]">FK</span> customer_id</li>
              <li><span className="text-[#9B8CFF]">FK</span> product_id</li>
              <li>product_category · region · segment</li>
              <li>sales · quantity · profit · discount</li>
            </ul>
          </div>

          {/* Products Dimension */}
          <div className="bi-surface rounded-xl p-4 space-y-2">
            <div className="font-mono font-semibold text-[#9B8CFF]">products (Dimension)</div>
            <ul className="space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
              <li><span className="text-amber-500">PK</span> product_id</li>
              <li>product_name</li>
              <li>product_category</li>
              <li>sub_category</li>
              <li>product_container · avg_unit_price</li>
            </ul>
            <p className="text-[11px] text-slate-500 pt-1">
              1-to-many → orders.product_id
            </p>
          </div>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 leading-relaxed">
          Data modeling note: Because the public Superstore flat CSV records some customers purchasing across multiple regions or segments over time,
          transaction-level <span className="font-mono">region</span> and <span className="font-mono">segment</span> are preserved on <span className="font-mono">orders</span> for exact reporting,
          while <span className="font-mono">customers</span> stores each customer&rsquo;s primary (most frequent) region and segment.
        </p>
      </ChartCard>

      {/* Setup Guides */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Import into SQLite CLI" subtitle="Run all Task 1 & Task 2 scripts locally">
          <pre className="rounded-lg bg-[#0A101E] text-slate-200 p-4 text-[11.5px] font-mono overflow-x-auto leading-relaxed">
{`sqlite3 superstore.db
.read advanced_sql_joins.sql
.mode csv
.import --skip 1 customers.csv customers
.import --skip 1 products.csv products
.import --skip 1 orders.csv orders
.tables
SELECT COUNT(*) FROM orders;`}
          </pre>
        </ChartCard>

        <ChartCard title="Build the Power BI Desktop Dashboard" subtitle="Step-by-step instructions matching the KPI Command Center">
          <ol className="list-decimal list-inside space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <li>Download <span className="font-mono">orders.csv</span>, <span className="font-mono">customers.csv</span>, and <span className="font-mono">products.csv</span> from Reports &amp; Downloads.</li>
            <li>In Power BI Desktop, use <strong>Get Data → Text/CSV</strong> to load all three files.</li>
            <li>In <strong>Model View</strong>, confirm 1-to-many relationships from <span className="font-mono">customers</span> and <span className="font-mono">products</span> to <span className="font-mono">orders</span>.</li>
            <li>Create a <span className="font-mono">DateTable</span> and <span className="font-mono">_Measures</span> table using the DAX script below.</li>
            <li>Add 4 KPI cards, Sales by Region bar chart, Profit by Category column chart, Monthly Sales line chart, Segment donut chart, Top Customers table, and 4 slicers.</li>
          </ol>
        </ChartCard>
      </div>

      {/* DAX Measures Block */}
      <ChartCard
        title="Power BI DAX Measures"
        subtitle="Ready-to-paste measures for Power BI Desktop"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyDax}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1.5 hover:border-[#4C8DFF]"
            >
              <Copy className="w-3 h-3" />
              Copy
            </button>
            <button
              type="button"
              onClick={() => {
                downloadText(POWER_BI_DAX_MEASURES, 'power_bi_dax_measures.txt');
                showToast('Downloaded power_bi_dax_measures.txt');
              }}
              className="h-8 px-2.5 rounded-lg bg-[#4C8DFF] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#3B7BEE]"
            >
              <Download className="w-3 h-3" />
              Download .txt
            </button>
          </div>
        }
      >
        <pre className="rounded-lg bg-[#0A101E] text-slate-200 p-4 text-[11.5px] font-mono overflow-x-auto max-h-80 leading-relaxed">
          {POWER_BI_DAX_MEASURES}
        </pre>
      </ChartCard>

      {/* Complete Task 1 & Task 2 Checklist */}
      <ChartCard title="Internship Requirement Checklist" subtitle="Verification matrix across Task 1 and Task 2">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 px-3 text-left font-medium">Task</th>
                <th className="py-2 px-3 text-left font-medium">Requirement</th>
                <th className="py-2 px-3 text-left font-medium">Module</th>
                <th className="py-2 px-3 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {REQUIREMENT_CHECKLIST.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                  <td className="py-2.5 px-3 font-mono font-medium text-[#4C8DFF] whitespace-nowrap">{row.task}</td>
                  <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200">{row.item}</td>
                  <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">{row.module}</td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <div className="bi-card rounded-xl p-5 text-xs text-slate-600 dark:text-slate-400 space-y-1.5">
        <div className="font-semibold text-slate-900 dark:text-white">Dataset Source &amp; Provenance</div>
        <div>Source URL: <span className="font-mono break-all">{meta.source}</span></div>
        <div>License: {meta.license}</div>
        <div>Encoding Note: {meta.encodingNote}</div>
      </div>
    </div>
  );
};
