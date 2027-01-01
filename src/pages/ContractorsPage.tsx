import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Pipette,
  Plus,
  Receipt,
  Search,
  Trash2,
  Truck,
  Users,
  XCircle,
} from 'lucide-react';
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
  SwatchChip,
  statusTone,
} from '../components/ui/Primitives';
import {
  computeContractorExposure,
  computeOrderTotals,
  formatCurrency,
  makeId,
} from '../domain/calculations';
import { canAccess } from '../domain/permissions';
import { contractorSchema } from '../domain/validation';
import { usePaintMixStore } from '../store/usePaintMixStore';
import type { OrderLine } from '../types/domain';
import { exportToCsv } from '../utils/exporters';

export function ContractorsPage() {
  const {
    db,
    saveContractor,
    setContractorStatus,
    saveOrder,
    updateOrderApproval,
    dispatchOrder,
    createTintJobFromOrder,
    createInvoice,
    addToast,
  } = usePaintMixStore();

  const role = db.settings.activeRole;
  const activeBranchId = db.settings.activeBranchId;
  const sym = db.settings.currencySymbol;
  const today = new Date().toISOString().slice(0, 10);

  const canCreate = canAccess(role, 'contractors', 'create');
  const canApprove = canAccess(role, 'contractors', 'approve');
  const canExport = canAccess(role, 'contractors', 'export');

  const [tab, setTab] = useState<'orders' | 'accounts'>('orders');
  const [search, setSearch] = useState('');
  const [contractorModal, setContractorModal] = useState(false);
  const [orderModal, setOrderModal] = useState(false);

  const defaultBranch = activeBranchId === 'all' ? db.branches[0]?.id ?? 'br_chn' : activeBranchId;

  const [cForm, setCForm] = useState({
    alias: '',
    companyName: '',
    contactAlias: '',
    phonePlaceholder: '90000-00000',
    cityLabel: 'Chennai',
    creditLimitEntered: 100000,
    paymentTerms: 'Net 30',
    status: 'Active' as 'Active' | 'On Hold' | 'Archived',
    branchId: defaultBranch,
    notes: '',
  });
  const [cErrors, setCErrors] = useState<Record<string, string>>({});

  const [oForm, setOForm] = useState<{
    contractorId: string;
    projectReference: string;
    quotationRef: string;
    terms: string;
    dueDate: string;
    branchId: string;
    lines: OrderLine[];
  }>({
    contractorId: db.contractors[0]?.id ?? '',
    projectReference: '',
    quotationRef: `QTN-${new Date().getFullYear()}-${Math.floor(200 + Math.random() * 799)}`,
    terms: 'Net 30',
    dueDate: '2027-01-15',
    branchId: defaultBranch,
    lines: [],
  });

  const contractors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.contractors.filter((c) => {
      if (activeBranchId !== 'all' && c.branchId !== activeBranchId) return false;
      if (q) {
        return (
          c.alias.toLowerCase().includes(q) ||
          c.refCode.toLowerCase().includes(q) ||
          c.companyName.toLowerCase().includes(q) ||
          c.cityLabel.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [db.contractors, activeBranchId, search]);

  const orders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.orders.filter((o) => {
      if (activeBranchId !== 'all' && o.branchId !== activeBranchId) return false;
      if (o.archived) return false;
      if (q) {
        return (
          o.refCode.toLowerCase().includes(q) ||
          o.contractorAlias.toLowerCase().includes(q) ||
          o.projectReference.toLowerCase().includes(q) ||
          o.quotationRef.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [db.orders, activeBranchId, search]);

  const openOrderBuilder = () => {
    const firstProd = db.products.find((p) => !p.archived);
    const firstCtr = db.contractors.find((c) => c.status !== 'Archived');
    setOForm({
      contractorId: firstCtr?.id ?? '',
      projectReference: '',
      quotationRef: `QTN-2027-${Math.floor(100 + Math.random() * 899)}`,
      terms: firstCtr?.paymentTerms ?? 'Net 30',
      dueDate: '2027-01-15',
      branchId: defaultBranch,
      lines: firstProd
        ? [
            {
              id: makeId('ol'),
              productId: firstProd.id,
              skuCode: firstProd.sku,
              description: firstProd.productName,
              colourCode: firstProd.supplierColourCode,
              swatchHex: firstProd.swatchHex,
              quantity: 4,
              unitPrice: firstProd.price,
              unitCost: firstProd.costPrice,
            },
          ]
        : [],
    });
    setOrderModal(true);
  };

  const handleSaveContractor = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = contractorSchema.safeParse(cForm);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => { errs[String(i.path[0])] = i.message; });
      setCErrors(errs);
      return;
    }
    const res = saveContractor(parsed.data);
    if (!res.ok) {
      addToast('Validation error', res.error, 'error');
      return;
    }
    addToast('Contractor account added', `${res.data?.refCode} · ${res.data?.alias}`, 'success');
    setContractorModal(false);
  };

  const handleSaveOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oForm.projectReference.trim()) {
      addToast('Missing field', 'Project reference is required.', 'error');
      return;
    }
    const res = saveOrder(oForm);
    if (!res.ok) {
      addToast('Could not create order', res.error, 'error');
      return;
    }
    addToast('Order created', `${res.data?.refCode} added for manual review.`, 'success');
    setOrderModal(false);
  };

  const addOrderLine = () => {
    const p = db.products.find((x) => !x.archived);
    if (!p) return;
    setOForm((f) => ({
      ...f,
      lines: [
        ...f.lines,
        {
          id: makeId('ol'),
          productId: p.id,
          skuCode: p.sku,
          description: p.productName,
          colourCode: p.supplierColourCode,
          swatchHex: p.swatchHex,
          quantity: 1,
          unitPrice: p.price,
          unitCost: p.costPrice,
        },
      ],
    }));
  };

  const orderTotals = computeOrderTotals(oForm.lines);

  return (
    <div>
      <PageHeader
        title="Contractor Accounts & Orders"
        subtitle="Quotations, manual credit limit checks, order approval, dispatch, and linked tint jobs"
        actions={
          <>
            {canExport && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  exportToCsv(
                    'leo-paintmix-orders',
                    orders.map((o) => {
                      const t = computeOrderTotals(o.lines);
                      return {
                        Ref: o.refCode,
                        Contractor: o.contractorAlias,
                        Project: o.projectReference,
                        Quotation: o.quotationRef,
                        OrderValue: t.totalPrice,
                        CreditLimitSnapshot: o.creditLimitSnapshot,
                        Terms: o.terms,
                        Approval: o.approvalStatus,
                        Dispatch: o.dispatchStatus,
                        Status: o.status,
                        DueDate: o.dueDate,
                      };
                    })
                  );
                  addToast('CSV exported', `${orders.length} order(s).`, 'success');
                }}
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </Button>
            )}
            {canCreate && (
              <Button variant="outline" size="sm" onClick={() => { setCErrors({}); setContractorModal(true); }}>
                <Users className="w-3.5 h-3.5" /> New Contractor
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={openOrderBuilder}>
                <Plus className="w-3.5 h-3.5" /> New Order / Quote
              </Button>
            )}
          </>
        }
      />

      <DisclaimerBar>
        <strong>Manual Credit Checks Only:</strong> Credit limits are user-entered administrative references. LEO PaintMix does not provide automated credit decisions, lending, KYC, or financial advice.
      </DisclaimerBar>

      {/* Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
          <button
            onClick={() => setTab('orders')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === 'orders' ? 'bg-brand-700 text-white' : 'text-slate-600 dark:text-slate-300'}`}
          >
            Orders & Quotations ({orders.length})
          </button>
          <button
            onClick={() => setTab('accounts')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === 'accounts' ? 'bg-brand-700 text-white' : 'text-slate-600 dark:text-slate-300'}`}
          >
            Contractor Credit Accounts ({contractors.length})
          </button>
        </div>
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search alias, project, quote..." className="pl-9" />
        </div>
      </div>

      {tab === 'accounts' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {contractors.map((c) => {
            const exp = computeContractorExposure(c, db.orders, db.invoices);
            const barColor = exp.utilizationPercent >= 90 ? 'bg-rose-600' : exp.utilizationPercent >= 70 ? 'bg-amber-500' : 'bg-brand-600';
            return (
              <Card key={c.id} className="p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">{c.alias}</div>
                      <div className="text-[11px] text-slate-500">{c.companyName}</div>
                    </div>
                    <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1.5 font-mono">{c.refCode} · {c.cityLabel} · {c.paymentTerms}</div>

                  <div className="mt-3 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Entered Credit Limit</span>
                      <span className="font-semibold tabular-nums">{formatCurrency(c.creditLimitEntered, sym)}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Open Exposure</span>
                      <span className={`font-semibold tabular-nums ${exp.isOverLimit ? 'text-rose-600' : ''}`}>
                        {formatCurrency(exp.totalExposure, sym)} ({exp.utilizationPercent}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full ${barColor}`} style={{ width: `${Math.min(100, exp.utilizationPercent)}%` }} />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Open Orders: {formatCurrency(exp.openOrdersValue, sym)}</span>
                      <span>Unpaid: {formatCurrency(exp.unpaidBalance, sym)}</span>
                    </div>
                  </div>
                </div>

                {canApprove && (
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex gap-2">
                    {c.status === 'On Hold' ? (
                      <Button size="sm" variant="outline" onClick={() => { setContractorStatus(c.id, 'Active'); addToast('Account released', c.alias, 'success'); }}>
                        Release Hold
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => { setContractorStatus(c.id, 'On Hold'); addToast('Account placed on hold', c.alias, 'warning'); }}>
                        Place Hold
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : orders.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="No contractor orders found" description="Create a new quotation or contractor order." />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Order / Quote</th>
                  <th className="px-3.5 py-2.5 font-semibold">Contractor / Project</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Order Value</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Credit Limit</th>
                  <th className="px-3.5 py-2.5 font-semibold">Terms</th>
                  <th className="px-3.5 py-2.5 font-semibold">Approval / Dispatch</th>
                  <th className="px-3.5 py-2.5 font-semibold">Status</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Workflow Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orders.map((o) => {
                  const totals = computeOrderTotals(o.lines);
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold font-mono text-slate-900 dark:text-white">{o.refCode}</div>
                        <div className="text-[11px] font-mono text-slate-500">{o.quotationRef}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold">{o.contractorAlias}</div>
                        <div className="text-[11px] text-slate-500 max-w-[190px] truncate">{o.projectReference}</div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(totals.totalPrice, sym)}</td>
                      <td className="px-3.5 py-2.5 text-right text-slate-500 tabular-nums">{formatCurrency(o.creditLimitSnapshot, sym)}</td>
                      <td className="px-3.5 py-2.5">{o.terms}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-col gap-1 items-start">
                          <Badge tone={statusTone(o.approvalStatus)}>{o.approvalStatus}</Badge>
                          <span className="text-[10px] text-slate-500">{o.dispatchStatus}</span>
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5"><Badge tone={statusTone(o.status)}>{o.status}</Badge></td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canApprove && (o.approvalStatus === 'Pending' || o.approvalStatus === 'On Hold') && (
                            <>
                              <button
                                onClick={() => { updateOrderApproval(o.id, 'Approved'); addToast('Order approved', o.refCode, 'success'); }}
                                className="p-1.5 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                title="Approve order"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => { updateOrderApproval(o.id, 'Rejected'); addToast('Order rejected', o.refCode, 'warning'); }}
                                className="p-1.5 rounded bg-rose-50 text-rose-700 hover:bg-rose-100"
                                title="Reject order"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {!o.tintJobId && o.approvalStatus === 'Approved' && o.status !== 'Cancelled' && (
                            <button
                              onClick={() => {
                                const r = createTintJobFromOrder(o.id, 0);
                                if (r.ok) addToast('Tint job created', `Created ${r.data?.refCode} from ${o.refCode}`, 'success');
                                else addToast('Error', r.error, 'error');
                              }}
                              className="p-1.5 rounded bg-brand-50 text-brand-700 hover:bg-brand-100"
                              title="Create linked tint job"
                            >
                              <Pipette className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {o.approvalStatus === 'Approved' && o.dispatchStatus !== 'Dispatched' && o.status !== 'Cancelled' && (
                            <button
                              onClick={() => {
                                const r = dispatchOrder(o.id);
                                if (r.ok) addToast('Order dispatched', o.refCode, 'success');
                                else addToast('Blocked', r.error, 'error');
                              }}
                              className="p-1.5 rounded bg-sky-50 text-sky-700 hover:bg-sky-100"
                              title="Mark dispatched"
                            >
                              <Truck className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {!o.invoiceId && o.approvalStatus === 'Approved' && o.status !== 'Cancelled' && canAccess(role, 'billing', 'create') && (
                            <button
                              onClick={() => {
                                const r = createInvoice({
                                  orderId: o.id,
                                  tintJobId: o.tintJobId,
                                  contractorId: o.contractorId,
                                  customerAlias: o.contractorAlias,
                                  issueDate: today,
                                  dueDate: o.dueDate,
                                  lines: o.lines.map((l) => ({
                                    id: makeId('il'),
                                    productId: l.productId,
                                    description: `${l.description} (${l.skuCode})`,
                                    colourCode: l.colourCode,
                                    quantity: l.quantity,
                                    unitPrice: l.unitPrice,
                                    unitCost: l.unitCost,
                                  })),
                                  discountAmount: 0,
                                  taxRatePercent: db.settings.defaultTaxRatePercent,
                                  taxLabel: db.settings.defaultTaxLabel,
                                  branchId: o.branchId,
                                  postImmediately: true,
                                });
                                if (r.ok) addToast('Demo invoice issued', `${r.data?.refCode} linked to ${o.refCode}`, 'success');
                                else addToast('Invoice blocked', r.error, 'error');
                              }}
                              className="p-1.5 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                              title="Issue demo invoice"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* New Contractor Modal */}
      <Modal
        open={contractorModal}
        onClose={() => setContractorModal(false)}
        title="Add Contractor Account"
        subtitle="Uses synthetic/placeholder aliases and manually entered credit limits."
        footer={
          <>
            <Button variant="outline" onClick={() => setContractorModal(false)}>Cancel</Button>
            <Button onClick={handleSaveContractor}>Save Account</Button>
          </>
        }
      >
        <form onSubmit={handleSaveContractor} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Contractor Alias" required error={cErrors.alias}>
            <Input value={cForm.alias} onChange={(e) => setCForm({ ...cForm, alias: e.target.value })} placeholder="e.g. Chola Builders" />
          </Field>
          <Field label="Company Name (Demo)" required error={cErrors.companyName}>
            <Input value={cForm.companyName} onChange={(e) => setCForm({ ...cForm, companyName: e.target.value })} />
          </Field>
          <Field label="Contact Alias" required error={cErrors.contactAlias}>
            <Input value={cForm.contactAlias} onChange={(e) => setCForm({ ...cForm, contactAlias: e.target.value })} />
          </Field>
          <Field label="Phone Placeholder" required error={cErrors.phonePlaceholder}>
            <Input value={cForm.phonePlaceholder} onChange={(e) => setCForm({ ...cForm, phonePlaceholder: e.target.value })} />
          </Field>
          <Field label="City Label" required>
            <Input value={cForm.cityLabel} onChange={(e) => setCForm({ ...cForm, cityLabel: e.target.value })} />
          </Field>
          <Field label={`Credit Limit Entered (${sym})`} required error={cErrors.creditLimitEntered}>
            <Input type="number" min="0" value={cForm.creditLimitEntered} onChange={(e) => setCForm({ ...cForm, creditLimitEntered: Number(e.target.value) })} />
          </Field>
          <Field label="Payment Terms" required>
            <Select value={cForm.paymentTerms} onChange={(e) => setCForm({ ...cForm, paymentTerms: e.target.value })}>
              <option value="Net 15">Net 15</option>
              <option value="Net 30">Net 30</option>
              <option value="Net 45">Net 45</option>
              <option value="Immediate">Immediate</option>
            </Select>
          </Field>
          <Field label="Branch" required>
            <Select value={cForm.branchId} onChange={(e) => setCForm({ ...cForm, branchId: e.target.value })}>
              {db.branches.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
            </Select>
          </Field>
        </form>
      </Modal>

      {/* New Order / Quotation Builder Modal */}
      <Modal
        open={orderModal}
        onClose={() => setOrderModal(false)}
        title="Contractor Order & Quotation Builder"
        subtitle="Creates a pending order snapshot with credit limit reference."
        size="xl"
        footer={
          <>
            <span className="text-xs font-semibold mr-auto">
              Total: {formatCurrency(orderTotals.totalPrice, sym)} · Est. Margin: {orderTotals.marginPercent}%
            </span>
            <Button variant="outline" onClick={() => setOrderModal(false)}>Cancel</Button>
            <Button onClick={handleSaveOrder}>Create Order</Button>
          </>
        }
      >
        <form onSubmit={handleSaveOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Contractor Account" required>
              <Select
                value={oForm.contractorId}
                onChange={(e) => {
                  const c = db.contractors.find((x) => x.id === e.target.value);
                  setOForm({ ...oForm, contractorId: e.target.value, terms: c?.paymentTerms ?? oForm.terms });
                }}
              >
                {db.contractors.filter((c) => c.status !== 'Archived').map((c) => (
                  <option key={c.id} value={c.id}>{c.alias} ({c.status} · Limit {formatCurrency(c.creditLimitEntered, sym)})</option>
                ))}
              </Select>
            </Field>
            <Field label="Project Reference" required>
              <Input value={oForm.projectReference} onChange={(e) => setOForm({ ...oForm, projectReference: e.target.value })} placeholder="e.g. Adyar Residence Phase 2" />
            </Field>
            <Field label="Quotation Reference" required>
              <Input value={oForm.quotationRef} onChange={(e) => setOForm({ ...oForm, quotationRef: e.target.value })} />
            </Field>
            <Field label="Due Date" required>
              <Input type="date" value={oForm.dueDate} onChange={(e) => setOForm({ ...oForm, dueDate: e.target.value })} />
            </Field>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Order Lines</span>
              <Button variant="outline" size="sm" onClick={addOrderLine}><Plus className="w-3 h-3" /> Add SKU Line</Button>
            </div>
            <div className="space-y-2">
              {oForm.lines.map((line, idx) => (
                <div key={line.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <div className="sm:col-span-5 flex items-center gap-2">
                    <SwatchChip hex={line.swatchHex} size="sm" />
                    <Select
                      value={line.productId}
                      onChange={(e) => {
                        const p = db.products.find((x) => x.id === e.target.value);
                        if (!p) return;
                        const next = [...oForm.lines];
                        next[idx] = {
                          ...line,
                          productId: p.id,
                          skuCode: p.sku,
                          description: p.productName,
                          colourCode: p.supplierColourCode,
                          swatchHex: p.swatchHex,
                          unitPrice: p.price,
                          unitCost: p.costPrice,
                        };
                        setOForm({ ...oForm, lines: next });
                      }}
                    >
                      {db.products.filter((p) => !p.archived).map((p) => (
                        <option key={p.id} value={p.id}>{p.sku} — {p.colourName}</option>
                      ))}
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      type="number"
                      min="1"
                      value={line.quantity}
                      onChange={(e) => {
                        const next = [...oForm.lines];
                        next[idx] = { ...line, quantity: Math.max(1, Number(e.target.value)) };
                        setOForm({ ...oForm, lines: next });
                      }}
                    />
                  </div>
                  <div className="sm:col-span-2 text-xs text-right tabular-nums">{formatCurrency(line.unitPrice, sym)}</div>
                  <div className="sm:col-span-2 text-xs font-semibold text-right tabular-nums">{formatCurrency(line.quantity * line.unitPrice, sym)}</div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setOForm({ ...oForm, lines: oForm.lines.filter((l) => l.id !== line.id) })}
                      className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
