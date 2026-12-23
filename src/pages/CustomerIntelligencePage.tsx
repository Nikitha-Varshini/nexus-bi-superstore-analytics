import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Search, X } from 'lucide-react';
import { useBI } from '../context/BIContext';
import { CHART_COLORS, ChartCard, KPICard, PageHeader, useChartTheme } from '../components/ui/SharedUI';
import { formatCurrency, formatCurrencyCompact, formatDateShort, formatNumber, formatPercent } from '../lib/formatters';

export const CustomerIntelligencePage: React.FC = () => {
  const {
    filteredRecords,
    kpis,
    theme,
    selectedCustomerName,
    openCustomerProfile,
    closeCustomerProfile,
  } = useBI();
  const ct = useChartTheme(theme);
  const [custSearch, setCustSearch] = useState('');

  const customerSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        customerId: string;
        name: string;
        sales: number;
        profit: number;
        qty: number;
        orders: Set<string>;
        regions: Map<string, number>;
        segments: Map<string, number>;
      }
    >();
    for (const r of filteredRecords) {
      let cur = map.get(r.customerName);
      if (!cur) {
        cur = {
          customerId: r.customerId,
          name: r.customerName,
          sales: 0,
          profit: 0,
          qty: 0,
          orders: new Set(),
          regions: new Map(),
          segments: new Map(),
        };
        map.set(r.customerName, cur);
      }
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.qty += r.orderQuantity;
      cur.orders.add(r.orderId);
      cur.regions.set(r.region, (cur.regions.get(r.region) || 0) + 1);
      cur.segments.set(r.customerSegment, (cur.segments.get(r.customerSegment) || 0) + 1);
    }

    const pickTop = (m: Map<string, number>) => {
      let k = '', max = -1;
      m.forEach((v, key) => { if (v > max) { max = v; k = key; } });
      return k;
    };

    return Array.from(map.values())
      .map((c) => ({
        customerId: c.customerId,
        name: c.name,
        primaryRegion: pickTop(c.regions),
        primarySegment: pickTop(c.segments),
        orders: c.orders.size,
        qty: c.qty,
        sales: c.sales,
        profit: c.profit,
        margin: c.sales !== 0 ? c.profit / c.sales : 0,
        sharePct: kpis.totalSales > 0 ? (c.sales / kpis.totalSales) * 100 : 0,
      }))
      .sort((a, b) => b.sales - a.sales);
  }, [filteredRecords, kpis.totalSales]);

  const filteredList = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    if (!q) return customerSummaries;
    return customerSummaries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.customerId.toLowerCase().includes(q) ||
        c.primaryRegion.toLowerCase().includes(q) ||
        c.primarySegment.toLowerCase().includes(q)
    );
  }, [customerSummaries, custSearch]);

  const segmentStats = useMemo(() => {
    const map = new Map<string, { sales: number; profit: number; customers: Set<string> }>();
    for (const r of filteredRecords) {
      const cur = map.get(r.customerSegment) || { sales: 0, profit: 0, customers: new Set() };
      cur.sales += r.sales;
      cur.profit += r.profit;
      cur.customers.add(r.customerName);
      map.set(r.customerSegment, cur);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({
        name,
        sales: Math.round(v.sales),
        profit: Math.round(v.profit),
        customers: v.customers.size,
      }))
      .sort((a, b) => b.sales - a.sales);
  }, [filteredRecords]);

  const regionalCustDist = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const r of filteredRecords) {
      const s = map.get(r.region) || new Set();
      s.add(r.customerName);
      map.set(r.region, s);
    }
    return Array.from(map.entries())
      .map(([name, set]) => ({ name, customers: set.size }))
      .sort((a, b) => b.customers - a.customers);
  }, [filteredRecords]);

  const top10Chart = useMemo(
    () => customerSummaries.slice(0, 10).map((c) => ({ name: c.name, sales: Math.round(c.sales), profit: Math.round(c.profit) })),
    [customerSummaries]
  );

  const selectedCustomerRecords = useMemo(
    () =>
      selectedCustomerName
        ? filteredRecords.filter((r) => r.customerName === selectedCustomerName)
        : [],
    [filteredRecords, selectedCustomerName]
  );
  const selectedSummary = useMemo(
    () => customerSummaries.find((c) => c.name === selectedCustomerName) || null,
    [customerSummaries, selectedCustomerName]
  );

  const top10Share = customerSummaries.slice(0, 10).reduce((s, c) => s + c.sharePct, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Intelligence"
        subtitle="Click any customer row to open a detailed profile with full order history, revenue contribution, and profitability."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard label="Total Customers" value={formatNumber(customerSummaries.length)} sublabel="Distinct accounts" accent="blue" />
        <KPICard
          label="Avg Revenue / Customer"
          value={formatCurrency(customerSummaries.length > 0 ? kpis.totalSales / customerSummaries.length : 0, 0)}
          sublabel="Portfolio average"
          accent="cyan"
        />
        <KPICard
          label="Top Account"
          value={customerSummaries[0]?.name || '—'}
          sublabel={customerSummaries[0] ? formatCurrencyCompact(customerSummaries[0].sales) : ''}
          accent="emerald"
        />
        <KPICard
          label="Top 10 Concentration"
          value={`${top10Share.toFixed(1)}%`}
          sublabel="Share of total revenue"
          accent="violet"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <ChartCard title="Top 10 Customers by Revenue" subtitle="Highest-value accounts in active filter" className="lg:col-span-2">
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top10Chart} layout="vertical" margin={{ top: 4, right: 20, left: 6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => formatCurrencyCompact(v)} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={132} />
                <Tooltip
                  contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                  formatter={(v: unknown) => [formatCurrency(Number(v), 0), 'Revenue']}
                />
                <Bar
                  dataKey="sales"
                  fill="#4C8DFF"
                  radius={[0, 4, 4, 0]}
                  cursor="pointer"
                  onClick={(d) => d?.name && openCustomerProfile(String(d.name))}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Segment Distribution" subtitle="Revenue split by customer segment">
          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={segmentStats} dataKey="sales" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2}>
                  {segmentStats.map((s, idx) => (
                    <Cell key={s.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                  formatter={(v: unknown) => [formatCurrency(Number(v), 0), 'Revenue']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 mt-2 text-xs">
            {segmentStats.map((s, idx) => (
              <div key={s.name} className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                  {s.name}
                </span>
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {formatCurrencyCompact(s.sales)}
                </span>
              </div>
            ))}
          </div>
        </ChartCard>
      </div>

      <ChartCard title="Regional Customer Distribution" subtitle="Unique active purchasing accounts per region">
        <div className="h-[230px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={regionalCustDist} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
              <XAxis dataKey="name" tick={{ fill: ct.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
              <Tooltip
                contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
              />
              <Bar dataKey="customers" fill="#35D6E8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* Interactive Customer Directory */}
      <ChartCard
        title="Customer Directory"
        subtitle={`Click any row to inspect transaction history (${filteredList.length} accounts)`}
        actions={
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={custSearch}
              onChange={(e) => setCustSearch(e.target.value)}
              placeholder="Find customer..."
              className="h-8 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1221] text-xs w-48 focus:outline-none focus:ring-2 focus:ring-[#4C8DFF]"
            />
          </div>
        }
      >
        <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white dark:bg-[#10192B]">
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 px-3 text-left font-medium">Customer ID</th>
                <th className="py-2 px-3 text-left font-medium">Customer Name</th>
                <th className="py-2 px-3 text-left font-medium">Primary Region</th>
                <th className="py-2 px-3 text-left font-medium">Segment</th>
                <th className="py-2 px-3 text-right font-medium">Orders</th>
                <th className="py-2 px-3 text-right font-medium">Revenue</th>
                <th className="py-2 px-3 text-right font-medium">Profit</th>
                <th className="py-2 px-3 text-right font-medium">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredList.slice(0, 100).map((c) => (
                <tr
                  key={c.customerId}
                  onClick={() => openCustomerProfile(c.name)}
                  className="cursor-pointer hover:bg-[#4C8DFF]/8 transition-colors"
                >
                  <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400">{c.customerId}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{c.name}</td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{c.primaryRegion}</td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{c.primarySegment}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">{c.orders}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatCurrency(c.sales, 0)}</td>
                  <td className={`py-2.5 px-3 text-right font-mono tabular-nums ${c.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {formatCurrency(c.profit, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">{c.sharePct.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      {/* Customer Profile Drill-Through Drawer */}
      {selectedCustomerName && selectedSummary && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]" onClick={closeCustomerProfile} />
          <aside className="relative z-10 w-full max-w-xl h-full bg-white dark:bg-[#0D1526] border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-slate-500">{selectedSummary.customerId}</div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{selectedSummary.name}</h2>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedSummary.primaryRegion} · {selectedSummary.primarySegment}
                </div>
              </div>
              <button
                type="button"
                onClick={closeCustomerProfile}
                aria-label="Close customer profile"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <div className="text-slate-500">Orders</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {selectedSummary.orders}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Revenue</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {formatCurrencyCompact(selectedSummary.sales)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Profit</div>
                <div className={`text-base font-semibold font-mono tabular-nums mt-0.5 ${selectedSummary.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {formatCurrencyCompact(selectedSummary.profit)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Margin</div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {formatPercent(selectedSummary.margin, 1)}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                Order Line History ({selectedCustomerRecords.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {selectedCustomerRecords.map((rec) => (
                  <div key={`${rec.rowId}-${rec.orderId}`} className="py-3 text-xs flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-white truncate">{rec.productName}</div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                        Order #{rec.orderId} · {formatDateShort(rec.orderDate)} · {rec.productCategory} · {rec.region}
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div className="text-slate-900 dark:text-white font-medium">{formatCurrency(rec.sales, 2)}</div>
                      <div className={rec.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                        {formatCurrency(rec.profit, 2)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
