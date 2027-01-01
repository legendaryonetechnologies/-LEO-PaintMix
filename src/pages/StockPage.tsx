import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Boxes,
  Download,
  Plus,
  Search,
  Upload,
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
  Textarea,
} from '../components/ui/Primitives';
import { computeLotAvailable, computeLotOnHand, formatCurrency, isDatePast } from '../domain/calculations';
import { canAccess } from '../domain/permissions';
import { stockLotSchema } from '../domain/validation';
import { usePaintMixStore } from '../store/usePaintMixStore';
import type { MovementType, StockLot } from '../types/domain';
import { exportToCsv, parseSpreadsheetFile } from '../utils/exporters';

export function StockPage() {
  const { db, saveStockLot, recordStockMovement, addToast } = usePaintMixStore();
  const role = db.settings.activeRole;
  const activeBranchId = db.settings.activeBranchId;
  const sym = db.settings.currencySymbol;
  const today = new Date().toISOString().slice(0, 10);

  const canCreate = canAccess(role, 'stock', 'create');
  const canEdit = canAccess(role, 'stock', 'edit');
  const canExport = canAccess(role, 'stock', 'export');

  const [tab, setTab] = useState<'lots' | 'ledger'>('lots');
  const [search, setSearch] = useState('');
  const [lotFilter, setLotFilter] = useState<'all' | 'low' | 'expired'>('all');

  const [lotModalOpen, setLotModalOpen] = useState(false);
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<Record<string, string>[]>([]);
  const [importError, setImportError] = useState('');

  const defaultBranch = activeBranchId === 'all' ? db.branches[0]?.id ?? 'br_chn' : activeBranchId;
  const [lotForm, setLotForm] = useState({
    productId: db.products[0]?.id ?? '',
    supplierName: db.settings.referenceLists.suppliers[0] ?? '',
    lotNumber: '',
    receivedQty: 20,
    unit: 'packs' as 'L' | 'kg' | 'ml' | 'packs',
    unitCost: 1200,
    locationLabel: db.settings.referenceLists.locations[0] ?? '',
    receivedDate: today,
    expiryDate: '2028-06-30',
    branchId: defaultBranch,
    notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [moveTarget, setMoveTarget] = useState<StockLot | null>(null);
  const [moveForm, setMoveForm] = useState({
    type: 'Receipt' as MovementType,
    quantity: 5,
    note: '',
    referenceCode: '',
  });

  const lots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.stockLots.filter((l) => {
      if (activeBranchId !== 'all' && l.branchId !== activeBranchId) return false;
      if (l.archived) return false;
      if (lotFilter === 'low' && computeLotAvailable(l) > db.settings.lowStockThreshold) return false;
      if (lotFilter === 'expired' && !isDatePast(l.expiryDate, today)) return false;
      if (q) {
        return (
          l.refCode.toLowerCase().includes(q) ||
          l.skuCode.toLowerCase().includes(q) ||
          l.lotNumber.toLowerCase().includes(q) ||
          l.supplierName.toLowerCase().includes(q) ||
          l.locationLabel.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [db.stockLots, activeBranchId, lotFilter, search, db.settings.lowStockThreshold, today]);

  const movements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.stockMovements.filter((m) => {
      if (activeBranchId !== 'all' && m.branchId !== activeBranchId) return false;
      if (q) {
        return (
          m.refCode.toLowerCase().includes(q) ||
          m.skuCode.toLowerCase().includes(q) ||
          m.note.toLowerCase().includes(q) ||
          (m.referenceCode ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [db.stockMovements, activeBranchId, search]);

  const handleSaveLot = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = stockLotSchema.safeParse(lotForm);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => { nextErr[String(i.path[0])] = i.message; });
      setErrors(nextErr);
      return;
    }
    const prod = db.products.find((p) => p.id === lotForm.productId);
    const res = saveStockLot({ ...parsed.data, skuCode: prod?.sku ?? '' });
    if (!res.ok) {
      addToast('Validation error', res.error, 'error');
      return;
    }
    addToast('Stock lot received', `${res.data?.refCode} (${res.data?.receivedQty} ${res.data?.unit})`, 'success');
    setLotModalOpen(false);
  };

  const handleMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget) return;
    const res = recordStockMovement({
      lotId: moveTarget.id,
      type: moveForm.type,
      quantity: Number(moveForm.quantity),
      note: moveForm.note,
      referenceCode: moveForm.referenceCode || undefined,
    });
    if (!res.ok) {
      addToast('Movement blocked', res.error, 'error');
      return;
    }
    addToast('Movement posted', `${moveForm.type} of ${moveForm.quantity} on ${moveTarget.refCode}`, 'success');
    setMoveModalOpen(false);
  };

  const handleFileChange = async (file?: File) => {
    if (!file) return;
    setImportError('');
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.rows.length === 0) {
        setImportError('No data rows found in file.');
        return;
      }
      setImportRows(parsed.rows.slice(0, 20));
    } catch {
      setImportError('Could not read spreadsheet. Upload a valid CSV or XLSX file.');
    }
  };

  const applyImport = () => {
    let added = 0;
    let skipped = 0;
    importRows.forEach((r) => {
      const sku = (r.SKU || r.sku || '').toUpperCase();
      const prod = db.products.find((p) => p.sku.toUpperCase() === sku);
      const qty = Number(r.Quantity || r.quantity || r.ReceivedQty || 0);
      if (!prod || !Number.isFinite(qty) || qty <= 0) {
        skipped++;
        return;
      }
      const res = saveStockLot({
        productId: prod.id,
        skuCode: prod.sku,
        supplierName: r.Supplier || r.supplier || 'Imported Supplier (Demo)',
        lotNumber: r.LotNumber || r.lot || `IMP-${Math.floor(1000 + Math.random() * 8999)}`,
        receivedQty: qty,
        unit: 'packs',
        unitCost: Number(r.UnitCost || prod.costPrice),
        locationLabel: r.Location || 'Receiving Bay',
        receivedDate: today,
        expiryDate: r.ExpiryDate || '2028-12-31',
        branchId: defaultBranch,
      });
      if (res.ok) added++;
      else skipped++;
    });
    addToast('Import summary', `Added ${added} lot(s); skipped ${skipped} invalid/duplicate row(s).`, added > 0 ? 'success' : 'warning');
    setImportOpen(false);
    setImportRows([]);
  };

  return (
    <div>
      <PageHeader
        title="Stock & Purchases"
        subtitle="Inventory lot balances, expiry checks, and authoritative movement journal"
        actions={
          <>
            {canCreate && (
              <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                <Upload className="w-3.5 h-3.5" /> Import CSV/XLSX
              </Button>
            )}
            {canExport && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (tab === 'lots') {
                    exportToCsv(
                      'leo-paintmix-stock-lots',
                      lots.map((l) => ({
                        Ref: l.refCode,
                        SKU: l.skuCode,
                        Lot: l.lotNumber,
                        Supplier: l.supplierName,
                        Received: l.receivedQty,
                        Reserved: l.reservedQty,
                        Issued: l.issuedQty,
                        Returned: l.returnedQty,
                        Available: computeLotAvailable(l),
                        Unit: l.unit,
                        UnitCost: l.unitCost,
                        Expiry: l.expiryDate,
                        Location: l.locationLabel,
                      }))
                    );
                  } else {
                    exportToCsv(
                      'leo-paintmix-stock-movements',
                      movements.map((m) => ({
                        Ref: m.refCode,
                        SKU: m.skuCode,
                        Type: m.type,
                        Quantity: m.quantity,
                        Unit: m.unit,
                        Reference: m.referenceCode ?? '',
                        Note: m.note,
                        Actor: m.actorAlias,
                        Timestamp: m.timestamp,
                      }))
                    );
                  }
                  addToast('CSV exported', `Exported current ${tab} view.`, 'success');
                }}
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </Button>
            )}
            {canCreate && (
              <Button
                size="sm"
                onClick={() => {
                  setLotForm({
                    productId: db.products.find((p) => !p.archived)?.id ?? '',
                    supplierName: db.settings.referenceLists.suppliers[0] ?? '',
                    lotNumber: '',
                    receivedQty: 20,
                    unit: 'packs',
                    unitCost: 1200,
                    locationLabel: db.settings.referenceLists.locations[0] ?? '',
                    receivedDate: today,
                    expiryDate: '2028-06-30',
                    branchId: defaultBranch,
                    notes: '',
                  });
                  setErrors({});
                  setLotModalOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Receive Stock Lot
              </Button>
            )}
          </>
        }
      />

      <DisclaimerBar>
        <strong>Ledger Integrity:</strong> Negative inventory is blocked automatically. Available = Received + Returned − Reserved − Issued. Expiry dates reflect manual entry only — no chemical storage or handling advice.
      </DisclaimerBar>

      {/* Tabs & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
          <button
            onClick={() => setTab('lots')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === 'lots' ? 'bg-brand-700 text-white' : 'text-slate-600 dark:text-slate-300'}`}
          >
            Inventory Lots ({lots.length})
          </button>
          <button
            onClick={() => setTab('ledger')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === 'ledger' ? 'bg-brand-700 text-white' : 'text-slate-600 dark:text-slate-300'}`}
          >
            Movement Ledger ({movements.length})
          </button>
        </div>

        <div className="flex gap-2 flex-1 sm:max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search SKU, lot, supplier, note..." className="pl-9" />
          </div>
          {tab === 'lots' && (
            <Select value={lotFilter} onChange={(e) => setLotFilter(e.target.value as typeof lotFilter)} className="w-36">
              <option value="all">All Lots</option>
              <option value="low">Low Stock</option>
              <option value="expired">Past Expiry</option>
            </Select>
          )}
        </div>
      </div>

      {tab === 'lots' ? (
        lots.length === 0 ? (
          <Card>
            <EmptyState icon={Boxes} title="No stock lots match your filter" description="Receive a new lot or clear your search filter." />
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">Ref / Lot</th>
                    <th className="px-3.5 py-2.5 font-semibold">SKU / Location</th>
                    <th className="px-3.5 py-2.5 font-semibold">Supplier</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">Recv</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">Rsvd</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">Iss / Ret</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">Avail</th>
                    <th className="px-3.5 py-2.5 font-semibold">Expiry</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">Unit Cost</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lots.map((l) => {
                    const avail = computeLotAvailable(l);
                    const onHand = computeLotOnHand(l);
                    const expired = isDatePast(l.expiryDate, today);
                    const low = avail <= db.settings.lowStockThreshold;
                    return (
                      <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold font-mono text-slate-900 dark:text-white">{l.refCode}</div>
                          <div className="text-[11px] font-mono text-slate-500">{l.lotNumber}</div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-mono">{l.skuCode}</div>
                          <div className="text-[11px] text-slate-500">{l.locationLabel}</div>
                        </td>
                        <td className="px-3.5 py-2.5 max-w-[150px] truncate">{l.supplierName}</td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums">{l.receivedQty}</td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums text-amber-700 dark:text-amber-400">{l.reservedQty}</td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums">{l.issuedQty} / {l.returnedQty}</td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums">
                          <span className={`font-bold ${low ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'}`}>{avail}</span>
                          <span className="block text-[10px] text-slate-400">on-hand {onHand}</span>
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          {expired ? <Badge tone="rose">Expired {l.expiryDate}</Badge> : <span className="text-slate-600 dark:text-slate-300">{l.expiryDate}</span>}
                        </td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums">{formatCurrency(l.unitCost, sym)}</td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          {canEdit && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setMoveTarget(l);
                                setMoveForm({ type: 'Receipt', quantity: 5, note: '', referenceCode: '' });
                                setMoveModalOpen(true);
                              }}
                            >
                              <ArrowDownUp className="w-3 h-3" /> Post Move
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Ref</th>
                  <th className="px-3.5 py-2.5 font-semibold">Timestamp</th>
                  <th className="px-3.5 py-2.5 font-semibold">SKU</th>
                  <th className="px-3.5 py-2.5 font-semibold">Type</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Qty</th>
                  <th className="px-3.5 py-2.5 font-semibold">Linked Ref</th>
                  <th className="px-3.5 py-2.5 font-semibold">Note</th>
                  <th className="px-3.5 py-2.5 font-semibold">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3.5 py-2.5 font-mono font-semibold">{m.refCode}</td>
                    <td className="px-3.5 py-2.5 text-slate-500 whitespace-nowrap">{m.timestamp.slice(0, 16).replace('T', ' ')}</td>
                    <td className="px-3.5 py-2.5 font-mono">{m.skuCode}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge tone={m.type === 'Receipt' || m.type === 'Return' ? 'emerald' : m.type === 'Issue' ? 'indigo' : 'amber'}>{m.type}</Badge>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">{m.quantity} {m.unit}</td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-300">{m.referenceCode ?? '—'}</td>
                    <td className="px-3.5 py-2.5 max-w-[220px] truncate">{m.note}</td>
                    <td className="px-3.5 py-2.5">{m.actorAlias}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Receive New Lot Modal */}
      <Modal
        open={lotModalOpen}
        onClose={() => setLotModalOpen(false)}
        title="Receive Stock Lot"
        subtitle="Creates a lot record and logs an opening Receipt movement."
        footer={
          <>
            <Button variant="outline" onClick={() => setLotModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveLot}>Receive Lot</Button>
          </>
        }
      >
        <form onSubmit={handleSaveLot} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="SKU" required>
            <Select
              value={lotForm.productId}
              onChange={(e) => {
                const p = db.products.find((x) => x.id === e.target.value);
                setLotForm({ ...lotForm, productId: e.target.value, unitCost: p?.costPrice ?? lotForm.unitCost });
              }}
            >
              {db.products.filter((p) => !p.archived).map((p) => (
                <option key={p.id} value={p.id}>{p.sku} — {p.colourName}</option>
              ))}
            </Select>
          </Field>
          <Field label="Supplier" required error={errors.supplierName}>
            <Input value={lotForm.supplierName} onChange={(e) => setLotForm({ ...lotForm, supplierName: e.target.value })} list="sup-list" />
            <datalist id="sup-list">{db.settings.referenceLists.suppliers.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          <Field label="Lot Number" required error={errors.lotNumber}>
            <Input value={lotForm.lotNumber} onChange={(e) => setLotForm({ ...lotForm, lotNumber: e.target.value })} placeholder="e.g. KC-27-001A" />
          </Field>
          <Field label="Storage Location Label" required error={errors.locationLabel}>
            <Input value={lotForm.locationLabel} onChange={(e) => setLotForm({ ...lotForm, locationLabel: e.target.value })} list="loc-list" />
            <datalist id="loc-list">{db.settings.referenceLists.locations.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          <Field label="Received Quantity" required error={errors.receivedQty}>
            <Input type="number" min="1" value={lotForm.receivedQty} onChange={(e) => setLotForm({ ...lotForm, receivedQty: Number(e.target.value) })} />
          </Field>
          <Field label={`Unit Cost (${sym})`} required error={errors.unitCost}>
            <Input type="number" step="0.01" value={lotForm.unitCost} onChange={(e) => setLotForm({ ...lotForm, unitCost: Number(e.target.value) })} />
          </Field>
          <Field label="Received Date" required>
            <Input type="date" value={lotForm.receivedDate} onChange={(e) => setLotForm({ ...lotForm, receivedDate: e.target.value })} />
          </Field>
          <Field label="Expiry Date (as entered)" required error={errors.expiryDate}>
            <Input type="date" value={lotForm.expiryDate} onChange={(e) => setLotForm({ ...lotForm, expiryDate: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Branch" required>
              <Select value={lotForm.branchId} onChange={(e) => setLotForm({ ...lotForm, branchId: e.target.value })}>
                {db.branches.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
              </Select>
            </Field>
          </div>
        </form>
      </Modal>

      {/* Post Stock Movement Modal */}
      <Modal
        open={moveModalOpen}
        onClose={() => setMoveModalOpen(false)}
        title={moveTarget ? `Post Movement — ${moveTarget.refCode}` : 'Post Movement'}
        subtitle={moveTarget ? `${moveTarget.skuCode} · Available: ${computeLotAvailable(moveTarget)} ${moveTarget.unit}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setMoveModalOpen(false)}>Cancel</Button>
            <Button onClick={handleMovement}>Post to Ledger</Button>
          </>
        }
      >
        <form onSubmit={handleMovement} className="space-y-3">
          <Field label="Movement Type" required>
            <Select value={moveForm.type} onChange={(e) => setMoveForm({ ...moveForm, type: e.target.value as MovementType })}>
              <option value="Receipt">Receipt (+)</option>
              <option value="Reservation">Reservation</option>
              <option value="Reservation Release">Reservation Release</option>
              <option value="Issue">Issue (−)</option>
              <option value="Return">Return (+)</option>
            </Select>
          </Field>
          <Field label="Quantity" required>
            <Input type="number" min="1" value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: Number(e.target.value) })} />
          </Field>
          <Field label="Reference Code (optional)">
            <Input value={moveForm.referenceCode} onChange={(e) => setMoveForm({ ...moveForm, referenceCode: e.target.value })} placeholder="e.g. PO-990" />
          </Field>
          <Field label="Reason / Note">
            <Textarea rows={2} value={moveForm.note} onChange={(e) => setMoveForm({ ...moveForm, note: e.target.value })} placeholder="Enter justification for ledger entry" />
          </Field>
        </form>
      </Modal>

      {/* CSV/Excel Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => { setImportOpen(false); setImportRows([]); setImportError(''); }}
        title="Import Stock Lots (CSV / XLSX)"
        subtitle="Expected columns: SKU, Quantity, LotNumber, Supplier, UnitCost, Location, ExpiryDate"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button disabled={importRows.length === 0} onClick={applyImport}>Import {importRows.length} Row(s)</Button>
          </>
        }
      >
        <div className="space-y-3">
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
            className="text-xs block w-full text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100"
          />
          {importError && <div className="text-xs text-rose-600">{importError}</div>}
          {importRows.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto max-h-56">
              <table className="w-full text-[11px] text-left">
                <thead className="bg-slate-50 dark:bg-slate-800">
                  <tr>
                    {Object.keys(importRows[0]).map((h) => <th key={h} className="px-2 py-1.5 font-semibold">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {importRows.slice(0, 8).map((row, idx) => (
                    <tr key={idx}>
                      {Object.values(row).map((v, i) => <td key={i} className="px-2 py-1">{v}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
