import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  ArrowLeftRight,
  BadgeCheck,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Factory,
  PackageX,
  Plus,
  Receipt,
  ShoppingCart,
  Truck,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { AiCopilotDrawer } from '../../components/copilot/AiCopilotDrawer'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { navigatePlaan } from '../../lib/navigate'
import { formatMoney as formatCurrency, formatQuantity } from '../../lib/format'
import { cn } from '../../lib/cn'
import { dashboardService } from '../../services/dashboardService'
import { inventoryService } from '../../services/inventoryService'
import { orgConfigService } from '../../services/orgConfigService'
import { useAuth } from '../../hooks/useAuth'
import type { CustomMetricValue } from '../../types/config'
import type { DashboardOverview } from '../../types/dashboard'
import type { LowStockAlert } from '../../types/inventory'
import { SalesInvoicedCard } from './SalesInvoicedCard'

function formatMoney(amount: number | null | undefined, currency: string) {
  return amount == null ? '—' : formatCurrency(amount, currency, 0)
}

type AttentionSeverity = 'critical' | 'warning'

interface AttentionItem {
  key: string
  label: string
  count: number
  severity: AttentionSeverity
  module?: string
  onClick: () => void
}

interface SetupStep {
  step: number
  title: string
  description: string
  module?: string
  onClick: () => void
}

const SETUP_STEP_DEFS: Omit<SetupStep, 'step'>[] = [
  {
    title: 'Add master data items & partners',
    description: 'Raw materials, finished goods, customers & suppliers',
    module: 'MASTER_DATA',
    onClick: () => navigatePlaan({ tab: 'master-data' }),
  },
  {
    title: 'Create first purchase order',
    description: 'Receive raw materials into warehouse inventory',
    module: 'PROCUREMENT',
    onClick: () => navigatePlaan({ tab: 'procurement' }),
  },
  {
    title: 'Set opening stock balances',
    description: 'Initialize current warehouse inventory quantities',
    module: 'INVENTORY',
    onClick: () => {
      sessionStorage.setItem('plaan_inventory_focus', JSON.stringify({ tab: 'overview' }))
      navigatePlaan({ tab: 'inventory' })
    },
  },
  {
    title: 'Add first lead',
    description: 'Capture prospects and start the sales pipeline',
    module: 'CRM',
    onClick: () => navigatePlaan({ tab: 'crm' }),
  },
  {
    title: 'Create first sales order',
    description: 'Book customer demand against inventory',
    module: 'SALES',
    onClick: () => navigatePlaan({ tab: 'sales', action: 'create' }),
  },
  {
    title: 'Register plant equipment',
    description: 'Track machine uptime, breakdowns & preventive plans',
    module: 'MAINTENANCE',
    onClick: () => navigatePlaan({ tab: 'maintenance', section: 'equipment' }),
  },
]

interface PulseKpi {
  key: string
  label: string
  value: string | number
  onClick: () => void
}

interface HeaderCta {
  key: string
  label: string
  variant: 'primary' | 'secondary'
  icon: 'plus' | 'transfer'
  onClick: () => void
}

/** Monochrome Mercury-style medallion icons per Pulse KPI */
const PULSE_ICONS: Record<string, LucideIcon> = {
  'active-production': Factory,
  'material-shortages': PackageX,
  'equipment-health': Wrench,
  'pending-qc': ClipboardCheck,
  'overdue-pos': Truck,
  'overdue-dispatches': Truck,
  receivables: CircleDollarSign,
  'sales-invoiced': Receipt,
  'purchases-invoiced': ShoppingCart,
}

function PulseIcon({ kpiKey }: { kpiKey: string }) {
  const Icon = PULSE_ICONS[kpiKey] ?? BadgeCheck
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-hairline bg-surface-2 text-ink-subtle"
      aria-hidden
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
    </span>
  )
}

