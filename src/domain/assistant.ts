import { computeContractorExposure, computeLotAvailable, formatCurrency, isDatePast } from './calculations';
import type { PaintMixDatabase } from '../types/domain';

export interface AssistantRecordLink {
  refCode: string;
  label: string;
  meta: string;
  path: string;
}

export interface AssistantResponse {
  query: string;
  summary: string;
  appliedFilterNote: string;
  metrics: { label: string; value: string }[];
  records: AssistantRecordLink[];
  abstained?: boolean;
}

export const SUGGESTED_ASSISTANT_PROMPTS = [
  'Show overdue invoices and receivables balance',
  'Which stock lots are low or expired?',
  'List pending or overdue tint jobs',
  'Which formula records need review?',
  'Show contractors near or over credit limit',
  'Summarize active branch revenue and orders',
];

function scopeBranch<T extends { branchId: string }>(items: T[], branchId: string | 'all'): T[] {
  return branchId === 'all' ? items : items.filter((item) => item.branchId === branchId);
}

export function runLocalAssistantQuery(db: PaintMixDatabase, rawQuery: string): AssistantResponse {
  const q = rawQuery.trim().toLowerCase();
  const branchId = db.settings.activeBranchId;
  const branchLabel =
    branchId === 'all' ? 'All Branches' : db.branches.find((b) => b.id === branchId)?.name ?? branchId;
  const today = new Date().toISOString().slice(0, 10);
  const sym = db.settings.currencySymbol;

  if (!q) {
    return {
      query: rawQuery,
      summary: 'Enter a question or select one of the suggested operational queries below.',
      appliedFilterNote: `Scope: ${branchLabel}`,
      metrics: [],
      records: [],
      abstained: true,
    };
  }

  // 1. Overdue invoices / receivables
  if (q.includes('overdue') && (q.includes('invoice') || q.includes('receiv') || q.includes('balance') || q.includes('due')) || q.includes('receivable') || q.includes('unpaid')) {
    const invs = scopeBranch(db.invoices, branchId).filter(
      (i) => !i.archived && i.status !== 'Voided' && i.status !== 'Draft' && i.balanceAmount > 0
    );
    const overdue = invs.filter((i) => isDatePast(i.dueDate, today));
    const totalReceivables = invs.reduce((s, i) => s + i.balanceAmount, 0);
    const overdueTotal = overdue.reduce((s, i) => s + i.balanceAmount, 0);

    return {
      query: rawQuery,
      summary: `Found ${invs.length} open invoice(s) totaling ${formatCurrency(totalReceivables, sym)}, of which ${overdue.length} are past due (${formatCurrency(overdueTotal, sym)}).`,
      appliedFilterNote: `Branch: ${branchLabel} · Status ≠ Voided/Draft · Balance > 0 · Overdue compared against ${today}`,
      metrics: [
        { label: 'Open Invoices', value: String(invs.length) },
        { label: 'Overdue Count', value: String(overdue.length) },
        { label: 'Total Receivables', value: formatCurrency(totalReceivables, sym) },
        { label: 'Overdue Amount', value: formatCurrency(overdueTotal, sym) },
      ],
      records: (overdue.length > 0 ? overdue : invs).slice(0, 8).map((i) => ({
        refCode: i.refCode,
        label: i.customerAlias,
        meta: `Balance ${formatCurrency(i.balanceAmount, sym)} · Due ${i.dueDate}`,
        path: '/billing',
      })),
    };
  }

  // 2. Low stock or expired lots
  if (q.includes('stock') || q.includes('lot') || q.includes('expir') || q.includes('inventory')) {
    const lots = scopeBranch(db.stockLots, branchId).filter((l) => !l.archived);
    const threshold = db.settings.lowStockThreshold;
    const low = lots.filter((l) => computeLotAvailable(l) <= threshold);
    const expired = lots.filter((l) => isDatePast(l.expiryDate, today));
    const combined = Array.from(new Map([...expired, ...low].map((l) => [l.id, l])).values());

    return {
      query: rawQuery,
      summary: `Reviewed ${lots.length} active stock lot(s): ${expired.length} past entered expiry date and ${low.length} at or below the low-stock threshold (${threshold} units).`,
      appliedFilterNote: `Branch: ${branchLabel} · Non-archived lots · Low threshold ≤ ${threshold} · Expiry checked vs ${today}`,
      metrics: [
        { label: 'Active Lots', value: String(lots.length) },
        { label: 'Expired (Entered)', value: String(expired.length) },
        { label: 'Low Stock Lots', value: String(low.length) },
      ],
      records: combined.slice(0, 8).map((l) => ({
        refCode: l.refCode,
        label: `${l.skuCode} (${l.lotNumber})`,
        meta: `Avail: ${computeLotAvailable(l)} ${l.unit} · Exp: ${l.expiryDate}`,
        path: '/stock',
      })),
    };
  }

  // 3. Tint jobs
  if (q.includes('tint') || q.includes('job') || q.includes('batch')) {
    const jobs = scopeBranch(db.tintJobs, branchId).filter((j) => !j.archived);
    const pending = jobs.filter((j) => !['Completed', 'Cancelled'].includes(j.stage));
    const overdue = pending.filter((j) => isDatePast(j.dueDate, today));
    const held = jobs.filter((j) => j.stage === 'Held');

    return {
      query: rawQuery,
      summary: `There are ${pending.length} open tint job(s) out of ${jobs.length} total, including ${overdue.length} overdue and ${held.length} held.`,
      appliedFilterNote: `Branch: ${branchLabel} · Stage not Completed/Cancelled · Overdue vs ${today}`,
      metrics: [
        { label: 'Open Jobs', value: String(pending.length) },
        { label: 'Overdue Jobs', value: String(overdue.length) },
        { label: 'Held Jobs', value: String(held.length) },
      ],
      records: pending.slice(0, 8).map((j) => ({
        refCode: j.refCode,
        label: `${j.jobTitle} (${j.colourCode})`,
        meta: `${j.stage} · Due ${j.dueDate}`,
        path: '/tint-desk',
      })),
    };
  }

  // 4. Formula review
  if (q.includes('formula') || q.includes('review') || q.includes('approval')) {
    const formulas = scopeBranch(db.formulas, branchId).filter((f) => !f.archived);
    const pending = formulas.filter((f) => f.approvalStatus === 'Pending Review' || f.approvalStatus === 'Draft' || f.approvalStatus === 'Rejected');
    return {
      query: rawQuery,
      summary: `Found ${pending.length} formula metadata record(s) requiring attention (Draft, Pending Review, or Rejected) out of ${formulas.length} active records.`,
      appliedFilterNote: `Branch: ${branchLabel} · Metadata records only (no chemical generation)`,
      metrics: [
        { label: 'Active Records', value: String(formulas.length) },
        { label: 'Need Attention', value: String(pending.length) },
      ],
      records: pending.slice(0, 8).map((f) => ({
        refCode: f.refCode,
        label: `${f.colourCode} ${f.colourName} (${f.referenceVersion})`,
        meta: `${f.approvalStatus} · Supplier ID: ${f.supplierFormulaId}`,
        path: '/formulas',
      })),
    };
  }

  // 5. Contractor credit
  if (q.includes('contractor') || q.includes('credit') || q.includes('limit')) {
    const contractors = scopeBranch(db.contractors, branchId).filter((c) => c.status !== 'Archived');
    const flagged = contractors
      .map((c) => ({ contractor: c, exp: computeContractorExposure(c, db.orders, db.invoices) }))
      .filter((x) => x.exp.utilizationPercent >= 70 || x.contractor.status === 'On Hold');

    return {
      query: rawQuery,
      summary: `Out of ${contractors.length} active/held contractor account(s), ${flagged.length} are on hold or utilizing ≥ 70% of their entered credit limit.`,
      appliedFilterNote: `Branch: ${branchLabel} · Exposure = Open unbilled orders + Unpaid posted invoices`,
      metrics: [
        { label: 'Contractors Checked', value: String(contractors.length) },
        { label: 'Flagged / On Hold', value: String(flagged.length) },
      ],
      records: flagged.slice(0, 8).map(({ contractor, exp }) => ({
        refCode: contractor.refCode,
        label: `${contractor.alias} (${contractor.status})`,
        meta: `Exposure ${formatCurrency(exp.totalExposure, sym)} / ${formatCurrency(contractor.creditLimitEntered, sym)} (${exp.utilizationPercent}%)`,
        path: '/contractors',
      })),
    };
  }

  // 6. Revenue / orders summary
  if (q.includes('revenue') || q.includes('sales') || q.includes('order') || q.includes('summary')) {
    const invs = scopeBranch(db.invoices, branchId).filter((i) => !i.archived && i.status !== 'Voided' && i.status !== 'Draft');
    const orders = scopeBranch(db.orders, branchId).filter((o) => !o.archived && o.status !== 'Cancelled');
    const revenue = invs.reduce((s, i) => s + i.grandTotal, 0);
    const collected = invs.reduce((s, i) => s + i.paidAmount, 0);
    const receivables = invs.reduce((s, i) => s + i.balanceAmount, 0);

    return {
      query: rawQuery,
      summary: `Recorded posted revenue totals ${formatCurrency(revenue, sym)} across ${invs.length} invoice(s), with ${formatCurrency(collected, sym)} collected and ${formatCurrency(receivables, sym)} outstanding. ${orders.length} non-cancelled contractor order(s) are on file.`,
      appliedFilterNote: `Branch: ${branchLabel} · Posted/Partially Paid/Paid invoices only`,
      metrics: [
        { label: 'Total Revenue', value: formatCurrency(revenue, sym) },
        { label: 'Collected', value: formatCurrency(collected, sym) },
        { label: 'Receivables', value: formatCurrency(receivables, sym) },
        { label: 'Active Orders', value: String(orders.length) },
      ],
      records: invs.slice(0, 6).map((i) => ({
        refCode: i.refCode,
        label: i.customerAlias,
        meta: `${i.status} · Total ${formatCurrency(i.grandTotal, sym)}`,
        path: '/billing',
      })),
    };
  }

  // Abstain cleanly on unsupported questions
  return {
    query: rawQuery,
    summary:
      'I can only answer factual questions about your locally stored LEO PaintMix records (overdue invoices, stock lots, tint jobs, formula reviews, contractor credit, and revenue/orders). I do not call external AI models, generate paint mixing formulas, or give financial/safety advice.',
    appliedFilterNote: `No matching deterministic selector rule for "${rawQuery}". Branch: ${branchLabel}`,
    metrics: [],
    records: [],
    abstained: true,
  };
}
