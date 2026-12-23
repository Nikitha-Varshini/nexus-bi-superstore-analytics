import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBI } from '../context/BIContext';
import { CHART_COLORS, ChartCard, KPICard, PageHeader, useChartTheme } from '../components/ui/SharedUI';
import { formatCurrency, formatCurrencyCompact, formatPercent } from '../lib/formatters';

export const RegionalIntelligencePage: React.FC = () => {
  const { filteredRecords, theme, toggleFilterValue, filters } = useBI();
  const ct = useChartTheme(theme);

  const regionStats = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number; orders: Set<string>; customers: Set<string>; qty: number }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.region) || { sales: 0, profit: 0, orders: new Set(), customers: new Set(), qty: 0 };
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.orders.add(r.orderId);
      cur.customers.add(r.customerName);
      cur.qty += r.orderQuantity;
      map.set(r.region, cur);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({
        name,
        sales: Math.round(v.sales),
        profit: Math.round(v.profit),
        margin: v.sales !== 0 ? Number(((v.profit / v.sales) * 100).toFixed(2)) : 0,
        orders: v.orders.size,
        customers: v.customers.size,
        qty: v.qty,
      }))
      .sort((a, b) => b.sales - a.sales);
  }, [filteredRecords]);

  const topRegions = useMemo(() => regionStats.slice(0, 4).map((r) => r.name), [regionStats]);

  const regionalTrend = useMemo(() => {
    const map = new Map<string, Record<string, number | string>>();
    for (const r of filteredRecords) {
      if (!r.orderDate || !topRegions.includes(r.region)) continue;
      const ym = r.orderDate.slice(0, 4) + '-Q' + (Math.floor((Number(r.orderDate.slice(5, 7)) - 1) / 3) + 1);
      const cur = map.get(ym) || { period: ym };
      cur[r.region] = Math.round(Number(cur[r.region] || 0) + r.sales);
      map.set(ym, cur);
    }
    return Array.from(map.values()).sort((a, b) => String(a.period).localeCompare(String(b.period)));
  }, [filteredRecords, topRegions]);

  const provinceStats = useMemo(() => {
    const map = new Map<string, { region: string; sales: number; profit: number; orders: Set<string> }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.province) || { region: r.region, sales: 0, profit: 0, orders: new Set() };
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.orders.add(r.orderId);
      map.set(r.province, cur);
    }
    return Array.from(map.entries())
      .map(([province, v]) => ({
        province,
        region: v.region,
        sales: v.sales,
        profit: v.profit,
        margin: v.sales !== 0 ? v.profit / v.sales : 0,
        orders: v.orders.size,
      }))
      .sort((a, b) => b.sales - a.sales);
  }, [filteredRecords]);

  const leader = regionStats[0];
  const highestMargin = [...regionStats].sort((a, b) => b.margin - a.margin)[0];
  const lowestRegion = regionStats[regionStats.length - 1];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Regional Intelligence"
        subtitle="Geography-level revenue, net profit, profit margin, quarterly regional trends, and province breakdown. Click any region bar to cross-filter."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          label="Active Regions"
          value={String(regionStats.length)}
          sublabel={`${provinceStats.length} provinces/territories`}
          accent="blue"
        />
        <KPICard
          label="Top Revenue Region"
          value={leader?.name || '—'}
          sublabel={leader ? formatCurrencyCompact(leader.sales) : ''}
          accent="cyan"
        />
        <KPICard
          label="Highest Margin Region"
          value={highestMargin?.name || '—'}
          sublabel={highestMargin ? `${highestMargin.margin.toFixed(2)}% margin` : ''}
          accent="emerald"
        />
        <KPICard
          label="Smallest Revenue Region"
          value={lowestRegion?.name || '—'}
          sublabel={lowestRegion ? formatCurrencyCompact(lowestRegion.sales) : ''}
          accent="violet"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Sales & Profit by Region" subtitle="Click bars to filter active region">
          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={regionStats} margin={{ top: 8, right: 12, left: 0, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} interval={0} angle={-18} textAnchor="end" />
                <YAxis tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={58} />
                <Tooltip
                  contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                  formatter={(v: unknown, n: unknown) => [formatCurrency(Number(v), 0), n === 'sales' ? 'Sales' : 'Profit']}
                />
                <Bar dataKey="sales" fill="#4C8DFF" radius={[4, 4, 0, 0]} cursor="pointer" onClick={(d) => d?.name && toggleFilterValue('regions', String(d.name))} />
                <Bar dataKey="profit" fill="#10B981" radius={[4, 4, 0, 0]} cursor="pointer" onClick={(d) => d?.name && toggleFilterValue('regions', String(d.name))} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Regional Profit Margin %" subtitle="Net margin efficiency (SUM Profit / SUM Sales)">
          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={[...regionStats].sort((a, b) => b.margin - a.margin)} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => `${v}%`} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={118} />
                <Tooltip
                  contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                  formatter={(v: unknown) => [`${Number(v).toFixed(2)}%`, 'Profit Margin']}
                />
                <Bar dataKey="margin" radius={[0, 4, 4, 0]}>
                  {[...regionStats].sort((a, b) => b.margin - a.margin).map((r) => (
                    <Cell key={r.name} fill={r.margin >= 10 ? '#10B981' : r.margin >= 5 ? '#35D6E8' : '#F87171'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <ChartCard title="Quarterly Sales Trends — Top 4 Regions" subtitle="Comparing trajectory across the largest regional territories">
        <div className="h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={regionalTrend} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
              <XAxis dataKey="period" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={18} />
              <YAxis tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={58} />
              <Tooltip
                contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                formatter={(v: unknown, n: unknown) => [formatCurrency(Number(v), 0), String(n)]}
              />
              {topRegions.map((reg, idx) => (
                <Line key={reg} type="monotone" dataKey={reg} stroke={CHART_COLORS[idx]} strokeWidth={2} dot={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Regional Performance Table" subtitle="Click any row to toggle region filter">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 px-3 text-left font-medium">Region</th>
                  <th className="py-2 px-3 text-right font-medium">Orders</th>
                  <th className="py-2 px-3 text-right font-medium">Customers</th>
                  <th className="py-2 px-3 text-right font-medium">Sales</th>
                  <th className="py-2 px-3 text-right font-medium">Profit</th>
                  <th className="py-2 px-3 text-right font-medium">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {regionStats.map((r) => {
                  const active = filters.regions.includes(r.name);
                  return (
                    <tr
                      key={r.name}
                      onClick={() => toggleFilterValue('regions', r.name)}
                      className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 ${active ? 'bg-[#4C8DFF]/10' : ''}`}
                    >
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{r.name}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{r.orders}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{r.customers}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatCurrency(r.sales, 0)}</td>
                      <td className={`py-2.5 px-3 text-right font-mono tabular-nums ${r.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {formatCurrency(r.profit, 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">{r.margin.toFixed(2)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </ChartCard>

        <ChartCard title="Province & Territory Breakdown" subtitle="Detailed sub-regional revenue performance">
          <div className="overflow-x-auto max-h-[320px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white dark:bg-[#10192B]">
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 px-3 text-left font-medium">Province</th>
                  <th className="py-2 px-3 text-left font-medium">Region</th>
                  <th className="py-2 px-3 text-right font-medium">Sales</th>
                  <th className="py-2 px-3 text-right font-medium">Profit</th>
                  <th className="py-2 px-3 text-right font-medium">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {provinceStats.map((p) => (
                  <tr key={p.province} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                    <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">{p.province}</td>
                    <td className="py-2 px-3 text-slate-500 dark:text-slate-400">{p.region}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatCurrency(p.sales, 0)}</td>
                    <td className={`py-2 px-3 text-right font-mono tabular-nums ${p.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {formatCurrency(p.profit, 0)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">{formatPercent(p.margin, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      </div>
    </div>
  );
};
