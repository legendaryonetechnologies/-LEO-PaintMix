import { create } from 'zustand';
import {
  computeInvoiceTotals,
  computeLotAvailable,
  generateNextRefCode,
  makeId,
  roundCurrency,
} from '../domain/calculations';
import { getRoleLabel } from '../domain/permissions';
import { paintMixRepository } from '../storage/repository';
import type {
  AppSettings,
  BillingInvoice,
  Branch,
  CommunicationDraft,
  ContractorAccount,
  ContractorOrder,
  FormulaRecord,
  InvoiceLine,
  LocalPaymentRecord,
  ModuleKey,
  MovementType,
  OrderLine,
  PaintMixDatabase,
  PaintProduct,
  RoleId,
  StockLot,
  TintJob,
  TintJobStage,
  ToastMessage,
} from '../types/domain';

type ActionResult<T = void> = { ok: true; data?: T } | { ok: false; error: string };

interface PaintMixStore {
  db: PaintMixDatabase;
  toasts: ToastMessage[];
  addToast: (title: string, description?: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;

  // Settings & context
  setActiveBranch: (branchId: string | 'all') => void;
  setActiveRole: (role: RoleId) => void;
  toggleTheme: () => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  saveBranch: (branch: Omit<Branch, 'id'> & { id?: string }) => ActionResult<Branch>;

  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // 01. Paint & Colour Catalogue
  saveProduct: (input: Omit<PaintProduct, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'archived'> & { id?: string }) => ActionResult<PaintProduct>;
  duplicateProduct: (id: string) => ActionResult<PaintProduct>;
  toggleArchiveProduct: (id: string) => ActionResult;

  // 02. Formula Reference Records
  saveFormula: (input: Omit<FormulaRecord, 'id' | 'refCode' | 'updatedAt' | 'archived'> & { id?: string }) => ActionResult<FormulaRecord>;
  reviewFormula: (id: string, status: 'Approved' | 'Rejected' | 'Pending Review', notes?: string) => ActionResult;
  toggleArchiveFormula: (id: string) => ActionResult;

  // 03. Tint Job Desk
  saveTintJob: (input: Omit<TintJob, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'archived' | 'materialReserved' | 'stockDeducted' | 'reviewStatus'> & { id?: string }) => ActionResult<TintJob>;
  reserveTintJobStock: (jobId: string, lotId: string) => ActionResult;
  releaseTintJobStock: (jobId: string) => ActionResult;
  updateTintJobStage: (jobId: string, stage: TintJobStage, notes?: string) => ActionResult;
  reviewTintJob: (jobId: string, decision: 'Approved' | 'Rejected', notes?: string) => ActionResult;
  toggleArchiveTintJob: (id: string) => ActionResult;

  // 04. Stock & Purchases
  saveStockLot: (input: Omit<StockLot, 'id' | 'refCode' | 'updatedAt' | 'archived' | 'reservedQty' | 'issuedQty' | 'returnedQty'> & { id?: string }) => ActionResult<StockLot>;
  recordStockMovement: (params: {
    lotId: string;
    type: MovementType;
    quantity: number;
    note: string;
    referenceType?: 'Purchase' | 'TintJob' | 'Order' | 'Manual' | 'Invoice' | 'Reversal';
    referenceCode?: string;
  }) => ActionResult;
  toggleArchiveLot: (id: string) => ActionResult;

  // 05. Contractor Accounts & Orders
  saveContractor: (input: Omit<ContractorAccount, 'id' | 'refCode' | 'createdAt' | 'updatedAt'> & { id?: string }) => ActionResult<ContractorAccount>;
  setContractorStatus: (id: string, status: 'Active' | 'On Hold' | 'Archived', note?: string) => ActionResult;
  saveOrder: (input: {
    id?: string;
    contractorId: string;
    projectReference: string;
    quotationRef: string;
    lines: OrderLine[];
    terms: string;
    dueDate: string;
    branchId: string;
  }) => ActionResult<ContractorOrder>;
  updateOrderApproval: (orderId: string, decision: 'Approved' | 'Rejected' | 'On Hold') => ActionResult;
  dispatchOrder: (orderId: string) => ActionResult;
  createTintJobFromOrder: (orderId: string, lineIndex?: number) => ActionResult<TintJob>;
  cancelOrder: (orderId: string) => ActionResult;

  // 06. Billing & Invoices
  createInvoice: (input: {
    orderId?: string;
    tintJobId?: string;
    contractorId?: string;
    customerAlias: string;
    issueDate: string;
    dueDate: string;
    lines: InvoiceLine[];
    discountAmount: number;
    taxRatePercent: number;
    taxLabel: string;
    branchId: string;
    deductStockLotId?: string;
    postImmediately?: boolean;
  }) => ActionResult<BillingInvoice>;
  recordPayment: (invoiceId: string, amount: number, methodLabel: LocalPaymentRecord['methodLabel'], referenceNote: string) => ActionResult;
  voidInvoice: (invoiceId: string, reason: string) => ActionResult;

  // Communications
  saveCommunication: (input: Omit<CommunicationDraft, 'id' | 'refCode' | 'createdAt' | 'updatedAt'> & { id?: string }) => ActionResult<CommunicationDraft>;
  markCommunicationSimulatedSent: (id: string) => ActionResult;
  toggleArchiveCommunication: (id: string) => ActionResult;

  // Backup / Reset
  restoreBackup: (rawJson: string) => ActionResult;
  resetDemoData: () => void;
}

function getActorAlias(db: PaintMixDatabase): string {
  const matched = db.users.find((u) => u.role === db.settings.activeRole);
  return matched ? matched.alias : getRoleLabel(db.settings.activeRole);
}

function appendAudit(
  db: PaintMixDatabase,
  module: ModuleKey,
  action: string,
  entityRef: string,
  summary: string,
  branchId?: string
): PaintMixDatabase['auditLogs'] {
  return [
    {
      id: makeId('al'),
      timestamp: new Date().toISOString(),
      actorAlias: getActorAlias(db),
      role: db.settings.activeRole,
      branchId: branchId ?? (db.settings.activeBranchId === 'all' ? db.branches[0]?.id ?? 'br_chn' : db.settings.activeBranchId),
      module,
      action,
      entityRef,
      summary,
    },
    ...db.auditLogs,
  ].slice(0, 250);
}

const initialDb = paintMixRepository.load();

// Apply initial theme class
if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialDb.settings.theme === 'dark');
}

