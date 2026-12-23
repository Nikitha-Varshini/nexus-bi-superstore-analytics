import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Download, RefreshCw } from 'lucide-react';
import { useBI } from '../context/BIContext';
import {
  CHART_COLORS,
  ChartCard,
  EmptyState,
  KPICard,
  LoadingSkeleton,
  PageHeader,
  useChartTheme,
} from '../components/ui/SharedUI';
import {
  formatCurrency,
  formatCurrencyCompact,
  formatMonthLabel,
  formatNumber,
  formatPercent,
} from '../lib/formatters';
import { downloadCleanedExcel } from '../lib/exporters';

export const OverviewPage: React.FC = () => {
  const {
    loading,
    meta,
    filteredRecords,
    records,
    kpis,
    deltas,
    theme,
    comparisonMode,
    setComparisonMode,
    toggleFilterValue,
    filters,
    resetFilters,
    refreshRemoteDataset,
    setActivePage,
    rawQuality,
    currentQuality,
    showToast,
  } = useBI();

  const ct = useChartTheme(theme);

  const monthlyData = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number; orders: Set<string> }>();
    for (const r of filteredRecords) {
      if (!r.orderDate) continue;
      const ym = r.orderDate.slice(0, 7);
      const cur = map.get(ym) || { sales: 0, profit: 0, orders: new Set<string>() };
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.orders.add(r.orderId);
      map.set(ym, cur);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, v]) => ({
        ym,
        label: formatMonthLabel(ym),
        sales: Math.round(v.sales),
        profit: Math.round(v.profit),
        margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(1)) : 0,
        orders: v.orders.size,
      }));
  }, [filteredRecords]);

  const regionData = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.region) || { sales: 0, profit: 0 };
      cur.sales += r.sales;
      cur.profit += r.profit;
      map.set(r.region, cur);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({
        name,
        sales: Math.round(v.sales),
        profit: Math.round(v.profit),
        margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.sales - a.sales);
  }, [filteredRecords]);

  const categoryData = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number; qty: number }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.productCategory) || { sales: 0, profit: 0, qty: 0 };
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.qty += r.orderQuantity;
      map.set(r.productCategory, cur);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({
        name,
        sales: Math.round(v.sales),
        profit: Math.round(v.profit),
        margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.sales - a.sales);
  }, [filteredRecords]);

  const segmentData = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.customerSegment) || { sales: 0, profit: 0 };
      cur.sales += r.sales;
      cur.profit += r.profit;
      map.set(r.customerSegment, cur);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ name, value: Math.round(v.sales), profit: Math.round(v.profit) }))
      .sort((a, b) => b.value - a.value);
  }, [filteredRecords]);

  if (loading && records.length === 0) return <LoadingSkeleton />;

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const topRegion = regionData[0];
  const topCategory = categoryData.reduce(
    (best, cur) => (cur.margin > (best?.margin ?? -999) ? cur : best),
    categoryData[0]
  );
  const topSegment = segmentData[0];

  const handleQuickExport = () => {
    downloadCleanedExcel(filteredRecords, rawQuality, currentQuality, meta);
    showToast('Downloaded cleaned_sales_data.xlsx');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Overview"
        subtitle={`${todayFormatted} · ${meta.name} · ${filteredRecords.length.toLocaleString()} of ${records.length.toLocaleString()} records active`}
        actions={
          <>
            <button
              type="button"
              onClick={refreshRemoteDataset}
              className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:border-[#4C8DFF] hover:text-[#4C8DFF] transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Data
            </button>
            <button
              type="button"
              onClick={handleQuickExport}
              className="h-9 px-3.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export XLSX
            </button>
          </>
        }
      />

      {/* Comparison Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#10192B] border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'previous_period', label: 'Period vs Prior' },
              { id: 'region_vs_region', label: 'Region Compare' },
              { id: 'category_vs_category', label: 'Category Compare' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setComparisonMode(m.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                comparisonMode === m.id
                  ? 'bg-white dark:bg-[#1C2A45] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>Quality Score {currentQuality.qualityScore}/100</span>
          <span aria-hidden="true">·</span>
          <span>Click any region or segment bar to cross-filter</span>
        </div>
      </div>

      {filteredRecords.length === 0 ? (
        <EmptyState
          title="No matching records"
          description="Your active search or filter combination returned zero rows. Reset filters to inspect the full Superstore dataset."
          actionLabel="Reset Filters"
          onAction={resetFilters}
        />
      ) : (
        <>
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <KPICard
              label="Total Revenue"
              value={formatCurrencyCompact(kpis.totalSales)}
              delta={deltas.salesPct}
              deltaContext={deltas.prevPeriodLabel}
              accent="blue"
              tooltip="SUM(Sales) across all filtered transaction line items in USD."
            />
            <KPICard
              label="Total Profit"
              value={formatCurrencyCompact(kpis.totalProfit)}
              delta={deltas.profitPct}
              deltaContext={`${kpis.negativeProfitRows.toLocaleString()} loss lines`}
              accent="emerald"
              tooltip="SUM(Profit) across all filtered records. Negative-profit transactions are preserved accurately."
            />
            <KPICard
              label="Total Orders"
              value={formatNumber(kpis.totalOrders)}
              delta={deltas.ordersPct}
              deltaContext={`${formatNumber(kpis.totalQuantity)} units`}
              accent="cyan"
              tooltip="DISTINCTCOUNT(Order_ID) representing unique customer orders placed."
            />
            <KPICard
              label="Total Customers"
              value={formatNumber(kpis.totalCustomers)}
              delta={deltas.customersPct}
              deltaContext={deltas.prevPeriodLabel}
              accent="violet"
              tooltip="DISTINCTCOUNT(Customer_Name) purchasing within the active filter window."
            />
            <KPICard
              label="Profit Margin"
              value={formatPercent(kpis.profitMargin, 2)}
              delta={deltas.marginPts}
              deltaUnit="pts"
              deltaContext="vs prior"
              accent="cyan"
              tooltip="Calculated as SUM(Profit) / SUM(Sales) — weighted portfolio profit margin."
            />
            <KPICard
              label="Avg Order Value"
              value={formatCurrency(kpis.avgOrderValue, 0)}
              delta={deltas.aovPct}
              deltaContext={deltas.prevPeriodLabel}
              accent="amber"
              tooltip="Calculated as Total Revenue divided by Total Distinct Orders."
            />
          </div>

          {/* Primary Trend Row */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <ChartCard
              title="Revenue Over Time"
              subtitle="Monthly sales performance across active filter scope"
              className="xl:col-span-2"
            >
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="ovSalesGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4C8DFF" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#4C8DFF" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={22} />
                    <YAxis tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: ct.tooltipBg,
                        borderColor: ct.tooltipBorder,
                        color: ct.tooltipText,
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown, name: unknown) => [formatCurrency(Number(val), 0), name === 'sales' ? 'Revenue' : 'Profit']}
                    />
                    <Area type="monotone" dataKey="sales" stroke="#4C8DFF" strokeWidth={2.2} fill="url(#ovSalesGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Sales by Region"
              subtitle="Click a bar to toggle regional cross-filter"
            >
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={regionData}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 6, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={108} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: ct.tooltipBg,
                        borderColor: ct.tooltipBorder,
                        color: ct.tooltipText,
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown, name: unknown) => [
                        name === 'margin' ? `${val}%` : formatCurrency(Number(val), 0),
                        name === 'sales' ? 'Revenue' : name === 'profit' ? 'Profit' : 'Margin',
                      ]}
                    />
                    <Bar
                      dataKey="sales"
                      radius={[0, 5, 5, 0]}
                      cursor="pointer"
                      onClick={(data) => data?.name && toggleFilterValue('regions', String(data.name))}
                    >
                      {regionData.map((entry, idx) => {
                        const selected = filters.regions.length === 0 || filters.regions.includes(entry.name);
                        return (
                          <Cell
                            key={entry.name}
                            fill={idx === 0 ? '#4C8DFF' : '#35D6E8'}
                            fillOpacity={selected ? 0.92 : 0.25}
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          {/* Secondary Visualization Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <ChartCard
              title="Profit Trends & Margin %"
              subtitle="Monthly net profit alongside margin rate"
            >
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthlyData} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={28} />
                    <YAxis yAxisId="left" tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={54} />
                    <YAxis yAxisId="right" orientation="right" tickFormatter={(v) => `${v}%`} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={38} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: ct.tooltipBg,
                        borderColor: ct.tooltipBorder,
                        color: ct.tooltipText,
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown, name: unknown) => [
                        name === 'margin' ? `${val}%` : formatCurrency(Number(val), 0),
                        name === 'profit' ? 'Profit' : 'Margin %',
                      ]}
                    />
                    <Bar yAxisId="left" dataKey="profit" fill="#10B981" radius={[3, 3, 0, 0]} fillOpacity={0.85} />
                    <Line yAxisId="right" type="monotone" dataKey="margin" stroke="#9B8CFF" strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Category Performance"
              subtitle="Click category bar to cross-filter"
            >
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={58} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: ct.tooltipBg,
                        borderColor: ct.tooltipBorder,
                        color: ct.tooltipText,
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown, name: unknown) => [formatCurrency(Number(val), 0), name === 'sales' ? 'Revenue' : 'Profit']}
                    />
                    <Bar
                      dataKey="sales"
                      fill="#4C8DFF"
                      radius={[4, 4, 0, 0]}
                      cursor="pointer"
                      onClick={(d) => d?.name && toggleFilterValue('categories', String(d.name))}
                    />
                    <Bar
                      dataKey="profit"
                      fill="#35D6E8"
                      radius={[4, 4, 0, 0]}
                      cursor="pointer"
                      onClick={(d) => d?.name && toggleFilterValue('categories', String(d.name))}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Segment Distribution"
              subtitle="Revenue share by customer tier (click to filter)"
            >
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={segmentData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      cursor="pointer"
                      onClick={(d) => d?.name && toggleFilterValue('segments', String(d.name))}
                    >
                      {segmentData.map((s, idx) => (
                        <Cell
                          key={s.name}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          opacity={filters.segments.length === 0 || filters.segments.includes(s.name) ? 1 : 0.25}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: ct.tooltipBg,
                        borderColor: ct.tooltipBorder,
                        color: ct.tooltipText,
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) => [formatCurrency(Number(val), 0), 'Revenue']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-2 text-xs">
                {segmentData.map((s, idx) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => toggleFilterValue('segments', s.name)}
                    className="flex items-center justify-between gap-2 text-left hover:text-[#4C8DFF] transition-colors truncate"
                  >
                    <span className="flex items-center gap-1.5 truncate text-slate-600 dark:text-slate-300">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                      {kpis.totalSales > 0 ? `${((s.value / kpis.totalSales) * 100).toFixed(0)}%` : '0%'}
                    </span>
                  </button>
                ))}
              </div>
            </ChartCard>
          </div>

          {/* Comparison Panel when region/category comparison mode is selected */}
          {comparisonMode !== 'previous_period' && (
            <ChartCard
              title={
                comparisonMode === 'region_vs_region'
                  ? 'Region vs Region Performance Matrix'
                  : 'Category vs Category Performance Matrix'
              }
              subtitle="Direct side-by-side revenue, profit, and margin comparison from the active dataset"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3 text-left font-medium">
                        {comparisonMode === 'region_vs_region' ? 'Region' : 'Category'}
                      </th>
                      <th className="py-2.5 px-3 text-right font-medium">Revenue</th>
                      <th className="py-2.5 px-3 text-right font-medium">Revenue Share</th>
                      <th className="py-2.5 px-3 text-right font-medium">Profit</th>
                      <th className="py-2.5 px-3 text-right font-medium">Margin %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {(comparisonMode === 'region_vs_region' ? regionData : categoryData).map((row) => (
                      <tr key={row.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{row.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatCurrency(row.sales, 0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {kpis.totalSales > 0 ? `${((row.sales / kpis.totalSales) * 100).toFixed(1)}%` : '0%'}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-mono tabular-nums ${row.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                          {formatCurrency(row.profit, 0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.margin.toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ChartCard>
          )}

          {/* Business Performance Summary */}
          <div className="bi-card rounded-xl p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Business Performance Summary
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Across <span className="font-mono tabular-nums font-medium">{kpis.totalOrders.toLocaleString()}</span> distinct orders,{' '}
                  <span className="font-semibold text-slate-900 dark:text-white">{topRegion?.name ?? '—'}</span> leads regional revenue at{' '}
                  <span className="font-mono tabular-nums">{topRegion ? formatCurrency(topRegion.sales, 0) : '$0'}</span>.{' '}
                  <span className="font-semibold text-slate-900 dark:text-white">{topCategory?.name ?? '—'}</span> delivers the strongest profit margin (
                  <span className="font-mono tabular-nums">{topCategory ? `${topCategory.margin.toFixed(1)}%` : '0%'}</span>), while{' '}
                  <span className="font-semibold text-slate-900 dark:text-white">{topSegment?.name ?? '—'}</span> accounts for the largest customer segment share.{' '}
                  {currentQuality.inconsistentRegions.length > 0 && (
                    <span>
                      Note: {currentQuality.inconsistentRegions.reduce((s, r) => s + r.count, 0).toLocaleString()} raw region spelling issues remain — open Data Quality Lab to standardize.
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setActivePage('quality')}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#4C8DFF] transition-colors whitespace-nowrap"
                >
                  Data Quality Lab
                </button>
                <button
                  type="button"
                  onClick={() => setActivePage('insights')}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  Full Insights
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
