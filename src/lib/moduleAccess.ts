import type { User } from '../types/auth'
import type { ModuleKey, OrgConfig } from '../types/config'

export interface WorkspaceModuleOption {
  key: ModuleKey
  label: string
  category: string
}

export const WORKSPACE_MODULES: WorkspaceModuleOption[] = [
  { key: 'DASHBOARD', label: 'Dashboard', category: 'Overview' },
  { key: 'REPORTS', label: 'Reports & Exports', category: 'Overview' },
  { key: 'PROCUREMENT', label: 'Procurement (PO & GRN)', category: 'Supply & Production' },
  { key: 'INVENTORY', label: 'Inventory & Stock', category: 'Supply & Production' },
  { key: 'MANUFACTURING', label: 'Manufacturing & BOM', category: 'Supply & Production' },
  { key: 'QUALITY', label: 'Quality Check (QC)', category: 'Supply & Production' },
  { key: 'CRM', label: 'Leads & CRM', category: 'Revenue & Assets' },
  { key: 'SALES', label: 'Sales Orders', category: 'Revenue & Assets' },
  { key: 'DISPATCH', label: 'Dispatch', category: 'Revenue & Assets' },
  { key: 'FINANCE', label: 'Finance & Credit', category: 'Revenue & Assets' },
  { key: 'MAINTENANCE', label: 'Maintenance', category: 'Revenue & Assets' },
  { key: 'MASTER_DATA', label: 'Master Data', category: 'Directory' },
]

export const ROLE_COLOR_STYLES: Record<string, { chip: string; iconBg: string; dot: string }> = {
  brand: {
    chip: 'bg-brand-soft text-brand-secure border-brand/25',
    iconBg: 'bg-brand-soft text-brand border-brand/20',
    dot: 'bg-brand',
  },
  emerald: {
    chip: 'bg-success-soft text-success border-success/25',
    iconBg: 'bg-success-soft text-success border-success/20',
    dot: 'bg-success',
  },
  amber: {
    chip: 'bg-warning-soft text-warning border-warning/25',
    iconBg: 'bg-warning-soft text-warning border-warning/20',
    dot: 'bg-warning',
  },
  sky: {
    chip: 'bg-info-soft text-info border-info/25',
    iconBg: 'bg-info-soft text-info border-info/20',
    dot: 'bg-info',
  },
  rose: {
    chip: 'bg-destructive-soft text-destructive border-destructive/25',
    iconBg: 'bg-destructive-soft text-destructive border-destructive/20',
    dot: 'bg-destructive',
  },
}

/** Hash-tab id → workspace module key (tabs without an entry are always allowed). */
export const TAB_TO_MODULE: Record<string, ModuleKey> = {
  dashboard: 'DASHBOARD',
  reports: 'REPORTS',
  procurement: 'PROCUREMENT',
  inventory: 'INVENTORY',
  manufacturing: 'MANUFACTURING',
  quality: 'QUALITY',
  crm: 'CRM',
  sales: 'SALES',
  dispatch: 'DISPATCH',
  finance: 'FINANCE',
  maintenance: 'MAINTENANCE',
  'master-data': 'MASTER_DATA',
}

export function isOrgAdminUser(user?: User | null): boolean {
  return user?.role === 'ROLE_ORG_ADMIN' || user?.role === 'ROLE_ADMIN'
}

export function canAccessFlowStudio(user?: User | null, orgConfig?: OrgConfig | null): boolean {
  return isOrgAdminUser(user) && orgConfig?.allowOrgAdminCustomization === true
}

export function isModuleAccessible(
  user: User | null | undefined,
  orgConfig: OrgConfig | null | undefined,
  moduleKey?: string
): boolean {
  if (!moduleKey) return true
  if (orgConfig?.enabledModules && !orgConfig.enabledModules.includes(moduleKey)) {
    return false
  }
  if (!isOrgAdminUser(user) && user?.role !== 'ROLE_PLATFORM_ADMIN' && user?.allowedModules) {
    return user.allowedModules.includes(moduleKey)
  }
  return true
}

export function isTabAccessible(
  user: User | null | undefined,
  orgConfig: OrgConfig | null | undefined,
  tab: string
): boolean {
  if (tab === 'approvals') {
    return canUseApprovals(user, orgConfig)
  }
  return isModuleAccessible(user, orgConfig, TAB_TO_MODULE[tab])
}

/** Modules whose documents can enter the approval inbox. */
const APPROVAL_CAPABLE_MODULES: ModuleKey[] = [
  'PROCUREMENT',
  'SALES',
  'FINANCE',
  'CRM',
]

export function canUseApprovals(
  user: User | null | undefined,
  orgConfig: OrgConfig | null | undefined
): boolean {
  return APPROVAL_CAPABLE_MODULES.some((m) => isModuleAccessible(user, orgConfig, m))
}
