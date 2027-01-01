import type {
  BillingInvoice,
  ContractorAccount,
  ContractorOrder,
  InvoiceLine,
  OrderLine,
  StockLot,
} from '../types/domain';

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(value: number, symbol = '₹'): string {
  const rounded = roundCurrency(Number.isFinite(value) ? value : 0);
  const abs = Math.abs(rounded).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return rounded < 0 ? `-${symbol}${abs}` : `${symbol}${abs}`;
}

export function computeLotAvailable(lot: StockLot): number {
  return roundCurrency(lot.receivedQty + lot.returnedQty - lot.reservedQty - lot.issuedQty);
}

export function computeLotOnHand(lot: StockLot): number {
  return roundCurrency(lot.receivedQty + lot.returnedQty - lot.issuedQty);
}

export function computeOrderTotals(lines: OrderLine[]): {
  totalPrice: number;
  totalCost: number;
  estimatedMargin: number;
  marginPercent: number;
} {
  const totalPrice = roundCurrency(lines.reduce((acc, l) => acc + l.quantity * l.unitPrice, 0));
  const totalCost = roundCurrency(lines.reduce((acc, l) => acc + l.quantity * l.unitCost, 0));
  const estimatedMargin = roundCurrency(totalPrice - totalCost);
  const marginPercent = totalPrice > 0 ? roundCurrency((estimatedMargin / totalPrice) * 100) : 0;
  return { totalPrice, totalCost, estimatedMargin, marginPercent };
}

export function computeInvoiceTotals(
  lines: InvoiceLine[],
  discountAmount: number,
  taxRatePercent: number,
  paidAmount = 0
): {
  subtotal: number;
  materialCostTotal: number;
  taxableBase: number;
  taxAmount: number;
  grandTotal: number;
  balanceAmount: number;
  marginEstimate: number;
} {
  const subtotal = roundCurrency(lines.reduce((acc, l) => acc + l.quantity * l.unitPrice, 0));
  const materialCostTotal = roundCurrency(lines.reduce((acc, l) => acc + l.quantity * l.unitCost, 0));
  const safeDiscount = Math.min(Math.max(0, roundCurrency(discountAmount)), subtotal);
  const taxableBase = roundCurrency(Math.max(0, subtotal - safeDiscount));
  const safeTaxRate = Math.max(0, taxRatePercent);
  const taxAmount = roundCurrency((taxableBase * safeTaxRate) / 100);
  const grandTotal = roundCurrency(taxableBase + taxAmount);
  const safePaid = Math.min(Math.max(0, roundCurrency(paidAmount)), grandTotal);
  const balanceAmount = roundCurrency(Math.max(0, grandTotal - safePaid));
  const marginEstimate = roundCurrency(taxableBase - materialCostTotal);

  return {
    subtotal,
    materialCostTotal,
    taxableBase,
    taxAmount,
    grandTotal,
    balanceAmount,
    marginEstimate,
  };
}

export function computeContractorExposure(
  contractor: ContractorAccount,
  orders: ContractorOrder[],
  invoices: BillingInvoice[]
): {
  openOrdersValue: number;
  unpaidBalance: number;
  totalExposure: number;
  availableCredit: number;
  isOverLimit: boolean;
  utilizationPercent: number;
} {
  const openOrdersValue = roundCurrency(
    orders
      .filter(
        (o) =>
          o.contractorId === contractor.id &&
          !o.archived &&
          !o.invoiceId &&
          o.status !== 'Cancelled' &&
          o.approvalStatus !== 'Rejected'
      )
      .reduce((acc, o) => acc + computeOrderTotals(o.lines).totalPrice, 0)
  );

  const unpaidBalance = roundCurrency(
    invoices
      .filter(
        (inv) =>
          inv.contractorId === contractor.id &&
          !inv.archived &&
          inv.status !== 'Voided' &&
          inv.status !== 'Draft'
      )
      .reduce((acc, inv) => acc + inv.balanceAmount, 0)
  );

  const totalExposure = roundCurrency(openOrdersValue + unpaidBalance);
  const availableCredit = roundCurrency(contractor.creditLimitEntered - totalExposure);
  const utilizationPercent =
    contractor.creditLimitEntered > 0
      ? roundCurrency((totalExposure / contractor.creditLimitEntered) * 100)
      : 0;

  return {
    openOrdersValue,
    unpaidBalance,
    totalExposure,
    availableCredit,
    isOverLimit: totalExposure > contractor.creditLimitEntered,
    utilizationPercent,
  };
}

export function isDatePast(dateIso: string, referenceIso = new Date().toISOString().slice(0, 10)): boolean {
  if (!dateIso) return false;
  return dateIso.slice(0, 10) < referenceIso.slice(0, 10);
}

export function generateNextRefCode(prefix: string, existingCodes: string[]): string {
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  let max = 100;
  for (const code of existingCodes) {
    const match = regex.exec(code);
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return `${prefix}-${max + 1}`;
}

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