export const usePaintMixStore = create<PaintMixStore>((set, get) => {
  const commit = (updater: (db: PaintMixDatabase) => PaintMixDatabase) => {
    set((state) => {
      const next = updater(state.db);
      paintMixRepository.save(next);
      return { db: next };
    });
  };

  return {
    db: initialDb,
    toasts: [],

    addToast: (title, description, variant = 'info') => {
      const id = makeId('toast');
      set((s) => ({ toasts: [...s.toasts, { id, title, description, variant }] }));
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4200);
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    setActiveBranch: (branchId) => {
      commit((db) => ({ ...db, settings: { ...db.settings, activeBranchId: branchId } }));
    },

    setActiveRole: (role) => {
      commit((db) => ({
        ...db,
        settings: { ...db.settings, activeRole: role },
        auditLogs: appendAudit(db, 'settings', 'Role Switched (Demo)', role, `Switched demo session to ${getRoleLabel(role)}.`),
      }));
      get().addToast('Demo role updated', `Viewing workspace as ${getRoleLabel(role)} (not real auth).`, 'info');
    },

    toggleTheme: () => {
      commit((db) => {
        const theme = db.settings.theme === 'dark' ? 'light' : 'dark';
        if (typeof document !== 'undefined') {
          document.documentElement.classList.toggle('dark', theme === 'dark');
        }
        return { ...db, settings: { ...db.settings, theme } };
      });
    },

    updateSettings: (patch) => {
      commit((db) => {
        const nextTheme = patch.theme ?? db.settings.theme;
        if (typeof document !== 'undefined') {
          document.documentElement.classList.toggle('dark', nextTheme === 'dark');
        }
        return {
          ...db,
          settings: { ...db.settings, ...patch },
          auditLogs: appendAudit(db, 'settings', 'Settings Updated', 'SETTINGS', 'Updated local application settings.'),
        };
      });
      get().addToast('Settings saved', 'Changes are persisted locally in your browser.', 'success');
    },

    saveBranch: (branch) => {
      const db = get().db;
      const trimmedCode = branch.code.trim().toUpperCase();
      if (!trimmedCode || !branch.name.trim()) {
        return { ok: false, error: 'Branch code and name are required.' };
      }
      const duplicate = db.branches.find((b) => b.code.toUpperCase() === trimmedCode && b.id !== branch.id);
      if (duplicate) return { ok: false, error: `Branch code ${trimmedCode} already exists.` };

      let saved!: Branch;
      commit((curr) => {
        if (branch.id) {
          saved = { ...branch, id: branch.id, code: trimmedCode };
          return {
            ...curr,
            branches: curr.branches.map((b) => (b.id === branch.id ? saved : b)),
            auditLogs: appendAudit(curr, 'settings', 'Branch Updated', saved.code, `Updated branch ${saved.name}.`, saved.id),
          };
        }
        saved = { ...branch, id: makeId('br'), code: trimmedCode };
        return {
          ...curr,
          branches: [...curr.branches, saved],
          auditLogs: appendAudit(curr, 'settings', 'Branch Added', saved.code, `Added branch ${saved.name}.`, saved.id),
        };
      });
      return { ok: true, data: saved };
    },

    markNotificationRead: (id) => {
      commit((db) => ({
        ...db,
        notifications: db.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
    },

    markAllNotificationsRead: () => {
      commit((db) => ({
        ...db,
        notifications: db.notifications.map((n) => ({ ...n, read: true })),
      }));
    },

    // 01. Paint & Colour Catalogue
    saveProduct: (input) => {
      const db = get().db;
      const normalizedSku = input.sku.trim().toUpperCase();
      const dup = db.products.find((p) => p.sku.toUpperCase() === normalizedSku && p.id !== input.id && !p.archived);
      if (dup) {
        return { ok: false, error: `Active SKU "${normalizedSku}" already exists (${dup.refCode}).` };
      }
      const now = new Date().toISOString();
      let saved!: PaintProduct;
      commit((curr) => {
        if (input.id) {
          const existing = curr.products.find((p) => p.id === input.id);
          if (!existing) return curr;
          saved = { ...existing, ...input, sku: normalizedSku, updatedAt: now };
          return {
            ...curr,
            products: curr.products.map((p) => (p.id === input.id ? saved : p)),
            auditLogs: appendAudit(curr, 'catalogue', 'Product Updated', saved.refCode, `Updated ${saved.sku} (${saved.colourName}).`, saved.branchId),
          };
        }
        const refCode = generateNextRefCode(curr.settings.numberingPrefixes.product, curr.products.map((p) => p.refCode));
        saved = { ...input, id: makeId('p'), refCode, sku: normalizedSku, archived: false, createdAt: now, updatedAt: now };
        return {
          ...curr,
          products: [saved, ...curr.products],
          auditLogs: appendAudit(curr, 'catalogue', 'Product Created', saved.refCode, `Registered ${saved.sku} (${saved.colourName}).`, saved.branchId),
        };
      });
      return { ok: true, data: saved };
    },

    duplicateProduct: (id) => {
      const db = get().db;
      const src = db.products.find((p) => p.id === id);
      if (!src) return { ok: false, error: 'Product not found.' };
      const now = new Date().toISOString();
      const refCode = generateNextRefCode(db.settings.numberingPrefixes.product, db.products.map((p) => p.refCode));
      const copy: PaintProduct = {
        ...src,
        id: makeId('p'),
        refCode,
        sku: `${src.sku}-COPY-${Math.floor(Math.random() * 90 + 10)}`,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((curr) => ({
        ...curr,
        products: [copy, ...curr.products],
        auditLogs: appendAudit(curr, 'catalogue', 'Product Duplicated', copy.refCode, `Duplicated from ${src.refCode}.`, copy.branchId),
      }));
      return { ok: true, data: copy };
    },

    toggleArchiveProduct: (id) => {
      const db = get().db;
      const prod = db.products.find((p) => p.id === id);
      if (!prod) return { ok: false, error: 'Product not found.' };
      if (!prod.archived) {
        const hasOpenJob = db.tintJobs.some((j) => j.productId === id && !j.archived && !['Completed', 'Cancelled'].includes(j.stage));
        if (hasOpenJob) {
          return { ok: false, error: 'Cannot archive SKU while linked active tint jobs exist.' };
        }
      }
      commit((curr) => ({
        ...curr,
        products: curr.products.map((p) => (p.id === id ? { ...p, archived: !p.archived, active: p.archived ? true : false, updatedAt: new Date().toISOString() } : p)),
        auditLogs: appendAudit(curr, 'catalogue', prod.archived ? 'Product Restored' : 'Product Archived', prod.refCode, `${prod.archived ? 'Restored' : 'Archived'} ${prod.sku}.`, prod.branchId),
      }));
      return { ok: true };
    },

    // 02. Formula Reference Records
    saveFormula: (input) => {
      const db = get().db;
      const base = db.products.find((p) => p.id === input.baseSkuId);
      if (!base) return { ok: false, error: 'Selected Base SKU does not exist.' };
      const dup = db.formulas.find(
        (f) =>
          f.supplierFormulaId.toLowerCase() === input.supplierFormulaId.trim().toLowerCase() &&
          f.referenceVersion.toLowerCase() === input.referenceVersion.trim().toLowerCase() &&
          f.id !== input.id &&
          !f.archived
      );
      if (dup) {
        return { ok: false, error: `Duplicate supplier formula ID & version (${dup.refCode}).` };
      }
      const now = new Date().toISOString();
      let saved!: FormulaRecord;
      commit((curr) => {
        if (input.id) {
          const existing = curr.formulas.find((f) => f.id === input.id);
          if (!existing) return curr;
          saved = { ...existing, ...input, baseSkuCode: base.sku, updatedAt: now };
          return {
            ...curr,
            formulas: curr.formulas.map((f) => (f.id === input.id ? saved : f)),
            auditLogs: appendAudit(curr, 'formulas', 'Formula Updated', saved.refCode, `Updated metadata ${saved.colourCode} (${saved.referenceVersion}).`, saved.branchId),
          };
        }
        const refCode = generateNextRefCode(curr.settings.numberingPrefixes.formula, curr.formulas.map((f) => f.refCode));
        saved = { ...input, id: makeId('f'), refCode, baseSkuCode: base.sku, archived: false, updatedAt: now };
        return {
          ...curr,
          formulas: [saved, ...curr.formulas],
          auditLogs: appendAudit(curr, 'formulas', 'Formula Created', saved.refCode, `Entered metadata ref ${saved.supplierFormulaId}.`, saved.branchId),
        };
      });
      return { ok: true, data: saved };
    },

    reviewFormula: (id, status, notes) => {
      const db = get().db;
      const formula = db.formulas.find((f) => f.id === id);
      if (!formula) return { ok: false, error: 'Formula record not found.' };
      commit((curr) => ({
        ...curr,
        formulas: curr.formulas.map((f) =>
          f.id === id
            ? {
                ...f,
                approvalStatus: status,
                reviewedBy: getActorAlias(curr),
                reviewedAt: new Date().toISOString(),
                reviewNotes: notes ?? f.reviewNotes,
                updatedAt: new Date().toISOString(),
              }
            : f
        ),
        auditLogs: appendAudit(curr, 'formulas', `Formula ${status}`, formula.refCode, `${status} metadata record ${formula.colourCode} ${formula.referenceVersion}.`, formula.branchId),
      }));
      return { ok: true };
    },

    toggleArchiveFormula: (id) => {
      const db = get().db;
      const f = db.formulas.find((x) => x.id === id);
      if (!f) return { ok: false, error: 'Formula record not found.' };
      commit((curr) => ({
        ...curr,
        formulas: curr.formulas.map((x) => (x.id === id ? { ...x, archived: !x.archived, approvalStatus: !x.archived ? 'Archived' : 'Draft', updatedAt: new Date().toISOString() } : x)),
        auditLogs: appendAudit(curr, 'formulas', f.archived ? 'Formula Restored' : 'Formula Archived', f.refCode, `${f.archived ? 'Restored' : 'Archived'} formula metadata.`, f.branchId),
      }));
      return { ok: true };
    },

    // 03. Tint Job Desk
    saveTintJob: (input) => {
      const db = get().db;
      const prod = db.products.find((p) => p.id === input.productId);
      if (!prod) return { ok: false, error: 'Selected SKU/pack not found.' };
      const now = new Date().toISOString();
      let saved!: TintJob;
      commit((curr) => {
        if (input.id) {
          const existing = curr.tintJobs.find((j) => j.id === input.id);
          if (!existing) return curr;
          saved = { ...existing, ...input, skuLabel: `${prod.sku} (${prod.packSize} ${prod.packUnit})`, updatedAt: now };
          return {
            ...curr,
            tintJobs: curr.tintJobs.map((j) => (j.id === input.id ? saved : j)),
            auditLogs: appendAudit(curr, 'tint_desk', 'Tint Job Updated', saved.refCode, `Updated ${saved.jobTitle}.`, saved.branchId),
          };
        }
        const refCode = generateNextRefCode(curr.settings.numberingPrefixes.tintJob, curr.tintJobs.map((j) => j.refCode));
        saved = {
          ...input,
          id: makeId('tj'),
          refCode,
          skuLabel: `${prod.sku} (${prod.packSize} ${prod.packUnit})`,
          materialReserved: false,
          stockDeducted: false,
          reviewStatus: 'Pending',
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...curr,
          tintJobs: [saved, ...curr.tintJobs],
          auditLogs: appendAudit(curr, 'tint_desk', 'Tint Job Created', saved.refCode, `Logged tint job for ${saved.customerAlias} (${saved.colourCode}).`, saved.branchId),
        };
      });
      return { ok: true, data: saved };
    },

    reserveTintJobStock: (jobId, lotId) => {
      const db = get().db;
      const job = db.tintJobs.find((j) => j.id === jobId);
      if (!job) return { ok: false, error: 'Tint job not found.' };
      if (job.materialReserved) return { ok: false, error: 'Stock is already reserved for this job.' };
      const lot = db.stockLots.find((l) => l.id === lotId);
      if (!lot || lot.archived) return { ok: false, error: 'Selected stock lot not found or archived.' };
      const available = computeLotAvailable(lot);
      if (job.quantity > available) {
        return { ok: false, error: `Insufficient available stock in ${lot.refCode}. Available: ${available}, required: ${job.quantity}.` };
      }

      const now = new Date().toISOString();
      commit((curr) => {
        const movRef = generateNextRefCode(curr.settings.numberingPrefixes.movement, curr.stockMovements.map((m) => m.refCode));
        return {
          ...curr,
          stockLots: curr.stockLots.map((l) => (l.id === lotId ? { ...l, reservedQty: roundCurrency(l.reservedQty + job.quantity), updatedAt: now } : l)),
          stockMovements: [
            {
              id: makeId('mv'),
              refCode: movRef,
              lotId: lot.id,
              productId: lot.productId,
              skuCode: lot.skuCode,
              type: 'Reservation',
              quantity: job.quantity,
              unit: lot.unit,
              referenceType: 'TintJob',
              referenceId: job.id,
              referenceCode: job.refCode,
              note: `Reserved for tint job ${job.refCode} (${job.customerAlias})`,
              actorAlias: getActorAlias(curr),
              branchId: job.branchId,
              timestamp: now,
            },
            ...curr.stockMovements,
          ],
          tintJobs: curr.tintJobs.map((j) =>
            j.id === jobId
              ? {
                  ...j,
                  lotId: lot.id,
                  materialReserved: true,
                  stage: j.stage === 'Queued' ? 'Materials Reserved' : j.stage,
                  recordedMaterialIssue: `${job.quantity} ${lot.unit} reserved from ${lot.refCode}`,
                  updatedAt: now,
                }
              : j
          ),
          auditLogs: appendAudit(curr, 'tint_desk', 'Stock Reserved', job.refCode, `Reserved ${job.quantity} ${lot.unit} from ${lot.refCode}.`, job.branchId),
        };
      });
      return { ok: true };
    },

    releaseTintJobStock: (jobId) => {
      const db = get().db;
      const job = db.tintJobs.find((j) => j.id === jobId);
      if (!job || !job.materialReserved || !job.lotId) return { ok: false, error: 'No active reservation to release.' };
      if (job.stockDeducted) return { ok: false, error: 'Stock was already issued/deducted for this job.' };
      const lot = db.stockLots.find((l) => l.id === job.lotId);
      if (!lot) return { ok: false, error: 'Linked lot missing.' };
      const now = new Date().toISOString();
      commit((curr) => {
        const movRef = generateNextRefCode(curr.settings.numberingPrefixes.movement, curr.stockMovements.map((m) => m.refCode));
        return {
          ...curr,
          stockLots: curr.stockLots.map((l) => (l.id === lot.id ? { ...l, reservedQty: Math.max(0, roundCurrency(l.reservedQty - job.quantity)), updatedAt: now } : l)),
          stockMovements: [
            {
              id: makeId('mv'),
              refCode: movRef,
              lotId: lot.id,
              productId: lot.productId,
              skuCode: lot.skuCode,
              type: 'Reservation Release',
              quantity: job.quantity,
              unit: lot.unit,
              referenceType: 'TintJob',
              referenceId: job.id,
              referenceCode: job.refCode,
              note: `Released reservation from ${job.refCode}`,
              actorAlias: getActorAlias(curr),
              branchId: job.branchId,
              timestamp: now,
            },
            ...curr.stockMovements,
          ],
          tintJobs: curr.tintJobs.map((j) =>
            j.id === jobId ? { ...j, materialReserved: false, stage: 'Queued', recordedMaterialIssue: 'Reservation released', updatedAt: now } : j
          ),
          auditLogs: appendAudit(curr, 'tint_desk', 'Reservation Released', job.refCode, `Released ${job.quantity} ${lot.unit} back to ${lot.refCode}.`, job.branchId),
        };
      });
      return { ok: true };
    },

    updateTintJobStage: (jobId, stage, notes) => {
      const db = get().db;
      const job = db.tintJobs.find((j) => j.id === jobId);
      if (!job) return { ok: false, error: 'Tint job not found.' };
      const now = new Date().toISOString();

      if (stage === 'Completed' && job.materialReserved && !job.stockDeducted && job.lotId) {
        const lot = db.stockLots.find((l) => l.id === job.lotId);
        if (lot) {
          commit((curr) => {
            const movRef = generateNextRefCode(curr.settings.numberingPrefixes.movement, curr.stockMovements.map((m) => m.refCode));
            return {
              ...curr,
              stockLots: curr.stockLots.map((l) =>
                l.id === lot.id
                  ? {
                      ...l,
                      reservedQty: Math.max(0, roundCurrency(l.reservedQty - job.quantity)),
                      issuedQty: roundCurrency(l.issuedQty + job.quantity),
                      updatedAt: now,
                    }
                  : l
              ),
              stockMovements: [
                {
                  id: makeId('mv'),
                  refCode: movRef,
                  lotId: lot.id,
                  productId: lot.productId,
                  skuCode: lot.skuCode,
                  type: 'Issue',
                  quantity: job.quantity,
                  unit: lot.unit,
                  referenceType: 'TintJob',
                  referenceId: job.id,
                  referenceCode: job.refCode,
                  note: `Issued on completion of ${job.refCode}`,
                  actorAlias: getActorAlias(curr),
                  branchId: job.branchId,
                  timestamp: now,
                },
                ...curr.stockMovements,
              ],
              tintJobs: curr.tintJobs.map((j) =>
                j.id === jobId
                  ? { ...j, stage, stockDeducted: true, completedAt: now, reviewNotes: notes ?? j.reviewNotes, updatedAt: now }
                  : j
              ),
              auditLogs: appendAudit(curr, 'tint_desk', 'Job Completed & Issued', job.refCode, `Completed job and deducted ${job.quantity} ${lot.unit} from ${lot.refCode}.`, job.branchId),
            };
          });
          return { ok: true };
        }
      }

      commit((curr) => ({
        ...curr,
        tintJobs: curr.tintJobs.map((j) =>
          j.id === jobId
            ? { ...j, stage, completedAt: stage === 'Completed' ? now : j.completedAt, reviewNotes: notes ?? j.reviewNotes, updatedAt: now }
            : j
        ),
        auditLogs: appendAudit(curr, 'tint_desk', 'Stage Updated', job.refCode, `Changed stage from ${job.stage} to ${stage}.`, job.branchId),
      }));
      return { ok: true };
    },

    reviewTintJob: (jobId, decision, notes) => {
      const db = get().db;
      const job = db.tintJobs.find((j) => j.id === jobId);
      if (!job) return { ok: false, error: 'Tint job not found.' };
      commit((curr) => ({
        ...curr,
        tintJobs: curr.tintJobs.map((j) =>
          j.id === jobId
            ? {
                ...j,
                reviewStatus: decision,
                reviewNotes: notes ?? j.reviewNotes,
                stage: decision === 'Rejected' ? 'Held' : j.stage,
                updatedAt: new Date().toISOString(),
              }
            : j
        ),
        auditLogs: appendAudit(curr, 'tint_desk', `Job Review: ${decision}`, job.refCode, notes ?? `Marked tint job ${decision}.`, job.branchId),
      }));
      return { ok: true };
    },

    toggleArchiveTintJob: (id) => {
      const db = get().db;
      const job = db.tintJobs.find((j) => j.id === id);
      if (!job) return { ok: false, error: 'Tint job not found.' };
      commit((curr) => ({
        ...curr,
        tintJobs: curr.tintJobs.map((j) => (j.id === id ? { ...j, archived: !j.archived, updatedAt: new Date().toISOString() } : j)),
        auditLogs: appendAudit(curr, 'tint_desk', job.archived ? 'Job Restored' : 'Job Archived', job.refCode, `${job.archived ? 'Restored' : 'Archived'} tint job.`, job.branchId),
      }));
      return { ok: true };
    },

    // 04. Stock & Purchases
    saveStockLot: (input) => {
      const db = get().db;
      const prod = db.products.find((p) => p.id === input.productId);
      if (!prod) return { ok: false, error: 'Selected SKU not found.' };
      if (input.expiryDate < input.receivedDate) {
        return { ok: false, error: 'Expiry date must be on or after the received date.' };
      }
      const dup = db.stockLots.find(
        (l) => l.lotNumber.toUpperCase() === input.lotNumber.trim().toUpperCase() && l.id !== input.id && !l.archived
      );
      if (dup) return { ok: false, error: `Lot number ${input.lotNumber} already exists (${dup.refCode}).` };

      const now = new Date().toISOString();
      let saved!: StockLot;
      commit((curr) => {
        if (input.id) {
          const existing = curr.stockLots.find((l) => l.id === input.id);
          if (!existing) return curr;
          saved = { ...existing, ...input, skuCode: prod.sku, updatedAt: now };
          return {
            ...curr,
            stockLots: curr.stockLots.map((l) => (l.id === input.id ? saved : l)),
            auditLogs: appendAudit(curr, 'stock', 'Lot Updated', saved.refCode, `Updated lot ${saved.lotNumber}.`, saved.branchId),
          };
        }
        const refCode = generateNextRefCode(curr.settings.numberingPrefixes.lot, curr.stockLots.map((l) => l.refCode));
        const movRef = generateNextRefCode(curr.settings.numberingPrefixes.movement, curr.stockMovements.map((m) => m.refCode));
        saved = {
          ...input,
          id: makeId('l'),
          refCode,
          skuCode: prod.sku,
          reservedQty: 0,
          issuedQty: 0,
          returnedQty: 0,
          archived: false,
          updatedAt: now,
        };
        return {
          ...curr,
          stockLots: [saved, ...curr.stockLots],
          stockMovements: [
            {
              id: makeId('mv'),
              refCode: movRef,
              lotId: saved.id,
              productId: saved.productId,
              skuCode: saved.skuCode,
              type: 'Receipt',
              quantity: saved.receivedQty,
              unit: saved.unit,
              referenceType: 'Purchase',
              referenceCode: saved.lotNumber,
              note: `Initial lot receipt from ${saved.supplierName}`,
              actorAlias: getActorAlias(curr),
              branchId: saved.branchId,
              timestamp: now,
            },
            ...curr.stockMovements,
          ],
          auditLogs: appendAudit(curr, 'stock', 'Lot Received', saved.refCode, `Received ${saved.receivedQty} ${saved.unit} of ${saved.skuCode}.`, saved.branchId),
        };
      });
      return { ok: true, data: saved };
    },

    recordStockMovement: ({ lotId, type, quantity, note, referenceType = 'Manual', referenceCode }) => {
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return { ok: false, error: 'Quantity must be greater than zero.' };
      }
      const db = get().db;
      const lot = db.stockLots.find((l) => l.id === lotId);
      if (!lot) return { ok: false, error: 'Stock lot not found.' };

      const available = computeLotAvailable(lot);
      if ((type === 'Reservation' || type === 'Issue') && quantity > available) {
        return { ok: false, error: `Negative inventory blocked: available stock is ${available} ${lot.unit}.` };
      }
      if (type === 'Reservation Release' && quantity > lot.reservedQty) {
        return { ok: false, error: `Cannot release ${quantity}; only ${lot.reservedQty} currently reserved.` };
      }
      if (type === 'Return' && quantity > lot.issuedQty) {
        return { ok: false, error: `Return exceeds issued quantity (${lot.issuedQty}).` };
      }

      const now = new Date().toISOString();
      commit((curr) => {
        const movRef = generateNextRefCode(curr.settings.numberingPrefixes.movement, curr.stockMovements.map((m) => m.refCode));
        return {
          ...curr,
          stockLots: curr.stockLots.map((l) => {
            if (l.id !== lotId) return l;
            if (type === 'Receipt') return { ...l, receivedQty: roundCurrency(l.receivedQty + quantity), updatedAt: now };
            if (type === 'Reservation') return { ...l, reservedQty: roundCurrency(l.reservedQty + quantity), updatedAt: now };
            if (type === 'Reservation Release') return { ...l, reservedQty: Math.max(0, roundCurrency(l.reservedQty - quantity)), updatedAt: now };
            if (type === 'Issue') return { ...l, issuedQty: roundCurrency(l.issuedQty + quantity), updatedAt: now };
            if (type === 'Return') return { ...l, returnedQty: roundCurrency(l.returnedQty + quantity), updatedAt: now };
            return { ...l, receivedQty: roundCurrency(l.receivedQty + quantity), updatedAt: now };
          }),
          stockMovements: [
            {
              id: makeId('mv'),
              refCode: movRef,
              lotId: lot.id,
              productId: lot.productId,
              skuCode: lot.skuCode,
              type,
              quantity: roundCurrency(quantity),
              unit: lot.unit,
              referenceType,
              referenceCode,
              note: note.trim() || `${type} recorded`,
              actorAlias: getActorAlias(curr),
              branchId: lot.branchId,
              timestamp: now,
            },
            ...curr.stockMovements,
          ],
          auditLogs: appendAudit(curr, 'stock', `Stock ${type}`, lot.refCode, `${type} of ${quantity} ${lot.unit} on ${lot.skuCode}.`, lot.branchId),
        };
      });
      return { ok: true };
    },

    toggleArchiveLot: (id) => {
      const db = get().db;
      const lot = db.stockLots.find((l) => l.id === id);
      if (!lot) return { ok: false, error: 'Stock lot not found.' };
      if (!lot.archived && lot.reservedQty > 0) {
        return { ok: false, error: 'Cannot archive a lot with active reserved stock.' };
      }
      commit((curr) => ({
        ...curr,
        stockLots: curr.stockLots.map((l) => (l.id === id ? { ...l, archived: !l.archived, updatedAt: new Date().toISOString() } : l)),
        auditLogs: appendAudit(curr, 'stock', lot.archived ? 'Lot Restored' : 'Lot Archived', lot.refCode, `${lot.archived ? 'Restored' : 'Archived'} lot ${lot.lotNumber}.`, lot.branchId),
      }));
      return { ok: true };
    },

    // 05. Contractor Accounts & Orders
    saveContractor: (input) => {
      const db = get().db;
      const dup = db.contractors.find((c) => c.alias.toLowerCase() === input.alias.trim().toLowerCase() && c.id !== input.id);
      if (dup) return { ok: false, error: `Contractor alias "${input.alias}" already exists.` };
      const now = new Date().toISOString();
      let saved!: ContractorAccount;
      commit((curr) => {
        if (input.id) {
          const existing = curr.contractors.find((c) => c.id === input.id);
          if (!existing) return curr;
          saved = { ...existing, ...input, updatedAt: now };
          return {
            ...curr,
            contractors: curr.contractors.map((c) => (c.id === input.id ? saved : c)),
            auditLogs: appendAudit(curr, 'contractors', 'Contractor Updated', saved.refCode, `Updated contractor ${saved.alias}.`, saved.branchId),
          };
        }
        const refCode = generateNextRefCode(curr.settings.numberingPrefixes.contractor, curr.contractors.map((c) => c.refCode));
        saved = { ...input, id: makeId('c'), refCode, createdAt: now, updatedAt: now };
        return {
          ...curr,
          contractors: [saved, ...curr.contractors],
          auditLogs: appendAudit(curr, 'contractors', 'Contractor Created', saved.refCode, `Created account for ${saved.alias}.`, saved.branchId),
        };
      });
      return { ok: true, data: saved };
    },

    setContractorStatus: (id, status, note) => {
      const db = get().db;
      const c = db.contractors.find((x) => x.id === id);
      if (!c) return { ok: false, error: 'Contractor not found.' };
      commit((curr) => ({
        ...curr,
        contractors: curr.contractors.map((x) => (x.id === id ? { ...x, status, notes: note ?? x.notes, updatedAt: new Date().toISOString() } : x)),
        auditLogs: appendAudit(curr, 'contractors', `Account ${status}`, c.refCode, `${c.alias} set to ${status}.`, c.branchId),
      }));
      return { ok: true };
    },

    saveOrder: (input) => {
      const db = get().db;
      const contractor = db.contractors.find((c) => c.id === input.contractorId);
      if (!contractor) return { ok: false, error: 'Select a valid contractor account.' };
      if (input.lines.length === 0) return { ok: false, error: 'Add at least one order line.' };
      const now = new Date().toISOString();
      let saved!: ContractorOrder;
      commit((curr) => {
        if (input.id) {
          const existing = curr.orders.find((o) => o.id === input.id);
          if (!existing) return curr;
          saved = { ...existing, ...input, contractorAlias: contractor.alias, updatedAt: now };
          return {
            ...curr,
            orders: curr.orders.map((o) => (o.id === input.id ? saved : o)),
            auditLogs: appendAudit(curr, 'contractors', 'Order Updated', saved.refCode, `Updated order for ${contractor.alias}.`, saved.branchId),
          };
        }
        const refCode = generateNextRefCode(curr.settings.numberingPrefixes.order, curr.orders.map((o) => o.refCode));
        saved = {
          id: makeId('o'),
          refCode,
          contractorId: contractor.id,
          contractorAlias: contractor.alias,
          projectReference: input.projectReference,
          quotationRef: input.quotationRef,
          lines: input.lines,
          terms: input.terms,
          creditLimitSnapshot: contractor.creditLimitEntered,
          approvalStatus: contractor.status === 'On Hold' ? 'On Hold' : 'Pending',
          dispatchStatus: 'Not Dispatched',
          status: contractor.status === 'On Hold' ? 'Held' : 'Pending Approval',
          dueDate: input.dueDate,
          archived: false,
          branchId: input.branchId,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...curr,
          orders: [saved, ...curr.orders],
          auditLogs: appendAudit(curr, 'contractors', 'Order Created', saved.refCode, `Created order ${saved.refCode} for ${contractor.alias}.`, saved.branchId),
        };
      });
      return { ok: true, data: saved };
    },

    updateOrderApproval: (orderId, decision) => {
      const db = get().db;
      const ord = db.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Order not found.' };
      const statusMap = { Approved: 'Approved', Rejected: 'Cancelled', 'On Hold': 'Held' } as const;
      commit((curr) => ({
        ...curr,
        orders: curr.orders.map((o) =>
          o.id === orderId
            ? { ...o, approvalStatus: decision, approvedBy: getActorAlias(curr), status: statusMap[decision], updatedAt: new Date().toISOString() }
            : o
        ),
        auditLogs: appendAudit(curr, 'contractors', `Order ${decision}`, ord.refCode, `Manually set approval to ${decision}.`, ord.branchId),
      }));
      return { ok: true };
    },

    dispatchOrder: (orderId) => {
      const db = get().db;
      const ord = db.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Order not found.' };
      if (ord.approvalStatus !== 'Approved') {
        return { ok: false, error: 'Order must be manually approved before dispatch.' };
      }
      commit((curr) => ({
        ...curr,
        orders: curr.orders.map((o) => (o.id === orderId ? { ...o, dispatchStatus: 'Dispatched', status: 'Dispatched', updatedAt: new Date().toISOString() } : o)),
        auditLogs: appendAudit(curr, 'contractors', 'Order Dispatched', ord.refCode, `Marked order dispatched for ${ord.contractorAlias}.`, ord.branchId),
      }));
      return { ok: true };
    },

    createTintJobFromOrder: (orderId, lineIndex = 0) => {
      const db = get().db;
      const ord = db.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Order not found.' };
      const line = ord.lines[lineIndex];
      if (!line) return { ok: false, error: 'Order line missing.' };
      const prod = db.products.find((p) => p.id === line.productId);
      if (!prod) return { ok: false, error: 'Product for order line not found.' };

      const formula = db.formulas.find((f) => f.colourCode === line.colourCode && !f.archived && f.approvalStatus === 'Approved');
      const now = new Date().toISOString();
      const refCode = generateNextRefCode(db.settings.numberingPrefixes.tintJob, db.tintJobs.map((j) => j.refCode));
      const newJob: TintJob = {
        id: makeId('tj'),
        refCode,
        jobTitle: `${ord.contractorAlias} — ${ord.projectReference}`,
        customerAlias: ord.contractorAlias,
        contractorOrderId: ord.id,
        productId: prod.id,
        skuLabel: `${prod.sku} (${prod.packSize} ${prod.packUnit})`,
        formulaId: formula?.id,
        colourCode: line.colourCode,
        colourName: prod.colourName,
        swatchHex: line.swatchHex,
        quantity: line.quantity,
        packUnit: prod.packUnit,
        recordedMaterialIssue: `Created from order ${ord.refCode} — pending lot reservation`,
        materialReserved: false,
        stockDeducted: false,
        workerAlias: db.settings.referenceLists.workers[0] ?? 'Priya D.',
        stage: 'Queued',
        dueDate: ord.dueDate,
        reviewStatus: 'Pending',
        archived: false,
        branchId: ord.branchId,
        createdAt: now,
        updatedAt: now,
      };
      commit((curr) => ({
        ...curr,
        tintJobs: [newJob, ...curr.tintJobs],
        orders: curr.orders.map((o) => (o.id === orderId ? { ...o, tintJobId: newJob.id, updatedAt: now } : o)),
        auditLogs: appendAudit(curr, 'tint_desk', 'Job From Order', newJob.refCode, `Linked to contractor order ${ord.refCode}.`, ord.branchId),
      }));
      return { ok: true, data: newJob };
    },

    cancelOrder: (orderId) => {
      const db = get().db;
      const ord = db.orders.find((o) => o.id === orderId);
      if (!ord) return { ok: false, error: 'Order not found.' };
      if (ord.invoiceId) return { ok: false, error: 'Order already invoiced. Void invoice first.' };
      commit((curr) => ({
        ...curr,
        orders: curr.orders.map((o) => (o.id === orderId ? { ...o, status: 'Cancelled', dispatchStatus: 'Cancelled', updatedAt: new Date().toISOString() } : o)),
        auditLogs: appendAudit(curr, 'contractors', 'Order Cancelled', ord.refCode, `Cancelled order for ${ord.contractorAlias}.`, ord.branchId),
      }));
      return { ok: true };
    },

    // 06. Billing & Invoices
    createInvoice: (input) => {
      const db = get().db;
      if (input.lines.length === 0) return { ok: false, error: 'Add at least one invoice line.' };
      if (input.orderId) {
        const existingInv = db.invoices.find((inv) => inv.orderId === input.orderId && inv.status !== 'Voided' && !inv.archived);
        if (existingInv) return { ok: false, error: `Order is already billed on ${existingInv.refCode}.` };
      }

      const totals = computeInvoiceTotals(input.lines, input.discountAmount, input.taxRatePercent, 0);
      const now = new Date().toISOString();
      const refCode = generateNextRefCode(db.settings.numberingPrefixes.invoice, db.invoices.map((i) => i.refCode));

      let stockDeducted = false;
      const inv: BillingInvoice = {
        id: makeId('inv'),
        refCode,
        orderId: input.orderId,
        orderRef: input.orderId ? db.orders.find((o) => o.id === input.orderId)?.refCode : undefined,
        tintJobId: input.tintJobId,
        contractorId: input.contractorId,
        customerAlias: input.customerAlias,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        datePeriod: input.issueDate.slice(0, 7),
        lines: input.lines,
        materialCostTotal: totals.materialCostTotal,
        subtotal: totals.subtotal,
        discountAmount: roundCurrency(Math.max(0, input.discountAmount)),
        taxRatePercent: input.taxRatePercent,
        taxLabel: input.taxLabel,
        taxAmount: totals.taxAmount,
        grandTotal: totals.grandTotal,
        paidAmount: 0,
        balanceAmount: totals.grandTotal,
        payments: [],
        status: input.postImmediately === false ? 'Draft' : 'Posted',
        stockDeducted: false,
        archived: false,
        branchId: input.branchId,
        createdAt: now,
        updatedAt: now,
      };

      commit((curr) => {
        let lots = curr.stockLots;
        let movements = curr.stockMovements;
        if (input.deductStockLotId) {
          const lot = lots.find((l) => l.id === input.deductStockLotId);
          const qtyToDeduct = input.lines.reduce((s, l) => s + l.quantity, 0);
          if (lot && computeLotAvailable(lot) >= qtyToDeduct) {
            stockDeducted = true;
            inv.stockDeducted = true;
            lots = lots.map((l) => (l.id === lot.id ? { ...l, issuedQty: roundCurrency(l.issuedQty + qtyToDeduct), updatedAt: now } : l));
            const movRef = generateNextRefCode(curr.settings.numberingPrefixes.movement, movements.map((m) => m.refCode));
            movements = [
              {
                id: makeId('mv'),
                refCode: movRef,
                lotId: lot.id,
                productId: lot.productId,
                skuCode: lot.skuCode,
                type: 'Issue',
                quantity: qtyToDeduct,
                unit: lot.unit,
                referenceType: 'Invoice',
                referenceId: inv.id,
                referenceCode: inv.refCode,
                note: `Issued via demo invoice ${inv.refCode}`,
                actorAlias: getActorAlias(curr),
                branchId: inv.branchId,
                timestamp: now,
              },
              ...movements,
            ];
          }
        }

        const orders = input.orderId
          ? curr.orders.map((o) => (o.id === input.orderId ? { ...o, invoiceId: inv.id, status: 'Invoiced' as const, updatedAt: now } : o))
          : curr.orders;

        return {
          ...curr,
          invoices: [inv, ...curr.invoices],
          stockLots: lots,
          stockMovements: movements,
          orders,
          auditLogs: appendAudit(curr, 'billing', 'Invoice Created', inv.refCode, `Issued demo invoice for ${inv.customerAlias} (${stockDeducted ? 'stock deducted' : 'no lot deducted'}).`, inv.branchId),
        };
      });

      return { ok: true, data: inv };
    },

    recordPayment: (invoiceId, amount, methodLabel, referenceNote) => {
      const db = get().db;
      const inv = db.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status === 'Voided') return { ok: false, error: 'Cannot record payment on a voided invoice.' };
      const safeAmt = roundCurrency(amount);
      if (safeAmt <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
      if (safeAmt > inv.balanceAmount + 0.01) {
        return { ok: false, error: `Amount exceeds remaining balance (${inv.balanceAmount.toFixed(2)}).` };
      }

      const now = new Date().toISOString();
      commit((curr) => {
        const payRef = `PAY-${Math.floor(1000 + Math.random() * 8999)}`;
        const payment: LocalPaymentRecord = {
          id: makeId('pay'),
          refCode: payRef,
          amount: Math.min(safeAmt, inv.balanceAmount),
          methodLabel,
          referenceNote: referenceNote.trim() || 'Demo local entry',
          recordedAt: now,
          recordedBy: getActorAlias(curr),
        };
        const newPaid = roundCurrency(inv.paidAmount + payment.amount);
        const newBalance = Math.max(0, roundCurrency(inv.grandTotal - newPaid));
        const newStatus = newBalance === 0 ? 'Paid' : 'Partially Paid';

        return {
          ...curr,
          invoices: curr.invoices.map((i) =>
            i.id === invoiceId
              ? { ...i, paidAmount: newPaid, balanceAmount: newBalance, status: newStatus, payments: [...i.payments, payment], updatedAt: now }
              : i
          ),
          auditLogs: appendAudit(curr, 'billing', 'Payment Recorded (Demo)', inv.refCode, `Recorded ${payment.amount.toFixed(2)} via ${methodLabel}.`, inv.branchId),
        };
      });
      return { ok: true };
    },

    voidInvoice: (invoiceId, reason) => {
      const db = get().db;
      const inv = db.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status === 'Voided') return { ok: false, error: 'Invoice is already voided.' };
      if (!reason.trim()) return { ok: false, error: 'Reason is required to void an invoice.' };
      const now = new Date().toISOString();
      commit((curr) => ({
        ...curr,
        invoices: curr.invoices.map((i) => (i.id === invoiceId ? { ...i, status: 'Voided', voidReason: reason.trim(), updatedAt: now } : i)),
        orders: inv.orderId
          ? curr.orders.map((o) => (o.id === inv.orderId ? { ...o, invoiceId: undefined, status: 'Approved', updatedAt: now } : o))
          : curr.orders,
        auditLogs: appendAudit(curr, 'billing', 'Invoice Voided', inv.refCode, `Reason: ${reason.trim()}`, inv.branchId),
      }));
      return { ok: true };
    },

    // Communications
    saveCommunication: (input) => {
      const now = new Date().toISOString();
      let saved!: CommunicationDraft;
      commit((curr) => {
        if (input.id) {
          const existing = curr.communications.find((c) => c.id === input.id);
          if (!existing) return curr;
          saved = { ...existing, ...input, updatedAt: now };
          return {
            ...curr,
            communications: curr.communications.map((c) => (c.id === input.id ? saved : c)),
          };
        }
        const refCode = generateNextRefCode(curr.settings.numberingPrefixes.comm, curr.communications.map((c) => c.refCode));
        saved = { ...input, id: makeId('cm'), refCode, createdAt: now, updatedAt: now };
        return {
          ...curr,
          communications: [saved, ...curr.communications],
          auditLogs: appendAudit(curr, 'communications', 'Draft Saved', saved.refCode, `Saved ${saved.channel} draft for ${saved.recipientAlias}.`, saved.branchId),
        };
      });
      return { ok: true, data: saved };
    },

    markCommunicationSimulatedSent: (id) => {
      const db = get().db;
      const cm = db.communications.find((c) => c.id === id);
      if (!cm) return { ok: false, error: 'Draft not found.' };
      commit((curr) => ({
        ...curr,
        communications: curr.communications.map((c) => (c.id === id ? { ...c, status: 'Simulated Sent', updatedAt: new Date().toISOString() } : c)),
        auditLogs: appendAudit(curr, 'communications', 'Simulated Sent', cm.refCode, `Marked simulated status (no external message sent).`, cm.branchId),
      }));
      return { ok: true };
    },

    toggleArchiveCommunication: (id) => {
      commit((curr) => ({
        ...curr,
        communications: curr.communications.map((c) =>
          c.id === id ? { ...c, status: c.status === 'Archived' ? 'Draft' : 'Archived', updatedAt: new Date().toISOString() } : c
        ),
      }));
      return { ok: true };
    },

    restoreBackup: (rawJson) => {
      const check = paintMixRepository.validateBackup(rawJson);
      if (!check.ok) return { ok: false, error: check.error };
      paintMixRepository.save(check.data);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', check.data.settings.theme === 'dark');
      }
      set({ db: check.data });
      get().addToast('Backup restored', 'All validated records have been loaded locally.', 'success');
      return { ok: true };
    },

    resetDemoData: () => {
      const fresh = paintMixRepository.reset();
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', fresh.settings.theme === 'dark');
      }
      set({ db: fresh });
      get().addToast('Demo data reset', 'Restored initial LEO PaintMix fictional dataset.', 'info');
    },
  };
});
