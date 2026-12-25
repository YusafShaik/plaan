import {
  BarChart3,
  CalendarClock,
  ClipboardCheck,
  Factory,
  Package,
  QrCode,
  ShoppingCart,
  Truck,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { SIDEBAR_SUB_ITEMS } from '../../components/layout/navConfig'

export interface PlatformFeature {
  label: string
  description: string
}

export interface PlatformModule {
  id: string
  group: 'Supply & stock' | 'Floor & quality' | 'Finance & ops'
  label: string
  navSubtitle: string
  headline: string
  summary: string
  icon: LucideIcon
  features: readonly PlatformFeature[]
}

export const PLATFORM_MODULES: readonly PlatformModule[] = [
  {
    id: 'procurement',
    group: 'Supply & stock',
    label: 'Procurement',
    navSubtitle: 'POs, GRNs & approvals',
    headline: 'Procurement built around verified receipts.',
    summary:
      'Run internal requisitions, vendor quotes, purchase orders with multi-step approvals, goods receipts, and supplier debit notes in one traceable flow.',
    icon: ShoppingCart,
    features: SIDEBAR_SUB_ITEMS.procurement.map(({ label, description }) => ({ label, description })),
  },
  {
    id: 'inventory',
    group: 'Supply & stock',
    label: 'Inventory',
    navSubtitle: 'Bins, lots & recall',
    headline: 'Every bin, batch, and expiry accounted for.',
    summary:
      'Track live on-hand, reserved, and available stock across warehouses and bins with weighted-average valuation, serial recall, cycle counts, and reorder alerts.',
    icon: Package,
    features: SIDEBAR_SUB_ITEMS.inventory.map(({ label, description }) => ({ label, description })),
  },
  {
    id: 'dispatch',
    group: 'Supply & stock',
    label: 'Sales & dispatch',
    navSubtitle: 'Orders, credit & freight',
    headline: 'Orders, credit checks, and freight in sync.',
    summary:
      'Convert leads into sales orders, apply customer price lists and credit policies, and dispatch shipments with vehicle, transporter, and freight details.',
    icon: Truck,
    features: [
      { label: 'Leads & CRM pipeline', description: 'Capture buyer inquiries, track follow-ups, and convert qualified leads directly into orders.' },
      { label: 'Sales orders', description: 'Manage customer demand, fulfillment status, delivery dates, and pricing from one screen.' },
      { label: 'Price lists & tiers', description: 'Contract pricing rules, customer-specific slabs, and effective date controls.' },
      { label: 'Dispatch & freight', description: 'Vehicle, transporter, and freight details captured cleanly before invoicing.' },
    ],
  },
  {
    id: 'production',
    group: 'Floor & quality',
    label: 'Production',
    navSubtitle: 'BOMs, routing & costing',
    headline: 'Multi-level BOMs and shop-floor execution.',
    summary:
      'Plan and execute production orders with revision-controlled BOMs, engineering change orders, routings, subcontract challans, and planned vs. actual job costing.',
    icon: Factory,
    features: SIDEBAR_SUB_ITEMS.manufacturing
      .filter((item) => !['scheduler', 'mrp'].includes(item.id))
      .map(({ label, description }) => ({ label, description })),
  },
  {
    id: 'scheduler',
    group: 'Floor & quality',
    label: 'Scheduler & MRP',
    navSubtitle: 'Capacity & shortages',
    headline: 'Plan capacity before shortages stall the line.',
    summary:
      'Schedule work centers on a finite-capacity Gantt timeline with blackout windows, ATP/CTP delivery promises, and MRP demand netting directly into POs and MOs.',
    icon: CalendarClock,
    features: SIDEBAR_SUB_ITEMS.manufacturing
      .filter((item) => ['scheduler', 'mrp'].includes(item.id))
      .map(({ label, description }) => ({ label, description }))
      .concat([
        { label: 'Readiness & shortage checks', description: 'Highlight missing components on order release before work starts on the floor.' },
        { label: 'ATP / CTP promises', description: 'Quote realistic delivery dates grounded in live stock and scheduled machine capacity.' },
      ]),
  },
  {
    id: 'quality',
    group: 'Floor & quality',
    label: 'Quality',
    navSubtitle: 'Incoming, FG & CAPA',
    headline: 'Quality gates enforced where work happens.',
    summary:
      'Inspect incoming supplier lots, in-process operations, and finished goods against reusable templates and tolerances, with full NCR and CAPA follow-through.',
    icon: ClipboardCheck,
    features: SIDEBAR_SUB_ITEMS.quality.map(({ label, description }) => ({ label, description })),
  },
  {
    id: 'finance',
    group: 'Finance & ops',
    label: 'Accounting & GST',
    navSubtitle: '3-way match & GSTR',
    headline: 'Books tied directly to every stock movement.',
    summary:
      'Match supplier bills against POs and GRNs, manage tax invoices, payments, receipts, credit notes, customer credit aging, double-entry journals, and GSTR-1/3B JSON exports.',
    icon: BarChart3,
    features: SIDEBAR_SUB_ITEMS.finance.map(({ label, description }) => ({ label, description })),
  },
  {
    id: 'kiosk',
    group: 'Finance & ops',
    label: 'Shop-floor kiosk',
    navSubtitle: 'Offline barcode scans',
    headline: 'Built for the floor, even when Wi-Fi drops.',
    summary:
      'Give operators a focused barcode-first station for scans and production updates that queues safely offline and syncs cleanly when your workspace reconnects.',
    icon: QrCode,
    features: [
      { label: 'Barcode-first workflows', description: 'Scan items, lots, bins, and production orders rapidly with minimal typing.' },
      { label: 'Offline queueing', description: 'Keep recording moves during network interruptions without losing shop-floor entries.' },
      { label: 'Mobile POS companion', description: 'Capture counter and field sales orders alongside warehouse and dispatch sync.' },
    ],
  },
  {
    id: 'maintenance',
    group: 'Finance & ops',
    label: 'Maintenance',
    navSubtitle: 'Assets & PM plans',
    headline: 'Preventive care before downtime hits.',
    summary:
      'Register plant equipment, plan preventive maintenance work orders, log breakdowns, and track service history and upcoming due schedules alongside production.',
    icon: Wrench,
    features: [
      { label: 'Equipment registry', description: 'Maintain machine records, locations, status, and linked maintenance history.' },
      { label: 'Preventive work orders', description: 'Schedule recurring PM tasks and assign checks before unexpected breakdowns occur.' },
      { label: 'History & due reports', description: 'Review past repairs and upcoming maintenance schedules from the Reports catalog.' },
    ],
  },
]

export const PLATFORM_GROUPS = ['Supply & stock', 'Floor & quality', 'Finance & ops'] as const

export function getPlatformModule(id?: string): PlatformModule {
  return PLATFORM_MODULES.find((mod) => mod.id === id) ?? PLATFORM_MODULES[0]
}
