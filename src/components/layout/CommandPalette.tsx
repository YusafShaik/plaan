import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CircleDollarSign,
  ClipboardCheck,
  Database,
  Factory,
  GitBranch,
  LayoutGrid,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Target,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react'
import { Modal } from '../ui/Modal'
import { navigatePlaan } from '../../lib/navigate'
import { REPORTS } from '../../pages/reports/reportCatalog'
import { procurementService } from '../../services/procurementService'
import { manufacturingService } from '../../services/manufacturingService'
import { salesService } from '../../services/salesService'
import { crmService } from '../../services/crmService'
import { masterDataService } from '../../services/masterDataService'
import { useAuth } from '../../hooks/useAuth'
import {
  canAccessFlowStudio,
  canUseApprovals,
  isModuleAccessible,
  isOrgAdminUser,
} from '../../lib/moduleAccess'
import { cn } from '../../lib/cn'

interface CommandItem {
  id: string
  group: 'Actions' | 'Quick Queues' | 'Live Records' | 'Modules' | 'Reports'
  label: string
  hint?: string
  keywords?: string[]
  shortcut?: string
  module?: string
  icon: ComponentType<{ className?: string }>
  action: () => void
}

const ACTION_COMMANDS: CommandItem[] = [
  { id: 'act-po', group: 'Actions', label: 'Create purchase order', hint: 'Procurement', keywords: ['po', 'buy', 'vendor'], shortcut: 'C', module: 'PROCUREMENT', icon: Plus, action: () => navigatePlaan({ tab: 'procurement', section: 'orders', action: 'create' }) },
  { id: 'act-grn', group: 'Actions', label: 'Record goods receipt (GRN)', hint: 'Procurement', keywords: ['grn', 'receive', 'inbound', 'po'], module: 'PROCUREMENT', icon: Plus, action: () => navigatePlaan({ tab: 'procurement', section: 'grn', action: 'create' }) },
  { id: 'act-mo', group: 'Actions', label: 'Create production order', hint: 'Manufacturing', keywords: ['mo', 'manufacture', 'job'], module: 'MANUFACTURING', icon: Plus, action: () => navigatePlaan({ tab: 'manufacturing', section: 'production-orders', action: 'create' }) },
  { id: 'act-so', group: 'Actions', label: 'Create sales order', hint: 'Sales', keywords: ['so', 'customer', 'order'], module: 'SALES', icon: Plus, action: () => navigatePlaan({ tab: 'sales', action: 'create' }) },
  { id: 'act-lead', group: 'Actions', label: 'Create lead', hint: 'Leads & CRM', keywords: ['lead', 'crm', 'prospect', 'rfq'], module: 'CRM', icon: Plus, action: () => navigatePlaan({ tab: 'crm', action: 'create' }) },
  { id: 'act-transfer', group: 'Actions', label: 'New stock transfer', hint: 'Inventory', keywords: ['move', 'warehouse', 'transfer'], module: 'INVENTORY', icon: Plus, action: () => navigatePlaan({ tab: 'inventory', section: 'transfers', action: 'create' }) },
  { id: 'act-wo', group: 'Actions', label: 'New maintenance work order', hint: 'Maintenance', keywords: ['wo', 'breakdown', 'repair'], module: 'MAINTENANCE', icon: Plus, action: () => navigatePlaan({ tab: 'maintenance', section: 'work-orders', action: 'create' }) },
  { id: 'act-expense', group: 'Actions', label: 'Log expense', hint: 'Finance', keywords: ['spend', 'cost'], module: 'FINANCE', icon: Plus, action: () => navigatePlaan({ tab: 'finance', section: 'expenses', action: 'create' }) },
]

const QUEUE_COMMANDS: CommandItem[] = [
  { id: 'q-approvals', group: 'Quick Queues', label: 'Pending approvals', hint: 'Signoffs waiting for your action', keywords: ['approve', 'inbox', 'signoff'], icon: ClipboardCheck, action: () => navigatePlaan({ tab: 'approvals' }) },
  { id: 'q-credit', group: 'Quick Queues', label: 'Customer credit & interest', hint: 'Credit limits & overdue interest', keywords: ['credit', 'lending', 'interest', 'limit'], module: 'FINANCE', icon: Wallet, action: () => navigatePlaan({ tab: 'finance', section: 'customer-credit' }) },
  { id: 'q-followups', group: 'Quick Queues', label: 'My follow-ups due', hint: 'Leads due today or overdue', keywords: ['crm', 'lead', 'followup', 'overdue'], module: 'CRM', icon: Target, action: () => navigatePlaan({ tab: 'crm', section: 'my-followups', filter: { followUpScope: 'DUE_OR_OVERDUE' } }) },
  { id: 'q-shortages', group: 'Quick Queues', label: 'Material shortages', hint: 'Production orders blocked on materials', keywords: ['mrp', 'shortage', 'mo', 'blocked'], module: 'MANUFACTURING', icon: AlertTriangle, action: () => navigatePlaan({ tab: 'manufacturing', section: 'production-orders', filter: { readiness: 'SHORTAGE' } }) },
  { id: 'q-qc', group: 'Quick Queues', label: 'Pending QC stock', hint: 'Stock waiting on inspection clearance', keywords: ['qc', 'inspection', 'quarantine'], module: 'INVENTORY', icon: ShieldCheck, action: () => navigatePlaan({ tab: 'inventory', section: 'overview', filter: { qc: 'PENDING' } }) },
  { id: 'q-breakdowns', group: 'Quick Queues', label: 'Open work orders', hint: 'Active breakdowns & maintenance queue', keywords: ['wo', 'breakdown', 'machine'], module: 'MAINTENANCE', icon: Wrench, action: () => navigatePlaan({ tab: 'maintenance', section: 'work-orders' }) },
]

