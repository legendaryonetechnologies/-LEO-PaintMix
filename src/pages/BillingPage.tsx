import React, { useMemo, useState } from 'react';
import {
  Ban,
  CreditCard,
  Download,
  Eye,
  Plus,
  Printer,
  Receipt,
  Search,
} from 'lucide-react';
import { BrandLogo } from '../components/ui/BrandLogo';
import {
  Badge,
  Button,
  Card,
  DisclaimerBar,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  SlideOver,
  statusTone,
} from '../components/ui/Primitives';
import {
  computeInvoiceTotals,
  computeLotAvailable,
  formatCurrency,
  isDatePast,
  makeId,
} from '../domain/calculations';
import { canAccess } from '../domain/permissions';
import { usePaintMixStore } from '../store/usePaintMixStore';
import type { BillingInvoice, LocalPaymentRecord } from '../types/domain';
import { exportToCsv } from '../utils/exporters';

export function BillingPage() {
  const { db, createInvoice, recordPayment, voidInvoice, addToast } = usePaintMixStore();
  const role = db.settings.activeRole;
  const activeBranchId = db.settings.activeBranchId;
  const sym = db.settings.currencySymbol;
  const today = new Date().toISOString().slice(0, 10);

  const canCreate = canAccess(role, 'billing', 'create');
  const canEdit = canAccess(role, 'billing', 'edit');
  const canApprove = canAccess(role, 'billing', 'approve');
  const canExport = canAccess(role, 'billing', 'export');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<BillingInvoice | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');

  const [payForm, setPayForm] = useState({
    amount: 0,
    methodLabel: 'Cash Demo' as LocalPaymentRecord['methodLabel'],
    referenceNote: '',
  });

  const defaultBranch = activeBranchId === 'all' ? db.branches[0]?.id ?? 'br_chn' : activeBranchId;
  const [invForm, setInvForm] = useState({
    customerAlias: '',
    contractorId: '',
    productId: db.products[0]?.id ?? '',
    quantity: 2,
    discountAmount: 0,
    taxRatePercent: db.settings.defaultTaxRatePercent,
    dueDate: '2027-01-31',
    deductStockLotId: '',
    branchId: defaultBranch,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.invoices.filter((i) => {
      if (activeBranchId !== 'all' && i.branchId !== activeBranchId) return false;
      if (i.archived) return false;
      if (statusFilter !== 'all' && i.status !== statusFilter) return false;
      if (q) {
        return (
          i.refCode.toLowerCase().includes(q) ||
          i.customerAlias.toLowerCase().includes(q) ||
          (i.orderRef ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [db.invoices, activeBranchId, statusFilter, search]);

  const currentSelected = selected ? db.invoices.find((i) => i.id === selected.id) ?? null : null;

  const summary = useMemo(() => {
    const active = filtered.filter((i) => i.status !== 'Voided' && i.status !== 'Draft');
    const billed = active.reduce((s, i) => s + i.grandTotal, 0);
    const paid = active.reduce((s, i) => s + i.paidAmount, 0);
    const balance = active.reduce((s, i) => s + i.balanceAmount, 0);
    const cost = active.reduce((s, i) => s + i.materialCostTotal, 0);
    const taxable = active.reduce((s, i) => s + (i.subtotal - i.discountAmount), 0);
    return { billed, paid, balance, margin: taxable - cost };
  }, [filtered]);

  const previewProd = db.products.find((p) => p.id === invForm.productId);
  const previewTotals = computeInvoiceTotals(
    previewProd
      ? [{ id: 'tmp', productId: previewProd.id, description: previewProd.productName, quantity: invForm.quantity, unitPrice: previewProd.price, unitCost: previewProd.costPrice }]
      : [],
    invForm.discountAmount,
    invForm.taxRatePercent
  );

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewProd) return;
    if (!invForm.customerAlias.trim()) {
      addToast('Missing customer', 'Enter a customer or contractor alias.', 'error');
      return;
    }
    const res = createInvoice({
      contractorId: invForm.contractorId || undefined,
      customerAlias: invForm.customerAlias,
      issueDate: today,
      dueDate: invForm.dueDate,
      lines: [
        {
          id: makeId('il'),
          productId: previewProd.id,
          description: `${previewProd.productName} (${previewProd.packSize} ${previewProd.packUnit})`,
          colourCode: previewProd.supplierColourCode,
          quantity: invForm.quantity,
          unitPrice: previewProd.price,
          unitCost: previewProd.costPrice,
        },
      ],
      discountAmount: Number(invForm.discountAmount),
      taxRatePercent: Number(invForm.taxRatePercent),
      taxLabel: db.settings.defaultTaxLabel,
      branchId: invForm.branchId,
      deductStockLotId: invForm.deductStockLotId || undefined,
      postImmediately: true,
    });
    if (!res.ok) {
      addToast('Error', res.error, 'error');
      return;
    }
    addToast('Demo invoice created', `${res.data?.refCode} posted locally.`, 'success');
    setCreateOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="Billing & Demo Invoices"
        subtitle="Margin estimates, contractor balances, local payment entries, and printable demo tax receipts"
        actions={
          <>
            {canExport && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  exportToCsv(
                    'leo-paintmix-invoices',
                    filtered.map((i) => ({
                      Invoice: i.refCode,
                      OrderRef: i.orderRef ?? '',
                      Customer: i.customerAlias,
                      MaterialCost: i.materialCostTotal,
                      Subtotal: i.subtotal,
                      Discount: i.discountAmount,
                      Tax: i.taxAmount,
                      GrandTotal: i.grandTotal,
                      Paid: i.paidAmount,
                      Balance: i.balanceAmount,
                      Status: i.status,
                      IssueDate: i.issueDate,
                      DueDate: i.dueDate,
                    }))
                  );
                  addToast('CSV exported', `${filtered.length} invoice(s).`, 'success');
                }}
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="w-3.5 h-3.5" /> Create Demo Invoice
              </Button>
            )}
          </>
        }
      />

      <DisclaimerBar>
        <strong>Demo Documents Only:</strong> Invoices and tax rates are user-entered synthetic arithmetic for demonstration. No real payment gateway, GST filing, or legally valid invoicing is performed.
      </DisclaimerBar>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Card className="p-3.5">
          <div className="text-xs text-slate-500">Billed Total (Posted)</div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{formatCurrency(summary.billed, sym)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-xs text-slate-500">Paid (Demo Entries)</div>
          <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">{formatCurrency(summary.paid, sym)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-xs text-slate-500">Outstanding Balance</div>
          <div className="text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums mt-0.5">{formatCurrency(summary.balance, sym)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-xs text-slate-500">Est. Pre-Tax Margin</div>
          <div className="text-xl font-bold text-brand-700 dark:text-brand-400 tabular-nums mt-0.5">{formatCurrency(summary.margin, sym)}</div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-3 mb-4 flex flex-col sm:flex-row gap-2.5 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice ref, customer, order ref..." className="pl-9" />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-44">
          <option value="all">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Posted">Posted</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Paid">Paid</option>
          <option value="Voided">Voided</option>
        </Select>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState icon={Receipt} title="No invoices found" description="Create a new demo invoice or adjust filters." />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Invoice / Order</th>
                  <th className="px-3.5 py-2.5 font-semibold">Customer</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Cost</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Subtotal / Disc</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Total (Incl. Tax)</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Paid</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Balance</th>
                  <th className="px-3.5 py-2.5 font-semibold">Status</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((inv) => {
                  const overdue = inv.status !== 'Voided' && inv.status !== 'Draft' && inv.balanceAmount > 0 && isDatePast(inv.dueDate, today);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold font-mono text-slate-900 dark:text-white">{inv.refCode}</div>
                        <div className="text-[11px] font-mono text-slate-500">{inv.orderRef ?? inv.issueDate}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium">{inv.customerAlias}</div>
                        <div className="text-[10px] text-slate-500">Due {inv.dueDate}</div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-500">{formatCurrency(inv.materialCostTotal, sym)}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums">
                        {formatCurrency(inv.subtotal, sym)}
                        {inv.discountAmount > 0 && <span className="block text-[10px] text-emerald-600">−{formatCurrency(inv.discountAmount, sym)}</span>}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(inv.grandTotal, sym)}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{formatCurrency(inv.paidAmount, sym)}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums font-semibold">
                        <span className={overdue ? 'text-rose-600' : ''}>{formatCurrency(inv.balanceAmount, sym)}</span>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-col gap-1 items-start">
                          <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
                          {overdue && <Badge tone="rose">Overdue</Badge>}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <button onClick={() => setSelected(inv)} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700" title="View / Print"><Eye className="w-3.5 h-3.5" /></button>
                        {canEdit && inv.status !== 'Voided' && inv.balanceAmount > 0 && (
                          <button
                            onClick={() => {
                              setSelected(inv);
                              setPayForm({ amount: inv.balanceAmount, methodLabel: 'Cash Demo', referenceNote: '' });
                              setPayOpen(true);
                            }}
                            className="p-1.5 rounded hover:bg-emerald-100 text-emerald-700 ml-1"
                            title="Record local demo payment"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Printable Invoice Detail SlideOver */}
      <SlideOver
        open={Boolean(currentSelected) && !payOpen && !voidOpen}
        onClose={() => setSelected(null)}
        title={currentSelected ? `Demo Invoice ${currentSelected.refCode}` : ''}
        subtitle={currentSelected ? `${currentSelected.customerAlias} · ${currentSelected.status}` : ''}
        footer={
          currentSelected && (
            <>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" /> Print Demo Invoice
              </Button>
              {canApprove && currentSelected.status !== 'Voided' && (
                <Button variant="danger" size="sm" onClick={() => { setVoidReason(''); setVoidOpen(true); }}>
                  <Ban className="w-3.5 h-3.5" /> Void
                </Button>
              )}
              {canEdit && currentSelected.status !== 'Voided' && currentSelected.balanceAmount > 0 && (
                <Button
                  size="sm"
                  onClick={() => {
                    setPayForm({ amount: currentSelected.balanceAmount, methodLabel: 'Cash Demo', referenceNote: '' });
                    setPayOpen(true);
                  }}
                >
                  <CreditCard className="w-3.5 h-3.5" /> Record Payment
                </Button>
              )}
            </>
          )
        }
      >
        {currentSelected && (
          <div className="space-y-4 print-surface">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <BrandLogo />
              <div className="text-right text-[11px] text-slate-500">
                <div className="font-bold text-slate-900 dark:text-white text-xs">{db.settings.companyName}</div>
                <div>{db.settings.gstinPlaceholder}</div>
                <div className="text-amber-600 font-semibold mt-0.5">SYNTHETIC DEMO DOCUMENT</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">Billed To</span>
                <strong>{currentSelected.customerAlias}</strong>
              </div>
              <div className="text-right">
                <span className="text-slate-500 block">Issue / Due Date</span>
                <strong>{currentSelected.issueDate} / {currentSelected.dueDate}</strong>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800">
                  <tr>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Rate</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {currentSelected.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="px-3 py-2">{l.description} {l.colourCode && <span className="font-mono text-[10px] text-slate-500">({l.colourCode})</span>}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{l.quantity}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(l.unitPrice, sym)}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatCurrency(l.quantity * l.unitPrice, sym)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-1 text-xs ml-auto max-w-xs">
              <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="tabular-nums">{formatCurrency(currentSelected.subtotal, sym)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Discount</span><span className="tabular-nums">−{formatCurrency(currentSelected.discountAmount, sym)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">{currentSelected.taxLabel} ({currentSelected.taxRatePercent}%)</span><span className="tabular-nums">{formatCurrency(currentSelected.taxAmount, sym)}</span></div>
              <div className="flex justify-between font-bold text-sm border-t border-slate-200 dark:border-slate-700 pt-1.5"><span>Grand Total</span><span className="tabular-nums">{formatCurrency(currentSelected.grandTotal, sym)}</span></div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400"><span>Paid (Demo)</span><span className="tabular-nums">{formatCurrency(currentSelected.paidAmount, sym)}</span></div>
              <div className="flex justify-between font-semibold text-rose-700 dark:text-rose-400"><span>Balance Due</span><span className="tabular-nums">{formatCurrency(currentSelected.balanceAmount, sym)}</span></div>
            </div>

            {currentSelected.voidReason && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 text-xs text-rose-700">
                <strong>Voided Reason:</strong> {currentSelected.voidReason}
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Local Payment Records</h3>
              {currentSelected.payments.length === 0 ? (
                <div className="text-xs text-slate-400">No payments recorded yet.</div>
              ) : (
                <div className="space-y-1.5">
                  {currentSelected.payments.map((p) => (
                    <div key={p.id} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold">{p.refCode} · {p.methodLabel}</div>
                        <div className="text-[11px] text-slate-500">{p.referenceNote} · {p.recordedAt.slice(0, 10)}</div>
                      </div>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{formatCurrency(p.amount, sym)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SlideOver>

      {/* Create Demo Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Demo Invoice"
        subtitle="Optionally deduct recorded stock from an available lot atomically."
        footer={
          <>
            <span className="text-xs font-semibold mr-auto">Total: {formatCurrency(previewTotals.grandTotal, sym)}</span>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateInvoice}>Issue Demo Invoice</Button>
          </>
        }
      >
        <form onSubmit={handleCreateInvoice} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Link Contractor (optional)">
            <Select
              value={invForm.contractorId}
              onChange={(e) => {
                const c = db.contractors.find((x) => x.id === e.target.value);
                setInvForm({ ...invForm, contractorId: e.target.value, customerAlias: c?.alias ?? invForm.customerAlias });
              }}
            >
              <option value="">Walk-in / Manual</option>
              {db.contractors.filter((c) => c.status !== 'Archived').map((c) => (
                <option key={c.id} value={c.id}>{c.alias} ({c.refCode})</option>
              ))}
            </Select>
          </Field>
          <Field label="Customer Alias" required>
            <Input value={invForm.customerAlias} onChange={(e) => setInvForm({ ...invForm, customerAlias: e.target.value })} placeholder="e.g. Walk-in Customer" />
          </Field>
          <Field label="Paint SKU" required>
            <Select value={invForm.productId} onChange={(e) => setInvForm({ ...invForm, productId: e.target.value, deductStockLotId: '' })}>
              {db.products.filter((p) => !p.archived).map((p) => (
                <option key={p.id} value={p.id}>{p.sku} — {formatCurrency(p.price, sym)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Quantity" required>
            <Input type="number" min="1" value={invForm.quantity} onChange={(e) => setInvForm({ ...invForm, quantity: Math.max(1, Number(e.target.value)) })} />
          </Field>
          <Field label={`Discount (${sym})`}>
            <Input type="number" min="0" value={invForm.discountAmount} onChange={(e) => setInvForm({ ...invForm, discountAmount: Math.max(0, Number(e.target.value)) })} />
          </Field>
          <Field label={`${db.settings.defaultTaxLabel} Rate (%)`}>
            <Input type="number" min="0" max="50" value={invForm.taxRatePercent} onChange={(e) => setInvForm({ ...invForm, taxRatePercent: Number(e.target.value) })} />
          </Field>
          <Field label="Due Date" required>
            <Input type="date" value={invForm.dueDate} onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })} />
          </Field>
          <Field label="Deduct Stock From Lot (optional)">
            <Select value={invForm.deductStockLotId} onChange={(e) => setInvForm({ ...invForm, deductStockLotId: e.target.value })}>
              <option value="">Do not deduct</option>
              {db.stockLots
                .filter((l) => l.productId === invForm.productId && !l.archived && computeLotAvailable(l) >= invForm.quantity)
                .map((l) => (
                  <option key={l.id} value={l.id}>{l.refCode} · {l.lotNumber} (Avail: {computeLotAvailable(l)})</option>
                ))}
            </Select>
          </Field>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={currentSelected ? `Record Demo Payment — ${currentSelected.refCode}` : 'Record Payment'}
        subtitle={currentSelected ? `Remaining balance: ${formatCurrency(currentSelected.balanceAmount, sym)}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setPayOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                if (!currentSelected) return;
                const r = recordPayment(currentSelected.id, Number(payForm.amount), payForm.methodLabel, payForm.referenceNote);
                if (!r.ok) addToast('Payment blocked', r.error, 'error');
                else {
                  addToast('Demo payment recorded', currentSelected.refCode, 'success');
                  setPayOpen(false);
                }
              }}
            >
              Save Local Entry
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={`Amount (${sym})`} required>
            <Input type="number" step="0.01" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} />
          </Field>
          <Field label="Payment Method (Demo)">
            <Select value={payForm.methodLabel} onChange={(e) => setPayForm({ ...payForm, methodLabel: e.target.value as LocalPaymentRecord['methodLabel'] })}>
              <option value="Cash Demo">Cash Demo</option>
              <option value="UPI Demo">UPI Demo</option>
              <option value="Bank Transfer Demo">Bank Transfer Demo</option>
              <option value="Cheque Demo">Cheque Demo</option>
            </Select>
          </Field>
          <Field label="Reference Note">
            <Input value={payForm.referenceNote} onChange={(e) => setPayForm({ ...payForm, referenceNote: e.target.value })} placeholder="e.g. Demo receipt ref #1234" />
          </Field>
        </div>
      </Modal>

      {/* Void Invoice Modal */}
      <Modal
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        title={currentSelected ? `Void Invoice ${currentSelected.refCode}` : 'Void Invoice'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setVoidOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!currentSelected) return;
                const r = voidInvoice(currentSelected.id, voidReason);
                if (!r.ok) addToast('Cannot void', r.error, 'error');
                else {
                  addToast('Invoice voided', currentSelected.refCode, 'warning');
                  setVoidOpen(false);
                }
              }}
            >
              Confirm Void
            </Button>
          </>
        }
      >
        <Field label="Void Reason (required)" required>
          <Input value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="Explain why this invoice is being voided" />
        </Field>
      </Modal>
    </div>
  );
}
