import React, { useRef, useState } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FileSpreadsheet,
  Filter,
  Globe2,
  LayoutDashboard,
  Lightbulb,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  Table2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useBI } from '../../context/BIContext';
import type { PageId } from '../../types/bi';
import { FilterDrawer } from './FilterDrawer';

export interface NavItem {
  id: PageId;
  label: string;
  section: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', section: 'Workspace', icon: LayoutDashboard },
  { id: 'explorer', label: 'Data Explorer', section: 'Workspace', icon: Table2 },
  { id: 'quality', label: 'Data Quality Lab', section: 'Workspace', icon: ShieldCheck },
  { id: 'excel', label: 'Excel Analytics', section: 'Analytics', icon: FileSpreadsheet },
  { id: 'sql', label: 'SQL Query Studio', section: 'Analytics', icon: Database },
  { id: 'regional', label: 'Regional Intelligence', section: 'Intelligence', icon: Globe2 },
  { id: 'products', label: 'Product Intelligence', section: 'Intelligence', icon: Package },
  { id: 'customers', label: 'Customer Intelligence', section: 'Intelligence', icon: Users },
  { id: 'kpi', label: 'KPI Command Center', section: 'Executive', icon: Activity },
  { id: 'insights', label: 'Business Insights', section: 'Executive', icon: Lightbulb },
  { id: 'reports', label: 'Reports & Downloads', section: 'Delivery', icon: Download },
  { id: 'docs', label: 'Project Documentation', section: 'Delivery', icon: BookOpen },
];

