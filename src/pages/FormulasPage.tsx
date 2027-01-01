import React, { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FlaskConical,
  Plus,
  RotateCcw,
  Search,
  Trash2,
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
  SlideOver,
  SwatchChip,
  Textarea,
  statusTone,
} from '../components/ui/Primitives';
import { makeId } from '../domain/calculations';
import { canAccess } from '../domain/permissions';
import { formulaRecordSchema } from '../domain/validation';
import { usePaintMixStore } from '../store/usePaintMixStore';
import type { FormulaMaterialLine, FormulaRecord, FormulaStatus } from '../types/domain';
import { exportToCsv } from '../utils/exporters';

const STATUSES: FormulaStatus[] = ['Draft', 'Pending Review', 'Approved', 'Rejected', 'Archived'];

export function FormulasPage() {
  const { db, saveFormula, reviewFormula, toggleArchiveFormula, addToast } = usePaintMixStore();
  const role = db.settings.activeRole;
  const activeBranchId = db.settings.activeBranchId;

  const canCreate = canAccess(role, 'formulas', 'create');
  const canEdit = canAccess(role, 'formulas', 'edit');
  const canReview = canAccess(role, 'formulas', 'approve') || canAccess(role, 'formulas', 'review');
  const canArchive = canAccess(role, 'formulas', 'archive');
  const canExport = canAccess(role, 'formulas', 'export');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selected, setSelected] = useState<FormulaRecord | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const defaultBranch = activeBranchId === 'all' ? db.branches[0]?.id ?? 'br_chn' : activeBranchId;
  const [form, setForm] = useState<{
    id?: string;
    colourCode: string;
    colourName: string;
    swatchHex: string;
    referenceVersion: string;
    baseSkuId: string;
    supplierFormulaId: string;
    approvalStatus: FormulaStatus;
    branchId: string;
    reviewNotes: string;
    materialLines: FormulaMaterialLine[];
  }>({
    colourCode: '',
    colourName: '',
    swatchHex: '#3730A3',
    referenceVersion: 'v1.0',
    baseSkuId: db.products[0]?.id ?? '',
    supplierFormulaId: '',
    approvalStatus: 'Draft',
    branchId: defaultBranch,
    reviewNotes: '',
    materialLines: [{ id: makeId('fm'), materialRef: '', description: '', enteredQuantityLabel: '', unit: 'ref' }],
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.formulas.filter((f) => {
      if (activeBranchId !== 'all' && f.branchId !== activeBranchId) return false;
      if (statusFilter !== 'all' && f.approvalStatus !== statusFilter) return false;
      if (statusFilter === 'all' && f.archived) return false;
      if (q) {
        return (
          f.refCode.toLowerCase().includes(q) ||
          f.colourCode.toLowerCase().includes(q) ||
          f.colourName.toLowerCase().includes(q) ||
          f.supplierFormulaId.toLowerCase().includes(q) ||
          f.baseSkuCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [db.formulas, activeBranchId, statusFilter, search]);

  const openCreate = () => {
    const firstProd = db.products.find((p) => !p.archived);
    setForm({
      colourCode: firstProd?.supplierColourCode ?? '',
      colourName: firstProd?.colourName ?? '',
      swatchHex: firstProd?.swatchHex ?? '#3730A3',
      referenceVersion: 'v1.0',
      baseSkuId: firstProd?.id ?? '',
      supplierFormulaId: '',
      approvalStatus: 'Pending Review',
      branchId: defaultBranch,
      reviewNotes: '',
      materialLines: [{ id: makeId('fm'), materialRef: 'SUP-REF-01', description: 'Supplier sheet reference entry', enteredQuantityLabel: 'Recorded offline', unit: 'ref' }],
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (f: FormulaRecord) => {
    setForm({
      id: f.id,
      colourCode: f.colourCode,
      colourName: f.colourName,
      swatchHex: f.swatchHex,
      referenceVersion: f.referenceVersion,
      baseSkuId: f.baseSkuId,
      supplierFormulaId: f.supplierFormulaId,
      approvalStatus: f.approvalStatus,
      branchId: f.branchId,
      reviewNotes: f.reviewNotes ?? '',
      materialLines: f.materialLines.length > 0 ? f.materialLines : [{ id: makeId('fm'), materialRef: '', description: '', enteredQuantityLabel: '', unit: 'ref' }],
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = formulaRecordSchema.safeParse(form);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => { nextErr[String(i.path[0])] = i.message; });
      setErrors(nextErr);
      return;
    }
    const baseProd = db.products.find((p) => p.id === form.baseSkuId);
    const res = saveFormula({
      id: form.id,
      ...parsed.data,
      baseSkuCode: baseProd?.sku ?? '',
      materialLines: form.materialLines.filter((l) => l.materialRef.trim() || l.description.trim()),
      enteredDate: new Date().toISOString().slice(0, 10),
    });
    if (!res.ok) {
      addToast('Validation error', res.error, 'error');
      return;
    }
    addToast(form.id ? 'Formula record updated' : 'Formula record created', res.data?.refCode, 'success');
    setModalOpen(false);
  };

  const addLine = () => {
    setForm((f) => ({
      ...f,
      materialLines: [...f.materialLines, { id: makeId('fm'), materialRef: '', description: '', enteredQuantityLabel: '', unit: 'ref' }],
    }));
  };

  return (
    <div>
      <PageHeader
        title="Formula Reference Records"
        subtitle="Manual metadata log and version approval history linked to supplier-entered sheets"
        actions={
          <>
            {canExport && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  exportToCsv(
                    'leo-paintmix-formulas',
                    filtered.map((f) => ({
                      Ref: f.refCode,
                      ColourCode: f.colourCode,
                      ColourName: f.colourName,
                      Version: f.referenceVersion,
                      BaseSKU: f.baseSkuCode,
                      SupplierFormulaID: f.supplierFormulaId,
                      LinesSupplied: f.materialLines.length,
                      ApprovalStatus: f.approvalStatus,
                      EnteredDate: f.enteredDate,
                    }))
                  );
                  addToast('CSV exported', `${filtered.length} formula record(s).`, 'success');
                }}
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" /> Log Formula Metadata
              </Button>
            )}
          </>
        }
      />

      <DisclaimerBar>
        <strong>Metadata Only:</strong> This module stores explicitly entered supplier formula IDs and reference notes only. LEO PaintMix does <strong>not</strong> generate chemical formulas, tint proportions, or mixing instructions.
      </DisclaimerBar>

      {/* Review summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {(['Pending Review', 'Approved', 'Draft', 'Rejected'] as FormulaStatus[]).map((st) => {
          const count = db.formulas.filter(
            (f) => !f.archived && f.approvalStatus === st && (activeBranchId === 'all' || f.branchId === activeBranchId)
          ).length;
          return (
            <button
              key={st}
              onClick={() => setStatusFilter(statusFilter === st ? 'all' : st)}
              className={`text-left rounded-xl border p-3 transition-colors ${
                statusFilter === st
                  ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-300'
              }`}
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">{st}</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">{count}</div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <Card className="p-3 mb-4 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search formula ref, colour code, base SKU, supplier ID..." className="pl-9" />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-44">
          <option value="all">All Active Statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={FlaskConical}
            title="No formula metadata records found"
            description="Adjust filters or log a supplier-entered formula reference record."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Ref / Colour</th>
                  <th className="px-3.5 py-2.5 font-semibold">Version</th>
                  <th className="px-3.5 py-2.5 font-semibold">Base SKU</th>
                  <th className="px-3.5 py-2.5 font-semibold">Supplier Formula ID</th>
                  <th className="px-3.5 py-2.5 font-semibold">Material Lines</th>
                  <th className="px-3.5 py-2.5 font-semibold">Approval</th>
                  <th className="px-3.5 py-2.5 font-semibold">Entered</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-2">
                        <SwatchChip hex={f.swatchHex} size="sm" />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{f.colourCode} · {f.colourName}</div>
                          <div className="text-[10px] font-mono text-slate-500">{f.refCode}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono">{f.referenceVersion}</td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-300">{f.baseSkuCode}</td>
                    <td className="px-3.5 py-2.5 font-mono">{f.supplierFormulaId}</td>
                    <td className="px-3.5 py-2.5">{f.materialLines.length} record line(s)</td>
                    <td className="px-3.5 py-2.5">
                      <Badge tone={statusTone(f.approvalStatus)}>{f.approvalStatus}</Badge>
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-500">{f.enteredDate}</td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <button onClick={() => { setSelected(f); setReviewNotes(f.reviewNotes ?? ''); }} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700" title="Review & details"><Eye className="w-3.5 h-3.5" /></button>
                      {canEdit && !f.archived && (
                        <button onClick={() => openEdit(f)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 ml-1" title="Edit"><Edit3 className="w-3.5 h-3.5" /></button>
                      )}
                      {canArchive && (
                        <button
                          onClick={() => {
                            toggleArchiveFormula(f.id);
                            addToast(f.archived ? 'Formula restored' : 'Formula archived', f.refCode, 'info');
                          }}
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 ml-1"
                          title={f.archived ? 'Restore' : 'Archive'}
                        >
                          {f.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Review & Detail SlideOver */}
      <SlideOver
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.refCode} — ${selected.colourName}` : ''}
        subtitle={selected ? `${selected.colourCode} · Version ${selected.referenceVersion}` : ''}
        footer={
          selected && canReview && !selected.archived && (
            <>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  reviewFormula(selected.id, 'Rejected', reviewNotes);
                  addToast('Formula rejected', selected.refCode, 'warning');
                  setSelected(null);
                }}
              >
                <XCircle className="w-3.5 h-3.5" /> Reject
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  reviewFormula(selected.id, 'Approved', reviewNotes);
                  addToast('Formula approved', `${selected.refCode} verified manually.`, 'success');
                  setSelected(null);
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve Record
              </Button>
            </>
          )
        }
      >
        {selected && (
          <>
            <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
              <SwatchChip hex={selected.swatchHex} size="lg" />
              <div>
                <div className="text-sm font-semibold">{selected.supplierFormulaId}</div>
                <div className="text-xs text-slate-500">Base SKU: <span className="font-mono">{selected.baseSkuCode}</span></div>
                <Badge tone={statusTone(selected.approvalStatus)} className="mt-1">{selected.approvalStatus}</Badge>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Supplied Material Record Lines</h3>
              <div className="space-y-1.5">
                {selected.materialLines.map((l) => (
                  <div key={l.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                    <div className="font-semibold font-mono text-slate-900 dark:text-white">{l.materialRef}</div>
                    <div className="text-slate-600 dark:text-slate-300">{l.description}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Entered ref: {l.enteredQuantityLabel} ({l.unit})</div>
                  </div>
                ))}
              </div>
            </div>

            {selected.reviewedBy && (
              <div className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                Last reviewed by <strong>{selected.reviewedBy}</strong> on {selected.reviewedAt?.slice(0, 10)}
              </div>
            )}

            {canReview && !selected.archived && (
              <Field label="Manual Review Notes">
                <Textarea rows={3} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} placeholder="Record verification notes against supplier printed binder..." />
              </Field>
            )}

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Version History for {selected.colourCode}</h3>
              <div className="space-y-1.5">
                {db.formulas.filter((f) => f.colourCode === selected.colourCode).map((v) => (
                  <div key={v.id} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span><strong>{v.referenceVersion}</strong> · {v.refCode} · {v.enteredDate}</span>
                    <Badge tone={statusTone(v.approvalStatus)}>{v.approvalStatus}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </SlideOver>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Formula Reference Record' : 'Log Formula Reference Metadata'}
        subtitle="Metadata storage only — never enter chemical recipes you do not intend as reference notes."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSubmit}>{form.id ? 'Save Changes' : 'Save Reference'}</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Base SKU" required error={errors.baseSkuId}>
              <Select
                value={form.baseSkuId}
                onChange={(e) => {
                  const prod = db.products.find((p) => p.id === e.target.value);
                  setForm({
                    ...form,
                    baseSkuId: e.target.value,
                    colourCode: prod?.supplierColourCode ?? form.colourCode,
                    colourName: prod?.colourName ?? form.colourName,
                    swatchHex: prod?.swatchHex ?? form.swatchHex,
                  });
                }}
              >
                {db.products.filter((p) => !p.archived).map((p) => (
                  <option key={p.id} value={p.id}>{p.sku} — {p.colourName}</option>
                ))}
              </Select>
            </Field>
            <Field label="Supplier-Entered Formula ID" required error={errors.supplierFormulaId}>
              <Input value={form.supplierFormulaId} onChange={(e) => setForm({ ...form, supplierFormulaId: e.target.value })} placeholder="e.g. SUP-KCH-4012-C" />
            </Field>
            <Field label="Colour Code" required error={errors.colourCode}>
              <Input value={form.colourCode} onChange={(e) => setForm({ ...form, colourCode: e.target.value })} />
            </Field>
            <Field label="Colour Name" required error={errors.colourName}>
              <Input value={form.colourName} onChange={(e) => setForm({ ...form, colourName: e.target.value })} />
            </Field>
            <Field label="Reference Version" required error={errors.referenceVersion}>
              <Input value={form.referenceVersion} onChange={(e) => setForm({ ...form, referenceVersion: e.target.value })} placeholder="e.g. v1.0" />
            </Field>
            <Field label="Approval Status" required>
              <Select value={form.approvalStatus} onChange={(e) => setForm({ ...form, approvalStatus: e.target.value as FormulaStatus })}>
                {STATUSES.filter((s) => s !== 'Archived').map((s) => <option key={s} value={s}>{s}</option>)}
              </Select>
            </Field>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Material Record Lines Supplied</span>
              <Button variant="outline" size="sm" onClick={addLine}><Plus className="w-3 h-3" /> Add Line</Button>
            </div>
            <div className="space-y-2">
              {form.materialLines.map((line, idx) => (
                <div key={line.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <Input
                    className="sm:col-span-3"
                    placeholder="Material Ref"
                    value={line.materialRef}
                    onChange={(e) => {
                      const next = [...form.materialLines];
                      next[idx] = { ...line, materialRef: e.target.value };
                      setForm({ ...form, materialLines: next });
                    }}
                  />
                  <Input
                    className="sm:col-span-4"
                    placeholder="Description / binder note"
                    value={line.description}
                    onChange={(e) => {
                      const next = [...form.materialLines];
                      next[idx] = { ...line, description: e.target.value };
                      setForm({ ...form, materialLines: next });
                    }}
                  />
                  <Input
                    className="sm:col-span-3"
                    placeholder="Entered ref note"
                    value={line.enteredQuantityLabel}
                    onChange={(e) => {
                      const next = [...form.materialLines];
                      next[idx] = { ...line, enteredQuantityLabel: e.target.value };
                      setForm({ ...form, materialLines: next });
                    }}
                  />
                  <div className="sm:col-span-2 flex items-center justify-end gap-1">
                    <Input
                      className="w-16"
                      value={line.unit}
                      onChange={(e) => {
                        const next = [...form.materialLines];
                        next[idx] = { ...line, unit: e.target.value };
                        setForm({ ...form, materialLines: next });
                      }}
                    />
                    {form.materialLines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, materialLines: form.materialLines.filter((l) => l.id !== line.id) })}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                        aria-label="Remove line"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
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
