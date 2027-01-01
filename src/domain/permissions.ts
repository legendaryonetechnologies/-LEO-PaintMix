import type { ModuleKey, PermissionAction, RoleId } from '../types/domain';

export interface RoleMeta {
  id: RoleId;
  label: string;
  category: 'Core' | 'Specialised';
  description: string;
}

export const ROLE_LIST: RoleMeta[] = [
  { id: 'super_admin', label: 'Super Admin', category: 'Core', description: 'Full access across all branches and settings (Demo).' },
  { id: 'business_admin', label: 'Business Admin', category: 'Core', description: 'Manage operations, approvals, reports, and branch settings.' },
  { id: 'dealer_owner', label: 'Dealer Owner', category: 'Specialised', description: 'Full dealer oversight, credit approval, pricing, and billing.' },
  { id: 'colour_desk_clerk', label: 'Colour Desk Clerk', category: 'Specialised', description: 'Catalogue lookup, formula metadata entry, and tint job desk.' },
  { id: 'storekeeper', label: 'Storekeeper', category: 'Specialised', description: 'Base stock lots, receipts, reservations, issues, and returns.' },
  { id: 'contractor_user', label: 'Contractor Account User', category: 'Specialised', description: 'View catalogue, manage contractor orders, and track quotes.' },
  { id: 'cashier', label: 'Cashier', category: 'Specialised', description: 'Billing invoices, local payment records, and receivables reports.' },
  { id: 'employee', label: 'Employee', category: 'Core', description: 'General read and routine operational entry access.' },
];

type ModulePermissions = Partial<Record<ModuleKey, PermissionAction[]>>;

const ALL_ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'approve', 'review', 'archive', 'export', 'configure'];

export const PERMISSIONS_MATRIX: Record<RoleId, ModulePermissions> = {
  super_admin: {
    dashboard: ALL_ACTIONS,
    catalogue: ALL_ACTIONS,
    formulas: ALL_ACTIONS,
    tint_desk: ALL_ACTIONS,
    stock: ALL_ACTIONS,
    contractors: ALL_ACTIONS,
    billing: ALL_ACTIONS,
    reports: ALL_ACTIONS,
    assistant: ALL_ACTIONS,
    communications: ALL_ACTIONS,
    settings: ALL_ACTIONS,
  },
  business_admin: {
    dashboard: ['view', 'export'],
    catalogue: ['view', 'create', 'edit', 'archive', 'export'],
    formulas: ['view', 'create', 'edit', 'review', 'approve', 'archive', 'export'],
    tint_desk: ['view', 'create', 'edit', 'review', 'approve', 'archive', 'export'],
    stock: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    contractors: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    billing: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit', 'archive'],
    settings: ['view', 'configure'],
  },
  dealer_owner: {
    dashboard: ['view', 'export'],
    catalogue: ALL_ACTIONS,
    formulas: ['view', 'review', 'approve', 'export'],
    tint_desk: ['view', 'create', 'edit', 'review', 'approve', 'export'],
    stock: ['view', 'create', 'edit', 'approve', 'export'],
    contractors: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    billing: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
    settings: ['view', 'configure'],
  },
  colour_desk_clerk: {
    dashboard: ['view'],
    catalogue: ['view', 'create', 'edit', 'export'],
    formulas: ['view', 'create', 'edit', 'export'],
    tint_desk: ['view', 'create', 'edit', 'review', 'export'],
    stock: ['view'],
    contractors: ['view'],
    reports: ['view'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
  },
  storekeeper: {
    dashboard: ['view'],
    catalogue: ['view'],
    formulas: ['view'],
    tint_desk: ['view', 'edit'],
    stock: ['view', 'create', 'edit', 'approve', 'export'],
    contractors: ['view'],
    reports: ['view', 'export'],
    assistant: ['view'],
  },
  contractor_user: {
    dashboard: ['view'],
    catalogue: ['view'],
    tint_desk: ['view'],
    contractors: ['view', 'create', 'edit'],
    billing: ['view'],
    assistant: ['view'],
  },
  cashier: {
    dashboard: ['view'],
    catalogue: ['view'],
    contractors: ['view'],
    billing: ['view', 'create', 'edit', 'approve', 'export'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
  },
  employee: {
    dashboard: ['view'],
    catalogue: ['view'],
    formulas: ['view'],
    tint_desk: ['view', 'create', 'edit'],
    stock: ['view'],
    contractors: ['view'],
    assistant: ['view'],
  },
};

export function canAccess(role: RoleId, module: ModuleKey, action: PermissionAction = 'view'): boolean {
  const perms = PERMISSIONS_MATRIX[role]?.[module];
  if (!perms) return false;
  return perms.includes(action);
}

export function getRoleLabel(role: RoleId): string {
  return ROLE_LIST.find((r) => r.id === role)?.label ?? role;
}
