import {
  useEffect,
  useMemo,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Factory,
  Info,
  LineChart,
  PackageX,
  Plus,
  Receipt,
  ShoppingCart,
  Table2,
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
import type { DashboardOverview, DashboardTrendMonth } from '../../types/dashboard'
import type { LowStockAlert } from '../../types/inventory'

function formatMoney(amount: number, currency: string) {
  return formatCurrency(amount, currency, 0)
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

function renderMercuryAmount(amount: number, currency: string) {
  const formatted = formatCurrency(amount, currency, 2)
  const dotIdx = formatted.lastIndexOf('.')
  if (dotIdx === -1) return formatted
  return (
    <>
      <span>{formatted.slice(0, dotIdx)}</span>
      <span className="ml-0.5 align-top text-[17px] leading-[1.35] text-ink-muted">
        {formatted.slice(dotIdx)}
      </span>
    </>
  )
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
            filter: { status: 'ISSUED' },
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
  const pendingQcCount = overview?.attention.pendingQualityInspections ?? 0
  const overduePoCount = overview?.attention.overduePurchaseOrders ?? 0
  const overdueDispatchCount = overview?.attention.overdueCustomerDispatches ?? 0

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
        value: shortageCount,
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
        value: equipmentTotal > 0 ? `${equipment!.operational}/${equipmentTotal}` : '—',
        onClick: () => navigatePlaan({ tab: 'maintenance', section: 'work-orders' }),
      })
    }
    if (hasMod('QUALITY')) {
      push({
        key: 'pending-qc',
        label: 'Pending QC',
        value: pendingQcCount > 0 ? pendingQcCount : '—',
        onClick: () =>
          navigatePlaan({ tab: 'quality', section: 'incoming-inspections' }),
      })
    }
    if (hasMod('PROCUREMENT')) {
      push({
        key: 'overdue-pos',
        label: 'Overdue POs',
        value: overduePoCount > 0 ? overduePoCount : '—',
        onClick: () =>
          navigatePlaan({
            tab: 'procurement',
            section: 'orders',
            filter: { status: 'ISSUED' },
          }),
      })
    }
    if (hasMod('DISPATCH')) {
      push({
        key: 'overdue-dispatches',
        label: 'Overdue dispatches',
        value: overdueDispatchCount > 0 ? overdueDispatchCount : '—',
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
        <div className="rounded-[14px] border border-hairline bg-surface-1 px-6 py-16 text-center shadow-xs">
          <p className="text-sm text-ink-subtle">Loading overview…</p>
        </div>
      ) : overview ? (
        <>
          {/* Mercury 2×2 — Mobbin a0539f69 / d575358b */}
          {(() => {
            const att = overview.attention
            const fmtDash = (n: number) => (n > 0 ? String(n) : '—')
            const listItems = pulseKpis
              .filter((k) => k.key !== 'sales-invoiced' && k.key !== 'receivables')
              .slice(0, 4)
            const inboxCount =
              att.overduePurchaseOrders +
              att.productionOrdersWithMaterialShortage +
              att.pendingQualityInspections

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SalesInvoicedCard
                  amount={overview.metrics.salesInvoiced ?? 0}
                  currency={currency}
                  periodLabel={overview.periodLabel || 'This period'}
                  trend={overview.trend}
                  metrics={overview.metrics}
                />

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
                            className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 -mx-2.5 py-2.5 text-left hover:bg-surface-2/60 transition-colors cursor-pointer"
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
                        {fmtDash(att.productionOrdersWithMaterialShortage)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-ink-tertiary">Overdue POs</p>
                      <p className="mt-1.5 text-[15px] font-normal tabular-nums text-ink">
                        {fmtDash(att.overduePurchaseOrders)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-ink-tertiary">Pending QC</p>
                      <p className="mt-1.5 text-[15px] font-normal tabular-nums text-ink">
                        {fmtDash(att.pendingQualityInspections)}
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
                        {fmtDash(att.overdueCustomerInvoices)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-ink-tertiary">Outstanding</p>
                      <p className="mt-1.5 text-[15px] font-normal tabular-nums text-ink">
                        {overview.metrics.customerOutstanding > 0
                          ? formatMoney(overview.metrics.customerOutstanding, currency)
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-ink-tertiary">Late dispatch</p>
                      <p className="mt-1.5 text-[15px] font-normal tabular-nums text-ink">
                        {fmtDash(att.overdueCustomerDispatches)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-auto pt-4 border-t border-hairline flex items-center justify-between">
                    <p className="text-[12px] text-ink-tertiary">
                      Open{' '}
                      <span className="text-ink tabular-nums">
                        {formatMoney(overview.metrics.customerOutstanding ?? 0, currency)}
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
                      className="rounded-lg border border-hairline bg-surface-1 px-4 py-3.5 transition-colors hover:border-hairline-strong min-w-0 flex flex-col justify-between"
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

type SalesRangeKey = '30d' | '3m' | '6m'

const SALES_RANGE_OPTIONS: { key: SalesRangeKey; label: string; months: number }[] = [
  /* months = client slice of monthly trend until daily filter API exists */
  { key: '30d', label: 'Last 30 days', months: 4 },
  { key: '3m', label: 'Last 3 months', months: 3 },
  { key: '6m', label: 'Last 6 months', months: 6 },
]

/** Catmull-Rom → cubic Bezier — Mercury curved area line (not jagged polyline) */
function smoothLinePath(
  pts: { x: number; y: number }[],
  tension = 1
): string {
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
  if (pts.length === 2) {
    const mx = (pts[0].x + pts[1].x) / 2
    const my = (pts[0].y + pts[1].y) / 2
    return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} Q ${mx.toFixed(2)} ${my.toFixed(2)}, ${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`
  }
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    const cp1x = p1.x + ((p2.x - p0.x) / 6) * tension
    const cp1y = p1.y + ((p2.y - p0.y) / 6) * tension
    const cp2x = p2.x - ((p3.x - p1.x) / 6) * tension
    const cp2y = p2.y - ((p3.y - p1.y) / 6) * tension
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
  }
  return d
}

function formatDeltaCompact(amount: number, currency: string) {
  const symbol = currency?.toUpperCase() === 'INR' ? '₹' : ''
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '−' : ''
  if (abs >= 1_000_000) {
    const v = abs / 1_000_000
    return `${sign}${symbol}${v >= 10 ? Math.round(v) : v.toFixed(1)}M`
  }
  if (abs >= 1_000) {
    const v = abs / 1_000
    return `${sign}${symbol}${v >= 10 ? Math.round(v) : v.toFixed(1)}K`
  }
  return `${sign}${formatMoney(abs, currency)}`
}

/**
 * Sales invoiced — Mercury balance craft (Mobbin dbbf7fd1 / 219afb2b).
 *
 * Design Engineer (anti-shuffle):
 * - Hero amount NEVER changes on hover (Mercury keeps balance fixed)
 * - Filter + delta chips stay mounted; no conditional header rows
 * - Tooltip/crosshair are overlays inside a fixed-height plot (overflow hidden)
 * - Scrub via continuous mousemove → nearest point (no column thrash)
 */
function SalesInvoicedCard({
  amount,
  currency,
  periodLabel,
  trend,
  metrics,
}: {
  amount: number
  currency: string
  periodLabel: string
  trend: DashboardTrendMonth[]
  metrics: DashboardOverview['metrics']
}) {
  const [view, setView] = useState<'graph' | 'table'>('graph')
  const [range, setRange] = useState<SalesRangeKey>('30d')
  const [rangeOpen, setRangeOpen] = useState(false)
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  const rangeOpt =
    SALES_RANGE_OPTIONS.find((o) => o.key === range) ?? SALES_RANGE_OPTIONS[0]
  const filtered = useMemo(() => {
    if (!trend.length) return []
    return trend.slice(-Math.min(rangeOpt.months, trend.length))
  }, [trend, rangeOpt.months])

  const latest = filtered.length > 0 ? filtered[filtered.length - 1] : undefined
  const prev = filtered.length > 1 ? filtered[filtered.length - 2] : undefined
  const inflow = latest && prev ? Math.max(0, latest.salesInvoiced - prev.salesInvoiced) : 0
  const outflow =
    latest && prev ? Math.max(0, latest.purchasesInvoiced - prev.purchasesInvoiced) : 0

  const svgW = 440
  const svgH = 120
  const padY = 14
  const max = Math.max(...filtered.map((m) => Number(m.salesInvoiced || 0)), 1)

  const points = useMemo(() => {
    return filtered.map((m, i) => {
      const count = filtered.length
      const x = count <= 1 ? svgW / 2 : (i / (count - 1)) * svgW
      const val = Number(m.salesInvoiced || 0)
      const y = svgH - padY - (val / max) * (svgH - padY * 2)
      const xPct = count <= 1 ? 50 : (i / (count - 1)) * 100
      const yPct = (y / svgH) * 100
      return {
        ...m,
        idx: i,
        val,
        x,
        y,
        xPct,
        yPct,
        axisLabel: m.monthLabel || '',
      }
    })
  }, [filtered, max])

  const linePath = useMemo(
    () => smoothLinePath(points.map((p) => ({ x: p.x, y: p.y })), 1),
    [points]
  )
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${svgH} L ${points[0].x.toFixed(2)} ${svgH} Z`
      : ''

  const axisTicks = useMemo(() => {
    if (points.length <= 5) return points
    const mid = Math.floor((points.length - 1) / 2)
    return [points[0], points[mid], points[points.length - 1]].filter(Boolean)
  }, [points])

  const active =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < points.length
      ? points[hoveredIndex]
      : null

  const scrubNearest = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (points.length === 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * 100
    let best = 0
    let bestDist = Infinity
    for (const p of points) {
      const d = Math.abs(p.xPct - pct)
      if (d < bestDist) {
        bestDist = d
        best = p.idx
      }
    }
    setHoveredIndex((prevIdx) => (prevIdx === best ? prevIdx : best))
  }

  const tooltipX =
    active == null
      ? '50%'
      : active.xPct < 16
        ? '0%'
        : active.xPct > 84
          ? '100%'
          : `${active.xPct}%`
  const tooltipTransform =
    active == null
      ? 'translateX(-50%)'
      : active.xPct < 16
        ? 'translateX(0)'
        : active.xPct > 84
          ? 'translateX(-100%)'
          : 'translateX(-50%)'

  return (
    <div className="relative flex h-[320px] flex-col overflow-hidden rounded-[14px] border border-hairline bg-surface-1 p-6 shadow-xs">
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <p className="text-[13px] font-medium text-ink">Sales invoiced</p>
          <span
            className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-primary text-primary-foreground"
            aria-hidden
          >
            <Check className="h-2.5 w-2.5" strokeWidth={3} />
          </span>
        </div>
        <div
          className="inline-flex items-center rounded-md border border-hairline bg-surface-2/50 p-0.5"
          role="group"
          aria-label="Chart view"
        >
          <button
            type="button"
            onClick={() => {
              setView('graph')
              setHoveredIndex(null)
            }}
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-[5px] cursor-pointer transition-colors',
              view === 'graph'
                ? 'bg-surface-1 text-primary shadow-xs'
                : 'text-ink-tertiary hover:text-ink'
            )}
            aria-label="Graph view"
            aria-pressed={view === 'graph'}
          >
            <LineChart className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={() => {
              setView('table')
              setHoveredIndex(null)
              setRangeOpen(false)
            }}
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-[5px] cursor-pointer transition-colors',
              view === 'table'
                ? 'bg-surface-1 text-primary shadow-xs'
                : 'text-ink-tertiary hover:text-ink'
            )}
            aria-label="Data view"
            aria-pressed={view === 'table'}
          >
            <Table2 className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Fixed hero — never mutates on scrub (Mercury) */}
      <button
        type="button"
        onClick={() => navigatePlaan({ tab: 'finance', section: 'sales-invoices' })}
        className="mt-2.5 h-10 shrink-0 text-left cursor-pointer"
      >
        <p className="text-[34px] leading-none font-normal tracking-[-0.03em] tabular-nums text-ink">
          {renderMercuryAmount(amount, currency)}
        </p>
      </button>

      {/* Graph meta row — only mounted in graph mode so table view uses full card height (Mobbin 607720b2) */}
      {view === 'graph' && (
        <div className="mt-2.5 flex h-7 shrink-0 flex-wrap items-center gap-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => setRangeOpen((o) => !o)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -ml-1.5 text-[12px] text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer"
              aria-expanded={rangeOpen}
              aria-haspopup="listbox"
            >
              {rangeOpt.label}
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {rangeOpen && (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-30 cursor-default"
                  aria-label="Close range menu"
                  onClick={() => setRangeOpen(false)}
                />
                <ul
                  role="listbox"
                  className="absolute left-0 top-full z-40 mt-1 min-w-[160px] overflow-hidden rounded-lg border border-hairline bg-surface-1 py-1 shadow-panel"
                >
                  {SALES_RANGE_OPTIONS.map((opt) => (
                    <li key={opt.key}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={opt.key === range}
                        onClick={() => {
                          setRange(opt.key)
                          setRangeOpen(false)
                          setHoveredIndex(null)
                        }}
                        className={cn(
                          'flex w-full px-3 py-2 text-left text-[12px] cursor-pointer',
                          opt.key === range
                            ? 'bg-surface-2 font-medium text-ink'
                            : 'text-ink-subtle hover:bg-surface-2 hover:text-ink'
                        )}
                      >
                        {opt.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <span className="inline-flex items-center gap-1 text-[12px] font-normal tabular-nums text-success">
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            {formatDeltaCompact(inflow, currency)}
          </span>
          <span className="inline-flex items-center gap-1 text-[12px] font-normal tabular-nums text-destructive">
            <ArrowDownRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            {outflow > 0
              ? `−${formatDeltaCompact(outflow, currency).replace(/^−/, '')}`
              : formatDeltaCompact(0, currency)}
          </span>
        </div>
      )}

      <div className="mt-auto flex min-h-0 flex-1 flex-col pt-3">
        {view === 'graph' ? (
          <div className="flex h-full flex-col">
            {/* Fixed plot — overlays only; no layout participation from tooltip */}
            <div
              className="relative h-[120px] w-full shrink-0 overflow-hidden cursor-crosshair"
              onMouseMove={scrubNearest}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full pointer-events-none text-primary"
                aria-hidden
              >
                <defs>
                  <linearGradient id="homeHeroAreaSmooth" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
                    <stop offset="60%" stopColor="currentColor" stopOpacity="0.04" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {areaPath && <path d={areaPath} fill="url(#homeHeroAreaSmooth)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>

              {/* Scrub overlays — opacity only, never mount/unmount layout */}
              <div
                className={cn(
                  'pointer-events-none absolute inset-0 z-10 transition-opacity duration-75',
                  active ? 'opacity-100' : 'opacity-0'
                )}
                aria-hidden={!active}
              >
                <div
                  className="absolute top-0 bottom-0 w-px bg-ink/20"
                  style={{ left: active ? `${active.xPct}%` : '50%' }}
                />
                <div
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface-1 bg-primary"
                  style={{
                    left: active ? `${active.xPct}%` : '50%',
                    top: active ? `${active.yPct}%` : '50%',
                  }}
                />
                {/* Tooltip pinned to top of plot — X only moves (no vertical shuffle) */}
                <div
                  className="absolute top-2 z-20 min-w-[104px] rounded-md border border-hairline bg-surface-1 px-2.5 py-1.5 shadow-panel"
                  style={{
                    left: tooltipX,
                    transform: tooltipTransform,
                  }}
                >
                  <div className="text-[12px] font-medium tabular-nums text-ink">
                    {formatMoney(active?.val ?? 0, currency)}
                  </div>
                  <div className="text-[10px] text-ink-tertiary">
                    {active?.monthLabel ?? ''}
                  </div>
                </div>
              </div>
            </div>

            <div className="relative mt-2 h-4 shrink-0">
              {axisTicks.map((p) => (
                <span
                  key={p.monthKey}
                  className={cn(
                    'absolute top-0 text-[10px] tabular-nums whitespace-nowrap transition-colors',
                    hoveredIndex === p.idx ? 'font-medium text-ink' : 'text-ink-tertiary'
                  )}
                  style={{
                    left: `${p.xPct}%`,
                    transform:
                      p.xPct < 8
                        ? 'translateX(0)'
                        : p.xPct > 92
                          ? 'translateX(-100%)'
                          : 'translateX(-50%)',
                  }}
                >
                  {p.axisLabel}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col justify-between">
            <ul className="space-y-1.5">
              {[
                {
                  key: 'sales',
                  label: 'Sales invoiced',
                  value: metrics.salesInvoiced,
                  indent: false,
                },
                {
                  key: 'purchases',
                  label: 'Purchases invoiced',
                  value: metrics.purchasesInvoiced,
                  indent: false,
                },
                {
                  key: 'ar',
                  label: 'Customer outstanding',
                  value: metrics.customerOutstanding,
                  indent: false,
                  info: true,
                },
                {
                  key: 'ap',
                  label: 'Supplier outstanding',
                  value: metrics.supplierOutstanding,
                  indent: true,
                },
              ].map((row) => (
                <li
                  key={row.key}
                  className="flex items-center justify-between gap-3 py-0.5"
                >
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 text-[13px] text-ink-subtle',
                      row.indent && 'pl-4'
                    )}
                  >
                    {row.label}
                    {row.info && (
                      <Info className="h-3 w-3 text-ink-tertiary" strokeWidth={1.75} />
                    )}
                  </span>
                  <span className="text-[13px] font-normal tabular-nums text-ink">
                    {formatMoney(row.value ?? 0, currency)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-hairline pt-2.5 text-[11px] leading-snug text-ink-tertiary">
              Sales invoiced is a period view of billed revenue
              {periodLabel ? ` (${periodLabel})` : ''}, including open receivables still
              collecting.
            </p>
          </div>
        )}
      </div>
    </div>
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
