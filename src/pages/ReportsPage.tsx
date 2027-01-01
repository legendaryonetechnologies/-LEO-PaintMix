import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Badge, Button, Card, Input, PageHeader, statusTone } from '../components/ui/Primitives';
import { computeContractorExposure, computeLotAvailable, formatCurrency } from '../domain/calculations';
import { usePaintMixStore } from '../store/usePaintMixStore';
import { exportToCsv, exportToExcel } from '../utils/exporters';

export function ReportsPage() {
  const { db, addToast } = usePaintMixStore();
  const branchId = db.settings.activeBranchId;
  const sym = db.settings.currencySymbol;

  const [reportType, setReportType] = useState<'colour_sales' | 'contractor_balance' | 'stock_summary' | 'tint_ops'>('colour_sales');
  const [dateFrom, setDateFrom] = useState('2026-11-01');
  const [dateTo, setDateTo] = useState('2027-01-31');

  const scope = <T extends { branchId: string }>(arr: T[]) =>
    branchId === 'all' ? arr : arr.filter((x) => x.branchId === branchId);

  const colourSalesRows = useMemo(() => {
    const map = new Map<string, { colourCode: string; qty: number; revenue: number; cost: number; invoices: number }>();
    scope(db.invoices)
      .filter((i) => !i.archived && i.status !== 'Voided' && i.status !== 'Draft' && i.issueDate >= dateFrom && i.issueDate <= dateTo)
      .forEach((inv) => {
        inv.lines.forEach((l) => {
          const key = l.colourCode || 'UNSPECIFIED';
          const curr = map.get(key) ?? { colourCode: key, qty: 0, revenue: 0, cost: 0, invoices: 0 };
          curr.qty += l.quantity;
          curr.revenue += l.quantity * l.unitPrice;
          curr.cost += l.quantity * l.unitCost;
          curr.invoices += 1;
          map.set(key, curr);
        });
      });
    return Array.from(map.values()).map((r) => ({
      ...r,
      margin: r.revenue - r.cost,
    }));
  }, [db.invoices, branchId, dateFrom, dateTo]);

  const contractorRows = useMemo(() => {
    return scope(db.contractors)
      .filter((c) => c.status !== 'Archived')
      .map((c) => {
        const exp = computeContractorExposure(c, db.orders, db.invoices);
        return {
          refCode: c.refCode,
          alias: c.alias,
          status: c.status,
          creditLimit: c.creditLimitEntered,
          openOrders: exp.openOrdersValue,
          unpaidBalance: exp.unpaidBalance,
          available: exp.availableCredit,
          utilization: exp.utilizationPercent,
        };
      });
  }, [db.contractors, db.orders, db.invoices, branchId]);

  const stockRows = useMemo(() => {
    return scope(db.stockLots)
      .filter((l) => !l.archived)
      .map((l) => ({
        refCode: l.refCode,
        skuCode: l.skuCode,
        lotNumber: l.lotNumber,
        received: l.receivedQty,
        reserved: l.reservedQty,
        issued: l.issuedQty,
        returned: l.returnedQty,
        available: computeLotAvailable(l),
        stockValue: Math.max(0, computeLotAvailable(l)) * l.unitCost,
      }));
  }, [db.stockLots, branchId]);

  const tintRows = useMemo(() => {
    return scope(db.tintJobs)
      .filter((j) => !j.archived)
      .map((j) => ({
        refCode: j.refCode,
        customer: j.customerAlias,
        colourCode: j.colourCode,
        qty: j.quantity,
        stage: j.stage,
        worker: j.workerAlias,
        dueDate: j.dueDate,
        review: j.reviewStatus,
      }));
  }, [db.tintJobs, branchId]);

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const map = {
      colour_sales: { name: 'colour-sales-report', rows: colourSalesRows as Record<string, unknown>[] },
      contractor_balance: { name: 'contractor-balances-report', rows: contractorRows as Record<string, unknown>[] },
      stock_summary: { name: 'stock-summary-report', rows: stockRows as Record<string, unknown>[] },
      tint_ops: { name: 'tint-operations-report', rows: tintRows as Record<string, unknown>[] },
    }[reportType];

    if (kind === 'csv') exportToCsv(map.name, map.rows);
    else exportToExcel(map.name, reportType, map.rows);
    addToast(`Exported ${kind.toUpperCase()}`, `${map.rows.length} row(s) matching current filters.`, 'success');
  };

  return (
    <div className="space-y-4">
      <div className="print-only mb-4 pb-3 border-b border-slate-300 flex items-center justify-between">
        <BrandLogo />
        <div className="text-right text-xs">
          <div className="font-bold">{db.settings.companyName}</div>
          <div>Period: {dateFrom} to {dateTo} (Demo Report)</div>
        </div>
      </div>

      <PageHeader
        title="Report Centre"
        subtitle="Reconciled summaries derived directly from local records — exports match visible rows"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
              <Download className="w-3.5 h-3.5" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </Button>
          </>
        }
      />

      {/* Controls */}
      <Card className="p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'colour_sales', label: 'Sales by Colour Ref' },
            { id: 'contractor_balance', label: 'Contractor Balances' },
            { id: 'stock_summary', label: 'Stock Ledger Summary' },
            { id: 'tint_ops', label: 'Tint Job Operations' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setReportType(t.id as typeof reportType)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                reportType === t.id
                  ? 'bg-brand-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {reportType === 'colour_sales' && (
          <div className="flex items-center gap-2 text-xs">
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-36" />
            <span className="text-slate-400">to</span>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-36" />
          </div>
        )}
      </Card>

      {/* Report Views */}
      {reportType === 'colour_sales' && (
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="text-sm font-semibold mb-3">Revenue & Est. Margin by Supplier Colour Code</h2>
            <div className="h-64">
              {colourSalesRows.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">No posted invoice lines in this date range.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={colourSalesRows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="colourCode" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: number) => formatCurrency(val, sym)} />
                    <Bar dataKey="revenue" name="Pre-Tax Revenue" fill="#3730a3" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="margin" name="Est. Margin" fill="#5c7c66" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Colour Code</th>
                    <th className="px-4 py-2.5 text-right">Packs Sold</th>
                    <th className="px-4 py-2.5 text-right">Line Count</th>
                    <th className="px-4 py-2.5 text-right">Pre-Tax Revenue</th>
                    <th className="px-4 py-2.5 text-right">Material Cost</th>
                    <th className="px-4 py-2.5 text-right">Est. Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {colourSalesRows.map((r) => (
                    <tr key={r.colourCode}>
                      <td className="px-4 py-2.5 font-mono font-semibold">{r.colourCode}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.qty}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.invoices}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-medium">{formatCurrency(r.revenue, sym)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">{formatCurrency(r.cost, sym)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">{formatCurrency(r.margin, sym)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {reportType === 'contractor_balance' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Ref / Contractor</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Credit Limit</th>
                  <th className="px-4 py-2.5 text-right">Open Orders</th>
                  <th className="px-4 py-2.5 text-right">Unpaid Balance</th>
                  <th className="px-4 py-2.5 text-right">Available</th>
                  <th className="px-4 py-2.5 text-right">Util %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {contractorRows.map((r) => (
                  <tr key={r.refCode}>
                    <td className="px-4 py-2.5 font-semibold">{r.alias} <span className="font-mono text-[10px] text-slate-400">({r.refCode})</span></td>
                    <td className="px-4 py-2.5"><Badge tone={statusTone(r.status)}>{r.status}</Badge></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(r.creditLimit, sym)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(r.openOrders, sym)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-rose-700 dark:text-rose-400">{formatCurrency(r.unpaidBalance, sym)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(r.available, sym)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.utilization}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {reportType === 'stock_summary' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Lot Ref</th>
                  <th className="px-4 py-2.5">SKU</th>
                  <th className="px-4 py-2.5 text-right">Recv</th>
                  <th className="px-4 py-2.5 text-right">Rsvd</th>
                  <th className="px-4 py-2.5 text-right">Issued</th>
                  <th className="px-4 py-2.5 text-right">Returned</th>
                  <th className="px-4 py-2.5 text-right">Available</th>
                  <th className="px-4 py-2.5 text-right">Est. Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {stockRows.map((r) => (
                  <tr key={r.refCode}>
                    <td className="px-4 py-2.5 font-mono font-semibold">{r.refCode}</td>
                    <td className="px-4 py-2.5 font-mono">{r.skuCode}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.received}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.reserved}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.issued}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.returned}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-bold">{r.available}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(r.stockValue, sym)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {reportType === 'tint_ops' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Job Ref</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Colour</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5">Worker</th>
                  <th className="px-4 py-2.5">Stage</th>
                  <th className="px-4 py-2.5">Review</th>
                  <th className="px-4 py-2.5">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tintRows.map((r) => (
                  <tr key={r.refCode}>
                    <td className="px-4 py-2.5 font-mono font-semibold">{r.refCode}</td>
                    <td className="px-4 py-2.5">{r.customer}</td>
                    <td className="px-4 py-2.5 font-mono">{r.colourCode}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.qty}</td>
                    <td className="px-4 py-2.5">{r.worker}</td>
                    <td className="px-4 py-2.5"><Badge tone={statusTone(r.stage)}>{r.stage}</Badge></td>
                    <td className="px-4 py-2.5"><Badge tone={statusTone(r.review)}>{r.review}</Badge></td>
                    <td className="px-4 py-2.5">{r.dueDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
