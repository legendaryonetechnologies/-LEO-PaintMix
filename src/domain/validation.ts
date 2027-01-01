import { z } from 'zod';

export const paintProductSchema = z.object({
  sku: z.string().trim().min(3, 'SKU must be at least 3 characters').max(40),
  brandLabel: z.string().trim().min(2, 'Brand label is required').max(60),
  productName: z.string().trim().min(2, 'Product name is required').max(80),
  productType: z.enum([
    'Interior Emulsion',
    'Exterior Emulsion',
    'Primer',
    'Enamel',
    'Wood Finish',
    'Waterproofing',
    'Base Coat',
  ]),
  finish: z.enum(['Matte', 'Eggshell', 'Satin', 'Silk', 'Semi-Gloss', 'Gloss', 'Textured']),
  packSize: z.coerce.number().positive('Pack size must be greater than 0').max(1000),
  packUnit: z.enum(['L', 'kg', 'ml']),
  supplierColourCode: z.string().trim().min(2, 'Supplier colour code is required').max(30),
  colourName: z.string().trim().min(2, 'Colour name is required').max(60),
  swatchHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use a valid 6-digit hex colour (e.g. #4F46E5)'),
  price: z.coerce.number().nonnegative('Price cannot be negative').max(500000),
  costPrice: z.coerce.number().nonnegative('Cost price cannot be negative').max(500000),
  active: z.boolean(),
  branchId: z.string().min(1, 'Branch is required'),
  notes: z.string().max(400).optional(),
});

export const formulaRecordSchema = z.object({
  colourCode: z.string().trim().min(2, 'Colour code is required').max(30),
  colourName: z.string().trim().min(2, 'Colour name is required').max(60),
  swatchHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Valid hex colour required'),
  referenceVersion: z.string().trim().min(1, 'Reference version is required').max(20),
  baseSkuId: z.string().min(1, 'Base SKU is required'),
  supplierFormulaId: z.string().trim().min(2, 'Supplier-entered formula ID is required').max(50),
  approvalStatus: z.enum(['Draft', 'Pending Review', 'Approved', 'Rejected', 'Archived']),
  branchId: z.string().min(1, 'Branch is required'),
  reviewNotes: z.string().max(400).optional(),
});

export const tintJobSchema = z.object({
  jobTitle: z.string().trim().min(3, 'Job title is required').max(100),
  customerAlias: z.string().trim().min(2, 'Customer alias is required').max(80),
  productId: z.string().min(1, 'SKU/pack is required'),
  formulaId: z.string().optional(),
  colourCode: z.string().trim().min(2, 'Colour code is required').max(30),
  colourName: z.string().trim().min(2, 'Colour name is required').max(60),
  swatchHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Valid hex colour required'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0').max(5000),
  packUnit: z.enum(['L', 'kg', 'ml']),
  lotId: z.string().optional(),
  recordedMaterialIssue: z.string().trim().min(2, 'Recorded material issue note is required').max(160),
  workerAlias: z.string().trim().min(2, 'Worker alias is required').max(60),
  stage: z.enum(['Queued', 'Materials Reserved', 'In Progress', 'Ready for Review', 'Completed', 'Held', 'Cancelled']),
  dueDate: z.string().min(1, 'Due date is required'),
  branchId: z.string().min(1, 'Branch is required'),
});

export const stockLotSchema = z.object({
  productId: z.string().min(1, 'SKU is required'),
  supplierName: z.string().trim().min(2, 'Supplier name is required').max(80),
  lotNumber: z.string().trim().min(2, 'Lot number is required').max(40),
  receivedQty: z.coerce.number().positive('Received quantity must be > 0').max(100000),
  unit: z.enum(['L', 'kg', 'ml', 'packs']),
  unitCost: z.coerce.number().nonnegative('Unit cost cannot be negative').max(500000),
  locationLabel: z.string().trim().min(2, 'Location label is required').max(60),
  receivedDate: z.string().min(1, 'Received date is required'),
  expiryDate: z.string().min(1, 'Expiry date is required'),
  branchId: z.string().min(1, 'Branch is required'),
  notes: z.string().max(300).optional(),
}).refine((val) => val.expiryDate >= val.receivedDate, {
  message: 'Expiry date must be on or after received date',
  path: ['expiryDate'],
});

export const contractorSchema = z.object({
  alias: z.string().trim().min(2, 'Contractor alias is required').max(40),
  companyName: z.string().trim().min(2, 'Company name is required').max(100),
  contactAlias: z.string().trim().min(2, 'Contact alias is required').max(60),
  phonePlaceholder: z.string().trim().min(5, 'Placeholder contact is required').max(30),
  cityLabel: z.string().trim().min(2, 'City label is required').max(50),
  creditLimitEntered: z.coerce.number().nonnegative('Credit limit cannot be negative').max(50000000),
  paymentTerms: z.string().trim().min(2, 'Payment terms required').max(40),
  status: z.enum(['Active', 'On Hold', 'Archived']),
  branchId: z.string().min(1, 'Branch is required'),
  notes: z.string().max(300).optional(),
});
