export type RoleId =
  | 'super_admin'
  | 'business_admin'
  | 'dealer_owner'
  | 'colour_desk_clerk'
  | 'storekeeper'
  | 'contractor_user'
  | 'cashier'
  | 'employee';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'review'
  | 'archive'
  | 'export'
  | 'configure';

export type ModuleKey =
  | 'dashboard'
  | 'catalogue'
  | 'formulas'
  | 'tint_desk'
  | 'stock'
  | 'contractors'
  | 'billing'
  | 'reports'
  | 'assistant'
  | 'communications'
  | 'settings';

export type ProductType = 'Interior Emulsion' | 'Exterior Emulsion' | 'Primer' | 'Enamel' | 'Wood Finish' | 'Waterproofing' | 'Base Coat';
export type FinishType = 'Matte' | 'Eggshell' | 'Satin' | 'Silk' | 'Semi-Gloss' | 'Gloss' | 'Textured';
export type FormulaStatus = 'Draft' | 'Pending Review' | 'Approved' | 'Rejected' | 'Archived';
export type TintJobStage = 'Queued' | 'Materials Reserved' | 'In Progress' | 'Ready for Review' | 'Completed' | 'Held' | 'Cancelled';
export type MovementType = 'Receipt' | 'Reservation' | 'Reservation Release' | 'Issue' | 'Return' | 'Adjustment';
export type OrderStatus = 'Quotation' | 'Pending Approval' | 'Approved' | 'Dispatched' | 'Invoiced' | 'Held' | 'Cancelled';
export type InvoiceStatus = 'Draft' | 'Posted' | 'Partially Paid' | 'Paid' | 'Voided';

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  addressLabel: string;
  managerAlias: string;
  phonePlaceholder: string;
  active: boolean;
}

export interface DemoUser {
  id: string;
  name: string;
  alias: string;
  role: RoleId;
  branchId: string | 'all';
  title: string;
  active: boolean;
}

