import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Palette,
  Pipette,
  Plus,
  Receipt,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Button, Card, PageHeader, SwatchChip, statusTone } from '../components/ui/Primitives';
import { computeLotAvailable, formatCurrency, isDatePast } from '../domain/calculations';
import { usePaintMixStore } from '../store/usePaintMixStore';

const CHART_COLORS = ['#3730a3', '#c2593f', '#5c7c66', '#d99126', '#2e7d7b', '#6d4c7d', '#2b547e'];

export function DashboardPage() {
  const { db } = usePaintMixStore();
  const navigate = useNavigate();
  const branchId = db.settings.activeBranchId;
  const sym = db.settings.currencySymbol;
  const today = new Date().toISOString().slice(0, 10);

  const scope = <T extends { branchId: string }>(arr: T[]) =>
    branchId === 'all' ? arr : arr.filter((x) => x.branchId === branchId);

  const products = useMemo(() => scope(db.products).filter((p) => !p.archived), [db.products, branchId]);
  const formulas = useMemo(() => scope(db.formulas).filter((f) => !f.archived), [db.formulas, branchId]);
  const tintJobs = useMemo(() => scope(db.tintJobs).filter((j) => !j.archived), [db.tintJobs, branchId]);
  const lots = useMemo(() => scope(db.stockLots).filter((l) => !l.archived), [db.stockLots, branchId]);
  const movements = useMemo(() => scope(db.stockMovements), [db.stockMovements, branchId]);
  const orders = useMemo(() => scope(db.orders).filter((o) => !o.archived), [db.orders, branchId]);
  const invoices = useMemo(() => scope(db.invoices).filter((i) => !i.archived), [db.invoices, branchId]);

  const metrics = useMemo(() => {
    const totalAvailablePacks = lots.reduce((s, l) => s + Math.max(0, computeLotAvailable(l)), 0);
    const totalReservedPacks = lots.reduce((s, l) => s + l.reservedQty, 0);
    const openTintJobs = tintJobs.filter((j) => !['Completed', 'Cancelled'].includes(j.stage));
    const overdueTintJobs = openTintJobs.filter((j) => isDatePast(j.dueDate, today));
    const activeOrders = orders.filter((o) => !['Cancelled', 'Invoiced'].includes(o.status));
    const postedInvs = invoices.filter((i) => i.status !== 'Voided' && i.status !== 'Draft');
    const revenue = postedInvs.reduce((s, i) => s + i.grandTotal, 0);
    const collected = postedInvs.reduce((s, i) => s + i.paidAmount, 0);
    const receivables = postedInvs.reduce((s, i) => s + i.balanceAmount, 0);
    const overdueInvs = postedInvs.filter((i) => i.balanceAmount > 0 && isDatePast(i.dueDate, today));
    const pendingFormulas = formulas.filter((f) => f.approvalStatus === 'Pending Review' || f.approvalStatus === 'Draft');
    const expiredLots = lots.filter((l) => isDatePast(l.expiryDate, today));
    const lowStockLots = lots.filter((l) => computeLotAvailable(l) <= db.settings.lowStockThreshold);

    return {
      totalAvailablePacks,
      totalReservedPacks,
      openTintJobs,
      overdueTintJobs,
      activeOrders,
      revenue,
      collected,
      receivables,
      overdueInvs,
      pendingFormulas,
      expiredLots,
      lowStockLots,
      movementCount: movements.length,
    };
  }, [lots, tintJobs, orders, invoices, formulas, movements, today, db.settings.lowStockThreshold]);

  // Stock by product type chart
  const stockByTypeData = useMemo(() => {
    const map = new Map<string, number>();
    lots.forEach((l) => {
      const prod = db.products.find((p) => p.id === l.productId);
      const key = prod ? prod.productType.replace(' Emulsion', '') : 'Other';
      map.set(key, (map.get(key) ?? 0) + Math.max(0, computeLotAvailable(l)));
    });
    return Array.from(map.entries()).map(([name, packs]) => ({ name, packs }));
  }, [lots, db.products]);

  // Tint jobs by stage chart
  const jobStageData = useMemo(() => {
    const map = new Map<string, number>();
    tintJobs.forEach((j) => {
      map.set(j.stage, (map.get(j.stage) ?? 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [tintJobs]);

  // Revenue vs Collected by branch/period
  const financeChartData = useMemo(() => {
    const map = new Map<string, { period: string; revenue: number; collected: number }>();
    invoices
      .filter((i) => i.status !== 'Voided' && i.status !== 'Draft')
      .forEach((inv) => {
        const curr = map.get(inv.datePeriod) ?? { period: inv.datePeriod, revenue: 0, collected: 0 };
        curr.revenue += inv.grandTotal;
        curr.collected += inv.paidAmount;
        map.set(inv.datePeriod, curr);
      });
    return Array.from(map.values()).sort((a, b) => a.period.localeCompare(b.period));
  }, [invoices]);

  const branchLabel =
    branchId === 'all' ? 'All Branches (Combined)' : db.branches.find((b) => b.id === branchId)?.name ?? branchId;

  const kpis = [
    { label: 'Available Base Stock', value: `${metrics.totalAvailablePacks} packs`, sub: `${metrics.totalReservedPacks} reserved`, icon: Boxes, to: '/stock', accent: 'text-brand-700 bg-brand-50 dark:bg-brand-950/60 dark:text-brand-300' },
    { label: 'Open Tint Jobs', value: String(metrics.openTintJobs.length), sub: `${metrics.overdueTintJobs.length} overdue`, icon: Pipette, to: '/tint-desk', accent: 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300' },
    { label: 'Active Contractor Orders', value: String(metrics.activeOrders.length), sub: `${orders.filter((o) => o.approvalStatus === 'Pending').length} pending approval`, icon: Users, to: '/contractors', accent: 'text-sky-700 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-300' },
    { label: 'Stock Movements', value: String(metrics.movementCount), sub: `${lots.length} active lots`, icon: ClipboardCheck, to: '/stock', accent: 'text-slate-700 bg-slate-100 dark:bg-slate-800 dark:text-slate-300' },
    { label: 'Receivables', value: formatCurrency(metrics.receivables, sym), sub: `${metrics.overdueInvs.length} overdue invoice(s)`, icon: AlertTriangle, to: '/billing', accent: 'text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300' },
    { label: 'Posted Revenue', value: formatCurrency(metrics.revenue, sym), sub: `${formatCurrency(metrics.collected, sym)} collected`, icon: TrendingUp, to: '/reports', accent: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300' },
  ];

  const workflowSteps = [
    { num: '1', label: 'Register SKU & Colour', to: '/catalogue' },
    { num: '2', label: 'Log Formula Ref', to: '/formulas' },
    { num: '3', label: 'Create Order / Tint Job', to: '/contractors' },
    { num: '4', label: 'Reserve & Complete Batch', to: '/tint-desk' },
    { num: '5', label: 'Invoice & Deduct Stock', to: '/billing' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Paint Dealer Operations Dashboard"
        subtitle={`${branchLabel} · Live figures derived from local browser store (demo data)`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/assistant')}>
              <Sparkles className="w-3.5 h-3.5" /> Ask Local Assistant
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/catalogue')}>
              <Palette className="w-3.5 h-3.5" /> Add SKU
            </Button>
            <Button size="sm" onClick={() => navigate('/tint-desk')}>
              <Plus className="w-3.5 h-3.5" /> New Tint Job
            </Button>
          </>
        }
      />

      {/* End-to-End Workflow Strip */}
      <Card className="p-3.5 bg-gradient-to-r from-brand-50/80 via-white to-slate-50 dark:from-brand-950/30 dark:via-slate-900 dark:to-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-brand-900 dark:text-brand-200 uppercase tracking-wide">
            Primary Dealer Workflow
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Click any stage to continue the linked end-to-end journey
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {workflowSteps.map((s) => (
            <Link
              key={s.num}
              to={s.to}
              className="group flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 py-2 hover:border-brand-400 dark:hover:border-brand-600 transition-colors"
            >
              <span className="w-5 h-5 rounded-full bg-brand-700 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                {s.num}
              </span>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate group-hover:text-brand-700 dark:group-hover:text-brand-300">
                {s.label}
              </span>
            </Link>
          ))}
        </div>
      </Card>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} to={kpi.to} className="group block">
              <Card className="p-4 hover:border-brand-300 dark:hover:border-brand-700 transition-colors h-full">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">{kpi.value}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{kpi.sub}</div>
                  </div>
                  <div className={`p-2.5 rounded-xl shrink-0 ${kpi.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Available Base Stock by Product Type</h2>
              <p className="text-xs text-slate-500">Packs derived from Received + Returned − Reserved − Issued</p>
            </div>
            <Link to="/stock" className="text-xs font-medium text-brand-700 dark:text-brand-400 hover:underline flex items-center gap-1">
              Open Ledger <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="h-64">
            {stockByTypeData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No stock lots recorded for this branch.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stockByTypeData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="packs" name="Available Packs" radius={[6, 6, 0, 0]}>
                    {stockByTypeData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Tint Jobs by Stage</h2>
              <p className="text-xs text-slate-500">{tintJobs.length} total non-archived jobs</p>
            </div>
          </div>
          <div className="h-64">
            {jobStageData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No tint jobs in scope.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={jobStageData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>
                    {jobStageData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Bottom Row: Revenue chart + Operational Queue & Exceptions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Revenue vs Collected by Period</h2>
              <p className="text-xs text-slate-500">Posted demo invoices (excludes Voided & Draft)</p>
            </div>
            <Link to="/billing" className="text-xs font-medium text-brand-700 dark:text-brand-400 hover:underline flex items-center gap-1">
              Billing <Receipt className="w-3 h-3" />
            </Link>
          </div>
          <div className="h-56">
            {financeChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No posted invoices yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeChartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => formatCurrency(val, sym)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="revenue" name="Billed Revenue" fill="#3730a3" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="collected" name="Collected (Demo)" fill="#5c7c66" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Actionable Exceptions & Pending Reviews</h2>
            <Badge tone="amber">{metrics.overdueInvs.length + metrics.expiredLots.length + metrics.overdueTintJobs.length + metrics.pendingFormulas.length} items</Badge>
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {metrics.overdueInvs.map((inv) => (
              <Link key={inv.id} to="/billing" className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 hover:bg-rose-50">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-rose-900 dark:text-rose-200">Overdue Invoice {inv.refCode}</div>
                  <div className="text-[11px] text-rose-700 dark:text-rose-300 truncate">{inv.customerAlias} · Due {inv.dueDate}</div>
                </div>
                <span className="text-xs font-bold text-rose-800 dark:text-rose-200 tabular-nums shrink-0">{formatCurrency(inv.balanceAmount, sym)}</span>
              </Link>
            ))}
            {metrics.expiredLots.map((lot) => (
              <Link key={lot.id} to="/stock" className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-rose-900 dark:text-rose-200">Expired Lot {lot.refCode}</div>
                  <div className="text-[11px] text-rose-700 dark:text-rose-300 truncate">{lot.skuCode} · Exp {lot.expiryDate}</div>
                </div>
                <Badge tone="rose">Verify</Badge>
              </Link>
            ))}
            {metrics.overdueTintJobs.map((job) => (
              <Link key={job.id} to="/tint-desk" className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20">
                <div className="min-w-0 flex items-center gap-2">
                  <SwatchChip hex={job.swatchHex} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-amber-900 dark:text-amber-200 truncate">Overdue Job {job.refCode}</div>
                    <div className="text-[11px] text-amber-700 dark:text-amber-300 truncate">{job.customerAlias} · Due {job.dueDate}</div>
                  </div>
                </div>
                <Badge tone={statusTone(job.stage)}>{job.stage}</Badge>
              </Link>
            ))}
            {metrics.pendingFormulas.map((f) => (
              <Link key={f.id} to="/formulas" className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-brand-200/80 dark:border-brand-800/60 bg-brand-50/50 dark:bg-brand-950/20">
                <div className="min-w-0 flex items-center gap-2">
                  <SwatchChip hex={f.swatchHex} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-brand-900 dark:text-brand-200 truncate">Formula {f.refCode} ({f.approvalStatus})</div>
                    <div className="text-[11px] text-brand-700 dark:text-brand-300 truncate">{f.colourCode} · {f.supplierFormulaId}</div>
                  </div>
                </div>
                <Badge tone="indigo">Review</Badge>
              </Link>
            ))}
            {metrics.overdueInvs.length + metrics.expiredLots.length + metrics.overdueTintJobs.length + metrics.pendingFormulas.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                No overdue items or pending exceptions for this branch!
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Featured Colour Palette Strip + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Featured Colour Catalogue Swatches</h2>
            <Link to="/catalogue" className="text-xs font-medium text-brand-700 dark:text-brand-400 hover:underline">
              View Gallery ({products.length})
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {products.slice(0, 6).map((p) => (
              <Link
                key={p.id}
                to="/catalogue"
                className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden hover:border-brand-400 transition-colors"
              >
                <div className="h-12 w-full" style={{ backgroundColor: p.swatchHex }} />
                <div className="p-2 bg-white dark:bg-slate-900">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{p.colourName}</div>
                  <div className="text-[10px] font-mono text-slate-500 truncate">{p.supplierColourCode} · {p.packSize}{p.packUnit}</div>
                </div>
              </Link>
            ))}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Audit Activity</h2>
            <Link to="/settings" className="text-xs font-medium text-brand-700 dark:text-brand-400 hover:underline">
              Full Log
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
            {db.auditLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-white">{log.action}</span>{' '}
                  <span className="font-mono text-[11px] text-brand-700 dark:text-brand-400">{log.entityRef}</span>
                  <p className="text-[11px] text-slate-500 truncate">{log.summary}</p>
                </div>
                <span className="text-[10px] text-slate-400 whitespace-nowrap shrink-0">{log.actorAlias}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