export function DashboardPage() {
  const { user, organization, orgConfig } = useAuth()
  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [customMetrics, setCustomMetrics] = useState<CustomMetricValue[]>([])
  const [reorderAlerts, setReorderAlerts] = useState<LowStockAlert[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const enabledModules = orgConfig?.enabledModules ? new Set(orgConfig.enabledModules) : null
  const hasMod = (m: string) => !enabledModules || enabledModules.has(m)
  const setupSteps = useMemo(
    () =>
      SETUP_STEP_DEFS.filter((s) => !s.module || hasMod(s.module)).map((s, i) => ({
        ...s,
        step: i + 1,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabledModules]
  )

  useEffect(() => {
    let cancelled = false
    Promise.all([
      dashboardService.getOverview(),
      orgConfigService.evaluateCustomMetrics().catch(() => [] as CustomMetricValue[]),
      inventoryService.getReorderAlerts().catch(() => [] as LowStockAlert[]),
    ])
      .then(([data, metrics, alerts]) => {
        if (!cancelled) {
          setError(null)
          setOverview(data)
          setCustomMetrics(metrics)
          setReorderAlerts(alerts)
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message || 'Unable to load dashboard.')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const currency = overview?.currency || organization?.baseCurrency || 'INR'

  const attentionItems: AttentionItem[] = useMemo(() => {
    if (!overview) return []
    const a = overview.attention
    const active: AttentionItem[] = [
      {
        key: 'breakdowns',
        label: 'Equipment breakdowns',
        count: a.equipmentBreakdowns,
        severity: 'critical' as const,
        module: 'MAINTENANCE',
        onClick: () => navigatePlaan({ tab: 'maintenance', section: 'work-orders' }),
      },
      {
        key: 'material-shortage',
        label: 'Production orders with material shortage',
        count: a.productionOrdersWithMaterialShortage,
        severity: 'critical' as const,
        module: 'MANUFACTURING',
        onClick: () =>
          navigatePlaan({
            tab: 'manufacturing',
            section: 'production-orders',
            filter: { readiness: 'SHORTAGE' },
          }),
      },
      {
        key: 'overdue-dispatches',
        label: 'Overdue customer dispatches',
        count: a.overdueCustomerDispatches,
        severity: 'critical' as const,
        module: 'DISPATCH',
        onClick: () => navigatePlaan({ tab: 'dispatch' }),
      },
      {
        key: 'overdue-ar',
        label: 'Overdue customer invoices',
        count: a.overdueCustomerInvoices,
        severity: 'critical' as const,
        module: 'FINANCE',
        onClick: () => navigatePlaan({ tab: 'finance', section: 'sales-invoices' }),
      },
      {
        key: 'overdue-ap',
        label: 'Overdue supplier invoices',
        count: a.overdueSupplierInvoices,
        severity: 'warning' as const,
        module: 'FINANCE',
        onClick: () => navigatePlaan({ tab: 'finance', section: 'purchase-invoices' }),
      },
      {
        key: 'overdue-pos',
        label: 'Overdue purchase orders',
        count: a.overduePurchaseOrders,
        severity: 'warning' as const,
        module: 'PROCUREMENT',
        onClick: () =>
          navigatePlaan({
            tab: 'procurement',
            section: 'orders',
            filter: { status: 'OVERDUE' },
          }),
      },
      {
        key: 'pending-qc',
        label: 'Pending quality inspections',
        count: a.pendingQualityInspections,
        severity: 'warning' as const,
        module: 'QUALITY',
        onClick: () => navigatePlaan({ tab: 'quality', section: 'incoming-inspections' }),
      },
      {
        key: 'overdue-maint',
        label: 'Overdue maintenance plans',
        count: a.overdueMaintenancePlans,
        severity: 'warning' as const,
        module: 'MAINTENANCE',
        onClick: () =>
          navigatePlaan({ tab: 'maintenance', section: 'maintenance-plans' }),
      },
      {
        key: 'lots-expiring',
        label: 'Lots expiring within 30 days',
        count: a.lotsExpiringSoon ?? 0,
        severity: 'warning' as const,
        module: 'INVENTORY',
        onClick: () => navigatePlaan({ tab: 'inventory', section: 'overview' }),
      },
    ]
    return active
      .filter((item) => item.count > 0 && (!item.module || hasMod(item.module)))
      .sort((x, y) => {
        if (x.severity !== y.severity) return x.severity === 'critical' ? -1 : 1
        return y.count - x.count
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overview, enabledModules])

  const equipment = overview?.equipmentStatus
  const equipmentTotal = equipment?.activeMachines ?? 0

  const productionTotal = overview
    ? overview.productionOrders.released +
      overview.productionOrders.inProgress +
      overview.productionOrders.completed +
      overview.productionOrders.closed
    : 0

  const isBlankWorkspace = useMemo(() => {
    if (!overview) return false
    const hasTrendActivity = overview.trend.some(
      (m) => Number(m.salesInvoiced || 0) > 0 || Number(m.purchasesInvoiced || 0) > 0
    )
    const hasBalances =
      overview.metrics.salesInvoiced > 0 ||
      overview.metrics.purchasesInvoiced > 0 ||
      overview.metrics.customerOutstanding > 0 ||
      overview.metrics.supplierOutstanding > 0
    return (
      !hasTrendActivity &&
      !hasBalances &&
      productionTotal === 0 &&
      equipmentTotal === 0 &&
      attentionItems.length === 0
    )
  }, [overview, productionTotal, equipmentTotal, attentionItems.length])

  const openAttentionTotal = attentionItems.reduce((sum, item) => sum + item.count, 0)

  const activeProductionCount = overview
    ? overview.productionOrders.released + overview.productionOrders.inProgress
    : 0
  const shortageCount = overview?.attention.productionOrdersWithMaterialShortage ?? 0

  const showPlantSide = hasMod('MANUFACTURING') || hasMod('MAINTENANCE')

  const pulseKpis = useMemo((): PulseKpi[] => {
    if (!overview) return []
    const slots: PulseKpi[] = []
    const push = (kpi: PulseKpi) => {
      if (slots.length < 4) slots.push(kpi)
    }

    if (hasMod('MANUFACTURING')) {
      push({
        key: 'active-production',
        label: 'Active production',
        value: activeProductionCount,
        onClick: () =>
          navigatePlaan({ tab: 'manufacturing', section: 'production-orders' }),
      })
      push({
        key: 'material-shortages',
        label: 'Material shortages',
        value: overview.attention.productionOrdersWithMaterialShortage ?? '—',
        onClick: () =>
          navigatePlaan({
            tab: 'manufacturing',
            section: 'production-orders',
            filter: shortageCount > 0 ? { readiness: 'SHORTAGE' } : undefined,
          }),
      })
    }
    if (hasMod('MAINTENANCE')) {
      push({
        key: 'equipment-health',
        label: 'Equipment health',
        value: equipment == null ? '—' : `${equipment.operational}/${equipmentTotal}`,
        onClick: () => navigatePlaan({ tab: 'maintenance', section: 'work-orders' }),
      })
    }
    if (hasMod('QUALITY')) {
      push({
        key: 'pending-qc',
        label: 'Pending QC',
        value: overview.attention.pendingQualityInspections ?? '—',
        onClick: () =>
          navigatePlaan({ tab: 'quality', section: 'incoming-inspections' }),
      })
    }
    if (hasMod('PROCUREMENT')) {
      push({
        key: 'overdue-pos',
        label: 'Overdue POs',
        value: overview.attention.overduePurchaseOrders ?? '—',
        onClick: () =>
          navigatePlaan({
            tab: 'procurement',
            section: 'orders',
            filter: { status: 'OVERDUE' },
          }),
      })
    }
    if (hasMod('DISPATCH')) {
      push({
        key: 'overdue-dispatches',
        label: 'Overdue dispatches',
        value: overview.attention.overdueCustomerDispatches ?? '—',
        onClick: () => navigatePlaan({ tab: 'dispatch' }),
      })
    }
    if (hasMod('FINANCE')) {
      push({
        key: 'receivables',
        label: 'Receivables',
        value: formatMoney(overview.metrics.customerOutstanding, currency),
        onClick: () => navigatePlaan({ tab: 'finance', section: 'sales-invoices' }),
      })
    }
    if (hasMod('SALES') || hasMod('FINANCE')) {
      push({
        key: 'sales-invoiced',
        label: 'Sales invoiced',
        value: formatMoney(overview.metrics.salesInvoiced, currency),
        onClick: () => navigatePlaan({ tab: 'finance', section: 'sales-invoices' }),
      })
    }
    if (hasMod('FINANCE') || hasMod('PROCUREMENT')) {
      push({
        key: 'purchases-invoiced',
        label: 'Purchases invoiced',
        value: formatMoney(overview.metrics.purchasesInvoiced, currency),
        onClick: () => navigatePlaan({ tab: 'finance', section: 'purchase-invoices' }),
      })
    }
    return slots
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overview, enabledModules, currency, equipmentTotal])

  const headerCtas = useMemo((): HeaderCta[] => {
    const candidates: HeaderCta[] = []
    if (hasMod('PROCUREMENT')) {
      candidates.push({
        key: 'new-po',
        label: 'New PO',
        variant: 'primary',
        icon: 'plus',
        onClick: () =>
          navigatePlaan({ tab: 'procurement', section: 'orders', action: 'create' }),
      })
    }
    if (hasMod('SALES')) {
      candidates.push({
        key: 'sales-order',
        label: 'Sales order',
        variant: 'secondary',
        icon: 'plus',
        onClick: () => navigatePlaan({ tab: 'sales', action: 'create' }),
      })
    }
    if (hasMod('MANUFACTURING')) {
      candidates.push({
        key: 'production-order',
        label: 'Production order',
        variant: 'secondary',
        icon: 'plus',
        onClick: () =>
          navigatePlaan({
            tab: 'manufacturing',
            section: 'production-orders',
            action: 'create',
          }),
      })
    }
    if (hasMod('INVENTORY')) {
      candidates.push({
        key: 'stock-transfer',
        label: 'Stock transfer',
        variant: 'secondary',
        icon: 'transfer',
        onClick: () =>
          navigatePlaan({ tab: 'inventory', section: 'transfers', action: 'create' }),
      })
    }
    return candidates.slice(0, 3)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabledModules])

  const welcomeName =
    user?.fullName?.trim().split(/\s+/)[0] ||
    user?.email?.split('@')[0] ||
    'there'

  const [copilotOpen, setCopilotOpen] = useState(false)

  return (
    <ContentCanvas className="space-y-8 pt-1 pb-10" maxWidth={1060}>
      <AiCopilotDrawer isOpen={copilotOpen} onClose={() => setCopilotOpen(false)} />
      {/* Mercury: Welcome + existing action pills — Mobbin a0539f69 */}
      <div className="space-y-4">
        <h1 className="text-[28px] leading-[1.2] font-normal tracking-[-0.025em] text-ink">
          Welcome, {welcomeName}
        </h1>
        {headerCtas.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {headerCtas.map((cta, i) => (
              <Button
                key={cta.key}
                variant={i === 0 ? 'primary' : 'secondary'}
                size="sm"
                onClick={cta.onClick}
                className="h-[34px] px-3.5 text-[13px]"
              >
                {cta.icon === 'transfer' ? (
                  <ArrowLeftRight className="h-3.5 w-3.5 stroke-[1.6]" />
                ) : (
                  <Plus className="h-3.5 w-3.5 stroke-[1.6]" />
                )}
                {cta.label}
              </Button>
            ))}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCopilotOpen(true)}
              className="h-[34px] px-3.5 text-[13px]"
            >
              Copilot & Alerts
            </Button>
          </div>
        )}
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {isLoading && !overview ? (
        <div role="status" className="grid gap-4 md:grid-cols-2">
          <span className="sr-only">Loading overview…</span>
          {[0, 1].map((card) => (
            <div key={card} aria-hidden="true" className="flex h-[320px] flex-col rounded-[14px] border border-hairline bg-surface-1 p-6 shadow-xs">
              <span className="h-3 w-24 rounded-full bg-surface-3" />
              <span className="mt-4 h-6 w-32 rounded-md bg-surface-2" />
              <span className="mt-5 flex-1 rounded-[14px] bg-surface-2/75" />
            </div>
          ))}
        </div>
      ) : overview ? (
        <>
          {/* Mercury 2×2 — Mobbin a0539f69 / d575358b */}
          {(() => {
            const att = overview.attention
            const listItems = pulseKpis
              .filter((k) => k.key !== 'sales-invoiced' && k.key !== 'receivables')
              .slice(0, 4)
            const inboxCount =
              att.overduePurchaseOrders +
              att.productionOrdersWithMaterialShortage +
              att.pendingQualityInspections

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SalesInvoicedCard overview={overview} currency={currency} />

                {/* Pulse — Mercury Accounts card craft (no row hairline stripes) */}
                <div className="flex h-[320px] flex-col rounded-[14px] border border-hairline bg-surface-1 p-6 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-medium text-ink">Pulse</p>
                    <button
                      type="button"
                      onClick={() => navigatePlaan({ tab: 'reports' })}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-2 text-ink-subtle hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer"
                      aria-label="Open reports"
                    >
                      <Plus className="h-3.5 w-3.5 stroke-[1.6]" />
                    </button>
                  </div>
                  <ul className="mt-3 flex-1 space-y-0.5">
                    {(listItems.length > 0 ? listItems : pulseKpis.slice(0, 4)).map(
                      (item) => (
                        <li key={item.key}>
                          <button
                            type="button"
                            onClick={item.onClick}
                            className="flex w-full items-center justify-between gap-3 rounded-[14px] px-2.5 -mx-2.5 py-2.5 text-left hover:bg-surface-2/60 transition-colors cursor-pointer"
                          >
                            <span className="flex min-w-0 items-center gap-3">
                              <PulseIcon kpiKey={item.key} />
                              <span className="truncate text-[13.5px] font-normal text-ink">
                                {item.label}
                              </span>
                            </span>
                            <span className="shrink-0 text-[13.5px] font-normal tabular-nums text-ink">
                              {item.value}
                            </span>
                          </button>
                        </li>
                      )
                    )}
                  </ul>
                </div>

                {/* Operations — Mercury Bill Pay card craft */}
                <button
                  type="button"
                  onClick={() =>
                    navigatePlaan({
                      tab: 'procurement',
                      section: 'orders',
                      filter: { status: 'ISSUED' },
                    })
                  }
                  className="flex min-h-[172px] flex-col rounded-[14px] border border-hairline bg-surface-1 p-6 text-left shadow-xs hover:bg-surface-2/25 transition-colors cursor-pointer"
                >
                  <p className="text-[13px] font-medium text-ink">Operations</p>
                  <div className="mt-5 grid grid-cols-3 gap-4">
                    <div>
                      <p className="text-[12px] text-ink-tertiary">Shortages</p>
                      <p className="mt-1.5 text-[15px] font-normal tabular-nums text-ink">
                        {att.productionOrdersWithMaterialShortage ?? '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-ink-tertiary">Overdue POs</p>
                      <p className="mt-1.5 text-[15px] font-normal tabular-nums text-ink">
                        {att.overduePurchaseOrders ?? '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-ink-tertiary">Pending QC</p>
                      <p className="mt-1.5 text-[15px] font-normal tabular-nums text-ink">
                        {att.pendingQualityInspections ?? '—'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-auto pt-4 border-t border-hairline flex items-center justify-between">
                    <p className="text-[12px] text-ink-tertiary">
                      Inbox{' '}
                      <span className="text-ink tabular-nums">
                        {inboxCount} {inboxCount === 1 ? 'item' : 'items'}
                      </span>
                    </p>
                    <span className="inline-flex items-center gap-0.5 text-[13px] font-medium text-primary">
                      View <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>

                {/* Receivables — Mercury Invoicing card craft */}
                <button
                  type="button"
                  onClick={() =>
                    navigatePlaan({ tab: 'finance', section: 'sales-invoices' })
                  }
                  className="flex min-h-[172px] flex-col rounded-[14px] border border-hairline bg-surface-1 p-6 text-left shadow-xs hover:bg-surface-2/25 transition-colors cursor-pointer"
                >
                  <p className="text-[13px] font-medium text-ink">Receivables</p>
                  <div className="mt-5 grid grid-cols-3 gap-4">
                    <div>
                      <p className="text-[12px] text-ink-tertiary">Overdue</p>
                      <p className="mt-1.5 text-[15px] font-normal tabular-nums text-ink">
                        {att.overdueCustomerInvoices ?? '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-ink-tertiary">Outstanding</p>
                      <p className="mt-1.5 text-[15px] font-normal tabular-nums text-ink">
                        {formatMoney(overview.metrics.customerOutstanding, currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-ink-tertiary">Late dispatch</p>
                      <p className="mt-1.5 text-[15px] font-normal tabular-nums text-ink">
                        {att.overdueCustomerDispatches ?? '—'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-auto pt-4 border-t border-hairline flex items-center justify-between">
                    <p className="text-[12px] text-ink-tertiary">
                      Open{' '}
                      <span className="text-ink tabular-nums">
                        {formatMoney(overview.metrics.customerOutstanding, currency)}
                      </span>
                    </p>
                    <span className="inline-flex items-center gap-0.5 text-[13px] font-medium text-primary">
                      View <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>
              </div>
            )
          })()}

          {customMetrics.length > 0 && (
            <section className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-normal tracking-[-0.01em] text-ink">
                  Custom metrics
                </h2>
                <span className="text-[12.5px] text-ink-tertiary tabular-nums">
                  {customMetrics.length} shown
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {customMetrics.map((m) => {
                  const formatted =
                    m.format === 'CURRENCY'
                      ? formatMoney(m.value, currency)
                      : Number(m.value ?? 0).toLocaleString('en-IN')
                  const entityLabel = m.entityType
                    .toLowerCase()
                    .split('_')
                    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                    .join(' ')
                  const aggLabel =
                    m.aggregation === 'COUNT'
                      ? 'Count'
                      : m.aggregation === 'SUM'
                        ? 'Sum'
                        : 'Average'
                  return (
                    <div
                      key={m.id}
                      className="rounded-[14px] border border-hairline bg-surface-1 px-4 py-3.5 transition-colors hover:border-hairline-strong min-w-0 flex flex-col justify-between"
                    >
                      <p className="text-[12.5px] font-medium text-ink-subtle leading-snug truncate" title={m.name}>
                        {m.name}
                      </p>
                      <p className="mt-2.5 text-[24px] leading-none font-medium tabular-nums tracking-[-0.025em] text-ink">
                        {formatted}
                      </p>
                      <p className="mt-2 text-[11.5px] text-ink-tertiary truncate">
                        {entityLabel} · {aggLabel}
                      </p>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* Below-fold: Mercury money-movement language (Mobbin 77963885) */}
          {showPlantSide && (
            <section className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-normal tracking-[-0.01em] text-ink">
                  Plant movement
                </h2>
                {hasMod('MANUFACTURING') && (
                  <button
                    type="button"
                    onClick={() =>
                      navigatePlaan({ tab: 'manufacturing', section: 'production-orders' })
                    }
                    className="inline-flex items-center gap-0.5 text-[13px] font-medium text-primary cursor-pointer"
                  >
                    View all <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {hasMod('MANUFACTURING') && (
                  <MovementCard
                    title="Active production"
                    value={
                      overview.productionOrders.released +
                      overview.productionOrders.inProgress
                    }
                    emptyHint="No orders released or in progress"
                    onClick={() =>
                      navigatePlaan({
                        tab: 'manufacturing',
                        section: 'production-orders',
                        filter: { status: 'IN_PROGRESS' },
                      })
                    }
                  />
                )}
                {hasMod('MAINTENANCE') && (
                  <MovementCard
                    title="Equipment"
                    value={equipment?.operational ?? 0}
                    emptyHint="No machines registered"
                    valueTone={
                      (equipment?.breakdown ?? 0) > 0 ? 'destructive' : 'success'
                    }
                    suffix={
                      equipmentTotal > 0
                        ? ` of ${equipmentTotal} operational`
                        : undefined
                    }
                    onClick={() =>
                      navigatePlaan({ tab: 'maintenance', section: 'equipment' })
                    }
                    action={
                      equipmentTotal === 0 ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            navigatePlaan({
                              tab: 'maintenance',
                              section: 'equipment',
                              action: 'create',
                            })
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Register machine
                        </Button>
                      ) : undefined
                    }
                  />
                )}
                {hasMod('MANUFACTURING') && !hasMod('MAINTENANCE') && (
                  <MovementCard
                    title="Completed"
                    value={overview.productionOrders.completed}
                    emptyHint="No completed production orders yet"
                    onClick={() =>
                      navigatePlaan({
                        tab: 'manufacturing',
                        section: 'production-orders',
                        filter: { status: 'COMPLETED' },
                      })
                    }
                  />
                )}
              </div>
            </section>
          )}

          {/* Low-stock / Reorder Alerts widget (YUS-16) */}
          {reorderAlerts.length > 0 && hasMod('INVENTORY') && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-normal tracking-[-0.01em] text-ink">
                  Low-stock reorder alerts
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    navigatePlaan({ tab: 'inventory', section: 'reorder-alerts' })
                  }
                  className="inline-flex items-center gap-0.5 text-[13px] font-medium text-primary cursor-pointer"
                >
                  View all ({reorderAlerts.length}) <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="rounded-[14px] border border-hairline bg-surface-1 divide-y divide-hairline overflow-hidden shadow-xs">
                {reorderAlerts.slice(0, 4).map((alert) => (
                  <div
                    key={alert.itemId}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-surface-2/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-ink truncate">
                        {alert.itemName}{' '}
                        <span className="text-xs font-normal text-ink-tertiary tabular-nums">
                          {alert.itemCode}
                        </span>
                      </p>
                      <p className="text-xs text-ink-subtle tabular-nums mt-0.5">
                        Available {formatQuantity(alert.availableQuantity)} {alert.unitOfMeasure} · Reorder level{' '}
                        {formatQuantity(alert.reorderLevel ?? alert.safetyStock ?? 0)} {alert.unitOfMeasure}
                        {alert.onOrderQuantity > 0
                          ? ` · On order ${formatQuantity(alert.onOrderQuantity)}`
                          : ''}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        navigatePlaan({
                          tab: 'procurement',
                          section: 'orders',
                          action: 'create',
                          preselect: {
                            itemId: alert.itemId,
                            quantity:
                              alert.suggestedOrderQuantity > 0
                                ? alert.suggestedOrderQuantity
                                : alert.reorderLevel ?? 1,
                          },
                        })
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Draft PO
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Transactions-style list — only when blank setup OR open attention */}
          {(isBlankWorkspace || attentionItems.length > 0) && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-normal tracking-[-0.01em] text-ink">
                  {isBlankWorkspace ? 'Get started' : 'Requires attention'}
                </h2>
                {!isBlankWorkspace && (
                  <span className="text-[12px] text-ink-tertiary tabular-nums">
                    {openAttentionTotal} open
                  </span>
                )}
              </div>
              <div className="rounded-[14px] border border-hairline bg-surface-1 overflow-hidden shadow-xs">
                {isBlankWorkspace ? (
                  <ul>
                    {setupSteps.map((item, idx) => (
                      <li key={item.step}>
                        <button
                          type="button"
                          onClick={item.onClick}
                          className={cn(
                            'group flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-surface-2/60 transition-colors cursor-pointer',
                            idx < setupSteps.length - 1 && 'border-b border-hairline'
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-medium tabular-nums text-ink-subtle">
                              {item.step}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-[13px] font-medium text-ink">
                                {item.title}
                              </span>
                              <span className="block truncate text-[12px] text-ink-tertiary">
                                {item.description}
                              </span>
                            </span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-ink-tertiary group-hover:text-ink" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="max-h-[280px] overflow-y-auto">
                    {attentionItems.map((item, idx) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          onClick={item.onClick}
                          className={cn(
                            'group flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-surface-2/60 transition-colors cursor-pointer',
                            idx < attentionItems.length - 1 && 'border-b border-hairline'
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span
                              className={cn(
                                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-medium tabular-nums',
                                item.severity === 'critical'
                                  ? 'bg-destructive-soft text-destructive'
                                  : 'bg-warning-soft text-warning'
                              )}
                            >
                              {item.count}
                            </span>
                            <span className="truncate text-[13px] font-medium text-ink">
                              {item.label}
                            </span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-ink-tertiary group-hover:text-ink" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </>
      ) : null}
    </ContentCanvas>
  )
}

/** Mercury money-in / money-out card — Mobbin 7fec2a74 */
function MovementCard({
  title,
  value,
  emptyHint,
  onClick,
  valueTone = 'default',
  suffix,
  action,
}: {
  title: string
  value: number
  emptyHint: string
  onClick: () => void
  valueTone?: 'default' | 'success' | 'warning' | 'destructive'
  suffix?: string
  action?: ReactNode
}) {
  const empty = value === 0
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[148px] flex-col rounded-[14px] border border-hairline bg-surface-1 p-6 text-left shadow-xs hover:bg-surface-2/25 transition-colors cursor-pointer"
    >
      <p className="text-[13px] font-medium text-ink">{title}</p>
      {empty ? (
        <p className="mt-7 text-[13px] text-ink-tertiary">{emptyHint}</p>
      ) : (
        <>
          <p
            className={cn(
              'mt-4 text-[26px] leading-none font-normal tracking-[-0.025em] tabular-nums',
              valueTone === 'success' && 'text-success',
              valueTone === 'warning' && 'text-warning',
              valueTone === 'destructive' && 'text-destructive',
              valueTone === 'default' && 'text-ink'
            )}
          >
            {value}
          </p>
          {suffix && (
            <p className="mt-2 text-[12px] text-ink-tertiary">{suffix}</p>
          )}
        </>
      )}
      {action && <div className="mt-auto pt-4">{action}</div>}
    </button>
  )
}