export interface PaintProduct {
  id: string;
  refCode: string;
  sku: string;
  brandLabel: string;
  productName: string;
  productType: ProductType;
  finish: FinishType;
  packSize: number;
  packUnit: 'L' | 'kg' | 'ml';
  supplierColourCode: string;
  colourName: string;
  swatchHex: string;
  price: number;
  costPrice: number;
  active: boolean;
  archived: boolean;
  branchId: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FormulaMaterialLine {
  id: string;
  materialRef: string;
  description: string;
  enteredQuantityLabel: string;
  unit: string;
}

export interface FormulaRecord {
  id: string;
  refCode: string;
  colourCode: string;
  colourName: string;
  swatchHex: string;
  referenceVersion: string;
  baseSkuId: string;
  baseSkuCode: string;
  supplierFormulaId: string;
  materialLines: FormulaMaterialLine[];
  approvalStatus: FormulaStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  archived: boolean;
  branchId: string;
  enteredDate: string;
  updatedAt: string;
}

export interface TintJob {
  id: string;
  refCode: string;
  jobTitle: string;
  customerAlias: string;
  contractorOrderId?: string;
  productId: string;
  skuLabel: string;
  formulaId?: string;
  colourCode: string;
  colourName: string;
  swatchHex: string;
  quantity: number;
  packUnit: 'L' | 'kg' | 'ml';
  lotId?: string;
  recordedMaterialIssue: string;
  materialReserved: boolean;
  stockDeducted: boolean;
  workerAlias: string;
  stage: TintJobStage;
  dueDate: string;
  reviewStatus: 'Pending' | 'Approved' | 'Rejected' | 'Not Required';
  reviewNotes?: string;
  archived: boolean;
  branchId: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface StockLot {
  id: string;
  refCode: string;
  productId: string;
  skuCode: string;
  supplierName: string;
  lotNumber: string;
  receivedQty: number;
  reservedQty: number;
  issuedQty: number;
  returnedQty: number;
  unit: 'L' | 'kg' | 'ml' | 'packs';
  unitCost: number;
  locationLabel: string;
  receivedDate: string;
  expiryDate: string;
  archived: boolean;
  branchId: string;
  notes?: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  refCode: string;
  lotId: string;
  productId: string;
  skuCode: string;
  type: MovementType;
  quantity: number;
  unit: 'L' | 'kg' | 'ml' | 'packs';
  referenceType: 'Purchase' | 'TintJob' | 'Order' | 'Manual' | 'Invoice' | 'Reversal';
  referenceId?: string;
  referenceCode?: string;
  note: string;
  actorAlias: string;
  branchId: string;
  timestamp: string;
}

export interface ContractorAccount {
  id: string;
  refCode: string;
  alias: string;
  companyName: string;
  contactAlias: string;
  phonePlaceholder: string;
  cityLabel: string;
  creditLimitEntered: number;
  paymentTerms: string;
  status: 'Active' | 'On Hold' | 'Archived';
  branchId: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderLine {
  id: string;
  productId: string;
  skuCode: string;
  description: string;
  colourCode: string;
  swatchHex: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
}

export interface ContractorOrder {
  id: string;
  refCode: string;
  contractorId: string;
  contractorAlias: string;
  projectReference: string;
  quotationRef: string;
  lines: OrderLine[];
  terms: string;
  creditLimitSnapshot: number;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected' | 'On Hold';
  approvedBy?: string;
  dispatchStatus: 'Not Dispatched' | 'Ready' | 'Dispatched' | 'Cancelled';
  status: OrderStatus;
  dueDate: string;
  tintJobId?: string;
  invoiceId?: string;
  archived: boolean;
  branchId: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceLine {
  id: string;
  productId?: string;
  description: string;
  colourCode?: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
}

export interface LocalPaymentRecord {
  id: string;
  refCode: string;
  amount: number;
  methodLabel: 'Cash Demo' | 'Cheque Demo' | 'Bank Transfer Demo' | 'UPI Demo';
  referenceNote: string;
  recordedAt: string;
  recordedBy: string;
}

export interface BillingInvoice {
  id: string;
  refCode: string;
  orderId?: string;
  orderRef?: string;
  tintJobId?: string;
  contractorId?: string;
  customerAlias: string;
  issueDate: string;
  dueDate: string;
  datePeriod: string;
  lines: InvoiceLine[];
  materialCostTotal: number;
  subtotal: number;
  discountAmount: number;
  taxRatePercent: number;
  taxLabel: string;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  balanceAmount: number;
  payments: LocalPaymentRecord[];
  status: InvoiceStatus;
  voidReason?: string;
  stockDeducted: boolean;
  archived: boolean;
  branchId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunicationDraft {
  id: string;
  refCode: string;
  channel: 'WhatsApp Demo' | 'Local Reminder';
  recipientAlias: string;
  contactPlaceholder: string;
  templateKey: string;
  subject: string;
  message: string;
  relatedModule?: ModuleKey;
  relatedRefCode?: string;
  status: 'Draft' | 'Simulated Sent' | 'Archived';
  branchId: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationTemplate {
  key: string;
  name: string;
  eventLabel: string;
  body: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  linkPath?: string;
  read: boolean;
  createdAt: string;
  branchId: string | 'all';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorAlias: string;
  role: RoleId;
  branchId: string;
  module: ModuleKey;
  action: string;
  entityRef: string;
  summary: string;
}

export interface AppSettings {
  companyName: string;
  productName: string;
  tagline: string;
  gstinPlaceholder: string;
  addressLabel: string;
  phonePlaceholder: string;
  emailPlaceholder: string;
  currencySymbol: string;
  currencyCode: string;
  defaultTaxLabel: string;
  defaultTaxRatePercent: number;
  workingHoursLabel: string;
  lowStockThreshold: number;
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  numberingPrefixes: {
    product: string;
    formula: string;
    tintJob: string;
    lot: string;
    movement: string;
    order: string;
    invoice: string;
    contractor: string;
    comm: string;
  };
  theme: 'light' | 'dark';
  activeBranchId: string | 'all';
  activeRole: RoleId;
  notificationTemplates: NotificationTemplate[];
  referenceLists: {
    brands: string[];
    locations: string[];
    suppliers: string[];
    workers: string[];
  };
}

export interface PaintMixDatabase {
  schemaVersion: number;
  lastUpdated: string;
  branches: Branch[];
  users: DemoUser[];
  products: PaintProduct[];
  formulas: FormulaRecord[];
  tintJobs: TintJob[];
  stockLots: StockLot[];
  stockMovements: StockMovement[];
  contractors: ContractorAccount[];
  orders: ContractorOrder[];
  invoices: BillingInvoice[];
  communications: CommunicationDraft[];
  notifications: AppNotification[];
  auditLogs: AuditLogEntry[];
  settings: AppSettings;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'warning' | 'info';
}
