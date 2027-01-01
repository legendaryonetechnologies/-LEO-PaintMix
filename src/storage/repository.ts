import { CURRENT_SCHEMA_VERSION, createSeedDatabase } from '../data/seed';
import type { PaintMixDatabase } from '../types/domain';

const STORAGE_KEY = 'leo_paintmix_db_v1';

/**
 * Future-integration-ready repository contract.
 * Replace LocalStorageRepository with an HTTP/API adapter later without redesigning UI modules.
 * NOTE: LocalStorage is NOT production-grade security and provides NO server-side persistence.
 */
export interface PaintMixRepository {
  load(): PaintMixDatabase;
  save(db: PaintMixDatabase): void;
  reset(): PaintMixDatabase;
  validateBackup(rawJson: string): { ok: true; data: PaintMixDatabase } | { ok: false; error: string };
}

const REQUIRED_KEYS: (keyof PaintMixDatabase)[] = [
  'schemaVersion',
  'branches',
  'users',
  'products',
  'formulas',
  'tintJobs',
  'stockLots',
  'stockMovements',
  'contractors',
  'orders',
  'invoices',
  'communications',
  'notifications',
  'auditLogs',
  'settings',
];

export function validateDatabaseIntegrity(candidate: unknown): { ok: true; data: PaintMixDatabase } | { ok: false; error: string } {
  if (!candidate || typeof candidate !== 'object') {
    return { ok: false, error: 'Backup payload must be a JSON object.' };
  }
  const obj = candidate as Record<string, unknown>;
  for (const key of REQUIRED_KEYS) {
    if (!(key in obj)) {
      return { ok: false, error: `Missing required collection: "${key}".` };
    }
  }
  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion > CURRENT_SCHEMA_VERSION) {
    return { ok: false, error: `Unsupported schema version: ${String(obj.schemaVersion)}.` };
  }

  const db = obj as unknown as PaintMixDatabase;
  const branchIds = new Set(db.branches.map((b) => b.id));
  if (branchIds.size === 0) {
    return { ok: false, error: 'Backup must include at least one branch record.' };
  }

  const productIds = new Set(db.products.map((p) => p.id));
  for (const lot of db.stockLots) {
    if (!productIds.has(lot.productId)) {
      return { ok: false, error: `Integrity check failed: lot ${lot.refCode} references missing product ID "${lot.productId}".` };
    }
  }
  for (const job of db.tintJobs) {
    if (!productIds.has(job.productId)) {
      return { ok: false, error: `Integrity check failed: tint job ${job.refCode} references missing product ID "${job.productId}".` };
    }
  }
  const contractorIds = new Set(db.contractors.map((c) => c.id));
  for (const ord of db.orders) {
    if (!contractorIds.has(ord.contractorId)) {
      return { ok: false, error: `Integrity check failed: order ${ord.refCode} references missing contractor ID "${ord.contractorId}".` };
    }
  }

  return { ok: true, data: db };
}

class LocalStorageRepository implements PaintMixRepository {
  load(): PaintMixDatabase {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = createSeedDatabase();
        this.save(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw);
      const check = validateDatabaseIntegrity(parsed);
      if (!check.ok) {
        console.warn('LEO PaintMix: stored DB failed integrity check, re-seeding.', check.error);
        const seeded = createSeedDatabase();
        this.save(seeded);
        return seeded;
      }
      return check.data;
    } catch {
      const seeded = createSeedDatabase();
      this.save(seeded);
      return seeded;
    }
  }

  save(db: PaintMixDatabase): void {
    try {
      const next: PaintMixDatabase = {
        ...db,
        lastUpdated: new Date().toISOString(),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (err) {
      console.error('LEO PaintMix: failed to persist database to localStorage.', err);
    }
  }

  reset(): PaintMixDatabase {
    const seeded = createSeedDatabase();
    this.save(seeded);
    return seeded;
  }

  validateBackup(rawJson: string): { ok: true; data: PaintMixDatabase } | { ok: false; error: string } {
    try {
      const parsed = JSON.parse(rawJson);
      return validateDatabaseIntegrity(parsed);
    } catch {
      return { ok: false, error: 'Invalid JSON syntax. Please select a valid LEO PaintMix backup file.' };
    }
  }
}

export const paintMixRepository: PaintMixRepository = new LocalStorageRepository();
