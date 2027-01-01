import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  Pipette,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { canAccess, getRoleLabel, ROLE_LIST } from '../../domain/permissions';
import { usePaintMixStore } from '../../store/usePaintMixStore';
import type { ModuleKey, RoleId } from '../../types/domain';
import { BrandLogo } from '../ui/BrandLogo';
import { ToastContainer } from '../ui/ToastContainer';

interface NavItem {
  key: ModuleKey;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Overview',
    items: [
      { key: 'dashboard', label: 'Dashboard', path: '/', icon: LayoutDashboard },
      { key: 'assistant', label: 'Local AI Assistant', path: '/assistant', icon: Sparkles },
    ],
  },
  {
    title: 'Paint & Tint Desk',
    items: [
      { key: 'catalogue', label: 'Colour Catalogue', path: '/catalogue', icon: Palette },
      { key: 'formulas', label: 'Formula Records', path: '/formulas', icon: FlaskConical },
      { key: 'tint_desk', label: 'Tint Job Desk', path: '/tint-desk', icon: Pipette },
    ],
  },
  {
    title: 'Operations & Accounts',
    items: [
      { key: 'stock', label: 'Stock & Purchases', path: '/stock', icon: Boxes },
      { key: 'contractors', label: 'Contractors & Orders', path: '/contractors', icon: Users },
      { key: 'billing', label: 'Billing & Invoices', path: '/billing', icon: Receipt },
    ],
  },
  {
    title: 'Insights & System',
    items: [
      { key: 'reports', label: 'Report Centre', path: '/reports', icon: BarChart3 },
      { key: 'communications', label: 'Communications', path: '/communications', icon: MessageSquare },
      { key: 'settings', label: 'Settings & Data', path: '/settings', icon: Settings },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { db, setActiveBranch, setActiveRole, toggleTheme, markNotificationRead, markAllNotificationsRead } =
    usePaintMixStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const mainScrollRef = useRef<HTMLDivElement>(null);

  // Close mobile drawer and reset main scroll on route change
  useEffect(() => {
    setMobileOpen(false);
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Lock background scroll and allow Escape to close mobile drawer
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  const role = db.settings.activeRole;
  const activeBranchId = db.settings.activeBranchId;

  const unreadCount = useMemo(
    () =>
      db.notifications.filter(
        (n) => !n.read && (activeBranchId === 'all' || n.branchId === 'all' || n.branchId === activeBranchId)
      ).length,
    [db.notifications, activeBranchId]
  );

  const visibleNotifications = useMemo(
    () =>
      db.notifications
        .filter((n) => activeBranchId === 'all' || n.branchId === 'all' || n.branchId === activeBranchId)
        .slice(0, 8),
    [db.notifications, activeBranchId]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { label: string; meta: string; path: string; type: string }[] = [];
    db.products
      .filter((p) => !p.archived && (p.sku.toLowerCase().includes(q) || p.colourName.toLowerCase().includes(q) || p.supplierColourCode.toLowerCase().includes(q) || p.refCode.toLowerCase().includes(q)))
      .slice(0, 3)
      .forEach((p) => results.push({ type: 'SKU', label: `${p.sku} — ${p.colourName}`, meta: `${p.supplierColourCode} · ${p.refCode}`, path: '/catalogue' }));
    db.formulas
      .filter((f) => !f.archived && (f.refCode.toLowerCase().includes(q) || f.colourCode.toLowerCase().includes(q) || f.supplierFormulaId.toLowerCase().includes(q)))
      .slice(0, 3)
      .forEach((f) => results.push({ type: 'Formula', label: `${f.refCode} — ${f.colourName}`, meta: `${f.referenceVersion} · ${f.approvalStatus}`, path: '/formulas' }));
    db.tintJobs
      .filter((j) => !j.archived && (j.refCode.toLowerCase().includes(q) || j.jobTitle.toLowerCase().includes(q) || j.customerAlias.toLowerCase().includes(q)))
      .slice(0, 3)
      .forEach((j) => results.push({ type: 'Tint Job', label: `${j.refCode} — ${j.jobTitle}`, meta: `${j.stage} · ${j.customerAlias}`, path: '/tint-desk' }));
    db.contractors
      .filter((c) => c.alias.toLowerCase().includes(q) || c.refCode.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((c) => results.push({ type: 'Contractor', label: `${c.refCode} — ${c.alias}`, meta: c.status, path: '/contractors' }));
    db.invoices
      .filter((i) => i.refCode.toLowerCase().includes(q) || i.customerAlias.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((i) => results.push({ type: 'Invoice', label: `${i.refCode} — ${i.customerAlias}`, meta: i.status, path: '/billing' }));
    return results.slice(0, 10);
  }, [searchQuery, db]);

  const currentNavLabel = useMemo(() => {
    for (const g of NAV_GROUPS) {
      for (const item of g.items) {
        if (item.path === location.pathname) return item.label;
      }
    }
    return 'Dashboard';
  }, [location.pathname]);

  const renderNav = (onNavigate?: () => void) => (
    <div className="flex flex-col h-full">
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <BrandLogo compact={collapsed && !mobileOpen} />
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Swatch stripe accent */}
      <div className="grid grid-cols-6 h-1 shrink-0" aria-hidden="true">
        <div className="bg-brand-700" />
        <div className="bg-swatch-terracotta" />
        <div className="bg-swatch-marigold" />
        <div className="bg-swatch-sage" />
        <div className="bg-swatch-teal" />
        <div className="bg-swatch-plum" />
      </div>

      <nav className="flex-1 overflow-y-auto overscroll-contain px-2.5 py-3 space-y-4 scrollbar-thin" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => {
          const allowedItems = group.items.filter((item) => canAccess(role, item.key, 'view'));
          if (allowedItems.length === 0) return null;
          return (
            <div key={group.title}>
              {(!collapsed || mobileOpen) && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {allowedItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.key}
                      to={item.path}
                      end={item.path === '/'}
                      onClick={onNavigate}
                      title={collapsed && !mobileOpen ? item.label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-brand-50 text-brand-800 dark:bg-brand-950/70 dark:text-brand-200 border border-brand-200/80 dark:border-brand-800/70'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 border border-transparent'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!collapsed || mobileOpen) && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        {!collapsed || mobileOpen ? (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-lg px-2 py-1">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Demo roles — not secure auth</span>
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
              Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-brand-700 dark:text-brand-400 hover:underline"
              >
                Legendary One
              </a>
            </div>
          </div>
        ) : (
          <div className="flex justify-center" title="Powered by Legendary One">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-screen overflow-hidden print:h-auto print:overflow-visible flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 h-full overflow-hidden bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-200 no-print ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        {renderNav()}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print overscroll-contain" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="fixed inset-0 bg-slate-950/50 touch-none" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full overflow-hidden shadow-elevated overscroll-contain">
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden print:h-auto print:overflow-visible">
        {/* Top bar */}
        <header className="shrink-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-medium text-brand-700 dark:text-brand-400">LEO PaintMix</span>
              <span>/</span>
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Global search */}
            <div className="relative hidden md:block w-56 lg:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKU, ref, contractor..."
                aria-label="Global record search"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
              {searchOpen && searchQuery.trim().length > 0 && (
                <div className="absolute right-0 mt-1.5 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-elevated overflow-hidden z-40">
                  {searchResults.length === 0 ? (
                    <div className="p-3 text-xs text-slate-500">No matching local records found.</div>
                  ) : (
                    searchResults.map((res, idx) => (
                      <button
                        key={idx}
                        onMouseDown={() => {
                          navigate(res.path);
                          setSearchQuery('');
                          setSearchOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 border-b last:border-0 border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 dark:text-white truncate">{res.label}</div>
                          <div className="text-[11px] text-slate-500 truncate">{res.meta}</div>
                        </div>
                        <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                          {res.type}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Branch Selector */}
            <select
              value={activeBranchId}
              onChange={(e) => setActiveBranch(e.target.value)}
              aria-label="Active branch scope"
              className="text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-slate-700 dark:text-slate-200 max-w-[140px] sm:max-w-[180px]"
            >
              <option value="all">All Branches</option>
              {db.branches.filter((b) => b.active).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.city}
                </option>
              ))}
            </select>

            {/* Role Switcher */}
            <select
              value={role}
              onChange={(e) => setActiveRole(e.target.value as RoleId)}
              aria-label="Demo role switcher"
              title="Demo roles — not secure authentication"
              className="text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-slate-700 dark:text-slate-200 max-w-[125px] sm:max-w-[165px]"
            >
              {ROLE_LIST.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-1.5 w-80 max-w-[90vw] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-elevated z-40 overflow-hidden">
                    <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">Local Alerts & Due Dates</span>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllNotificationsRead}
                          className="text-[11px] font-medium text-brand-700 dark:text-brand-400 hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {visibleNotifications.length === 0 ? (
                        <div className="p-4 text-xs text-slate-500 text-center">No alerts for this branch.</div>
                      ) : (
                        visibleNotifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              markNotificationRead(n.id);
                              setNotifOpen(false);
                              if (n.linkPath) navigate(n.linkPath);
                            }}
                            className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors ${
                              n.read ? 'opacity-65' : 'bg-brand-50/30 dark:bg-brand-950/20'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-medium text-slate-900 dark:text-white">{n.title}</span>
                              {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-brand-600 mt-1.5 shrink-0" />}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{n.message}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle light or dark mode"
              title={`Switch to ${db.settings.theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {db.settings.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Independent scroll container for active module content */}
        <div ref={mainScrollRef} className="flex-1 overflow-y-auto overscroll-contain print:overflow-visible flex flex-col">
          {/* Main page content */}
          <main className="flex-1 p-4 sm:p-5 lg:p-6 max-w-[1440px] w-full mx-auto">
            {children}
          </main>

          {/* Subtle footer */}
          <footer className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2 no-print">
            <span>
              {db.settings.productName} · Active Demo Role: <strong className="text-slate-700 dark:text-slate-300">{getRoleLabel(role)}</strong> (offline browser persistence — not production security)
            </span>
            <span>
              Powered by <strong className="text-brand-700 dark:text-brand-400">Legendary One</strong> — {db.settings.tagline}
            </span>
          </footer>
        </div>
      </div>

      <ToastContainer />
    </div>
  );
}