const MODULE_COMMANDS: CommandItem[] = [
  { id: 'mod-dashboard', group: 'Modules', label: 'Dashboard', hint: 'Operations pulse & business overview', keywords: ['home', 'pulse'], shortcut: 'G D', module: 'DASHBOARD', icon: LayoutGrid, action: () => navigatePlaan({ tab: 'dashboard' }) },
  { id: 'mod-approvals', group: 'Modules', label: 'Approvals', hint: 'Pending approvals & request history', keywords: ['approve', 'signoff'], shortcut: 'G V', icon: ClipboardCheck, action: () => navigatePlaan({ tab: 'approvals' }) },
  { id: 'mod-procurement', group: 'Modules', label: 'Procurement', hint: 'Purchase orders & goods receipts', keywords: ['po', 'grn', 'purchasing'], shortcut: 'G P', module: 'PROCUREMENT', icon: ShoppingCart, action: () => navigatePlaan({ tab: 'procurement' }) },
  { id: 'mod-inventory', group: 'Modules', label: 'Inventory', hint: 'Stock overview, ledger & transfers', keywords: ['stock', 'warehouse'], shortcut: 'G I', module: 'INVENTORY', icon: Package, action: () => navigatePlaan({ tab: 'inventory' }) },
  { id: 'mod-manufacturing', group: 'Modules', label: 'Manufacturing', hint: 'Production orders & BOMs', keywords: ['mo', 'bom', 'production'], shortcut: 'G M', module: 'MANUFACTURING', icon: Factory, action: () => navigatePlaan({ tab: 'manufacturing' }) },
  { id: 'mod-quality', group: 'Modules', label: 'Quality', hint: 'Incoming & finished goods inspections', keywords: ['qc', 'inspection'], shortcut: 'G Q', module: 'QUALITY', icon: ShieldCheck, action: () => navigatePlaan({ tab: 'quality' }) },
  { id: 'mod-crm', group: 'Modules', label: 'Leads & CRM', hint: 'Pipeline, follow-ups & conversion', keywords: ['crm', 'leads', 'prospects'], shortcut: 'G C', module: 'CRM', icon: Target, action: () => navigatePlaan({ tab: 'crm' }) },
  { id: 'mod-sales', group: 'Modules', label: 'Sales', hint: 'Sales orders', keywords: ['so', 'customers'], shortcut: 'G S', module: 'SALES', icon: CircleDollarSign, action: () => navigatePlaan({ tab: 'sales' }) },
  { id: 'mod-dispatch', group: 'Modules', label: 'Dispatch', hint: 'Outbound shipments', keywords: ['shipping', 'delivery'], shortcut: 'G L', module: 'DISPATCH', icon: Truck, action: () => navigatePlaan({ tab: 'dispatch' }) },
  { id: 'mod-finance', group: 'Modules', label: 'Finance', hint: 'Invoices, payments, receipts & credit', keywords: ['ap', 'ar', 'accounting', 'credit'], shortcut: 'G F', module: 'FINANCE', icon: Wallet, action: () => navigatePlaan({ tab: 'finance' }) },
  { id: 'mod-maintenance', group: 'Modules', label: 'Maintenance', hint: 'Work orders, equipment & plans', keywords: ['wo', 'machine', 'preventive'], shortcut: 'G W', module: 'MAINTENANCE', icon: Wrench, action: () => navigatePlaan({ tab: 'maintenance' }) },
  { id: 'mod-master-data', group: 'Modules', label: 'Master Data', hint: 'Items, suppliers, customers & warehouses', keywords: ['sku', 'items', 'vendors'], shortcut: 'G A', module: 'MASTER_DATA', icon: Database, action: () => navigatePlaan({ tab: 'master-data' }) },
  { id: 'mod-reports', group: 'Modules', label: 'Reports', hint: 'Operational & financial reports', keywords: ['analytics', 'export'], shortcut: 'G R', module: 'REPORTS', icon: BarChart3, action: () => navigatePlaan({ tab: 'reports' }) },
  { id: 'mod-team', group: 'Modules', label: 'Team & Access', hint: 'Users, custom roles & module permissions', keywords: ['users', 'roles', 'invite', 'access'], icon: Users, action: () => navigatePlaan({ tab: 'team' }) },
  { id: 'mod-customize', group: 'Modules', label: 'Flow Studio', hint: 'Customize workflows, approvals, fields & metrics', keywords: ['flow', 'customize', 'fields', 'metrics'], icon: GitBranch, action: () => navigatePlaan({ tab: 'customize' }) },
  { id: 'mod-settings', group: 'Modules', label: 'Settings', hint: 'Workspace & keyboard shortcuts', keywords: ['theme', 'shortcuts'], icon: Settings, action: () => navigatePlaan({ tab: 'settings' }) },
]

