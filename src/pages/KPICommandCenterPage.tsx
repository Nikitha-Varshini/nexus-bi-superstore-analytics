import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, RotateCcw } from 'lucide-react';
import { useBI } from '../context/BIContext';
import { CHART_COLORS, ChartCard, EmptyState, KPICard, PageHeader, useChartTheme } from '../components/ui/SharedUI';
import {
  downloadText,
  escapeCsvCell,
  formatCurrency,
  formatCurrencyCompact,
  formatMonthLabel,
  formatNumber,
  formatPercent,
} from '../lib/formatters';

export const KPICommandCenterPage: React.FC = () => {
  const {
    filteredRecords,
    kpis,
    deltas,
    filters,
    setFilters,
    toggleFilterValue,
    resetFilters,
    uniqueValues,
    activeFilterCount,
    theme,
    openCustomerProfile,
    showToast,
  } = useBI();
  const ct = useChartTheme(theme);

  const regionData = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.region) || { sales: 0, profit: 0 };
      cur.sales += r.sales;
      cur.profit += r.profit;
      map.set(r.region, cur);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ name, sales: Math.round(v.sales), profit: Math.round(v.profit) }))
      .sort((a, b) => b.sales - a.sales);
  }, [filteredRecords]);

  const categoryProfit = useMemo(() => {
    const map = new Map<string, { profit: number; sales: number }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.productCategory) || { profit: 0, sales: 0 };
      cur.profit += r.profit;
      cur.sales += r.sales;
      map.set(r.productCategory, cur);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ name, profit: Math.round(v.profit), sales: Math.round(v.sales) }))
      .sort((a, b) => b.profit - a.profit);
  }, [filteredRecords]);

  const monthlyTrend = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number }>();
    for (const r of filteredRecords) {
      if (!r.orderDate) continue;
      const ym = r.orderDate.slice(0, 7);
      const cur = map.get(ym) || { sales: 0, profit: 0 };
      cur.sales += r.sales;
      cur.profit += r.profit;
      map.set(ym, cur);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, v]) => ({ label: formatMonthLabel(ym), ym, sales: Math.round(v.sales), profit: Math.round(v.profit) }));
  }, [filteredRecords]);

  const segmentDist = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredRecords) map.set(r.customerSegment, (map.get(r.customerSegment) || 0) + r.sales);
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value);
  }, [filteredRecords]);

  const topCustomers = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number; orders: Set<string>; segment: string }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.customerName) || { sales: 0, profit: 0, orders: new Set(), segment: r.customerSegment };
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.orders.add(r.orderId);
      map.set(r.customerName, cur);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ name, sales: v.sales, profit: v.profit, orders: v.orders.size, segment: v.segment }))
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 10);
  }, [filteredRecords]);

  const exportChartCsv = (name: string, rows: Record<string, string | number>[]) => {
    if (rows.length === 0) return;
    const cols = Object.keys(rows[0]);
    const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => escapeCsvCell(r[c])).join(','))].join('\n');
    downloadText(csv, `${name}.csv`, 'text/csv;charset=utf-8');
    showToast(`Downloaded ${name}.csv`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="KPI Command Center"
        subtitle="Power BI-style executive dashboard with 4 live cross-filtering slicers. Click any chart bar, pie slice, or customer row to slice the entire workspace."
        actions={
          <button
            type="button"
            disabled={activeFilterCount === 0}
            onClick={resetFilters}
            className="h-9 px-3.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:border-[#4C8DFF] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filters ({activeFilterCount})
          </button>
        }
      />

      {/* Interactive 4-Slicer Bar */}
      <div className="bi-card rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <label className="block">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Region Slicer</span>
          <select
            value={filters.regions.length === 1 ? filters.regions[0] : ''}
            onChange={(e) => setFilters((p) => ({ ...p, regions: e.target.value ? [e.target.value] : [] }))}
            className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1221]"
          >
            <option value="">All Regions ({uniqueValues.regions.length})</option>
            {uniqueValues.regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Product Category Slicer</span>
          <select
            value={filters.categories.length === 1 ? filters.categories[0] : ''}
            onChange={(e) => setFilters((p) => ({ ...p, categories: e.target.value ? [e.target.value] : [] }))}
            className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1221]"
          >
            <option value="">All Categories ({uniqueValues.categories.length})</option>
            {uniqueValues.categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Customer Segment Slicer</span>
          <select
            value={filters.segments.length === 1 ? filters.segments[0] : ''}
            onChange={(e) => setFilters((p) => ({ ...p, segments: e.target.value ? [e.target.value] : [] }))}
            className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1221]"
          >
            <option value="">All Segments ({uniqueValues.segments.length})</option>
            {uniqueValues.segments.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Date Slicer (Fiscal Year)</span>
          <select
            value={
              filters.dateStart && filters.dateEnd && filters.dateStart.slice(0, 4) === filters.dateEnd.slice(0, 4)
                ? filters.dateStart.slice(0, 4)
                : ''
            }
            onChange={(e) => {
              const yr = e.target.value;
              setFilters((p) => yr ? { ...p, dateStart: `${yr}-01-01`, dateEnd: `${yr}-12-31` } : { ...p, dateStart: '', dateEnd: '' });
            }}
            className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1221]"
          >
            <option value="">All Dates ({uniqueValues.minDate.slice(0, 4)}–{uniqueValues.maxDate.slice(0, 4)})</option>
            {['2009', '2010', '2011', '2012'].map((y) => <option key={y} value={y}>FY {y}</option>)}
          </select>
        </label>
      </div>

      {filteredRecords.length === 0 ? (
        <EmptyState
          title="No data for selected slicers"
          description="Try loosening one or more slicers to display executive KPI visuals."
          actionLabel="Reset All Slicers"
          onAction={resetFilters}
        />
      ) : (
        <>
          {/* 4 Required Executive KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KPICard label="Total Sales" value={formatCurrencyCompact(kpis.totalSales)} delta={deltas.salesPct} deltaContext={deltas.prevPeriodLabel} accent="blue" />
            <KPICard label="Total Profit" value={formatCurrencyCompact(kpis.totalProfit)} delta={deltas.profitPct} deltaContext={deltas.prevPeriodLabel} accent="emerald" />
            <KPICard label="Profit Margin" value={formatPercent(kpis.profitMargin, 2)} delta={deltas.marginPts} deltaUnit="pts" deltaContext="vs prior" accent="cyan" />
            <KPICard label="Total Customers" value={formatNumber(kpis.totalCustomers)} delta={deltas.customersPct} deltaContext={`${formatNumber(kpis.totalOrders)} orders`} accent="violet" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Horizontal Bar: Sales by Region */}
            <ChartCard
              title="Sales by Region"
              subtitle="Horizontal bar · click bar to cross-filter"
              actions={
                <button
                  type="button"
                  onClick={() => exportChartCsv('kpi_sales_by_region', regionData)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#4C8DFF]"
                  aria-label="Download sales by region CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              }
            >
              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={regionData} layout="vertical" margin={{ top: 4, right: 20, left: 6, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={118} />
                    <Tooltip
                      contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                      formatter={(v: unknown) => [formatCurrency(Number(v), 0), 'Sales']}
                    />
                    <Bar dataKey="sales" fill="#4C8DFF" radius={[0, 4, 4, 0]} cursor="pointer" onClick={(d) => d?.name && toggleFilterValue('regions', String(d.name))} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            {/* Vertical Column: Profit by Category */}
            <ChartCard
              title="Profit by Category"
              subtitle="Vertical column · click column to cross-filter"
              actions={
                <button
                  type="button"
                  onClick={() => exportChartCsv('kpi_profit_by_category', categoryProfit)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#4C8DFF]"
                  aria-label="Download profit by category CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              }
            >
              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryProfit} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={58} />
                    <Tooltip
                      contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                      formatter={(v: unknown) => [formatCurrency(Number(v), 0), 'Profit']}
                    />
                    <Bar dataKey="profit" radius={[5, 5, 0, 0]} cursor="pointer" onClick={(d) => d?.name && toggleFilterValue('categories', String(d.name))}>
                      {categoryProfit.map((c, idx) => (
                        <Cell key={c.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          {/* Line Chart: Monthly Sales Trend */}
          <ChartCard
            title="Monthly Sales Trend"
            subtitle="Chronological revenue trajectory across active slicers"
            actions={
              <button
                type="button"
                onClick={() => exportChartCsv('kpi_monthly_trend', monthlyTrend)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-[#4C8DFF]"
                aria-label="Download monthly trend CSV"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            }
          >
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyTrend} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={22} />
                  <YAxis tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={58} />
                  <Tooltip
                    contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                    formatter={(v: unknown, n: unknown) => [formatCurrency(Number(v), 0), n === 'sales' ? 'Sales' : 'Profit']}
                  />
                  <Line type="monotone" dataKey="sales" stroke="#4C8DFF" strokeWidth={2.2} dot={false} />
                  <Line type="monotone" dataKey="profit" stroke="#10B981" strokeWidth={1.8} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Table: Top Customers */}
            <ChartCard
              title="Top Customers"
              subtitle="Click a customer name to drill through to their full profile"
              className="lg:col-span-2"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 px-3 text-left font-medium">Customer</th>
                      <th className="py-2 px-3 text-left font-medium">Segment</th>
                      <th className="py-2 px-3 text-right font-medium">Orders</th>
                      <th className="py-2 px-3 text-right font-medium">Sales</th>
                      <th className="py-2 px-3 text-right font-medium">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {topCustomers.map((c) => (
                      <tr
                        key={c.name}
                        onClick={() => openCustomerProfile(c.name)}
                        className="cursor-pointer hover:bg-[#4C8DFF]/8 transition-colors"
                      >
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{c.name}</td>
                        <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">{c.segment}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{c.orders}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatCurrency(c.sales, 0)}</td>
                        <td className={`py-2.5 px-3 text-right font-mono tabular-nums ${c.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                          {formatCurrency(c.profit, 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ChartCard>

            {/* Pie Chart: Segment Distribution */}
            <ChartCard title="Segment Distribution" subtitle="Click slice to cross-filter">
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={segmentDist}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                      cursor="pointer"
                      onClick={(d) => d?.name && toggleFilterValue('segments', String(d.name))}
                    >
                      {segmentDist.map((s, idx) => (
                        <Cell key={s.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                      formatter={(v: unknown) => [formatCurrency(Number(v), 0), 'Sales']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-2 text-xs">
                {segmentDist.map((s, idx) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => toggleFilterValue('segments', s.name)}
                    className="w-full flex items-center justify-between hover:text-[#4C8DFF] transition-colors"
                  >
                    <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                      {s.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {kpis.totalSales > 0 ? `${((s.value / kpis.totalSales) * 100).toFixed(1)}%` : '0%'}
                    </span>
                  </button>
                ))}
              </div>
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
};
