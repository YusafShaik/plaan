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

let lastReportId: string | undefined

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
    description: 'See what customers owe you and which invoices are overdue.',
    categoryId: 'finance',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'supplier-outstanding',
    name: 'Supplier Outstanding',
    description: 'See what you owe suppliers and when payments are due.',
    categoryId: 'finance',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'pending-dispatches',
    name: 'Pending Dispatches',
    description: 'See what is waiting to ship and which orders are short on stock.',
    categoryId: 'sales-dispatch',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'pending-purchase-orders',
    name: 'Pending Purchase Orders',
    description: 'See what suppliers still need to deliver and which orders are late.',
    categoryId: 'procurement',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'purchase-summary',
    name: 'Purchase Summary',
    description: 'Review purchase orders, received goods, and spending by supplier.',
    categoryId: 'procurement',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'stock-summary',
    name: 'Stock Summary',
    description: 'See how much stock is available or waiting for inspection at each warehouse.',
    categoryId: 'inventory',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'stock-movements',
    name: 'Stock Movements',
    description: 'Trace stock coming in and going out, by item and warehouse.',
    categoryId: 'inventory',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'material-consumption',
    name: 'Material Consumption',
    description: 'Compare planned and actual material use by work order.',
    categoryId: 'manufacturing',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'production-summary',
    name: 'Production Summary',
    description: 'Check work order progress and how much was produced.',
    categoryId: 'manufacturing',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'inspection-summary',
    name: 'Inspection Summary',
    description: 'See what passed inspection and why items were rejected.',
    categoryId: 'quality',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'equipment-downtime',
    name: 'Equipment Downtime',
    description: 'See how long machines were down and how quickly they were repaired.',
    categoryId: 'maintenance',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'maintenance-history',
    name: 'Maintenance History',
    description: 'Find completed maintenance work by machine or date.',
    categoryId: 'maintenance',
    cadence: 'Period',
    available: true,
  },
  {
    id: 'due-overdue-maintenance',
    name: 'Due & Overdue Maintenance',
    description: 'Find maintenance plans and work orders that need attention.',
    categoryId: 'maintenance',
    cadence: 'Live',
    available: true,
  },
  {
    id: 'expense-report',
    name: 'Expense Report',
    description: 'See where money was spent and how expenses were paid.',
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
  lastReportId = reportId
}

export function resolveReportId(requestedId?: string | null): string | undefined {
  if (!requestedId) return
  const mapped = RETIRED_REDIRECTS[requestedId] ?? requestedId
  return getReportById(mapped)?.available ? mapped : undefined
}

export function readLastReport(): ReportDefinition | undefined {
  const id = resolveReportId(lastReportId)
  return id ? getReportById(id) : undefined
}
