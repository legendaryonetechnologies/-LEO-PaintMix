import React, { useMemo, useState } from 'react';
import {
  Archive,
  Copy,
  Download,
  Edit3,
  Eye,
  LayoutGrid,
  List,
  Palette,
  Plus,
  RotateCcw,
  Search,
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
} from '../components/ui/Primitives';
import { computeLotAvailable, formatCurrency } from '../domain/calculations';
import { canAccess } from '../domain/permissions';
import { paintProductSchema } from '../domain/validation';
import { usePaintMixStore } from '../store/usePaintMixStore';
import type { FinishType, PaintProduct, ProductType } from '../types/domain';
import { exportToCsv } from '../utils/exporters';

const PRODUCT_TYPES: ProductType[] = [
  'Interior Emulsion',
  'Exterior Emulsion',
  'Primer',
  'Enamel',
  'Wood Finish',
  'Waterproofing',
  'Base Coat',
];

const FINISH_TYPES: FinishType[] = ['Matte', 'Eggshell', 'Satin', 'Silk', 'Semi-Gloss', 'Gloss', 'Textured'];

const emptyForm = (branchId: string) => ({
  id: undefined as string | undefined,
  sku: '',
  brandLabel: 'Kaveri Chroma',
  productName: '',
  productType: 'Interior Emulsion' as ProductType,
  finish: 'Silk' as FinishType,
  packSize: 4,
  packUnit: 'L' as 'L' | 'kg' | 'ml',
  supplierColourCode: '',
  colourName: '',
  swatchHex: '#3730A3',
  price: 1500,
  costPrice: 1080,
  active: true,
  branchId,
  notes: '',
});

