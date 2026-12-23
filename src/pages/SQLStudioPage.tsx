import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Play,
  Table,
  Trash2,
} from 'lucide-react';
import { useBI } from '../context/BIContext';
import { ChartCard, PageHeader } from '../components/ui/SharedUI';
import {
  DATABASE_SCHEMA_DOCS,
  runSqliteQuery,
  SQL_PRESETS,
  type SQLQueryResult,
} from '../lib/sqliteEngine';
import type { SQLHistoryEntry, SQLQueryPreset } from '../types/bi';
import { buildAdvancedJoinsSql, buildSalesAnalysisSql } from '../lib/exporters';
import { downloadText, escapeCsvCell } from '../lib/formatters';

export const SQLStudioPage: React.FC = () => {
  const { sqliteDb, sqliteReady, sqliteError, showToast } = useBI();

  const [selectedPreset, setSelectedPreset] = useState<SQLQueryPreset>(SQL_PRESETS[0]);
  const [queryText, setQueryText] = useState<string>(SQL_PRESETS[0].sql);
  const [result, setResult] = useState<SQLQueryResult | null>(null);
  const [history, setHistory] = useState<SQLHistoryEntry[]>([]);

  const execute = (sqlToRun: string) => {
    if (!sqliteDb) return;
    const res = runSqliteQuery(sqliteDb, sqlToRun);
    setResult(res);
    setHistory((prev) => [
      {
        id: String(Date.now()),
        sql: sqlToRun.trim(),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        durationMs: res.durationMs,
        rowCount: res.rows.length,
        error: res.error,
      },
      ...prev.slice(0, 14),
    ]);
  };

  // Run initial preset once SQLite WASM DB is ready
  useEffect(() => {
    if (sqliteReady && sqliteDb && !result) {
      execute(queryText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sqliteReady, sqliteDb]);

  const handleSelectPreset = (preset: SQLQueryPreset) => {
    setSelectedPreset(preset);
    setQueryText(preset.sql);
    if (sqliteDb) execute(preset.sql);
  };

  const handleExportResultCsv = () => {
    if (!result || result.columns.length === 0) return;
    const header = result.columns.map(escapeCsvCell).join(',');
    const rows = result.rows.map((r) => r.map((v) => escapeCsvCell(v === null ? '' : String(v))).join(','));
    downloadText([header, ...rows].join('\n'), 'sql_query_results.csv', 'text/csv;charset=utf-8');
    showToast(`Exported ${result.rows.length} SQL result rows.`);
  };

  // Simple syntax highlight tokenizer for dark SQL IDE view (escaped safely as React spans, zero dangerouslySetInnerHTML!)
  const highlightedLines = useMemo(() => {
    const keywords = /\b(SELECT|FROM|WHERE|GROUP|BY|ORDER|LIMIT|AS|INNER|LEFT|RIGHT|OUTER|JOIN|ON|CASE|WHEN|THEN|ELSE|END|AND|OR|IS|NOT|NULL|DISTINCT|ROUND|SUM|COUNT|AVG|COALESCE|NULLIF|DESC|ASC|PRAGMA|CREATE|TABLE|INSERT|VALUES|WITH|HAVING|UNION|ALL|BETWEEN|LIKE|IN)\b/gi;
    return queryText.split('\n').map((line, i) => {
      if (line.trim().startsWith('--')) {
        return (
          <div key={i} className="text-slate-500 italic">
            {line || ' '}
          </div>
        );
      }
      const parts = line.split(keywords);
      return (
        <div key={i}>
          {parts.map((part, idx) => {
            if (!part) return null;
            if (/^(SELECT|FROM|WHERE|GROUP|BY|ORDER|LIMIT|AS|INNER|LEFT|RIGHT|OUTER|JOIN|ON|CASE|WHEN|THEN|ELSE|END|AND|OR|IS|NOT|NULL|DISTINCT|ROUND|SUM|COUNT|AVG|COALESCE|NULLIF|DESC|ASC|PRAGMA|CREATE|TABLE|INSERT|VALUES|WITH|HAVING|UNION|ALL|BETWEEN|LIKE|IN)$/i.test(part)) {
              return (
                <span key={idx} className="text-[#6BA5FF] font-semibold">
                  {part}
                </span>
              );
            }
            if (/^'.*'$/.test(part)) {
              return (
                <span key={idx} className="text-emerald-400">
                  {part}
                </span>
              );
            }
            return <span key={idx} className="text-slate-200">{part}</span>;
          })}
          {line === '' ? ' ' : null}
        </div>
      );
    });
  }, [queryText]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="SQL Query Studio"
        subtitle="Powered by a real in-browser SQLite WebAssembly engine (sql.js) querying normalized sales, orders, customers, and products tables."
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                downloadText(buildSalesAnalysisSql(), 'sales_analysis.sql', 'application/sql;charset=utf-8');
                showToast('Downloaded sales_analysis.sql');
              }}
              className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-[#4C8DFF] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              sales_analysis.sql
            </button>
            <button
              type="button"
              onClick={() => {
                downloadText(buildAdvancedJoinsSql(), 'advanced_sql_joins.sql', 'application/sql;charset=utf-8');
                showToast('Downloaded advanced_sql_joins.sql');
              }}
              className="h-9 px-3.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              advanced_sql_joins.sql
            </button>
          </>
        }
      />

      {sqliteError && (
        <div className="rounded-xl p-4 bg-rose-950/40 border border-rose-700/60 text-rose-200 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>SQLite WASM Engine Error: {sqliteError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Schema Explorer + Prebuilt Queries */}
        <div className="xl:col-span-4 space-y-5">
          <ChartCard
            title="Prebuilt SQL Queries (10)"
            subtitle="Click any Task 1 or Task 2 query to load and execute live"
          >
            <div className="space-y-1 max-h-[320px] overflow-y-auto pr-1">
              {SQL_PRESETS.map((q) => {
                const active = selectedPreset.id === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleSelectPreset(q)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                      active
                        ? 'bg-[#4C8DFF]/12 border-[#4C8DFF]/60 text-slate-900 dark:text-white'
                        : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium">
                      <span className="truncate">{q.title}</span>
                      <span className="text-[11px] text-slate-400 shrink-0">{q.task}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                      {q.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </ChartCard>

          <ChartCard
            title="Schema Explorer"
            subtitle="Real SQLite tables loaded with primary & foreign keys"
          >
            <div className="space-y-3 max-h-[290px] overflow-y-auto pr-1">
              {DATABASE_SCHEMA_DOCS.map((tbl) => (
                <div key={tbl.table} className="pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold font-mono text-[#4C8DFF]">
                      <Table className="w-3.5 h-3.5" />
                      {tbl.table}
                    </span>
                    <span className="text-[11px] text-slate-400">{tbl.role}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-0.5 pl-4">
                    {tbl.columns.map((c) => (
                      <div key={c.name} className="flex items-center justify-between text-[11px] font-mono">
                        <span className="text-slate-700 dark:text-slate-300">{c.name}</span>
                        <span className="text-slate-400 dark:text-slate-500">{c.type}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </ChartCard>
        </div>

        {/* Right Workspace: Dark Editor + Execution Results + History */}
        <div className="xl:col-span-8 space-y-5 min-w-0">
          {/* Code Editor */}
          <div className="rounded-xl border border-slate-800 bg-[#0A101E] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-800 bg-[#0D1526]">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Database className="w-3.5 h-3.5 text-[#35D6E8]" />
                <span className="font-medium">
                  {sqliteReady ? 'SQLite WASM Ready' : 'Initializing SQLite WASM...'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQueryText('')}
                  className="px-2.5 py-1.5 rounded-md text-xs text-slate-300 hover:bg-slate-800 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
                <button
                  type="button"
                  disabled={!sqliteReady}
                  onClick={() => execute(queryText)}
                  className="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] disabled:opacity-40 inline-flex items-center gap-1.5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  Execute Query
                </button>
              </div>
            </div>

            {/* Layered syntax-highlighted textarea */}
            <div className="relative min-h-[220px] font-mono text-[12.5px] leading-6">
              <pre
                aria-hidden="true"
                className="p-4 pointer-events-none select-none overflow-x-auto whitespace-pre m-0"
              >
                {highlightedLines}
              </pre>
              <textarea
                aria-label="SQL Query Editor"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    execute(queryText);
                  }
                }}
                spellCheck={false}
                className="absolute inset-0 w-full h-full p-4 bg-transparent text-transparent caret-[#35D6E8] resize-none focus:outline-none overflow-auto whitespace-pre leading-6"
              />
            </div>

            <div className="px-4 py-2 border-t border-slate-800/80 bg-[#0D1526]/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>Press Ctrl+Enter (or Cmd+Enter) to run · SQLite syntax</span>
              {selectedPreset && (
                <span className="truncate max-w-md">{selectedPreset.title}</span>
              )}
            </div>
          </div>

          {/* Query Explanation */}
          <div className="bi-card rounded-xl p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <span className="font-semibold text-slate-900 dark:text-white">Query Explanation: </span>
            {selectedPreset.explanation}
          </div>

          {/* Execution Results */}
          <ChartCard
            title="Query Results"
            subtitle={
              result
                ? result.error
                  ? `Execution failed in ${result.durationMs} ms`
                  : `${result.rows.length.toLocaleString()} rows returned in ${result.durationMs} ms`
                : 'Execute a SQL query to inspect results'
            }
            actions={
              result && !result.error && result.rows.length > 0 ? (
                <button
                  type="button"
                  onClick={handleExportResultCsv}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs hover:border-[#4C8DFF] inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" />
                  CSV
                </button>
              ) : undefined
            }
          >
            {result?.error ? (
              <div className="rounded-lg p-3.5 bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800 text-xs font-mono text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{result.error}</span>
              </div>
            ) : result && result.columns.length > 0 ? (
              <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-[#0D1526]">
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                      {result.columns.map((col) => (
                        <th key={col} className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {result.rows.slice(0, 200).map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-2 px-3 whitespace-nowrap max-w-[260px] truncate ${
                              typeof cell === 'number'
                                ? 'font-mono tabular-nums text-slate-900 dark:text-slate-100'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {cell === null ? <span className="italic text-slate-400">NULL</span> : String(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500">
                Statement executed with zero result rows.
              </div>
            )}
          </ChartCard>

          {/* Query History */}
          {history.length > 0 && (
            <ChartCard title="Query History" subtitle="Recent SQLite executions (click to restore)">
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-48 overflow-y-auto">
                {history.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setQueryText(h.sql)}
                    className="w-full py-2 flex items-center justify-between gap-3 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800/35 px-2 rounded"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {h.error ? (
                        <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      )}
                      <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                        {h.sql.replace(/\s+/g, ' ')}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400 shrink-0">
                      <Clock className="w-3 h-3" />
                      {h.durationMs}ms · {h.rowCount} rows
                    </span>
                  </button>
                ))}
              </div>
            </ChartCard>
          )}
        </div>
      </div>
    </div>
  );
};
