import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Database } from 'sql.js';
import type {
  CleaningActionId,
  CleaningHistoryEntry,
  ComparisonMode,
  DatasetMeta,
  GlobalFilters,
  KPIDeltas,
  KPIMetrics,
  NotificationItem,
  PageId,
  QualityIssueSummary,
  RawRow,
  RelationalCustomer,
  RelationalOrder,
  RelationalProduct,
  SalesRecord,
} from '../types/bi';
import {
  buildSalesRecords,
  computeKPIs,
  computePeriodDeltas,
  DEFAULT_DATASET_META,
  deriveRelationalTables,
  fetchLiveRemoteSuperstore,
  filterRecords,
  getUniqueValues,
  loadInitialSuperstoreDataset,
  parseCsvText,
} from '../lib/dataEngine';
import {
  auditDataQuality,
  createHistoryEntry,
  previewCleaningAction,
} from '../lib/cleaningEngine';
import { buildSqliteDatabase } from '../lib/sqliteEngine';

const EMPTY_FILTERS: GlobalFilters = {
  dateStart: '',
  dateEnd: '',
  regions: [],
  categories: [],
  segments: [],
  search: '',
};

interface BIContextValue {
  // Navigation & UI
  activePage: PageId;
  setActivePage: (p: PageId) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (v: boolean) => void;
  filterDrawerOpen: boolean;
  setFilterDrawerOpen: (v: boolean) => void;
  presentationMode: boolean;
  setPresentationMode: (v: boolean) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  comparisonMode: ComparisonMode;
  setComparisonMode: (m: ComparisonMode) => void;

  // Loading & errors
  loading: boolean;
  error: string | null;
  toast: { id: string; message: string; type: 'success' | 'error' | 'info' } | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: () => void;

  // Dataset
  meta: DatasetMeta;
  headers: string[];
  originalRows: RawRow[];
  currentRows: RawRow[];
  records: SalesRecord[];
  filteredRecords: SalesRecord[];
  uniqueValues: { regions: string[]; categories: string[]; segments: string[]; minDate: string; maxDate: string };

  // Relational tables
  customers: RelationalCustomer[];
  products: RelationalProduct[];
  orders: RelationalOrder[];

  // KPIs
  kpis: KPIMetrics;
  deltas: KPIDeltas;

  // Filters
  filters: GlobalFilters;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilters>>;
  toggleFilterValue: (key: 'regions' | 'categories' | 'segments', value: string) => void;
  resetFilters: () => void;
  activeFilterCount: number;

  // Quality & Cleaning
  rawQuality: QualityIssueSummary;
  currentQuality: QualityIssueSummary;
  cleaningHistory: CleaningHistoryEntry[];
  applyCleaningAction: (actionId: CleaningActionId) => void;
  undoLastCleaning: () => void;
  resetDatasetToOriginal: () => void;

  // Data actions
  uploadCustomCsv: (file: File) => Promise<void>;
  refreshRemoteDataset: () => Promise<void>;

  // Real SQLite WASM DB
  sqliteDb: Database | null;
  sqliteReady: boolean;
  sqliteError: string | null;

  // Notifications
  notifications: NotificationItem[];
  markAllNotificationsRead: () => void;

  // Drill-through customer
  selectedCustomerName: string | null;
  openCustomerProfile: (name: string) => void;
  closeCustomerProfile: () => void;
}

const BIContext = createContext<BIContextValue | null>(null);

