import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { useBI } from '../context/BIContext';
import { ChartCard, KPICard, PageHeader, useChartTheme } from '../components/ui/SharedUI';
import { formatCurrency, formatCurrencyCompact, formatNumber, formatPercent } from '../lib/formatters';
import { buildExcelPivotExport } from '../lib/exporters';
import type { SalesRecord } from '../types/bi';

type DimKey = 'region' | 'productCategory' | 'customerSegment' | 'shipMode' | 'year';
type MeasureKey = 'sales' | 'profit' | 'orderQuantity' | 'orders' | 'margin';

const DIM_LABELS: Record<DimKey, string> = {
  region: 'Region',
  productCategory: 'Category',
  customerSegment: 'Customer Segment',
  shipMode: 'Ship Mode',
  year: 'Year',
};

const MEASURE_LABELS: Record<MeasureKey, string> = {
  sales: 'Sum of Sales',
  profit: 'Sum of Profit',
  orderQuantity: 'Sum of Quantity',
  orders: 'Distinct Orders',
  margin: 'Profit Margin %',
};

function getDimValue(r: SalesRecord, key: DimKey): string {
  if (key === 'year') return r.orderDate ? r.orderDate.slice(0, 4) : 'Unknown';
  return r[key];
}

export const ExcelAnalyticsPage: React.FC = () => {
  const { filteredRecords, kpis, theme, showToast } = useBI();
  const ct = useChartTheme(theme);

  const [rowDim, setRowDim] = useState<DimKey>('region');
  const [colDim, setColDim] = useState<DimKey>('customerSegment');
  const [measure, setMeasure] = useState<MeasureKey>('sales');
  const [activeTab, setActiveTab] = useState<'region' | 'category' | 'month' | 'customers' | 'products' | 'reg_seg'>('region');

  // Dynamic PivotTable computation
  const pivotData = useMemo(() => {
    const colKeysSet = new Set<string>();
    const rowKeysSet = new Set<string>();
    const buckets = new Map<string, { sales: number; profit: number; qty: number; orders: Set<string> }>();

    for (const r of filteredRecords) {
      const rk = getDimValue(r, rowDim);
      const ck = getDimValue(r, colDim);
      rowKeysSet.add(rk);
      colKeysSet.add(ck);
      const key = `${rk}\x1f${ck}`;
      const cur = buckets.get(key) || { sales: 0, profit: 0, qty: 0, orders: new Set<string>() };
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.qty += r.orderQuantity;
      cur.orders.add(r.orderId);
      buckets.set(key, cur);
    }

    const rowKeys = Array.from(rowKeysSet).sort();
    const colKeys = Array.from(colKeysSet).sort();

    const extractVal = (b?: { sales: number; profit: number; qty: number; orders: Set<string> }) => {
      if (!b) return 0;
      if (measure === 'sales') return b.sales;
      if (measure === 'profit') return b.profit;
      if (measure === 'orderQuantity') return b.qty;
      if (measure === 'orders') return b.orders.size;
      return b.sales !== 0 ? (b.profit / b.sales) * 100 : 0;
    };

    const rows = rowKeys.map((rk) => {
      const rowObj: Record<string, string | number> = { Row: rk };
      let totalSales = 0, totalProfit = 0, totalQty = 0;
      const totalOrders = new Set<string>();

      for (const ck of colKeys) {
        const b = buckets.get(`${rk}\x1f${ck}`);
        rowObj[ck] = Number(extractVal(b).toFixed(measure === 'margin' ? 2 : measure === 'orderQuantity' || measure === 'orders' ? 0 : 2));
        if (b) {
          totalSales += b.sales;
          totalProfit += b.profit;
          totalQty += b.qty;
          b.orders.forEach((o) => totalOrders.add(o));
        }
      }
      rowObj['Grand Total'] =
        measure === 'sales'
          ? Number(totalSales.toFixed(2))
          : measure === 'profit'
          ? Number(totalProfit.toFixed(2))
          : measure === 'orderQuantity'
          ? totalQty
          : measure === 'orders'
          ? totalOrders.size
          : totalSales !== 0
          ? Number(((totalProfit / totalSales) * 100).toFixed(2))
          : 0;
      return rowObj;
    });

    return { colKeys, rows };
  }, [filteredRecords, rowDim, colDim, measure]);

  // Live Excel formula demonstrations using actual dataset values
  const formulaDemos = useMemo(() => {
    const firstRegion = filteredRecords[0]?.region || 'West';
    const firstCat = filteredRecords[0]?.productCategory || 'Technology';
    const sumIfRegion = filteredRecords
      .filter((r) => r.region === firstRegion)
      .reduce((s, r) => s + r.sales, 0);
    const sumIfs = filteredRecords
      .filter((r) => r.region === firstRegion && r.productCategory === firstCat)
      .reduce((s, r) => s + r.profit, 0);
    const countIfNeg = filteredRecords.filter((r) => r.profit < 0).length;
    const countIfs = filteredRecords.filter(
      (r) => r.region === firstRegion && r.discount >= 0.05
    ).length;
    const avgSales = filteredRecords.length > 0 ? kpis.totalSales / filteredRecords.length : 0;

    return [
      {
        fn: 'SUM',
        formula: '=SUM(Sales[F2:F8400])',
        result: formatCurrency(kpis.totalSales, 2),
        note: 'Calculates total gross sales across all active transaction rows.',
      },
      {
        fn: 'AVERAGE',
        formula: '=AVERAGE(Sales[F2:F8400])',
        result: formatCurrency(avgSales, 2),
        note: 'Mean sales value per individual transaction line item.',
      },
      {
        fn: 'COUNT',
        formula: '=COUNT(Sales[A2:A8400])',
        result: formatNumber(filteredRecords.length),
        note: 'Counts numeric Row ID entries currently loaded.',
      },
      {
        fn: 'IF',
        formula: '=IF(I2<0, "Loss", "Profitable")',
        result: `${countIfNeg.toLocaleString()} Loss / ${(filteredRecords.length - countIfNeg).toLocaleString()} Profitable`,
        note: 'Classifies every transaction line without deleting loss-making sales.',
      },
      {
        fn: 'SUMIF',
        formula: `=SUMIF(Region, "${firstRegion}", Sales)`,
        result: formatCurrency(sumIfRegion, 2),
        note: `Conditional sum of sales matching region "${firstRegion}".`,
      },
      {
        fn: 'SUMIFS',
        formula: `=SUMIFS(Profit, Region, "${firstRegion}", Category, "${firstCat}")`,
        result: formatCurrency(sumIfs, 2),
        note: `Multi-criteria profit total for ${firstRegion} × ${firstCat}.`,
      },
      {
        fn: 'COUNTIFS',
        formula: `=COUNTIFS(Region, "${firstRegion}", Discount, ">=0.05")`,
        result: formatNumber(countIfs),
        note: `Counts discounted line items (≥5%) inside ${firstRegion}.`,
      },
    ];
  }, [filteredRecords, kpis]);

  // Preset Analysis Sections (Task 1 & 2 PivotTables)
  const analysisData = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number; qty: number; orders: Set<string>; extra?: string }>();

    if (activeTab === 'region') {
      for (const r of filteredRecords) {
        const cur = map.get(r.region) || { sales: 0, profit: 0, qty: 0, orders: new Set<string>() };
        cur.sales += r.sales; cur.profit += r.profit; cur.qty += r.orderQuantity; cur.orders.add(r.orderId);
        map.set(r.region, cur);
      }
    } else if (activeTab === 'category') {
      for (const r of filteredRecords) {
        const cur = map.get(r.productCategory) || { sales: 0, profit: 0, qty: 0, orders: new Set<string>() };
        cur.sales += r.sales; cur.profit += r.profit; cur.qty += r.orderQuantity; cur.orders.add(r.orderId);
        map.set(r.productCategory, cur);
      }
    } else if (activeTab === 'month') {
      for (const r of filteredRecords) {
        const ym = r.orderDate ? r.orderDate.slice(0, 7) : 'Unknown';
        const cur = map.get(ym) || { sales: 0, profit: 0, qty: 0, orders: new Set<string>() };
        cur.sales += r.sales; cur.profit += r.profit; cur.qty += r.orderQuantity; cur.orders.add(r.orderId);
        map.set(ym, cur);
      }
    } else if (activeTab === 'customers') {
      for (const r of filteredRecords) {
        const cur = map.get(r.customerName) || { sales: 0, profit: 0, qty: 0, orders: new Set<string>(), extra: r.customerSegment };
        cur.sales += r.sales; cur.profit += r.profit; cur.qty += r.orderQuantity; cur.orders.add(r.orderId);
        map.set(r.customerName, cur);
      }
    } else if (activeTab === 'products') {
      for (const r of filteredRecords) {
        const cur = map.get(r.productName) || { sales: 0, profit: 0, qty: 0, orders: new Set<string>(), extra: r.productCategory };
        cur.sales += r.sales; cur.profit += r.profit; cur.qty += r.orderQuantity; cur.orders.add(r.orderId);
        map.set(r.productName, cur);
      }
    } else {
      for (const r of filteredRecords) {
        const k = `${r.region} · ${r.customerSegment}`;
        const cur = map.get(k) || { sales: 0, profit: 0, qty: 0, orders: new Set<string>() };
        cur.sales += r.sales; cur.profit += r.profit; cur.qty += r.orderQuantity; cur.orders.add(r.orderId);
        map.set(k, cur);
      }
    }

    let arr = Array.from(map.entries()).map(([Label, v]) => ({
      Label,
      Sales: Number(v.sales.toFixed(2)),
      Profit: Number(v.profit.toFixed(2)),
      Quantity: v.qty,
      Orders: v.orders.size,
      Margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(2)) : 0,
      Extra: v.extra || '',
    }));

    if (activeTab === 'month') arr.sort((a, b) => a.Label.localeCompare(b.Label));
    else if (activeTab === 'category') arr.sort((a, b) => b.Profit - a.Profit);
    else arr.sort((a, b) => b.Sales - a.Sales);

    if (activeTab === 'customers') arr = arr.slice(0, 10);
    if (activeTab === 'products') arr = arr.slice(0, 5);
    return arr;
  }, [filteredRecords, activeTab]);

  const formatCell = (val: number) => {
    if (measure === 'margin') return `${val.toFixed(2)}%`;
    if (measure === 'orders' || measure === 'orderQuantity') return formatNumber(val);
    return formatCurrency(val, 0);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Excel Analytics Studio"
        subtitle="Task 1 & Task 2 spreadsheet analytics: calculated KPIs, live Excel formula demonstrations, interactive PivotTable builder, and one-click XLSX export."
        actions={
          <button
            type="button"
            onClick={() => {
              buildExcelPivotExport(`Pivot_${DIM_LABELS[rowDim]}_${DIM_LABELS[colDim]}`, pivotData.rows);
              showToast('Exported PivotTable to XLSX.');
            }}
            className="h-9 px-3.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Pivot XLSX
          </button>
        }
      />

      {/* Core Spreadsheet KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KPICard label="Total Sales" value={formatCurrencyCompact(kpis.totalSales)} sublabel="SUM(Sales)" accent="blue" />
        <KPICard label="Total Profit" value={formatCurrencyCompact(kpis.totalProfit)} sublabel="SUM(Profit)" accent="emerald" />
        <KPICard label="Total Orders" value={formatNumber(kpis.totalOrders)} sublabel="Distinct Order_ID" accent="cyan" />
        <KPICard label="Avg Order Value" value={formatCurrency(kpis.avgOrderValue, 2)} sublabel="Sales / Orders" accent="amber" />
        <KPICard label="Total Quantity" value={formatNumber(kpis.totalQuantity)} sublabel={`Margin ${formatPercent(kpis.profitMargin, 2)}`} accent="violet" />
      </div>

      {/* Interactive PivotTable Builder */}
      <ChartCard
        title="Interactive PivotTable Builder"
        subtitle="Choose Row field, Column field, and Aggregation measure to recompute instantly"
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Pivot rows"
              value={rowDim}
              onChange={(e) => setRowDim(e.target.value as DimKey)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1221]"
            >
              {Object.entries(DIM_LABELS).map(([k, v]) => (
                <option key={k} value={k}>Rows: {v}</option>
              ))}
            </select>
            <select
              aria-label="Pivot columns"
              value={colDim}
              onChange={(e) => setColDim(e.target.value as DimKey)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1221]"
            >
              {Object.entries(DIM_LABELS).map(([k, v]) => (
                <option key={k} value={k}>Cols: {v}</option>
              ))}
            </select>
            <select
              aria-label="Pivot measure"
              value={measure}
              onChange={(e) => setMeasure(e.target.value as MeasureKey)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1221]"
            >
              {Object.entries(MEASURE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1526] text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">{DIM_LABELS[rowDim]}</th>
                {pivotData.colKeys.map((ck) => (
                  <th key={ck} className="py-2.5 px-3 text-right font-medium whitespace-nowrap">{ck}</th>
                ))}
                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap text-[#4C8DFF]">Grand Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {pivotData.rows.map((row) => (
                <tr key={String(row.Row)} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                  <td className="py-2 px-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                    {row.Row}
                  </td>
                  {pivotData.colKeys.map((ck) => (
                    <td key={ck} className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatCell(Number(row[ck] ?? 0))}
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatCell(Number(row['Grand Total'] ?? 0))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      {/* Required Excel Analysis Sections */}
      <ChartCard
        title="Standard Excel Analysis Reports"
        subtitle="Task 1 & Task 2 summary views calculated directly from filtered transactions"
        actions={
          <button
            type="button"
            onClick={() => {
              buildExcelPivotExport(`Excel_Analysis_${activeTab}`, analysisData);
              showToast(`Exported ${activeTab} analysis to XLSX.`);
            }}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs hover:border-[#4C8DFF] inline-flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            XLSX
          </button>
        }
      >
        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0D1526] mb-4 w-fit">
          {(
            [
              { id: 'region', label: 'Sales by Region' },
              { id: 'category', label: 'Profit by Category' },
              { id: 'month', label: 'Monthly Sales' },
              { id: 'customers', label: 'Top 10 Customers' },
              { id: 'products', label: 'Top 5 Products' },
              { id: 'reg_seg', label: 'Region & Segment' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === t.id
                  ? 'bg-white dark:bg-[#1C2A45] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analysisData.slice(0, 12)} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                <XAxis
                  dataKey="Label"
                  tick={{ fill: ct.axis, fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (String(v).length > 14 ? `${String(v).slice(0, 12)}…` : String(v))}
                />
                <YAxis tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={58} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: ct.tooltipBg,
                    borderColor: ct.tooltipBorder,
                    color: ct.tooltipText,
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(v: unknown, name: unknown) => [formatCurrency(Number(v), 0), String(name)]}
                />
                <Bar dataKey={activeTab === 'category' ? 'Profit' : 'Sales'} fill="#4C8DFF" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto max-h-[270px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white dark:bg-[#10192B]">
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 px-2.5 text-left font-medium">Dimension</th>
                  <th className="py-2 px-2.5 text-right font-medium">Orders</th>
                  <th className="py-2 px-2.5 text-right font-medium">Sales</th>
                  <th className="py-2 px-2.5 text-right font-medium">Profit</th>
                  <th className="py-2 px-2.5 text-right font-medium">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {analysisData.map((r) => (
                  <tr key={r.Label} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                    <td className="py-2 px-2.5 font-medium text-slate-900 dark:text-white max-w-[200px] truncate" title={r.Label}>
                      {r.Label}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {r.Orders.toLocaleString()}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {formatCurrency(r.Sales, 0)}
                    </td>
                    <td className={`py-2 px-2.5 text-right font-mono tabular-nums ${r.Profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {formatCurrency(r.Profit, 0)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {r.Margin.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </ChartCard>

      {/* Formula Demonstrations */}
      <ChartCard
        title="Excel Formula Demonstrations"
        subtitle="Live calculated outputs corresponding to standard Excel workbook formulas"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2.5 px-3 text-left font-medium">Function</th>
                <th className="py-2.5 px-3 text-left font-medium">Formula Syntax</th>
                <th className="py-2.5 px-3 text-right font-medium">Calculated Result</th>
                <th className="py-2.5 px-3 text-left font-medium">Business Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {formulaDemos.map((d) => (
                <tr key={d.fn} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                  <td className="py-2.5 px-3 font-semibold text-[#4C8DFF] font-mono">{d.fn}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">{d.formula}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {d.result}
                  </td>
                  <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">{d.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
};
