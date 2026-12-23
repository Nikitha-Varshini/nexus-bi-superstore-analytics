import React, { useMemo, useRef, useState } from 'react';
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
  ArrowUpDown,
  Columns3,
  Download,
  Upload,
} from 'lucide-react';
import { useBI } from '../context/BIContext';
import { ChartCard, PageHeader, useChartTheme } from '../components/ui/SharedUI';
import { profileColumn } from '../lib/dataEngine';
import { rawRowsToCsv } from '../lib/exporters';
import { downloadText } from '../lib/formatters';

export const DataExplorerPage: React.FC = () => {
  const { currentRows, headers, meta, theme, uploadCustomCsv, showToast } = useBI();
  const ct = useChartTheme(theme);
  const fileRef = useRef<HTMLInputElement>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [columnFilterCol, setColumnFilterCol] = useState('');
  const [columnFilterVal, setColumnFilterVal] = useState('');
  const [sortCol, setSortCol] = useState<string>(headers[0] || '');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [showColMenu, setShowColMenu] = useState(false);
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(() => {
    // Keep table scannable initially by hiding secondary packaging/margin fields
    return new Set(['Product Container', 'Unit Price', 'Shipping Cost', 'Product Base Margin', 'Order Priority']);
  });
  const [selectedProfileCol, setSelectedProfileCol] = useState<string>('Sales');

  const visibleHeaders = useMemo(
    () => headers.filter((h) => !hiddenCols.has(h)),
    [headers, hiddenCols]
  );

  const processedRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const cf = columnFilterVal.trim().toLowerCase();
    let list = currentRows;
    if (q) {
      list = list.filter((row) =>
        headers.some((h) => String(row[h] ?? '').toLowerCase().includes(q))
      );
    }
    if (columnFilterCol && cf) {
      list = list.filter((row) =>
        String(row[columnFilterCol] ?? '').toLowerCase().includes(cf)
      );
    }
    if (sortCol) {
      list = [...list].sort((a, b) => {
        const av = a[sortCol] ?? '';
        const bv = b[sortCol] ?? '';
        const an = Number(av);
        const bn = Number(bv);
        let cmp = 0;
        if (av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn)) {
          cmp = an - bn;
        } else {
          cmp = String(av).localeCompare(String(bv));
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return list;
  }, [currentRows, headers, searchTerm, columnFilterCol, columnFilterVal, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(processedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = processedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const activeProfileCol = headers.includes(selectedProfileCol) ? selectedProfileCol : headers[0] || '';
  const profile = useMemo(
    () => (activeProfileCol ? profileColumn(currentRows, activeProfileCol) : null),
    [currentRows, activeProfileCol]
  );

  const toggleSort = (col: string) => {
    if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  const toggleColVisibility = (col: string) => {
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(col)) next.delete(col);
      else if (headers.length - next.size > 2) next.add(col);
      return next;
    });
  };

  const handleDownloadFiltered = () => {
    const csv = rawRowsToCsv(processedRows, headers);
    downloadText(csv, 'filtered_superstore_data.csv', 'text/csv;charset=utf-8');
    showToast(`Exported ${processedRows.length.toLocaleString()} rows to CSV.`);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      await uploadCustomCsv(f);
      setPage(1);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleUpload} />
      <PageHeader
        title="Data Explorer"
        subtitle={`${meta.name} · ${currentRows.length.toLocaleString()} total rows · ${headers.length} columns · Source: ${meta.source}`}
        actions={
          <>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#4C8DFF] transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadFiltered}
              className="h-9 px-3.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download Filtered CSV
            </button>
          </>
        }
      />

      {/* Column Profile & Distribution Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <ChartCard
          title="Column Profile Panel"
          subtitle="Select any column to inspect data type, nulls, uniques, and summary stats"
          className="lg:col-span-1"
          actions={
            <select
              aria-label="Inspect column"
              value={activeProfileCol}
              onChange={(e) => setSelectedProfileCol(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1221] text-xs text-slate-900 dark:text-slate-100 max-w-[160px]"
            >
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          }
        >
          {profile && (
            <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs pt-1">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Data Type</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-0.5 capitalize">
                  {profile.dataType}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Missing Values</div>
                <div className={`font-mono tabular-nums font-semibold mt-0.5 ${profile.missingCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {profile.missingCount.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Unique Values</div>
                <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                  {profile.uniqueCount.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Completeness</div>
                <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                  {profile.totalCount > 0
                    ? `${(((profile.totalCount - profile.missingCount) / profile.totalCount) * 100).toFixed(2)}%`
                    : '—'}
                </div>
              </div>
              {profile.min !== undefined && (
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Minimum</div>
                  <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {profile.min}
                  </div>
                </div>
              )}
              {profile.max !== undefined && (
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Maximum</div>
                  <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {profile.max}
                  </div>
                </div>
              )}
              {profile.mean !== undefined && (
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Average (Mean)</div>
                  <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {profile.mean}
                  </div>
                </div>
              )}
              {profile.median !== undefined && (
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Median</div>
                  <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                    {profile.median}
                  </div>
                </div>
              )}
            </div>
          )}
        </ChartCard>

        <ChartCard
          title={`Distribution: ${activeProfileCol}`}
          subtitle={
            profile?.dataType === 'number'
              ? 'Histogram frequency across 8 equal-width value bins'
              : profile?.dataType === 'date'
              ? 'Record volume grouped by calendar year'
              : 'Top 8 most frequent categorical values'
          }
          className="lg:col-span-2"
        >
          <div className="h-[195px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={profile?.histogram || []} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: ct.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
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
                <Bar dataKey="count" fill="#4C8DFF" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Table Toolbar & Grid */}
      <div className="bi-card rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Search all columns..."
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1221] text-xs w-56 focus:outline-none focus:ring-2 focus:ring-[#4C8DFF]"
            />
            <select
              aria-label="Filter specific column"
              value={columnFilterCol}
              onChange={(e) => {
                setColumnFilterCol(e.target.value);
                setPage(1);
              }}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1221] text-xs"
            >
              <option value="">Column filter...</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
            {columnFilterCol && (
              <input
                type="text"
                value={columnFilterVal}
                onChange={(e) => {
                  setColumnFilterVal(e.target.value);
                  setPage(1);
                }}
                placeholder={`Filter ${columnFilterCol}...`}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1221] text-xs w-44 focus:outline-none focus:ring-2 focus:ring-[#4C8DFF]"
              />
            )}
          </div>

          <div className="flex items-center gap-3 relative">
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {processedRows.length.toLocaleString()} rows
            </span>
            <button
              type="button"
              onClick={() => setShowColMenu((v) => !v)}
              className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              <Columns3 className="w-3.5 h-3.5" />
              Columns ({visibleHeaders.length}/{headers.length})
            </button>
            {showColMenu && (
              <div className="absolute right-0 top-11 z-30 w-60 max-h-72 overflow-y-auto rounded-xl bg-white dark:bg-[#10192B] border border-slate-200 dark:border-slate-700 shadow-xl p-2 space-y-0.5">
                {headers.map((h) => {
                  const checked = !hiddenCols.has(h);
                  return (
                    <label
                      key={h}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleColVisibility(h)}
                        className="accent-[#4C8DFF]"
                      />
                      <span className="truncate">{h}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#0D1526] border-b border-slate-200 dark:border-slate-800">
                {visibleHeaders.map((col) => (
                  <th key={col} className="text-left font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort(col)}
                      className="w-full flex items-center gap-1.5 px-3.5 py-2.5 hover:text-[#4C8DFF] transition-colors"
                    >
                      <span>{col}</span>
                      <ArrowUpDown className={`w-3 h-3 shrink-0 ${sortCol === col ? 'text-[#4C8DFF]' : 'opacity-40'}`} />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {pageRows.map((row, rIdx) => (
                <tr key={`${safePage}-${rIdx}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35">
                  {visibleHeaders.map((col) => {
                    const val = row[col] ?? '';
                    const isNum = ['Sales', 'Profit', 'Discount', 'Order Quantity', 'Shipping Cost', 'Unit Price', 'Row ID', 'Product Base Margin'].includes(col);
                    const isNegProfit = col === 'Profit' && Number(val) < 0;
                    const isBlank = val.trim() === '';
                    return (
                      <td
                        key={col}
                        onClick={() => setSelectedProfileCol(col)}
                        className={`px-3.5 py-2.5 whitespace-nowrap max-w-[260px] truncate cursor-pointer ${
                          isNum ? 'text-right font-mono tabular-nums' : 'text-left'
                        } ${
                          isNegProfit
                            ? 'text-rose-600 dark:text-rose-400'
                            : isBlank
                            ? 'text-amber-500 italic'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                        title={val}
                      >
                        {isBlank ? '(blank)' : val}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>Rows per page</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1221]"
            >
              {[15, 20, 50, 100].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 tabular-nums">
            <span>
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Schema Overview */}
      <ChartCard title="Dataset Schema Summary" subtitle="All columns detected in the active CSV dataset">
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
          {headers.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setSelectedProfileCol(h)}
              className={`hover:text-[#4C8DFF] transition-colors ${activeProfileCol === h ? 'text-[#4C8DFF] font-semibold underline underline-offset-4' : ''}`}
            >
              {h}
            </button>
          ))}
        </div>
      </ChartCard>
    </div>
  );
};
