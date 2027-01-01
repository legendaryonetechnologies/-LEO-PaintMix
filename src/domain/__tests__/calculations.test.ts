import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../../data/seed';
import { runLocalAssistantQuery } from '../assistant';
import {
  computeContractorExposure,
  computeInvoiceTotals,
  computeLotAvailable,
  computeLotOnHand,
  generateNextRefCode,
  isDatePast,
  roundCurrency,
} from '../calculations';
import { validateDatabaseIntegrity } from '../../storage/repository';

describe('LEO PaintMix domain calculations', () => {
  it('computes lot available and on-hand accurately without negative drift', () => {
    const db = createSeedDatabase();
    const lot = db.stockLots[0]; // recv 48, rsvd 8, iss 16, ret 2
    expect(computeLotOnHand(lot)).toBe(34);
    expect(computeLotAvailable(lot)).toBe(26);
  });

  it('rounds currency safely and calculates invoice totals with discount and tax', () => {
    const totals = computeInvoiceTotals(
      [{ id: '1', description: 'Silk Base', quantity: 3, unitPrice: 1680, unitCost: 1210 }],
      40,
      18,
      1000
    );
    expect(totals.subtotal).toBe(5040);
    expect(totals.taxableBase).toBe(5000);
    expect(totals.taxAmount).toBe(900);
    expect(totals.grandTotal).toBe(5900);
    expect(totals.balanceAmount).toBe(4900);
    expect(totals.marginEstimate).toBe(1370);
    expect(roundCurrency(0.1 + 0.2)).toBe(0.3);
  });

  it('calculates contractor credit exposure from open orders and unpaid posted invoices', () => {
    const db = createSeedDatabase();
    const pallava = db.contractors.find((c) => c.id === 'c1')!;
    const exp = computeContractorExposure(pallava, db.orders, db.invoices);
    // c1 has ORD-801 (8*1680 + 4*2950 = 25240) and INV-701 fully paid (0 unpaid)
    expect(exp.openOrdersValue).toBe(25240);
    expect(exp.unpaidBalance).toBe(0);
    expect(exp.totalExposure).toBe(25240);
    expect(exp.isOverLimit).toBe(false);
  });

  it('generates sequential reference codes and checks past dates', () => {
    expect(generateNextRefCode('PRD', ['PRD-101', 'PRD-109', 'PRD-105'])).toBe('PRD-110');
    expect(isDatePast('2026-12-15', '2027-01-01')).toBe(true);
    expect(isDatePast('2027-02-01', '2027-01-01')).toBe(false);
  });

  it('validates seed database integrity and rejects corrupt backups safely', () => {
    const db = createSeedDatabase();
    expect(validateDatabaseIntegrity(db).ok).toBe(true);
    expect(validateDatabaseIntegrity({ schemaVersion: 1 }).ok).toBe(false);
    expect(validateDatabaseIntegrity(null).ok).toBe(false);
  });

  it('answers supported local assistant queries and abstains on unsupported prompts', () => {
    const db = createSeedDatabase();
    const overdue = runLocalAssistantQuery(db, 'Show overdue invoices');
    expect(overdue.abstained).toBeFalsy();
    expect(overdue.records.length).toBeGreaterThan(0);

    const unsupported = runLocalAssistantQuery(db, 'Give me chemical recipe proportions for crimson paint');
    expect(unsupported.abstained).toBe(true);
  });
});
