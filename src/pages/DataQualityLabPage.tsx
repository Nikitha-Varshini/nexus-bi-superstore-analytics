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
import {
  CheckCircle2,
  Download,
  Eye,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { useBI } from '../context/BIContext';
import { ChartCard, KPICard, PageHeader, useChartTheme } from '../components/ui/SharedUI';
import {
  CLEANING_ACTIONS,
  previewCleaningAction,
  type CleaningActionPreview,
} from '../lib/cleaningEngine';
import type { CleaningActionId } from '../types/bi';
import { downloadCleanedExcel, rawRowsToCsv } from '../lib/exporters';
import { downloadText } from '../lib/formatters';

export const DataQualityLabPage: React.FC = () => {
  const {
    currentRows,
    headers,
    records,
    meta,
    theme,
    rawQuality,
    currentQuality,
    cleaningHistory,
    applyCleaningAction,
    undoLastCleaning,
    resetDatasetToOriginal,
    showToast,
  } = useBI();

  const ct = useChartTheme(theme);
  const [previewData, setPreviewData] = useState<CleaningActionPreview | null>(null);

  const beforeAfterChart = useMemo(
    () => [
      {
        metric: 'Blank Cells',
        Before: rawQuality.blankCells,
        After: currentQuality.blankCells,
      },
      {
        metric: 'Region Typos',
        Before: rawQuality.inconsistentRegions.reduce((s, r) => s + r.count, 0),
        After: currentQuality.inconsistentRegions.reduce((s, r) => s + r.count, 0),
      },
      {
        metric: 'Duplicates',
        Before: rawQuality.duplicateRows,
        After: currentQuality.duplicateRows,
      },
      {
        metric: 'Bad Dates',
        Before: rawQuality.invalidDates.reduce((s, r) => s + r.count, 0),
        After: currentQuality.invalidDates.reduce((s, r) => s + r.count, 0),
      },
      {
        metric: 'Bad Numbers',
        Before: rawQuality.invalidNumerics.reduce((s, r) => s + r.count, 0),
        After: currentQuality.invalidNumerics.reduce((s, r) => s + r.count, 0),
      },
    ],
    [rawQuality, currentQuality]
  );

  const handlePreview = (actionId: CleaningActionId) => {
    const prev = previewCleaningAction(currentRows, headers, actionId);
    setPreviewData(prev);
  };

  const handleApplyPreview = () => {
    if (!previewData) return;
    applyCleaningAction(previewData.actionId);
    setPreviewData(null);
  };

  const handleExportCsv = () => {
    downloadText(rawRowsToCsv(currentRows, headers), 'cleaned_superstore_sales.csv', 'text/csv;charset=utf-8');
    showToast('Downloaded cleaned_superstore_sales.csv');
  };

  const handleExportXlsx = () => {
    downloadCleanedExcel(records, rawQuality, currentQuality, meta);
    showToast('Downloaded cleaned_sales_data.xlsx');
  };

  const scoreDelta = currentQuality.qualityScore - rawQuality.qualityScore;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data Quality Lab"
        subtitle="Audit, preview, clean, and export data while always preserving an untouched snapshot of the original raw CSV. Valid negative-profit records are never deleted."
        actions={
          <>
            <button
              type="button"
              disabled={cleaningHistory.length === 0}
              onClick={undoLastCleaning}
              className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:border-[#4C8DFF] transition-colors whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              disabled={cleaningHistory.length === 0}
              onClick={resetDatasetToOriginal}
              className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:border-rose-400 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Original
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-[#4C8DFF] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportXlsx}
              className="h-9 px-3.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              cleaned_sales_data.xlsx
            </button>
          </>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KPICard
          label="Quality Score"
          value={`${currentQuality.qualityScore.toFixed(1)} / 100`}
          delta={scoreDelta !== 0 ? scoreDelta : null}
          deltaUnit="pts"
          sublabel={`Raw baseline: ${rawQuality.qualityScore.toFixed(1)}`}
          accent="blue"
          tooltip="Weighted score penalizing blank cells, duplicates, misspelled regions, invalid dates, and malformed numbers."
        />
        <KPICard
          label="Valid Records"
          value={currentQuality.validRows.toLocaleString()}
          sublabel={`of ${currentQuality.totalRows.toLocaleString()} rows`}
          accent="emerald"
          tooltip="Records passing every completeness, date, numeric, and naming check."
        />
        <KPICard
          label="Problematic Records"
          value={currentQuality.problematicRows.toLocaleString()}
          sublabel={currentQuality.problematicRows === 0 ? 'All checks clean' : 'Actionable issues'}
          accent="amber"
          tooltip="Rows containing at least one blank cell, duplicate signature, invalid date/number, or misspelled region."
        />
        <KPICard
          label="Blank Cells"
          value={currentQuality.blankCells.toLocaleString()}
          sublabel={`${currentQuality.missingValues.map((m) => m.column).join(', ') || 'None detected'}`}
          accent="cyan"
        />
        <KPICard
          label="Negative Profit Lines"
          value={currentQuality.negativeProfitCount.toLocaleString()}
          sublabel="Preserved (valid losses)"
          accent="violet"
          tooltip="Valid commercial loss transactions. Never removed during data cleaning."
        />
      </div>

      {/* Preview Before Apply Banner */}
      {previewData && (
        <div className="bi-card rounded-xl p-5 border border-[#4C8DFF]/50 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Preview: {previewData.label}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {previewData.description} · Will modify{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                  {previewData.affectedCells.toLocaleString()}
                </span>{' '}
                cells across{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                  {previewData.affectedRows.toLocaleString()}
                </span>{' '}
                rows.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                className="px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={previewData.affectedCells === 0 && previewData.affectedRows === 0}
                onClick={handleApplyPreview}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] disabled:opacity-40"
              >
                Apply Changes
              </button>
            </div>
          </div>

          {previewData.sampleChanges.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Row</th>
                    <th className="py-2 px-3 text-left font-medium">Column</th>
                    <th className="py-2 px-3 text-left font-medium">Before</th>
                    <th className="py-2 px-3 text-left font-medium">After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {previewData.sampleChanges.map((ch, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 px-3 font-mono tabular-nums text-slate-500">{ch.row}</td>
                      <td className="py-1.5 px-3 font-medium text-slate-700 dark:text-slate-300">{ch.column}</td>
                      <td className="py-1.5 px-3 font-mono text-rose-600 dark:text-rose-400">{ch.before}</td>
                      <td className="py-1.5 px-3 font-mono text-emerald-600 dark:text-emerald-400">{ch.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">
              No changes needed — this check is already clean.
            </p>
          )}
        </div>
      )}

      {/* Interactive Actions & Before/After Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <ChartCard
          title="Interactive Cleaning Actions"
          subtitle="Preview exact cell diffs before applying changes"
          className="xl:col-span-3"
        >
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {CLEANING_ACTIONS.map((action) => {
              const p = previewCleaningAction(currentRows, headers, action.id);
              const isClean = p.affectedCells === 0 && p.affectedRows === 0;
              return (
                <div key={action.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-900 dark:text-white">
                        {action.label}
                      </span>
                      {isClean && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {action.short} ·{' '}
                      <span className="font-mono tabular-nums">
                        {isClean ? '0 issues remaining' : `${p.affectedRows.toLocaleString()} rows affected`}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePreview(action.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#4C8DFF] inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </button>
                    <button
                      type="button"
                      disabled={isClean}
                      onClick={() => applyCleaningAction(action.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] disabled:opacity-35 transition-colors"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </ChartCard>

        <ChartCard
          title="Before vs After Cleaning"
          subtitle="Live defect counts compared against the untouched raw snapshot"
          className="xl:col-span-2"
        >
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={beforeAfterChart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                <XAxis dataKey="metric" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: ct.tooltipBg,
                    borderColor: ct.tooltipBorder,
                    color: ct.tooltipText,
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Before" fill="#F87171" radius={[4, 4, 0, 0]} />
                <Bar dataKey="After" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {meta.encodingNote}
          </p>
        </ChartCard>
      </div>

      {/* Diagnostic Audit & Cleaning History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="IQR Numeric Outlier Inspection"
          subtitle="Values outside Q1 − 1.5×IQR or Q3 + 1.5×IQR (kept for analytical fidelity)"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 px-3 text-left font-medium">Column</th>
                  <th className="py-2 px-3 text-right font-medium">Lower Fence</th>
                  <th className="py-2 px-3 text-right font-medium">Upper Fence</th>
                  <th className="py-2 px-3 text-right font-medium">Outliers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {currentQuality.outliers.map((o) => (
                  <tr key={o.column}>
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{o.column}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {o.lowerBound}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {o.upperBound}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {o.count.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {currentQuality.inconsistentRegions.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="font-semibold text-slate-900 dark:text-white mb-1">
                Detected Region Spelling Inconsistencies
              </div>
              {currentQuality.inconsistentRegions.map((reg) => (
                <div key={reg.raw} className="text-slate-600 dark:text-slate-400 font-mono">
                  &ldquo;{reg.raw}&rdquo; → &ldquo;{reg.suggested}&rdquo; ({reg.count.toLocaleString()} rows)
                </div>
              ))}
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="Cleaning History & Undo Log"
          subtitle="Every applied transformation stores a reversible snapshot"
        >
          {cleaningHistory.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6">
              No cleaning operations applied yet. Raw original snapshot is active and untouched.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-60 overflow-y-auto">
              {cleaningHistory.map((h) => (
                <div key={h.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">{h.label}</div>
                    <div className="text-slate-500 dark:text-slate-400">{h.details}</div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">{h.timestamp}</span>
                </div>
              ))}
            </div>
          )}
        </ChartCard>
      </div>
    </div>
  );
};
