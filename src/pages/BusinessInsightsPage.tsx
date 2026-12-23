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
import { Download } from 'lucide-react';
import { useBI } from '../context/BIContext';
import { ChartCard, EmptyState, PageHeader, useChartTheme } from '../components/ui/SharedUI';
import { computeBusinessInsights } from '../lib/dataEngine';
import { generateTaskPdfBlob } from '../lib/exporters';
import { downloadBlob, formatCurrency } from '../lib/formatters';

export const BusinessInsightsPage: React.FC = () => {
  const { filteredRecords, rawQuality, currentQuality, meta, theme, resetFilters, showToast } = useBI();
  const ct = useChartTheme(theme);

  const insights = useMemo(() => computeBusinessInsights(filteredRecords), [filteredRecords]);

  const handleDownloadPdf = () => {
    const blob = generateTaskPdfBlob('task1', filteredRecords, rawQuality, currentQuality, meta);
    downloadBlob(blob, 'task1_business_insights_report.pdf');
    showToast('Downloaded task1_business_insights_report.pdf');
  };

  if (filteredRecords.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Business Insights Studio" subtitle="Calculated answers derived directly from the active dataset." />
        <EmptyState
          title="No records available for insights"
          description="Clear active filters to calculate evidence-backed insights across the Superstore dataset."
          actionLabel="Reset Filters"
          onAction={resetFilters}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Insights Studio"
        subtitle="Five core business questions calculated live from your filtered dataset. Observed metrics and statistical evidence are explicitly separated from interpretive explanations."
        actions={
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="h-9 px-3.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Insights PDF
          </button>
        }
      />

      <div className="space-y-5">
        {insights.map((ins) => (
          <section key={ins.id} className="bi-card rounded-xl p-6">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left Narrative Column */}
              <div className="xl:col-span-7 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-[#4C8DFF] mb-1">
                      Question {ins.questionNumber} of 5
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                      {ins.question}
                    </h2>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                      {ins.supportingMetric}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {ins.secondaryMetric}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 text-xs leading-relaxed">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">Observed Finding: </span>
                    <span className="text-slate-700 dark:text-slate-200">{ins.finding}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">Supporting Evidence: </span>
                    <span className="text-slate-600 dark:text-slate-300">{ins.observedEvidence}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">Possible Explanation (Interpretive): </span>
                    <span className="text-slate-500 dark:text-slate-400">{ins.possibleExplanation}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">Recommended Action: </span>
                    <span className="text-slate-700 dark:text-slate-200">{ins.recommendation}</span>
                  </div>
                </div>
              </div>

              {/* Right Visualization Column */}
              <div className="xl:col-span-5 h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {ins.chartType === 'seasonality' ? (
                    <LineChart data={ins.chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={(v) => `$${(Number(v) / 1000).toFixed(0)}K`} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={52} />
                      <Tooltip
                        contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                        formatter={(v: unknown) => [formatCurrency(Number(v), 0), 'Sales']}
                      />
                      <Line type="monotone" dataKey="sales" stroke="#4C8DFF" strokeWidth={2.2} dot={{ r: 3, fill: '#35D6E8' }} />
                    </LineChart>
                  ) : ins.chartType === 'margin' ? (
                    <BarChart data={ins.chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={(v) => `${v}%`} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
                      <Tooltip
                        contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                        formatter={(v: unknown) => [`${v}%`, 'Profit Margin']}
                      />
                      <Bar dataKey="margin" fill="#35D6E8" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  ) : ins.chartType === 'discount' ? (
                    <BarChart data={ins.chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={(v) => `$${v}`} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={48} />
                      <Tooltip
                        contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                        formatter={(v: unknown) => [formatCurrency(Number(v), 2), 'Avg Profit']}
                      />
                      <Bar dataKey="avgProfit" radius={[4, 4, 0, 0]}>
                        {ins.chartData.map((row, idx) => (
                          <Cell key={idx} fill={Number(row.avgProfit) >= 0 ? '#10B981' : '#F87171'} />
                        ))}
                      </Bar>
                    </BarChart>
                  ) : (
                    <BarChart data={ins.chartData} margin={{ top: 10, right: 12, left: 0, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: ct.axis, fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => (String(v).length > 12 ? `${String(v).slice(0, 10)}…` : String(v))}
                      />
                      <YAxis tickFormatter={(v) => `$${(Number(v) / 1000000).toFixed(1)}M`} tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={52} />
                      <Tooltip
                        contentStyle={{ backgroundColor: ct.tooltipBg, borderColor: ct.tooltipBorder, color: ct.tooltipText, borderRadius: '10px', fontSize: '12px' }}
                        formatter={(v: unknown, n: unknown) => [formatCurrency(Number(v), 0), n === 'sales' ? 'Sales' : 'Profit']}
                      />
                      <Bar dataKey="sales" fill="#4C8DFF" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="profit" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        ))}
      </div>

      <ChartCard
        title="Methodology Note"
        subtitle="Auditability standard for executive reporting"
      >
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-4xl">
          Every numerical claim above is computed dynamically on <span className="font-mono tabular-nums font-medium">{filteredRecords.length.toLocaleString()}</span> records from{' '}
          <span className="font-medium">{meta.name}</span>. Negative-profit transactions are included in all margin, discount, and regional aggregations so losses are never masked.
          Qualitative business explanations are labeled explicitly as interpretive hypotheses rather than observed statistical facts.
        </p>
      </ChartCard>
    </div>
  );
};
