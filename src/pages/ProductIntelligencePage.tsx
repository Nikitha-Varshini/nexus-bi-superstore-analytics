import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { useBI } from '../context/BIContext';
import { ChartCard, KPICard, PageHeader, useChartTheme } from '../components/ui/SharedUI';
import { formatCurrency, formatCurrencyCompact, formatNumber, formatPercent } from '../lib/formatters';

export const ProductIntelligencePage: React.FC = () => {
  const { filteredRecords, theme, toggleFilterValue } = useBI();
  const ct = useChartTheme(theme);
  const [listMode, setListMode] = useState<'top' | 'bottom'>('top');

  const categoryStats = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number; qty: number }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.productCategory) || { sales: 0, profit: 0, qty: 0 };
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.qty += r.orderQuantity;
      map.set(r.productCategory, cur);
    }
    return Array.from(map.entries()).map(([name, v]) => ({
      name,
      sales: Math.round(v.sales),
      profit: Math.round(v.profit),
      qty: v.qty,
      margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(2)) : 0,
    }));
  }, [filteredRecords]);

  const subCatStats = useMemo(() => {
    const map = new Map<string, { category: string; sales: number; profit: number; qty: number; avgDisc: number; n: number }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.productSubCategory) || { category: r.productCategory, sales: 0, profit: 0, qty: 0, avgDisc: 0, n: 0 };
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.qty += r.orderQuantity;
      cur.avgDisc += r.discount;
      cur.n += 1;
      map.set(r.productSubCategory, cur);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({
        name,
        category: v.category,
        sales: Math.round(v.sales),
        profit: Math.round(v.profit),
        qty: v.qty,
        avgDisc: v.n > 0 ? v.avgDisc / v.n : 0,
        margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.profit - a.profit);
  }, [filteredRecords]);

  const productList = useMemo(() => {
    const map = new Map<string, { category: string; subCategory: string; sales: number; profit: number; qty: number }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.productName) || { category: r.productCategory, subCategory: r.productSubCategory, sales: 0, profit: 0, qty: 0 };
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.qty += r.orderQuantity;
      map.set(r.productName, cur);
    }
    const all = Array.from(map.entries()).map(([name, v]) => ({
      name,
      category: v.category,
      subCategory: v.subCategory,
      sales: v.sales,
      profit: v.profit,
      qty: v.qty,
      margin: v.sales !== 0 ? v.profit / v.sales : 0,
    }));
    if (listMode === 'top') return all.sort((a, b) => b.sales - a.sales).slice(0, 12);
    return all.sort((a, b) => a.profit - b.profit).slice(0, 12);
  }, [filteredRecords, listMode]);

  // Sample up to 350 points for smooth Discount vs Profit scatter rendering
  const scatterData = useMemo(() => {
    const step = Math.max(1, Math.floor(filteredRecords.length / 350));
    const pts: { discount: number; profit: number; sales: number; name: string }[] = [];
    for (let i = 0; i < filteredRecords.length; i += step) {
      const r = filteredRecords[i];
      pts.push({
        discount: Number((r.discount * 100).toFixed(1)),
        profit: Number(r.profit.toFixed(0)),
        sales: Math.max(20, Math.round(r.sales)),
        name: r.productSubCategory,
      });
    }
    return pts;
  }, [filteredRecords]);

  const totalProducts = useMemo(() => new Set(filteredRecords.map((r) => r.productName)).size, [filteredRecords]);
  const totalQty = useMemo(() => filteredRecords.reduce((s, r) => s + r.orderQuantity, 0), [filteredRecords]);
  const topCat = [...categoryStats].sort((a, b) => b.profit - a.profit)[0];
  const worstSub = subCatStats[subCatStats.length - 1];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Intelligence"
        subtitle="Category and sub-category profitability, top and bottom SKU rankings, units moved, and discount-versus-profit sensitivity."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard label="Active SKUs" value={formatNumber(totalProducts)} sublabel={`${subCatStats.length} sub-categories`} accent="blue" />
        <KPICard label="Quantity Sold" value={formatNumber(totalQty)} sublabel="Across active orders" accent="cyan" />
        <KPICard label="Top Profit Category" value={topCat?.name || '—'} sublabel={topCat ? `${formatCurrencyCompact(topCat.profit)} (${topCat.margin}%)` : ''} accent="emerald" />
        <KPICard label="Weakest Sub-Category" value={worstSub?.name || '—'} sublabel={worstSub ? `${formatCurrencyCompact(worstSub.profit)}` : ''} accent="amber" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Sales & Profit by Category" subtitle="Click bars to toggle category filter">
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryStats} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={58} />
                <Tooltip
                  contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                  formatter={(v: unknown, n: unknown) => [formatCurrency(Number(v), 0), n === 'sales' ? 'Sales' : 'Profit']}
                />
                <Bar dataKey="sales" fill="#4C8DFF" radius={[4, 4, 0, 0]} cursor="pointer" onClick={(d) => d?.name && toggleFilterValue('categories', String(d.name))} />
                <Bar dataKey="profit" fill="#35D6E8" radius={[4, 4, 0, 0]} cursor="pointer" onClick={(d) => d?.name && toggleFilterValue('categories', String(d.name))} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Discount % vs Profit (Sampled Transactions)" subtitle="Visualizes how steeper discounting correlates with negative profit">
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} />
                <XAxis type="number" dataKey="discount" name="Discount" unit="%" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis type="number" dataKey="profit" name="Profit" tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={58} />
                <ZAxis type="number" dataKey="sales" range={[24, 240]} />
                <Tooltip
                  contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                  formatter={(v: unknown, n: unknown) => [n === 'discount' ? `${v}%` : formatCurrency(Number(v), 0), String(n)]}
                />
                <Scatter data={scatterData}>
                  {scatterData.map((pt, i) => (
                    <Cell key={i} fill={pt.profit >= 0 ? '#35D6E8' : '#F87171'} fillOpacity={0.62} />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Sub-Category Profit Ranking */}
      <ChartCard title="Sub-Category Profit & Margin" subtitle="All product families ranked by net profit">
        <div className="h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={subCatStats} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} horizontal={false} />
              <XAxis type="number" tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={155} />
              <Tooltip
                contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                formatter={(v: unknown) => [formatCurrency(Number(v), 0), 'Net Profit']}
              />
              <Bar dataKey="profit" radius={[0, 4, 4, 0]}>
                {subCatStats.map((s) => (
                  <Cell key={s.name} fill={s.profit >= 0 ? '#4C8DFF' : '#F87171'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* Top vs Bottom Performing Products Table */}
      <ChartCard
        title={listMode === 'top' ? 'Top 12 Products by Revenue' : 'Bottom 12 Products by Net Profit'}
        subtitle="Inspect revenue leaders alongside loss-making SKUs"
        actions={
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#0D1526] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setListMode('top')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${listMode === 'top' ? 'bg-white dark:bg-[#1C2A45] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
            >
              Top Revenue
            </button>
            <button
              type="button"
              onClick={() => setListMode('bottom')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${listMode === 'bottom' ? 'bg-white dark:bg-[#1C2A45] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
            >
              Lowest Profit
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 px-3 text-left font-medium">Product Name</th>
                <th className="py-2 px-3 text-left font-medium">Category</th>
                <th className="py-2 px-3 text-right font-medium">Qty</th>
                <th className="py-2 px-3 text-right font-medium">Sales</th>
                <th className="py-2 px-3 text-right font-medium">Profit</th>
                <th className="py-2 px-3 text-right font-medium">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {productList.map((p) => (
                <tr key={p.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                  <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white max-w-[340px] truncate" title={p.name}>
                    {p.name}
                  </td>
                  <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {p.category} · {p.subCategory}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {p.qty.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrency(p.sales, 0)}
                  </td>
                  <td className={`py-2.5 px-3 text-right font-mono tabular-nums ${p.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {formatCurrency(p.profit, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {formatPercent(p.margin, 1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
};
