import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Info, Minus, SearchX } from 'lucide-react';

export const CHART_COLORS = ['#4C8DFF', '#35D6E8', '#9B8CFF', '#10B981', '#F59E0B', '#F87171', '#38BDF8', '#A78BFA'];

export const PageHeader: React.FC<{
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
    <div className="min-w-0">
      <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 dark:text-white leading-tight">
        {title}
      </h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl leading-relaxed">
        {subtitle}
      </p>
    </div>
    {actions && <div className="flex items-center gap-2.5 flex-wrap shrink-0">{actions}</div>}
  </div>
);

interface KPICardProps {
  label: string;
  value: string;
  delta?: number | null;
  deltaUnit?: '%' | 'pts';
  deltaContext?: string;
  tooltip?: string;
  sublabel?: string;
  accent?: 'blue' | 'cyan' | 'violet' | 'emerald' | 'amber';
}

const ACCENT_LINE: Record<string, string> = {
  blue: 'bg-[#4C8DFF]',
  cyan: 'bg-[#35D6E8]',
  violet: 'bg-[#9B8CFF]',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
};

export const KPICard: React.FC<KPICardProps> = ({
  label,
  value,
  delta = null,
  deltaUnit = '%',
  deltaContext,
  tooltip,
  sublabel,
  accent = 'blue',
}) => {
  const [showTip, setShowTip] = useState(false);
  const hasDelta = delta !== null && Number.isFinite(delta);
  const isPositive = hasDelta && delta! > 0;
  const isNegative = hasDelta && delta! < 0;

  return (
    <div className="bi-card relative rounded-xl p-5 transition-colors hover:border-[#4C8DFF]/35 dark:hover:border-[#4C8DFF]/40 overflow-hidden">
      <div className={`absolute inset-x-0 top-0 h-[2px] ${ACCENT_LINE[accent] || ACCENT_LINE.blue} opacity-80`} />
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
          {label}
        </span>
        {tooltip && (
          <div className="relative">
            <button
              type="button"
              onMouseEnter={() => setShowTip(true)}
              onMouseLeave={() => setShowTip(false)}
              onFocus={() => setShowTip(true)}
              onBlur={() => setShowTip(false)}
              aria-label={`Explain ${label}`}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors p-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C8DFF]"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
            {showTip && (
              <div className="absolute right-0 top-6 z-30 w-60 rounded-lg bg-slate-900 dark:bg-slate-800 text-slate-100 text-xs leading-relaxed p-2.5 shadow-lg border border-slate-700 pointer-events-none">
                {tooltip}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white font-mono tabular-nums truncate">
        {value}
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
        {hasDelta ? (
          <span
            className={`inline-flex items-center gap-0.5 font-medium tabular-nums ${
              isPositive
                ? 'text-emerald-600 dark:text-emerald-400'
                : isNegative
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isPositive ? (
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            ) : isNegative ? (
              <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Minus className="w-3.5 h-3.5 shrink-0" />
            )}
            {deltaUnit === 'pts'
              ? `${delta! > 0 ? '+' : ''}${delta!.toFixed(2)} pts`
              : `${delta! > 0 ? '+' : ''}${(delta! * 100).toFixed(1)}%`}
          </span>
        ) : (
          <span className="text-slate-500 dark:text-slate-400 truncate">{sublabel || '—'}</span>
        )}
        {deltaContext && (
          <span className="text-slate-500 dark:text-slate-500 truncate">{deltaContext}</span>
        )}
      </div>
    </div>
  );
};

export const ChartCard: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, actions, children, className = '' }) => (
  <section className={`bi-card rounded-xl p-5 flex flex-col ${className}`}>
    <div className="flex items-start justify-between gap-3 mb-4">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
          {title}
        </h3>
        {subtitle && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
    <div className="flex-1 min-h-0">{children}</div>
  </section>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="bi-card rounded-xl p-12 text-center flex flex-col items-center justify-center">
    <SearchX className="w-9 h-9 text-slate-400 dark:text-slate-500 mb-3" />
    <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
    <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 px-4 py-2 rounded-lg bg-[#4C8DFF] text-white text-sm font-medium hover:bg-[#3B7BEE] transition-colors whitespace-nowrap"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const LoadingSkeleton: React.FC = () => (
  <div className="space-y-6 animate-pulse">
    <div className="h-8 w-64 rounded-lg bg-slate-200 dark:bg-slate-800/70" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="h-80 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
      <div className="h-80 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
    </div>
  </div>
);

export function useChartTheme(theme: 'dark' | 'light') {
  return {
    grid: theme === 'dark' ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)',
    axis: theme === 'dark' ? '#94A3B8' : '#475569',
    tooltipBg: theme === 'dark' ? '#0F172A' : '#FFFFFF',
    tooltipBorder: theme === 'dark' ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.12)',
    tooltipText: theme === 'dark' ? '#F1F5F9' : '#0F172A',
  };
}
