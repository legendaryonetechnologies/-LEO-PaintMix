import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Kanban,
  List,
  Lock,
  Pipette,
  Plus,
  Search,
  Unlock,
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
import { computeLotAvailable, isDatePast } from '../domain/calculations';
import { canAccess } from '../domain/permissions';
import { tintJobSchema } from '../domain/validation';
import { usePaintMixStore } from '../store/usePaintMixStore';
import type { TintJob, TintJobStage } from '../types/domain';
import { exportToCsv } from '../utils/exporters';

const STAGES: TintJobStage[] = ['Queued', 'Materials Reserved', 'In Progress', 'Ready for Review', 'Completed', 'Held', 'Cancelled'];
const BOARD_STAGES: TintJobStage[] = ['Queued', 'Materials Reserved', 'In Progress', 'Ready for Review', 'Completed', 'Held'];

export function TintDeskPage() {
  const {
    db,
    saveTintJob,
    reserveTintJobStock,
    releaseTintJobStock,
    updateTintJobStage,
    reviewTintJob,
    addToast,
  } = usePaintMixStore();

  const role = db.settings.activeRole;
  const activeBranchId = db.settings.activeBranchId;
  const today = new Date().toISOString().slice(0, 10);

  const canCreate = canAccess(role, 'tint_desk', 'create');
  const canEdit = canAccess(role, 'tint_desk', 'edit');
  const canReview = canAccess(role, 'tint_desk', 'approve') || canAccess(role, 'tint_desk', 'review');
  const canExport = canAccess(role, 'tint_desk', 'export');

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [selected, setSelected] = useState<TintJob | null>(null);
  const [reserveLotId, setReserveLotId] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const defaultBranch = activeBranchId === 'all' ? db.branches[0]?.id ?? 'br_chn' : activeBranchId;
  const [form, setForm] = useState({
    id: undefined as string | undefined,
    jobTitle: '',
    customerAlias: '',
    productId: db.products[0]?.id ?? '',
    formulaId: '',
    colourCode: db.products[0]?.supplierColourCode ?? '',
    colourName: db.products[0]?.colourName ?? '',
    swatchHex: db.products[0]?.swatchHex ?? '#3730A3',
    quantity: 4,
    packUnit: 'L' as 'L' | 'kg' | 'ml',
    lotId: '',
    recordedMaterialIssue: 'Manual desk entry — pending lot check',
    workerAlias: db.settings.referenceLists.workers[0] ?? 'Priya D.',
    stage: 'Queued' as TintJobStage,
    dueDate: '2027-01-05',
    branchId: defaultBranch,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.tintJobs.filter((j) => {
      if (activeBranchId !== 'all' && j.branchId !== activeBranchId) return false;
      if (j.archived) return false;
      if (stageFilter !== 'all' && j.stage !== stageFilter) return false;
      if (q) {
        return (
          j.refCode.toLowerCase().includes(q) ||
          j.jobTitle.toLowerCase().includes(q) ||
          j.customerAlias.toLowerCase().includes(q) ||
          j.colourCode.toLowerCase().includes(q) ||
          j.workerAlias.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [db.tintJobs, activeBranchId, stageFilter, search]);

  const openCreate = () => {
    const first = db.products.find((p) => !p.archived);
    setForm({
      id: undefined,
      jobTitle: '',
      customerAlias: '',
      productId: first?.id ?? '',
      formulaId: '',
      colourCode: first?.supplierColourCode ?? '',
      colourName: first?.colourName ?? '',
      swatchHex: first?.swatchHex ?? '#3730A3',
      quantity: 4,
      packUnit: first?.packUnit ?? 'L',
      lotId: '',
      recordedMaterialIssue: 'Manual desk entry — pending lot reservation',
      workerAlias: db.settings.referenceLists.workers[0] ?? 'Priya D.',
      stage: 'Queued',
      dueDate: '2027-01-08',
      branchId: defaultBranch,
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (j: TintJob) => {
    setForm({
      id: j.id,
      jobTitle: j.jobTitle,
      customerAlias: j.customerAlias,
      productId: j.productId,
      formulaId: j.formulaId ?? '',
      colourCode: j.colourCode,
      colourName: j.colourName,
      swatchHex: j.swatchHex,
      quantity: j.quantity,
      packUnit: j.packUnit,
      lotId: j.lotId ?? '',
      recordedMaterialIssue: j.recordedMaterialIssue,
      workerAlias: j.workerAlias,
      stage: j.stage,
      dueDate: j.dueDate,
      branchId: j.branchId,
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = tintJobSchema.safeParse(form);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => { nextErr[String(i.path[0])] = i.message; });
      setErrors(nextErr);
      return;
    }
    const prod = db.products.find((p) => p.id === form.productId);
    const res = saveTintJob({
      ...parsed.data,
      id: form.id,
      skuLabel: prod ? `${prod.sku} (${prod.packSize} ${prod.packUnit})` : '',
    });
    if (!res.ok) {
      addToast('Validation error', res.error, 'error');
      return;
    }
    addToast(form.id ? 'Tint job updated' : 'Tint job logged', res.data?.refCode, 'success');
    setModalOpen(false);
  };

  const openDetail = (j: TintJob) => {
    setSelected(j);
    const matchingLots = db.stockLots.filter((l) => l.productId === j.productId && !l.archived && computeLotAvailable(l) >= j.quantity);
    setReserveLotId(j.lotId || matchingLots[0]?.id || '');
    setReviewNotes(j.reviewNotes ?? '');
  };

  // Refresh selected from store if updated
  const currentSelected = selected ? db.tintJobs.find((j) => j.id === selected.id) ?? null : null;

  return (
    <div>
      <PageHeader
        title="Tint Job Desk"
        subtitle="Track order preparation, base stock reservations, batch completion, and manual desk review"
        actions={
          <>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
              <button
                onClick={() => setViewMode('kanban')}
                className={`px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 ${viewMode === 'kanban' ? 'bg-brand-700 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                <Kanban className="w-3.5 h-3.5" /> Board
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 ${viewMode === 'table' ? 'bg-brand-700 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                <List className="w-3.5 h-3.5" /> Queue
              </button>
            </div>
            {canExport && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  exportToCsv(
                    'leo-paintmix-tint-jobs',
                    filtered.map((j) => ({
                      Ref: j.refCode,
                      Title: j.jobTitle,
                      Customer: j.customerAlias,
                      Colour: `${j.colourCode} ${j.colourName}`,
                      SKU: j.skuLabel,
                      Qty: j.quantity,
                      Worker: j.workerAlias,
                      Stage: j.stage,
                      Reserved: j.materialReserved ? 'Yes' : 'No',
                      DueDate: j.dueDate,
                      Review: j.reviewStatus,
                    }))
                  );
                  addToast('CSV exported', `${filtered.length} tint job(s).`, 'success');
                }}
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" /> New Tint Job
              </Button>
            )}
          </>
        }
      />

      <DisclaimerBar>
        <strong>Offline Administrative Log:</strong> Documents customer tint jobs and recorded material issues only. No physical tint dispenser connection or equipment operating instructions exist.
      </DisclaimerBar>

      {/* Filters */}
      <Card className="p-3 mb-4 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search job ref, customer, colour code, worker..." className="pl-9" />
        </div>
        <Select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className="sm:w-44">
          <option value="all">All Stages</option>
          {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState icon={Pipette} title="No tint jobs found" description="Create a new tint job or adjust your filters." />
        </Card>
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {BOARD_STAGES.map((stage) => {
            const items = filtered.filter((j) => j.stage === stage);
            return (
              <div key={stage} className="rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 flex flex-col min-h-[180px]">
                <div className="flex items-center justify-between mb-2.5 px-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{stage}</span>
                  <Badge tone={statusTone(stage)}>{items.length}</Badge>
                </div>
                <div className="space-y-2.5 flex-1">
                  {items.map((j) => {
                    const overdue = !['Completed', 'Cancelled'].includes(j.stage) && isDatePast(j.dueDate, today);
                    return (
                      <button
                        key={j.id}
                        onClick={() => openDetail(j)}
                        className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 shadow-sm hover:border-brand-400 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-mono font-semibold text-brand-700 dark:text-brand-400">{j.refCode}</span>
                          {overdue && <Badge tone="rose">Overdue</Badge>}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1">{j.jobTitle}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">{j.customerAlias}</div>
                        <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <SwatchChip hex={j.swatchHex} size="sm" />
                            <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">{j.colourCode}</span>
                          </div>
                          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 shrink-0">{j.quantity} packs</span>
                        </div>
                        <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-400">
                          <span>{j.workerAlias}</span>
                          <span>{j.materialReserved ? 'Stock Reserved' : 'Unreserved'}</span>
                        </div>
                      </button>
                    );
                  })}
                  {items.length === 0 && (
                    <div className="text-center text-[11px] text-slate-400 py-8">No jobs in this stage</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Job</th>
                  <th className="px-3.5 py-2.5 font-semibold">Customer</th>
                  <th className="px-3.5 py-2.5 font-semibold">Colour Ref</th>
                  <th className="px-3.5 py-2.5 font-semibold">SKU / Pack</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Qty</th>
                  <th className="px-3.5 py-2.5 font-semibold">Worker</th>
                  <th className="px-3.5 py-2.5 font-semibold">Stage</th>
                  <th className="px-3.5 py-2.5 font-semibold">Due</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((j) => (
                  <tr key={j.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-slate-900 dark:text-white">{j.refCode}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[180px]">{j.jobTitle}</div>
                    </td>
                    <td className="px-3.5 py-2.5">{j.customerAlias}</td>
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <SwatchChip hex={j.swatchHex} size="sm" />
                        <span className="font-mono">{j.colourCode}</span>
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px]">{j.skuLabel}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{j.quantity}</td>
                    <td className="px-3.5 py-2.5">{j.workerAlias}</td>
                    <td className="px-3.5 py-2.5"><Badge tone={statusTone(j.stage)}>{j.stage}</Badge></td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className={!['Completed', 'Cancelled'].includes(j.stage) && isDatePast(j.dueDate, today) ? 'text-rose-600 font-semibold' : ''}>
                        {j.dueDate}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <button onClick={() => openDetail(j)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700" title="Open desk"><Eye className="w-3.5 h-3.5" /></button>
                      {canEdit && (
                        <button onClick={() => openEdit(j)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 ml-1" title="Edit"><Edit3 className="w-3.5 h-3.5" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Detail SlideOver with Stock Reservation & Stage Transitions */}
      <SlideOver
        open={Boolean(currentSelected)}
        onClose={() => setSelected(null)}
        title={currentSelected ? `${currentSelected.refCode} — ${currentSelected.jobTitle}` : ''}
        subtitle={currentSelected ? `${currentSelected.customerAlias} · Due ${currentSelected.dueDate}` : ''}
        footer={
          currentSelected && canEdit && (
            <Button variant="outline" size="sm" onClick={() => { openEdit(currentSelected); setSelected(null); }}>
              <Edit3 className="w-3.5 h-3.5" /> Edit Job
            </Button>
          )
        }
      >
        {currentSelected && (
          <>
            <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <SwatchChip hex={currentSelected.swatchHex} size="lg" />
                <div>
                  <div className="text-sm font-semibold">{currentSelected.colourName} ({currentSelected.colourCode})</div>
                  <div className="text-xs text-slate-500">{currentSelected.skuLabel} · Qty: {currentSelected.quantity}</div>
                </div>
              </div>
              <Badge tone={statusTone(currentSelected.stage)}>{currentSelected.stage}</Badge>
            </div>

            {/* Stage Transition Controls */}
            {canEdit && currentSelected.stage !== 'Cancelled' && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Move Job Stage</div>
                <div className="flex flex-wrap gap-1.5">
                  {STAGES.filter((s) => s !== currentSelected.stage).map((st) => (
                    <Button
                      key={st}
                      size="sm"
                      variant={st === 'Completed' ? 'primary' : st === 'Cancelled' ? 'danger' : 'outline'}
                      onClick={() => {
                        const r = updateTintJobStage(currentSelected.id, st);
                        if (r.ok) addToast('Stage updated', `${currentSelected.refCode} → ${st}`, 'success');
                        else addToast('Blocked', r.error, 'error');
                      }}
                    >
                      {st}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {/* Atomic Stock Reservation Box */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Base Stock Reservation</span>
                <Badge tone={currentSelected.stockDeducted ? 'emerald' : currentSelected.materialReserved ? 'amber' : 'neutral'}>
                  {currentSelected.stockDeducted ? 'Stock Deducted' : currentSelected.materialReserved ? 'Reserved' : 'Not Reserved'}
                </Badge>
              </div>
              <p className="text-xs text-slate-500">{currentSelected.recordedMaterialIssue}</p>

              {!currentSelected.materialReserved && !currentSelected.stockDeducted && canEdit && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <Select value={reserveLotId} onChange={(e) => setReserveLotId(e.target.value)} className="flex-1">
                    <option value="">Select stock lot...</option>
                    {db.stockLots
                      .filter((l) => l.productId === currentSelected.productId && !l.archived)
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.refCode} · {l.lotNumber} (Avail: {computeLotAvailable(l)} {l.unit})
                        </option>
                      ))}
                  </Select>
                  <Button
                    size="sm"
                    disabled={!reserveLotId}
                    onClick={() => {
                      const r = reserveTintJobStock(currentSelected.id, reserveLotId);
                      if (r.ok) addToast('Stock reserved', `Reserved ${currentSelected.quantity} packs atomically.`, 'success');
                      else addToast('Reservation blocked', r.error, 'error');
                    }}
                  >
                    <Lock className="w-3.5 h-3.5" /> Reserve
                  </Button>
                </div>
              )}

              {currentSelected.materialReserved && !currentSelected.stockDeducted && canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const r = releaseTintJobStock(currentSelected.id);
                    if (r.ok) addToast('Reservation released', currentSelected.refCode, 'info');
                    else addToast('Blocked', r.error, 'error');
                  }}
                >
                  <Unlock className="w-3.5 h-3.5" /> Release Reservation
                </Button>
              )}
            </div>

            {/* Manual Review Section */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Manual Desk Review</span>
                <Badge tone={statusTone(currentSelected.reviewStatus)}>{currentSelected.reviewStatus}</Badge>
              </div>
              <Textarea rows={2} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} placeholder="Add manual review notes..." />
              {canReview && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      reviewTintJob(currentSelected.id, 'Approved', reviewNotes);
                      addToast('Job review approved', currentSelected.refCode, 'success');
                    }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      reviewTintJob(currentSelected.id, 'Rejected', reviewNotes);
                      addToast('Job held/rejected', currentSelected.refCode, 'warning');
                    }}
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject & Hold
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </SlideOver>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Tint Job' : 'Create Tint Job'}
        subtitle="Log an administrative tint job record linked to catalogue SKUs and workers."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSubmit}>{form.id ? 'Save Changes' : 'Create Job'}</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Job Title" required error={errors.jobTitle}>
            <Input value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} placeholder="e.g. Lobby Wall Silk Batch" />
          </Field>
          <Field label="Customer / Contractor Alias" required error={errors.customerAlias}>
            <Input value={form.customerAlias} onChange={(e) => setForm({ ...form, customerAlias: e.target.value })} placeholder="e.g. Pallava Homes" />
          </Field>
          <Field label="Base SKU / Pack" required>
            <Select
              value={form.productId}
              onChange={(e) => {
                const p = db.products.find((x) => x.id === e.target.value);
                setForm({
                  ...form,
                  productId: e.target.value,
                  colourCode: p?.supplierColourCode ?? form.colourCode,
                  colourName: p?.colourName ?? form.colourName,
                  swatchHex: p?.swatchHex ?? form.swatchHex,
                  packUnit: p?.packUnit ?? form.packUnit,
                });
              }}
            >
              {db.products.filter((p) => !p.archived).map((p) => (
                <option key={p.id} value={p.id}>{p.sku} — {p.colourName} ({p.packSize}{p.packUnit})</option>
              ))}
            </Select>
          </Field>
          <Field label="Linked Formula Ref (optional)">
            <Select value={form.formulaId} onChange={(e) => setForm({ ...form, formulaId: e.target.value })}>
              <option value="">None</option>
              {db.formulas.filter((f) => !f.archived).map((f) => (
                <option key={f.id} value={f.id}>{f.refCode} · {f.colourCode} ({f.approvalStatus})</option>
              ))}
            </Select>
          </Field>
          <Field label="Quantity (packs)" required error={errors.quantity}>
            <Input type="number" min="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} />
          </Field>
          <Field label="Due Date" required error={errors.dueDate}>
            <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </Field>
          <Field label="Assigned Worker" required>
            <Select value={form.workerAlias} onChange={(e) => setForm({ ...form, workerAlias: e.target.value })}>
              {db.settings.referenceLists.workers.map((w) => <option key={w} value={w}>{w}</option>)}
            </Select>
          </Field>
          <Field label="Branch" required>
            <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
              {db.branches.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Recorded Material Issue Note" required error={errors.recordedMaterialIssue}>
              <Input value={form.recordedMaterialIssue} onChange={(e) => setForm({ ...form, recordedMaterialIssue: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}
