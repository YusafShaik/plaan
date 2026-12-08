import type { LucideIcon } from 'lucide-react'
import {
  ClipboardCheck,
  Factory,
  Package,
  ShoppingCart,
  Truck,
  Wallet,
  Wrench,
} from 'lucide-react'

export type ReportCategoryId =
  | 'finance'
  | 'sales-dispatch'
  | 'procurement'
  | 'inventory'
  | 'manufacturing'
  | 'quality'
  | 'maintenance'

export interface ReportDefinition {
  id: string
  name: string
  description: string
  categoryId: ReportCategoryId
  cadence: 'Live' | 'Period'
  available: boolean
}

export interface ReportCategory {
  id: ReportCategoryId
  label: string
  icon: LucideIcon
}

export const DEFAULT_REPORT_ID = 'customer-outstanding'
const LAST_REPORT_KEY = 'plaan_last_report_id'

export const REPORT_CATEGORIES: ReportCategory[] = [
  { id: 'finance', label: 'Finance', icon: Wallet },
  { id: 'sales-dispatch', label: 'Sales & Dispatch', icon: Truck },
  { id: 'procurement', label: 'Procurement', icon: ShoppingCart },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'manufacturing', label: 'Manufacturing', icon: Factory },
  { id: 'quality', label: 'Quality', icon: ClipboardCheck },
  { id: 'maintenance', label: 'Maintenance', icon: Wrench },
]

/** Curated high-signal reports complementing operational workspace tables. */
export const REPORTS: ReportDefinition[] = [
  {
    id: 'customer-outstanding',
    name: 'Customer Outstanding',
    description: 'Receivables aging, overdue customer exposure, and collection follow-ups.',
    categoryId: 'finance',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'supplier-outstanding',
    name: 'Supplier Outstanding',
    description: 'Payables aging across unpaid and partially settled purchase invoices.',
    categoryId: 'finance',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'pending-dispatches',
    name: 'Pending Dispatches',
    description: 'Open sales order lines joined with live available stock and shortage risk.',
    categoryId: 'sales-dispatch',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'pending-purchase-orders',
    name: 'Pending Purchase Orders',
    description: 'Open and overdue purchase order lines awaiting supplier delivery.',
    categoryId: 'procurement',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'purchase-summary',
    name: 'Purchase Summary',
    description: 'Purchase order and receipt volume by supplier over a selected period.',
    categoryId: 'procurement',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'stock-summary',
    name: 'Stock Summary',
    description: 'On-hand, pending QC, and available quantities by item and warehouse.',
    categoryId: 'inventory',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'stock-movements',
    name: 'Stock Movements',
    description: 'Ledger of stock in/out movements across warehouses and document types.',
    categoryId: 'inventory',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'material-consumption',
    name: 'Material Consumption',
    description: 'Required vs. issued, consumed, and returned material variance by work order.',
    categoryId: 'manufacturing',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'production-summary',
    name: 'Production Summary',
    description: 'Production order progress, output quantities, and completion rates.',
    categoryId: 'manufacturing',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'inspection-summary',
    name: 'Inspection Summary',
    description: 'Incoming and finished goods pass rates, quality metrics, and rejections.',
    categoryId: 'quality',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'equipment-downtime',
    name: 'Equipment Downtime',
    description: 'Breakdown downtime hours and restoration latency across plant machinery.',
    categoryId: 'maintenance',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'maintenance-history',
    name: 'Maintenance History',
    description: 'Completed work orders and plan history by equipment over a period.',
    categoryId: 'maintenance',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'due-overdue-maintenance',
    name: 'Due & Overdue Maintenance',
    description: 'Preventive plans and open work orders that are due or overdue.',
    categoryId: 'maintenance',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'expense-report',
    name: 'Expense Report',
    description: 'Operational expenses grouped by category and payment method over a period.',
    categoryId: 'finance',
    cadence: 'Period',
    available: true,
  },
]

const RETIRED_REDIRECTS: Record<string, string> = {
  'rejection-report': 'inspection-summary',
}

export function getReportById(id: string): ReportDefinition | undefined {
  return REPORTS.find((r) => r.id === id)
}

export function getCategoryById(id: ReportCategoryId): ReportCategory | undefined {
  return REPORT_CATEGORIES.find((c) => c.id === id)
}

export function saveLastReportId(reportId: string): void {
  try {
    localStorage.setItem(LAST_REPORT_KEY, reportId)
  } catch {
    // Ignore storage errors in private contexts
  }
}

export function resolveReportId(requestedId?: string | null): string {
  if (requestedId) {
    const mapped = RETIRED_REDIRECTS[requestedId] ?? requestedId
    if (getReportById(mapped)) return mapped
  }
  try {
    const saved = localStorage.getItem(LAST_REPORT_KEY)
    if (saved && getReportById(saved)) return saved
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_REPORT_ID
}