export function CataloguePage() {
  const { db, saveProduct, duplicateProduct, toggleArchiveProduct, addToast } = usePaintMixStore();
  const role = db.settings.activeRole;
  const activeBranchId = db.settings.activeBranchId;
  const sym = db.settings.currencySymbol;

  const canCreate = canAccess(role, 'catalogue', 'create');
  const canEdit = canAccess(role, 'catalogue', 'edit');
  const canArchive = canAccess(role, 'catalogue', 'archive');
  const canExport = canAccess(role, 'catalogue', 'export');

  const [viewMode, setViewMode] = useState<'gallery' | 'table'>('gallery');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [finishFilter, setFinishFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'archived' | 'all'>('active');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(() => emptyForm(activeBranchId === 'all' ? db.branches[0]?.id ?? 'br_chn' : activeBranchId));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<PaintProduct | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.products.filter((p) => {
      if (activeBranchId !== 'all' && p.branchId !== activeBranchId) return false;
      if (statusFilter === 'active' && (p.archived || !p.active)) return false;
      if (statusFilter === 'inactive' && (p.archived || p.active)) return false;
      if (statusFilter === 'archived' && !p.archived) return false;
      if (typeFilter !== 'all' && p.productType !== typeFilter) return false;
      if (finishFilter !== 'all' && p.finish !== finishFilter) return false;
      if (q) {
        return (
          p.sku.toLowerCase().includes(q) ||
          p.refCode.toLowerCase().includes(q) ||
          p.colourName.toLowerCase().includes(q) ||
          p.supplierColourCode.toLowerCase().includes(q) ||
          p.brandLabel.toLowerCase().includes(q) ||
          p.productName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [db.products, activeBranchId, statusFilter, typeFilter, finishFilter, search]);

  const openCreate = () => {
    setForm(emptyForm(activeBranchId === 'all' ? db.branches[0]?.id ?? 'br_chn' : activeBranchId));
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (p: PaintProduct) => {
    setForm({
      id: p.id,
      sku: p.sku,
      brandLabel: p.brandLabel,
      productName: p.productName,
      productType: p.productType,
      finish: p.finish,
      packSize: p.packSize,
      packUnit: p.packUnit,
      supplierColourCode: p.supplierColourCode,
      colourName: p.colourName,
      swatchHex: p.swatchHex,
      price: p.price,
      costPrice: p.costPrice,
      active: p.active,
      branchId: p.branchId,
      notes: p.notes ?? '',
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = paintProductSchema.safeParse(form);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((iss) => {
        nextErr[String(iss.path[0])] = iss.message;
      });
      setErrors(nextErr);
      return;
    }
    const res = saveProduct({ ...parsed.data, id: form.id });
    if (!res.ok) {
      addToast('Validation error', res.error, 'error');
      return;
    }
    addToast(form.id ? 'Product updated' : 'Product registered', `${res.data?.refCode} · ${res.data?.sku}`, 'success');
    setModalOpen(false);
  };

  const handleExport = () => {
    exportToCsv(
      'leo-paintmix-catalogue',
      filtered.map((p) => ({
        Ref: p.refCode,
        SKU: p.sku,
        Brand: p.brandLabel,
        ProductName: p.productName,
        Type: p.productType,
        Finish: p.finish,
        PackSize: `${p.packSize} ${p.packUnit}`,
        ColourCode: p.supplierColourCode,
        ColourName: p.colourName,
        SwatchHex: p.swatchHex,
        PriceINR: p.price,
        CostINR: p.costPrice,
        Status: p.archived ? 'Archived' : p.active ? 'Active' : 'Inactive',
      }))
    );
    addToast('CSV exported', `${filtered.length} catalogue record(s) exported.`, 'success');
  };

  const getBranchCode = (id: string) => db.branches.find((b) => b.id === id)?.code ?? id;
  const getSkuAvailable = (productId: string) =>
    db.stockLots.filter((l) => l.productId === productId && !l.archived).reduce((s, l) => s + Math.max(0, computeLotAvailable(l)), 0);

  return (
    <div>
      <PageHeader
        title="Paint & Colour Catalogue"
        subtitle="Browse paint base SKUs, pack variants, and illustrative colour reference swatches"
        actions={
          <>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
              <button
                onClick={() => setViewMode('gallery')}
                className={`px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 ${viewMode === 'gallery' ? 'bg-brand-700 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Swatches
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 ${viewMode === 'table' ? 'bg-brand-700 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                <List className="w-3.5 h-3.5" /> Table
              </button>
            </div>
            {canExport && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="w-3.5 h-3.5" /> Export CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" /> Register SKU
              </Button>
            )}
          </>
        }
      />

      <DisclaimerBar>
        <strong>Colour Swatch Notice:</strong> Displayed sample swatches are illustrative digital approximations only — no exact physical paint colour match guarantee is provided.
      </DisclaimerBar>

      {/* Filters */}
      <Card className="p-3 mb-4 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search SKU, colour name, supplier code, brand..." className="pl-9" />
        </div>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="sm:w-44">
          <option value="all">All Product Types</option>
          {PRODUCT_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </Select>
        <Select value={finishFilter} onChange={(e) => setFinishFilter(e.target.value)} className="sm:w-36">
          <option value="all">All Finishes</option>
          {FINISH_TYPES.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="sm:w-36">
          <option value="active">Active Only</option>
          <option value="inactive">Inactive</option>
          <option value="archived">Archived</option>
          <option value="all">All Statuses</option>
        </Select>
      </Card>

      {/* Content */}
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Palette}
            title="No paint SKUs match your filters"
            description="Try clearing search/filter criteria or register a new SKU in the catalogue."
            action={canCreate ? <Button size="sm" onClick={openCreate}><Plus className="w-3.5 h-3.5" /> Register SKU</Button> : undefined}
          />
        </Card>
      ) : viewMode === 'gallery' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((p) => {
            const avail = getSkuAvailable(p.id);
            return (
              <Card key={p.id} className="overflow-hidden flex flex-col group hover:border-brand-400 transition-colors">
                <button
                  onClick={() => setSelected(p)}
                  className="h-28 w-full relative text-left"
                  style={{ backgroundColor: p.swatchHex }}
                  aria-label={`View ${p.colourName}`}
                >
                  <div className="absolute top-2 left-2 flex gap-1">
                    <span className="px-2 py-0.5 rounded bg-black/50 text-white text-[10px] font-mono backdrop-blur-sm">
                      {p.supplierColourCode}
                    </span>
                  </div>
                  <div className="absolute bottom-2 right-2">
                    <span className="px-2 py-0.5 rounded bg-white/90 text-slate-900 text-[10px] font-semibold">
                      {p.packSize} {p.packUnit}
                    </span>
                  </div>
                </button>
                <div className="p-3.5 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{p.colourName}</div>
                      <div className="text-[11px] font-mono text-slate-500 truncate">{p.sku}</div>
                    </div>
                    <Badge tone={p.archived ? 'neutral' : p.active ? 'emerald' : 'amber'}>
                      {p.archived ? 'Archived' : p.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 truncate">
                    {p.brandLabel} · {p.finish}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">{p.productType} · {getBranchCode(p.branchId)}</div>
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">{formatCurrency(p.price, sym)}</div>
                      <div className="text-[10px] text-slate-500">{avail} packs avail.</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setSelected(p)} className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="View details">
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {canEdit && !p.archived && (
                        <button onClick={() => openEdit(p)} className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Edit SKU">
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canCreate && (
                        <button
                          onClick={() => {
                            const r = duplicateProduct(p.id);
                            if (r.ok) addToast('SKU duplicated', `Created ${r.data?.refCode}`, 'success');
                          }}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Duplicate SKU"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Ref / Swatch</th>
                  <th className="px-3.5 py-2.5 font-semibold">SKU</th>
                  <th className="px-3.5 py-2.5 font-semibold">Brand</th>
                  <th className="px-3.5 py-2.5 font-semibold">Type / Finish</th>
                  <th className="px-3.5 py-2.5 font-semibold">Pack</th>
                  <th className="px-3.5 py-2.5 font-semibold">Colour Code</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Price</th>
                  <th className="px-3.5 py-2.5 font-semibold">Status</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-2">
                        <SwatchChip hex={p.swatchHex} size="sm" />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{p.colourName}</div>
                          <div className="text-[10px] font-mono text-slate-500">{p.refCode}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-700 dark:text-slate-300">{p.sku}</td>
                    <td className="px-3.5 py-2.5">{p.brandLabel}</td>
                    <td className="px-3.5 py-2.5">{p.productType} · {p.finish}</td>
                    <td className="px-3.5 py-2.5 tabular-nums">{p.packSize} {p.packUnit}</td>
                    <td className="px-3.5 py-2.5 font-mono">{p.supplierColourCode}</td>
                    <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(p.price, sym)}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge tone={p.archived ? 'neutral' : p.active ? 'emerald' : 'amber'}>
                        {p.archived ? 'Archived' : p.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <button onClick={() => setSelected(p)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700" title="View"><Eye className="w-3.5 h-3.5" /></button>
                      {canEdit && !p.archived && (
                        <button onClick={() => openEdit(p)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 ml-1" title="Edit"><Edit3 className="w-3.5 h-3.5" /></button>
                      )}
                      {canArchive && (
                        <button
                          onClick={() => {
                            const r = toggleArchiveProduct(p.id);
                            if (!r.ok) addToast('Action blocked', r.error, 'error');
                            else addToast(p.archived ? 'SKU restored' : 'SKU archived', p.refCode, 'info');
                          }}
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 ml-1"
                          title={p.archived ? 'Restore' : 'Archive'}
                        >
                          {p.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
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

      {/* Detail SlideOver */}
      <SlideOver
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.colourName} (${selected.refCode})` : ''}
        subtitle={selected ? `${selected.sku} · ${selected.brandLabel}` : ''}
        footer={
          selected && (
            <>
              {canArchive && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const r = toggleArchiveProduct(selected.id);
                    if (!r.ok) addToast('Action blocked', r.error, 'error');
                    else {
                      addToast(selected.archived ? 'SKU restored' : 'SKU archived', selected.refCode, 'info');
                      setSelected(null);
                    }
                  }}
                >
                  {selected.archived ? 'Restore SKU' : 'Archive SKU'}
                </Button>
              )}
              {canEdit && !selected.archived && (
                <Button size="sm" onClick={() => { openEdit(selected); setSelected(null); }}>
                  <Edit3 className="w-3.5 h-3.5" /> Edit Record
                </Button>
              )}
            </>
          )
        }
      >
        {selected && (
          <>
            <div className="h-28 rounded-xl border border-black/10" style={{ backgroundColor: selected.swatchHex }} />
            <div className="text-[11px] text-slate-500">Illustrative digital swatch ({selected.swatchHex}) — no physical colour match guarantee.</div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-slate-500 block">Supplier Colour Code</span><strong className="font-mono">{selected.supplierColourCode}</strong></div>
              <div><span className="text-slate-500 block">Pack Variant</span><strong>{selected.packSize} {selected.packUnit}</strong></div>
              <div><span className="text-slate-500 block">Product Type</span><strong>{selected.productType}</strong></div>
              <div><span className="text-slate-500 block">Finish</span><strong>{selected.finish}</strong></div>
              <div><span className="text-slate-500 block">Selling Price</span><strong>{formatCurrency(selected.price, sym)}</strong></div>
              <div><span className="text-slate-500 block">Entered Cost</span><strong>{formatCurrency(selected.costPrice, sym)}</strong></div>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Linked Formula Reference Records</h3>
              <div className="space-y-1.5">
                {db.formulas.filter((f) => f.baseSkuId === selected.id).map((f) => (
                  <div key={f.id} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between">
                    <span><strong>{f.refCode}</strong> · {f.referenceVersion} · {f.supplierFormulaId}</span>
                    <Badge tone={f.approvalStatus === 'Approved' ? 'emerald' : 'amber'}>{f.approvalStatus}</Badge>
                  </div>
                ))}
                {db.formulas.filter((f) => f.baseSkuId === selected.id).length === 0 && (
                  <div className="text-xs text-slate-400">No linked formula records yet.</div>
                )}
              </div>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Linked Stock Lots</h3>
              <div className="space-y-1.5">
                {db.stockLots.filter((l) => l.productId === selected.id && !l.archived).map((l) => (
                  <div key={l.id} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between">
                    <span><strong>{l.refCode}</strong> · {l.lotNumber} ({l.locationLabel})</span>
                    <span className="font-semibold tabular-nums">{computeLotAvailable(l)} {l.unit} avail.</span>
                  </div>
                ))}
                {db.stockLots.filter((l) => l.productId === selected.id && !l.archived).length === 0 && (
                  <div className="text-xs text-slate-400">No stock lots linked to this SKU.</div>
                )}
              </div>
            </div>
          </>
        )}
      </SlideOver>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Paint SKU & Colour Reference' : 'Register Paint SKU & Colour Reference'}
        subtitle="Swatches are illustrative placeholders only."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSubmit}>{form.id ? 'Save Changes' : 'Register SKU'}</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="SKU" required error={errors.sku}>
            <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="e.g. KCH-INT-SLK-04L" />
          </Field>
          <Field label="Brand Label" required error={errors.brandLabel}>
            <Input value={form.brandLabel} onChange={(e) => setForm({ ...form, brandLabel: e.target.value })} list="brand-list" />
            <datalist id="brand-list">
              {db.settings.referenceLists.brands.map((b) => <option key={b} value={b} />)}
            </datalist>
          </Field>
          <Field label="Product Name" required error={errors.productName}>
            <Input value={form.productName} onChange={(e) => setForm({ ...form, productName: e.target.value })} placeholder="e.g. Royale Silk Base W1" />
          </Field>
          <Field label="Product Type" required>
            <Select value={form.productType} onChange={(e) => setForm({ ...form, productType: e.target.value as ProductType })}>
              {PRODUCT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
          <Field label="Finish" required>
            <Select value={form.finish} onChange={(e) => setForm({ ...form, finish: e.target.value as FinishType })}>
              {FINISH_TYPES.map((f) => <option key={f} value={f}>{f}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Pack Size" required error={errors.packSize}>
              <Input type="number" step="0.1" value={form.packSize} onChange={(e) => setForm({ ...form, packSize: Number(e.target.value) })} />
            </Field>
            <Field label="Unit" required>
              <Select value={form.packUnit} onChange={(e) => setForm({ ...form, packUnit: e.target.value as 'L' | 'kg' | 'ml' })}>
                <option value="L">L</option>
                <option value="kg">kg</option>
                <option value="ml">ml</option>
              </Select>
            </Field>
          </div>
          <Field label="Supplier Colour Code" required error={errors.supplierColourCode}>
            <Input value={form.supplierColourCode} onChange={(e) => setForm({ ...form, supplierColourCode: e.target.value })} placeholder="e.g. KC-4099" />
          </Field>
          <Field label="Colour Name" required error={errors.colourName}>
            <Input value={form.colourName} onChange={(e) => setForm({ ...form, colourName: e.target.value })} placeholder="e.g. Temple Indigo" />
          </Field>
          <Field label="Displayed Sample Swatch (Hex)" required error={errors.swatchHex}>
            <div className="flex gap-2">
              <input
                type="color"
                value={/^#[0-9A-Fa-f]{6}$/.test(form.swatchHex) ? form.swatchHex : '#3730a3'}
                onChange={(e) => setForm({ ...form, swatchHex: e.target.value })}
                className="w-10 h-9 rounded border border-slate-300 dark:border-slate-700 cursor-pointer bg-white"
              />
              <Input value={form.swatchHex} onChange={(e) => setForm({ ...form, swatchHex: e.target.value })} />
            </div>
          </Field>
          <Field label="Branch" required>
            <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
              {db.branches.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
            </Select>
          </Field>
          <Field label={`Selling Price (${sym})`} required error={errors.price}>
            <Input type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} />
          </Field>
          <Field label={`Entered Cost (${sym})`} required error={errors.costPrice}>
            <Input type="number" step="0.01" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })} />
          </Field>
          <div className="sm:col-span-2 flex items-center gap-2 pt-1">
            <input
              id="sku-active"
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="rounded border-slate-300 text-brand-700"
            />
            <label htmlFor="sku-active" className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Active in catalogue and order builder
            </label>
          </div>
          <div className="sm:col-span-2">
            <Field label="Notes">
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}