export interface CommandPaletteProps {
  isOpen: boolean
  onClose: () => void
}

/** Linear-style Cmd/Ctrl+K command, queue & live record search menu */
export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const { orgConfig, user } = useAuth()
  const isAdmin = isOrgAdminUser(user)
  const canCustomize = canAccessFlowStudio(user, orgConfig)

  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const [recordItems, setRecordItems] = useState<CommandItem[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])

  const staticItems = useMemo<CommandItem[]>(() => {
    const isEnabled = (item: CommandItem) => {
      if (item.id === 'mod-team') return isAdmin
      if (item.id === 'mod-customize') return canCustomize
      if (item.id === 'mod-approvals' || item.id === 'q-approvals') {
        return canUseApprovals(user, orgConfig)
      }
      return isModuleAccessible(user, orgConfig, item.module)
    }
    const reportItems: CommandItem[] = isModuleAccessible(user, orgConfig, 'REPORTS')
      ? REPORTS.filter((r) => r.available).map((r) => ({
          id: `rep-${r.id}`,
          group: 'Reports',
          label: r.name,
          hint: r.description,
          icon: BarChart3,
          action: () => navigatePlaan({ tab: 'reports', reportId: r.id }),
        }))
      : []
    return [...ACTION_COMMANDS, ...QUEUE_COMMANDS, ...MODULE_COMMANDS, ...reportItems].filter(isEnabled)
  }, [user, orgConfig, isAdmin, canCustomize])

  // Debounced live record lookup when typing >= 2 characters
  useEffect(() => {
    if (!isOpen) return
    const q = query.trim()
    if (q.length < 2) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      const [pos, mos, sos, leads, items] = await Promise.allSettled([
        procurementService.getPurchaseOrders({ search: q, size: 3 }),
        manufacturingService.getProductionOrders({ search: q, size: 3 }),
        salesService.getSalesOrders({ search: q, size: 3 }),
        crmService.getLeads({ search: q, size: 3 }),
        masterDataService.getItems({ search: q, size: 3 }),
      ])
      if (cancelled) return
      const next: CommandItem[] = []
      if (pos.status === 'fulfilled') {
        pos.value.content.forEach((po) =>
          next.push({
            id: `rec-po-${po.id}`,
            group: 'Live Records',
            label: `${po.poNumber} · ${po.supplierName}`,
            hint: `Purchase Order · ${po.status}`,
            icon: ShoppingCart,
            action: () => navigatePlaan({ tab: 'procurement', section: 'orders', openId: po.id }),
          })
        )
      }
      if (mos.status === 'fulfilled') {
        mos.value.content.forEach((mo) =>
          next.push({
            id: `rec-mo-${mo.id}`,
            group: 'Live Records',
            label: `${mo.orderNumber} · ${mo.productName}`,
            hint: `Production Order · ${mo.status}`,
            icon: Factory,
            action: () => navigatePlaan({ tab: 'manufacturing', section: 'production-orders', openId: mo.id }),
          })
        )
      }
      if (sos.status === 'fulfilled') {
        sos.value.content.forEach((so) =>
          next.push({
            id: `rec-so-${so.id}`,
            group: 'Live Records',
            label: `${so.orderNumber} · ${so.customerName}`,
            hint: `Sales Order · ${so.status}`,
            icon: CircleDollarSign,
            action: () => navigatePlaan({ tab: 'sales', openId: so.id }),
          })
        )
      }
      if (leads.status === 'fulfilled') {
        leads.value.content.forEach((lead) =>
          next.push({
            id: `rec-lead-${lead.id}`,
            group: 'Live Records',
            label: `${lead.leadCode} · ${lead.companyName}`,
            hint: `Lead · ${lead.stage}`,
            icon: Target,
            action: () => navigatePlaan({ tab: 'crm', openId: lead.id }),
          })
        )
      }
      if (items.status === 'fulfilled') {
        items.value.content.forEach((it) =>
          next.push({
            id: `rec-item-${it.id}`,
            group: 'Live Records',
            label: `${it.itemCode} · ${it.name}`,
            hint: `Item · ${it.unitOfMeasure}`,
            icon: Database,
            action: () => navigatePlaan({ tab: 'master-data', section: 'items' }),
          })
        )
      }
      setRecordItems(next)
    }, 180)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isOpen, query])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) {
      return [
        ...staticItems.filter((i) => i.group === 'Actions').slice(0, 4),
        ...staticItems.filter((i) => i.group === 'Quick Queues'),
        ...staticItems.filter((i) => i.group === 'Modules').slice(0, 7),
      ]
    }
    const matchingStatic = staticItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint && item.hint.toLowerCase().includes(q)) ||
        (item.keywords && item.keywords.some((k) => k.includes(q)))
    )
    const primaryMatches = matchingStatic.filter((i) => i.group !== 'Reports')
    const reportMatches = matchingStatic.filter((i) => i.group === 'Reports')
    return [...(q.length >= 2 ? recordItems : []), ...primaryMatches, ...reportMatches].slice(0, 18)
  }, [staticItems, recordItems, query])

  const grouped = useMemo(() => {
    const groups: Array<{ label: string; items: Array<{ item: CommandItem; idx: number }> }> = []
    filtered.forEach((item, idx) => {
      let grp = groups.find((g) => g.label === item.group)
      if (!grp) {
        grp = { label: item.group, items: [] }
        groups.push(grp)
      }
      grp.items.push({ item, idx })
    })
    return groups
  }, [filtered])

  useEffect(() => {
    if (!isOpen) return
    const frame = requestAnimationFrame(() => {
      setQuery('')
      setRecordItems([])
      setActiveIdx(0)
      inputRef.current?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [isOpen])

  useEffect(() => {
    itemRefs.current[activeIdx]?.scrollIntoView({ block: 'nearest' })
  }, [activeIdx])

  const runItem = (item: CommandItem) => {
    item.action()
    onClose()
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[600px] !p-0 overflow-hidden bg-surface-2 border-hairline-strong">
      <div className="flex items-center gap-2.5 border-b border-hairline px-4 py-3">
        <Search className="h-4 w-4 text-ink-subtle shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActiveIdx(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActiveIdx((i) => Math.min(filtered.length - 1, i + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActiveIdx((i) => Math.max(0, i - 1))
            } else if (e.key === 'Enter' && filtered[activeIdx]) {
              e.preventDefault()
              runItem(filtered[activeIdx])
            }
          }}
          placeholder="Search POs, orders, items, actions, or jump to module..."
          className="h-7 w-full bg-transparent text-sm text-ink placeholder:text-ink-tertiary focus:outline-none"
        />
        <kbd className="rounded-xs border border-hairline-strong bg-surface-3 px-1.5 py-0.5 font-mono text-xs text-ink-subtle tabular-nums">
          ESC
        </kbd>
      </div>

      <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
        {filtered.length === 0 ? (
          <p className="py-10 text-center text-xs text-ink-subtle">
            No matching records, actions, or modules.
          </p>
        ) : (
          grouped.map((grp) => (
            <div key={grp.label}>
              <p className="px-2.5 pb-1 text-eyebrow">{grp.label}</p>
              <div className="space-y-0.5">
                {grp.items.map(({ item, idx }) => {
                  const Icon = item.icon
                  const active = idx === activeIdx
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        itemRefs.current[idx] = el
                      }}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => runItem(item)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-md border px-2.5 py-1.5 text-left transition-colors cursor-pointer',
                        active
                          ? 'bg-surface-3 border-hairline-strong text-ink'
                          : 'border-transparent text-ink-muted hover:bg-surface-3/60 hover:text-ink'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-primary-hover' : 'text-ink-subtle')} />
                        <span className="text-[13px] font-medium leading-5 shrink-0">{item.label}</span>
                        {item.hint && (
                          <span className="hidden sm:inline min-w-0 truncate text-xs text-ink-tertiary">
                            {item.hint}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.shortcut && (
                          <kbd className="rounded-xs border border-hairline bg-surface-1 px-1.5 py-0.5 font-mono text-xs text-ink-subtle tabular-nums">
                            {item.shortcut}
                          </kbd>
                        )}
                        {active && <ArrowRight className="h-3.5 w-3.5 text-primary-hover shrink-0" />}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center justify-between border-t border-hairline bg-surface-1 px-4 py-2 text-xs text-ink-subtle">
        <span>↑↓ Navigate · ↵ Open · Type 2+ chars to search live records</span>
        <span>ESC Close</span>
      </div>
    </Modal>
  )
}