const AVATAR_URL = '/src/assets/images/avatar_analyst_profile_1798013379265.jpg';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activePage,
    setActivePage,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    setFilterDrawerOpen,
    presentationMode,
    setPresentationMode,
    theme,
    toggleTheme,
    filters,
    setFilters,
    activeFilterCount,
    notifications,
    markAllNotificationsRead,
    uploadCustomCsv,
    refreshRemoteDataset,
    meta,
    toast,
    dismissToast,
  } = useBI();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const groupedNav = NAV_ITEMS.reduce<Record<string, NavItem[]>>((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {});

  const handleNavClick = (id: PageId) => {
    setActivePage(id);
    setMobileNavOpen(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await uploadCustomCsv(file);
    }
    e.target.value = '';
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] dark:bg-[#080D1B] text-slate-900 dark:text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && !presentationMode && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 h-full bg-white dark:bg-[#0B1221] border-r border-slate-200 dark:border-slate-800/80 flex flex-col">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/70">
              <div className="flex items-center gap-2.5">
                <svg className="w-6 h-6 text-[#4C8DFF] shrink-0" viewBox="0 0 28 28" fill="none">
                  <rect width="28" height="28" rx="7" fill="currentColor" fillOpacity="0.16" />
                  <path d="M7 19V13M14 19V9M21 19V15" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                </svg>
                <span className="font-semibold tracking-tight text-base text-slate-900 dark:text-white whitespace-nowrap">
                  NEXUS BI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {Object.entries(groupedNav).map(([section, items]) => (
                <div key={section}>
                  <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-500">
                    {section}
                  </div>
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const active = activePage === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavClick(item.id)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#4C8DFF]/14 text-[#2563EB] dark:text-[#7EB0FF] font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Desktop Collapsible Sidebar */}
      {!presentationMode && (
        <aside
          className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen bg-white dark:bg-[#0B1221] border-r border-slate-200 dark:border-slate-800/70 transition-[width] duration-200 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-[252px]'
          }`}
        >
          <div className={`h-16 flex items-center border-b border-slate-200 dark:border-slate-800/70 ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-5'}`}>
            <button
              type="button"
              onClick={() => setActivePage('overview')}
              className="flex items-center gap-2.5 min-w-0 focus:outline-none"
            >
              <svg className="w-7 h-7 text-[#4C8DFF] shrink-0" viewBox="0 0 28 28" fill="none">
                <rect width="28" height="28" rx="7" fill="currentColor" fillOpacity="0.16" />
                <path d="M7.5 19.5V13M14 19.5V8.5M20.5 19.5V14.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
              {!sidebarCollapsed && (
                <span className="font-semibold tracking-tight text-[15px] text-slate-900 dark:text-white whitespace-nowrap truncate">
                  NEXUS BI
                </span>
              )}
            </button>
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                aria-label="Collapse sidebar"
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {Object.entries(groupedNav).map(([section, items]) => (
              <div key={section}>
                {!sidebarCollapsed && (
                  <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {section}
                  </div>
                )}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavClick(item.id)}
                        title={sidebarCollapsed ? item.label : undefined}
                        className={`w-full flex items-center gap-2.5 rounded-lg text-[13px] transition-colors whitespace-nowrap ${
                          sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2'
                        } ${
                          active
                            ? 'bg-[#4C8DFF]/14 text-[#2563EB] dark:text-[#7EB0FF] font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="p-3 border-t border-slate-200 dark:border-slate-800/70">
            {sidebarCollapsed ? (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                aria-label="Expand sidebar"
                className="w-full flex items-center justify-center p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#4C8DFF] hover:text-[#4C8DFF] transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                Upload CSV Dataset
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 bg-white/85 dark:bg-[#080D1B]/85 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/70">
          {/* Left: Mobile toggle + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            {!presentationMode && (
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500">
                {currentNav.section}
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-600">/</span>
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {currentNav.label}
              </span>
            </div>
          </div>

          {/* Center: Global Search */}
          <div className="hidden md:flex flex-1 max-w-md items-center relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
              placeholder="Search orders, customers, products, regions..."
              className="w-full h-9 pl-9 pr-8 rounded-lg bg-slate-100 dark:bg-[#10192B] border border-transparent focus:border-[#4C8DFF] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none transition-colors"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, search: '' }))}
                aria-label="Clear search"
                className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right: Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Quick Year Selector */}
            <select
              aria-label="Filter year"
              value={
                filters.dateStart && filters.dateEnd && filters.dateStart.slice(0, 4) === filters.dateEnd.slice(0, 4) && filters.dateStart.endsWith('-01-01') && filters.dateEnd.endsWith('-12-31')
                  ? filters.dateStart.slice(0, 4)
                  : 'all'
              }
              onChange={(e) => {
                const v = e.target.value;
                setFilters((p) =>
                  v === 'all'
                    ? { ...p, dateStart: '', dateEnd: '' }
                    : { ...p, dateStart: `${v}-01-01`, dateEnd: `${v}-12-31` }
                );
              }}
              className="hidden xl:block h-9 px-2.5 rounded-lg bg-slate-100 dark:bg-[#10192B] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#4C8DFF]"
            >
              <option value="all">All Years</option>
              <option value="2009">FY 2009</option>
              <option value="2010">FY 2010</option>
              <option value="2011">FY 2011</option>
              <option value="2012">FY 2012</option>
            </select>

            <button
              type="button"
              onClick={() => setFilterDrawerOpen(true)}
              className={`h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                activeFilterCount > 0
                  ? 'border-[#4C8DFF] bg-[#4C8DFF]/12 text-[#2563EB] dark:text-[#7EB0FF]'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <Filter className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Filters</span>
              {activeFilterCount > 0 && <span className="tabular-nums">({activeFilterCount})</span>}
            </button>

            <button
              type="button"
              onClick={() => setPresentationMode(!presentationMode)}
              title={presentationMode ? 'Exit presentation mode (Esc)' : 'Presentation mode'}
              aria-label={presentationMode ? 'Exit presentation mode' : 'Enter presentation mode'}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              {presentationMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle color theme"
              className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                className="relative h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#4C8DFF] text-white text-[9px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-[#10192B] border border-slate-200 dark:border-slate-700/80 shadow-xl z-40 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Activity Notices
                    </span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-medium text-[#4C8DFF] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.map((n) => (
                      <div key={n.id} className={`px-4 py-3 text-xs ${n.read ? 'opacity-65' : ''}`}>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{n.title}</div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{n.detail}</div>
                        <div className="text-[11px] text-slate-400 mt-1">{n.time}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label="Open workspace menu"
                className="h-9 w-9 rounded-full overflow-hidden border border-slate-300 dark:border-slate-700 hover:border-[#4C8DFF] transition-colors shrink-0 flex items-center justify-center bg-slate-200 dark:bg-slate-800"
              >
                {!avatarFailed ? (
                  <img
                    src={AVATAR_URL}
                    alt="Lead Analyst profile"
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">BI</span>
                )}
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-[#10192B] border border-slate-200 dark:border-slate-700/80 shadow-xl z-40 p-2">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Lead BI Analyst
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {meta.name}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Custom CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      refreshRemoteDataset();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Refresh Superstore Data
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setActivePage('reports');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Deliverables
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Scrollable Viewport */}
        <main
          className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1600px] w-full mx-auto"
          onClick={() => {
            if (notifOpen) setNotifOpen(false);
            if (profileOpen) setProfileOpen(false);
          }}
        >
          <div key={activePage} className="page-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Global Filter Drawer */}
      <FilterDrawer />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl px-4 py-3 text-xs font-medium shadow-lg border flex items-center gap-3 ${
            toast.type === 'error'
              ? 'bg-rose-950 text-rose-100 border-rose-700'
              : toast.type === 'info'
              ? 'bg-slate-900 text-slate-100 border-slate-700'
              : 'bg-emerald-950 text-emerald-100 border-emerald-700'
          }`}
        >
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
