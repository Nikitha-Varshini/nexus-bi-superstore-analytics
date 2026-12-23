import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useBI } from '../../context/BIContext';

export const FilterDrawer: React.FC = () => {
  const {
    filterDrawerOpen,
    setFilterDrawerOpen,
    filters,
    setFilters,
    toggleFilterValue,
    resetFilters,
    uniqueValues,
    activeFilterCount,
    filteredRecords,
    records,
  } = useBI();

  if (!filterDrawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={() => setFilterDrawerOpen(false)}
      />
      <aside
        role="dialog"
        aria-label="Global Filters"
        className="relative z-10 w-full max-w-sm h-full bg-white dark:bg-[#0D1526] border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Global Filters</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              Showing {filteredRecords.length.toLocaleString()} of {records.length.toLocaleString()} records
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFilterDrawerOpen(false)}
            aria-label="Close filter drawer"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Date Range */}
          <div>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
              Order Date Range
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">From</span>
                <input
                  type="date"
                  value={filters.dateStart}
                  min={uniqueValues.minDate}
                  max={uniqueValues.maxDate}
                  onChange={(e) => setFilters((p) => ({ ...p, dateStart: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#4C8DFF]"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">To</span>
                <input
                  type="date"
                  value={filters.dateEnd}
                  min={uniqueValues.minDate}
                  max={uniqueValues.maxDate}
                  onChange={(e) => setFilters((p) => ({ ...p, dateEnd: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#4C8DFF]"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {['2009', '2010', '2011', '2012'].map((yr) => {
                const isSelected = filters.dateStart === `${yr}-01-01` && filters.dateEnd === `${yr}-12-31`;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() =>
                      setFilters((p) =>
                        isSelected
                          ? { ...p, dateStart: '', dateEnd: '' }
                          : { ...p, dateStart: `${yr}-01-01`, dateEnd: `${yr}-12-31` }
                      )
                    }
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                      isSelected
                        ? 'bg-[#4C8DFF] text-white border-[#4C8DFF]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#4C8DFF]'
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Regions */}
          <div>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
              Regions
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {uniqueValues.regions.map((reg) => {
                const active = filters.regions.includes(reg);
                return (
                  <button
                    key={reg}
                    type="button"
                    onClick={() => toggleFilterValue('regions', reg)}
                    className={`px-2.5 py-1.5 text-xs text-left rounded-md border transition-colors truncate ${
                      active
                        ? 'bg-[#4C8DFF]/15 border-[#4C8DFF] text-[#2563EB] dark:text-[#7EB0FF] font-medium'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {reg}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Category */}
          <div>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
              Product Category
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {uniqueValues.categories.map((cat) => {
                const active = filters.categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleFilterValue('categories', cat)}
                    className={`px-3 py-1.5 text-xs rounded-md border transition-colors ${
                      active
                        ? 'bg-[#35D6E8]/15 border-[#35D6E8] text-cyan-700 dark:text-[#6FE5F2] font-medium'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Customer Segment */}
          <div>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
              Customer Segment
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {uniqueValues.segments.map((seg) => {
                const active = filters.segments.includes(seg);
                return (
                  <button
                    key={seg}
                    type="button"
                    onClick={() => toggleFilterValue('segments', seg)}
                    className={`px-2.5 py-1.5 text-xs text-left rounded-md border transition-colors truncate ${
                      active
                        ? 'bg-[#9B8CFF]/15 border-[#9B8CFF] text-violet-700 dark:text-[#C0B5FF] font-medium'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {seg}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={activeFilterCount === 0}
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset ({activeFilterCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterDrawerOpen(false)}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#4C8DFF] text-white hover:bg-[#3B7BEE] transition-colors"
          >
            Apply Filters
          </button>
        </div>
      </aside>
    </div>
  );
};