export const BIProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [presentationMode, setPresentationMode] = useState(false);
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('previous_period');

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('nexus-bi-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('nexus-bi-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: string; message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = String(Date.now());
    setToast({ id, message, type });
    setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 3600);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const [meta, setMeta] = useState<DatasetMeta>(DEFAULT_DATASET_META);
  const [headers, setHeaders] = useState<string[]>([]);
  const [originalRows, setOriginalRows] = useState<RawRow[]>([]);
  const [currentRows, setCurrentRows] = useState<RawRow[]>([]);
  const [cleaningHistory, setCleaningHistory] = useState<CleaningHistoryEntry[]>([]);
  const [filters, setFilters] = useState<GlobalFilters>(EMPTY_FILTERS);
  const [selectedCustomerName, setSelectedCustomerName] = useState<string | null>(null);

  const [sqliteDb, setSqliteDb] = useState<Database | null>(null);
  const [sqliteReady, setSqliteReady] = useState(false);
  const [sqliteError, setSqliteError] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'n1',
      title: 'Dataset loaded from public Superstore mirror',
      detail: '8,399 transaction rows parsed and validated for live exploration.',
      time: 'Just now',
      type: 'info',
      read: false,
    },
    {
      id: 'n2',
      title: 'Data quality issues detected',
      detail: '1,706 "Prarie" region spellings and 63 blank Product Base Margin cells found in raw snapshot.',
      time: 'Just now',
      type: 'warning',
      read: false,
    },
  ]);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  // Load initial Superstore CSV
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await loadInitialSuperstoreDataset();
        if (!active) return;
        setHeaders(data.headers);
        setOriginalRows(data.rows);
        setCurrentRows(data.rows);
        setMeta(data.meta);
        setCleaningHistory([]);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load dataset.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Derive typed records and relational tables from currentRows
  const records = useMemo(() => buildSalesRecords(currentRows), [currentRows]);
  const { customers, products, orders } = useMemo(() => deriveRelationalTables(records), [records]);
  const uniqueValues = useMemo(() => getUniqueValues(records), [records]);
  const filteredRecords = useMemo(() => filterRecords(records, filters), [records, filters]);
  const kpis = useMemo(() => computeKPIs(filteredRecords), [filteredRecords]);
  const deltas = useMemo(
    () => computePeriodDeltas(records, filteredRecords, filters),
    [records, filteredRecords, filters]
  );

  const rawQuality = useMemo(() => auditDataQuality(originalRows, headers), [originalRows, headers]);
  const currentQuality = useMemo(() => auditDataQuality(currentRows, headers), [currentRows, headers]);

  // Rebuild real SQLite WASM DB whenever records change
  useEffect(() => {
    if (records.length === 0) return;
    let cancelled = false;
    let createdDb: Database | null = null;
    setSqliteReady(false);
    setSqliteError(null);

    buildSqliteDatabase(records, customers, products, orders)
      .then((db) => {
        if (cancelled) {
          db.close();
          return;
        }
        createdDb = db;
        setSqliteDb((prev) => {
          if (prev) {
            try {
              prev.close();
            } catch {
              // ignore
            }
          }
          return db;
        });
        setSqliteReady(true);
      })
      .catch((err) => {
        if (!cancelled) {
          setSqliteError(err instanceof Error ? err.message : 'SQLite initialization failed.');
          setSqliteReady(false);
        }
      });

    return () => {
      cancelled = true;
      if (createdDb) {
        // Closed when replaced on next effect or unmount
      }
    };
  }, [records, customers, products, orders]);

  const toggleFilterValue = useCallback((key: 'regions' | 'categories' | 'segments', value: string) => {
    setFilters((prev) => {
      const list = prev[key];
      const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
      return { ...prev, [key]: next };
    });
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS);
    showToast('All filters cleared.', 'info');
  }, [showToast]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.dateStart) n++;
    if (filters.dateEnd) n++;
    n += filters.regions.length + filters.categories.length + filters.segments.length;
    if (filters.search.trim()) n++;
    return n;
  }, [filters]);

  const applyCleaningAction = useCallback(
    (actionId: CleaningActionId) => {
      const preview = previewCleaningAction(currentRows, headers, actionId);
      if (preview.affectedCells === 0 && preview.affectedRows === 0) {
        showToast(`${preview.label}: No matching issues remain.`, 'info');
        return;
      }
      const entry = createHistoryEntry(preview, currentRows);
      setCleaningHistory((prev) => [entry, ...prev]);
      setCurrentRows(preview.nextRows);
      setNotifications((prev) => [
        {
          id: `clean-${Date.now()}`,
          title: `Applied: ${preview.label}`,
          detail: entry.details,
          time: entry.timestamp,
          type: 'success',
          read: false,
        },
        ...prev.slice(0, 9),
      ]);
      showToast(`${preview.label} applied (${preview.affectedRows.toLocaleString()} rows updated).`);
    },
    [currentRows, headers, showToast]
  );

  const undoLastCleaning = useCallback(() => {
    setCleaningHistory((prev) => {
      if (prev.length === 0) return prev;
      const [latest, ...rest] = prev;
      setCurrentRows(latest.snapshot);
      showToast(`Undid: ${latest.label}`, 'info');
      return rest;
    });
  }, [showToast]);

  const resetDatasetToOriginal = useCallback(() => {
    setCurrentRows(originalRows);
    setCleaningHistory([]);
    showToast('Restored raw original dataset snapshot.', 'info');
  }, [originalRows, showToast]);

  const uploadCustomCsv = useCallback(
    async (file: File) => {
      try {
        setLoading(true);
        const text = await file.text();
        const { headers: h, rows } = await parseCsvText(text);
        if (rows.length === 0 || h.length === 0) {
          throw new Error('Uploaded CSV appears empty or missing headers.');
        }
        setHeaders(h);
        setOriginalRows(rows);
        setCurrentRows(rows);
        setCleaningHistory([]);
        setFilters(EMPTY_FILTERS);
        setMeta({
          name: file.name,
          source: 'User uploaded CSV file (local browser session)',
          license: 'User provided',
          loadedAt: new Date().toISOString(),
          isCustomUpload: true,
          encodingNote: 'Parsed directly in browser via PapaParse.',
          headers: h,
        });
        setNotifications((prev) => [
          {
            id: `up-${Date.now()}`,
            title: `Uploaded ${file.name}`,
            detail: `${rows.length.toLocaleString()} rows and ${h.length} columns loaded.`,
            time: 'Just now',
            type: 'success',
            read: false,
          },
          ...prev.slice(0, 9),
        ]);
        showToast(`Loaded ${file.name} (${rows.length.toLocaleString()} rows).`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to parse CSV file.';
        showToast(msg, 'error');
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  const refreshRemoteDataset = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchLiveRemoteSuperstore();
      setHeaders(data.headers);
      setOriginalRows(data.rows);
      setCurrentRows(data.rows);
      setMeta(data.meta);
      setCleaningHistory([]);
      setFilters(EMPTY_FILTERS);
      showToast('Refreshed Superstore dataset directly from GitHub Pages.');
    } catch {
      // Fall back gracefully to bundled mirror
      try {
        const local = await loadInitialSuperstoreDataset();
        setHeaders(local.headers);
        setOriginalRows(local.rows);
        setCurrentRows(local.rows);
        setMeta(local.meta);
        setCleaningHistory([]);
        showToast('Live GitHub blocked; reloaded verified local Superstore mirror.', 'info');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Refresh failed.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const openCustomerProfile = useCallback((name: string) => {
    setSelectedCustomerName(name);
    setActivePage('customers');
  }, []);

  const closeCustomerProfile = useCallback(() => {
    setSelectedCustomerName(null);
  }, []);

  // ESC exits presentation mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && presentationMode) setPresentationMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presentationMode]);

  const value: BIContextValue = {
    activePage,
    setActivePage,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    filterDrawerOpen,
    setFilterDrawerOpen,
    presentationMode,
    setPresentationMode,
    theme,
    toggleTheme,
    comparisonMode,
    setComparisonMode,
    loading,
    error,
    toast,
    showToast,
    dismissToast,
    meta,
    headers,
    originalRows,
    currentRows,
    records,
    filteredRecords,
    uniqueValues,
    customers,
    products,
    orders,
    kpis,
    deltas,
    filters,
    setFilters,
    toggleFilterValue,
    resetFilters,
    activeFilterCount,
    rawQuality,
    currentQuality,
    cleaningHistory,
    applyCleaningAction,
    undoLastCleaning,
    resetDatasetToOriginal,
    uploadCustomCsv,
    refreshRemoteDataset,
    sqliteDb,
    sqliteReady,
    sqliteError,
    notifications,
    markAllNotificationsRead,
    selectedCustomerName,
    openCustomerProfile,
    closeCustomerProfile,
  };

  return <BIContext.Provider value={value}>{children}</BIContext.Provider>;
};

export function useBI(): BIContextValue {
  const ctx = useContext(BIContext);
  if (!ctx) throw new Error('useBI must be used inside BIProvider');
  return ctx;
}
