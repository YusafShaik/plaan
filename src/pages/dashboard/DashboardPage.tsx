import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  Plus,
  Wrench,
} from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { KpiCard, KpiCardGrid, type KpiTone } from '../../components/ui/KpiCard'
import { PageHeader } from '../../components/ui/PageHeader'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { navigatePlaan } from '../../lib/navigate'
import { formatMoney as formatCurrency, getCurrencySymbol } from '../../lib/format'
import { cn } from '../../lib/cn'
import { dashboardService } from '../../services/dashboardService'
import { orgConfigService } from '../../services/orgConfigService'
import { useAuth } from '../../hooks/useAuth'
import type { CustomMetricValue } from '../../types/config'
import type { DashboardOverview, DashboardTrendMonth } from '../../types/dashboard'

function formatMoney(amount: number, currency: string) {
  return formatCurrency(amount, currency, 0)
}

function formatCompactAxisMoney(amount: number, currency: string) {
  const symbol = getCurrencySymbol(currency)
  if (amount <= 0) return `${symbol}0`
  const isInr = !currency || currency.toUpperCase() === 'INR'
  if (isInr) {
    if (amount >= 10_000_000) {
      const scaled = amount / 10_000_000
      return `${symbol}${Number.isInteger(scaled) ? scaled : scaled.toFixed(1)}Cr`
    }
    if (amount >= 100_000) {
      const scaled = amount / 100_000
      return `${symbol}${Number.isInteger(scaled) ? scaled : scaled.toFixed(1)}L`
    }
  } else if (amount >= 1_000_000) {
    const scaled = amount / 1_000_000
    return `${symbol}${Number.isInteger(scaled) ? scaled : scaled.toFixed(1)}M`
  }
  if (amount >= 1_000) {
    const scaled = amount / 1_000
    return `${symbol}${Number.isInteger(scaled) ? scaled : scaled.toFixed(1)}k`
  }
  return `${symbol}${Math.round(amount)}`
}

/** Round positive values up to clean 1 / 2 / 2.5 / 5 / 10 × 10^k axis intervals. */
function niceCeiling(value: number): number {
  if (value <= 0) return 100
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)))
  const fraction = value / magnitude
  const step = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10
  return step * magnitude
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
  hint: string
  value: string | number
  tone?: KpiTone
  onClick: () => void
}

interface HeaderCta {
  key: string
  label: string
  variant: 'primary' | 'secondary'
  icon: 'plus' | 'transfer'
  onClick: () => void
}

export function DashboardPage() {
  const { organization, orgConfig } = useAuth()
  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [customMetrics, setCustomMetrics] = useState<CustomMetricValue[]>([])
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
    // hasMod closes over enabledModules
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabledModules]
  )

  useEffect(() => {
    let cancelled = false
    Promise.all([
      dashboardService.getOverview(),
      orgConfigService.evaluateCustomMetrics().catch(() => [] as CustomMetricValue[]),
    ])
      .then(([data, metrics]) => {
        if (!cancelled) {
          setError(null)
          setOverview(data)
          setCustomMetrics(metrics)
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
    // hasMod closes over enabledModules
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
  const hasCriticalAttention = attentionItems.some((item) => item.severity === 'critical')

  const activeProductionCount = overview
    ? overview.productionOrders.released + overview.productionOrders.inProgress
    : 0
  const shortageCount = overview?.attention.productionOrdersWithMaterialShortage ?? 0
  const pendingQcCount = overview?.attention.pendingQualityInspections ?? 0
  const breakdownCount = equipment?.breakdown ?? 0
  const overduePoCount = overview?.attention.overduePurchaseOrders ?? 0
  const overdueDispatchCount = overview?.attention.overdueCustomerDispatches ?? 0
  const overdueArCount = overview?.attention.overdueCustomerInvoices ?? 0
  const overdueApCount = overview?.attention.overdueSupplierInvoices ?? 0

  const showPlantSide = hasMod('MANUFACTURING') || hasMod('MAINTENANCE')
  const showCommercialSide =
    !showPlantSide &&
    (hasMod('SALES') || hasMod('PROCUREMENT') || hasMod('FINANCE') || hasMod('DISPATCH'))
  const showSidePanel = showPlantSide || showCommercialSide
  const showFinanceChart =
    hasMod('FINANCE') || hasMod('SALES') || hasMod('PROCUREMENT')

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
        hint: `${overview.productionOrders.released} released · ${overview.productionOrders.inProgress} in progress`,
        value: activeProductionCount,
        onClick: () =>
          navigatePlaan({ tab: 'manufacturing', section: 'production-orders' }),
      })
      push({
        key: 'material-shortages',
        label: 'Material shortages',
        hint: shortageCount > 0 ? 'Production orders blocked' : 'All active orders ready',
        value: shortageCount,
        tone: shortageCount > 0 ? 'destructive' : 'default',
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
        hint:
          breakdownCount > 0
            ? `${breakdownCount} in breakdown`
            : equipmentTotal > 0
              ? `${equipment!.underMaintenance} under maintenance`
              : 'No machines registered',
        value: equipmentTotal > 0 ? `${equipment!.operational}/${equipmentTotal}` : '0',
        tone: breakdownCount > 0 ? 'destructive' : 'default',
        onClick: () => navigatePlaan({ tab: 'maintenance', section: 'work-orders' }),
      })
    }
    if (hasMod('QUALITY')) {
      push({
        key: 'pending-qc',
        label: 'Pending QC',
        hint:
          overdueDispatchCount > 0
            ? `${overdueDispatchCount} overdue dispatches`
            : 'Incoming & finished goods',
        value: pendingQcCount,
        tone: pendingQcCount > 0 ? 'warning' : 'default',
        onClick: () =>
          navigatePlaan({ tab: 'quality', section: 'incoming-inspections' }),
      })
    }
    if (hasMod('PROCUREMENT')) {
      push({
        key: 'overdue-pos',
        label: 'Overdue POs',
        hint: overduePoCount > 0 ? 'Past expected delivery' : 'Purchase orders on track',
        value: overduePoCount,
        tone: overduePoCount > 0 ? 'warning' : 'default',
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
        hint: overdueDispatchCount > 0 ? 'Customer deliveries late' : 'Dispatches on schedule',
        value: overdueDispatchCount,
        tone: overdueDispatchCount > 0 ? 'destructive' : 'default',
        onClick: () => navigatePlaan({ tab: 'dispatch' }),
      })
    }
    if (hasMod('FINANCE')) {
      push({
        key: 'receivables',
        label: 'Receivables',
        hint:
          overdueArCount > 0
            ? `${overdueArCount} overdue invoices`
            : 'Customer outstanding',
        value: formatMoney(overview.metrics.customerOutstanding, currency),
        tone: overdueArCount > 0 ? 'warning' : 'default',
        onClick: () => navigatePlaan({ tab: 'finance', section: 'sales-invoices' }),
      })
    }
    if (hasMod('SALES') || hasMod('FINANCE')) {
      push({
        key: 'sales-invoiced',
        label: 'Sales invoiced',
        hint: overview.periodLabel || 'This period',
        value: formatMoney(overview.metrics.salesInvoiced, currency),
        onClick: () => navigatePlaan({ tab: 'finance', section: 'sales-invoices' }),
      })
    }
    if (hasMod('FINANCE') || hasMod('PROCUREMENT')) {
      push({
        key: 'purchases-invoiced',
        label: 'Purchases invoiced',
        hint: overview.periodLabel || 'This period',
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

  return (
    <ContentCanvas className="space-y-4 pt-1">
      <PageHeader
        title="Dashboard"
        description={
          <>
            Operations pulse &amp; business overview
            {overview?.periodLabel ? (
              <span className="text-ink-muted font-medium"> · {overview.periodLabel}</span>
            ) : null}
          </>
        }
        actions={
          <>
            {headerCtas.map((cta) => (
              <Button
                key={cta.key}
                variant={cta.variant}
                size="sm"
                onClick={cta.onClick}
              >
                {cta.icon === 'transfer' ? (
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {cta.label}
              </Button>
            ))}
          </>
        }
      />

      {error && <Alert variant="destructive">{error}</Alert>}

      {isLoading && !overview ? (
        <div className="rounded-lg border border-hairline bg-surface-1 px-6 py-12 text-center">
          <p className="text-sm text-ink-subtle">Loading overview…</p>
        </div>
      ) : overview ? (
        <>
          {customMetrics.length > 0 && (
            <KpiCardGrid columns={4}>
              {customMetrics.map((m) => (
                <KpiCard
                  key={m.id}
                  label={m.name}
                  hint={`${m.entityType.replace('_', ' ')} · ${m.aggregation}`}
                  value={
                    m.format === 'CURRENCY'
                      ? formatMoney(m.value, currency)
                      : Number(m.value ?? 0).toLocaleString('en-IN')
                  }
                />
              ))}
            </KpiCardGrid>
          )}

          {pulseKpis.length > 0 && (
            <KpiCardGrid columns={pulseKpis.length <= 3 ? 3 : 4}>
              {pulseKpis.map((kpi) => (
                <KpiCard
                  key={kpi.key}
                  label={kpi.label}
                  hint={kpi.hint}
                  value={kpi.value}
                  tone={kpi.tone}
                  onClick={kpi.onClick}
                />
              ))}
            </KpiCardGrid>
          )}

          {/* Row 2: Action Queue + module side panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            <div className={showSidePanel ? 'lg:col-span-7 flex' : 'lg:col-span-12 flex'}>
              {isBlankWorkspace ? (
                <section className="flex w-full flex-col rounded-lg border border-hairline bg-surface-1 overflow-hidden">
                  <div className="flex items-center justify-between gap-2 border-b border-hairline px-5 py-3.5">
                    <div>
                      <h2 className="text-sm font-medium text-ink">
                        Get started
                      </h2>
                      <p className="text-xs text-ink-subtle mt-0.5">
                        Configure core operations for this workspace
                      </p>
                    </div>
                    <Badge variant="brand" dot={false}>
                      Setup
                    </Badge>
                  </div>
                  <ul className="flex-1 flex flex-col divide-y divide-hairline">
                    {setupSteps.map((item) => (
                      <li key={item.step} className="flex-1 flex">
                        <button
                          type="button"
                          onClick={item.onClick}
                          className="group flex h-full w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-surface-2 transition-colors cursor-pointer"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-xs border border-hairline bg-surface-2 text-xs font-medium tabular-nums text-ink-muted">
                              {item.step}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-ink truncate">
                                {item.title}
                              </p>
                              <p className="text-xs text-ink-subtle truncate mt-0.5">
                                {item.description}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-ink-tertiary transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : (
                <section className="flex w-full flex-col rounded-lg border border-hairline bg-surface-1 overflow-hidden">
                  <div className="flex items-center justify-between gap-2 border-b border-hairline px-5 py-3.5">
                    <div>
                      <h2 className="text-sm font-medium text-ink">
                        Requires attention
                      </h2>
                      <p className="text-xs text-ink-subtle mt-0.5">
                        Click any exception to jump straight to the action queue
                      </p>
                    </div>
                    {attentionItems.length > 0 ? (
                      <Badge variant={hasCriticalAttention ? 'destructive' : 'warning'}>
                        {openAttentionTotal} open
                      </Badge>
                    ) : (
                      <Badge variant="success">All caught up</Badge>
                    )}
                  </div>
                  {attentionItems.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
                      <p className="text-sm font-medium text-ink">
                        No open exceptions
                      </p>
                      <p className="text-xs text-ink-subtle mt-1 max-w-xs">
                        Overdue orders, collections, and other exceptions for your
                        enabled modules will surface here.
                      </p>
                    </div>
                  ) : (
                    <ul className="flex-1 max-h-[300px] overflow-y-auto divide-y divide-hairline">
                      {attentionItems.map((item) => (
                        <li key={item.key}>
                          <button
                            type="button"
                            onClick={item.onClick}
                            className="group flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-surface-2 transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 shrink-0 rounded-full',
                                  item.severity === 'critical'
                                    ? 'bg-destructive'
                                    : 'bg-warning'
                                )}
                                aria-hidden="true"
                              />
                              <span className="text-sm font-medium text-ink truncate">
                                {item.label}
                              </span>
                            </span>
                            <span className="inline-flex items-center gap-2 shrink-0">
                              <span className="text-sm font-medium tabular-nums text-ink">
                                {item.count}
                              </span>
                              <ChevronRight className="h-4 w-4 text-ink-tertiary transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>

            {showPlantSide && (
              <div className="lg:col-span-5 flex flex-col gap-3">
                {hasMod('MANUFACTURING') && (
                  <section className="rounded-lg border border-hairline bg-surface-1 px-5 py-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-medium text-ink">
                          Production orders
                        </h2>
                        <span className="text-xs text-ink-subtle tabular-nums">
                          {productionTotal} total
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          navigatePlaan({ tab: 'manufacturing', section: 'production-orders' })
                        }
                        className="text-xs font-medium text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                      >
                        View all →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <StatusCount
                        label="Released"
                        value={overview.productionOrders.released}
                        dotClass="bg-primary-hover"
                        onClick={() =>
                          navigatePlaan({
                            tab: 'manufacturing',
                            section: 'production-orders',
                            filter: { status: 'RELEASED' },
                          })
                        }
                      />
                      <StatusCount
                        label="In progress"
                        value={overview.productionOrders.inProgress}
                        dotClass="bg-warning"
                        onClick={() =>
                          navigatePlaan({
                            tab: 'manufacturing',
                            section: 'production-orders',
                            filter: { status: 'IN_PROGRESS' },
                          })
                        }
                      />
                      <StatusCount
                        label="Completed"
                        value={overview.productionOrders.completed}
                        dotClass="bg-success"
                        onClick={() =>
                          navigatePlaan({
                            tab: 'manufacturing',
                            section: 'production-orders',
                            filter: { status: 'COMPLETED' },
                          })
                        }
                      />
                      <StatusCount
                        label="Closed"
                        value={overview.productionOrders.closed}
                        dotClass="bg-ink-subtle"
                        onClick={() =>
                          navigatePlaan({
                            tab: 'manufacturing',
                            section: 'production-orders',
                            filter: { status: 'CLOSED' },
                          })
                        }
                      />
                    </div>
                  </section>
                )}

                {hasMod('MAINTENANCE') && (
                  <section className="flex-1 rounded-lg border border-hairline bg-surface-1 px-5 py-4 space-y-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-medium text-ink">
                          Equipment status
                        </h2>
                        {equipmentTotal > 0 && (
                          <span className="text-xs text-ink-subtle tabular-nums">
                            {equipmentTotal} active
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          navigatePlaan({ tab: 'maintenance', section: 'equipment' })
                        }
                        className="text-xs font-medium text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                      >
                        View all →
                      </button>
                    </div>
                    {equipmentTotal === 0 ? (
                      <div className="flex flex-1 flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-dashed border-hairline-strong bg-surface-2 px-4 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface-1 text-ink-subtle">
                            <Wrench className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink">
                              No equipment registered
                            </p>
                            <p className="text-xs text-ink-subtle mt-0.5">
                              Track machine availability &amp; breakdowns
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            navigatePlaan({
                              tab: 'maintenance',
                              section: 'equipment',
                              action: 'create',
                            })
                          }
                          className="shrink-0"
                        >
                          Register machine
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden flex gap-0.5">
                          {equipment!.breakdown > 0 && (
                            <div
                              className="h-full bg-destructive"
                              style={{
                                width: `${(equipment!.breakdown / equipmentTotal) * 100}%`,
                              }}
                            />
                          )}
                          {equipment!.operational > 0 && (
                            <div
                              className="h-full bg-success"
                              style={{
                                width: `${(equipment!.operational / equipmentTotal) * 100}%`,
                              }}
                            />
                          )}
                          {equipment!.underMaintenance > 0 && (
                            <div
                              className="h-full bg-warning"
                              style={{
                                width: `${(equipment!.underMaintenance / equipmentTotal) * 100}%`,
                              }}
                            />
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <StatusCount
                            label="Breakdown"
                            value={equipment!.breakdown}
                            dotClass="bg-destructive"
                            onClick={() =>
                              navigatePlaan({ tab: 'maintenance', section: 'work-orders' })
                            }
                          />
                          <StatusCount
                            label="Operational"
                            value={equipment!.operational}
                            dotClass="bg-success"
                            onClick={() =>
                              navigatePlaan({ tab: 'maintenance', section: 'equipment' })
                            }
                          />
                          <StatusCount
                            label="Under maint."
                            value={equipment!.underMaintenance}
                            dotClass="bg-warning"
                            onClick={() =>
                              navigatePlaan({ tab: 'maintenance', section: 'work-orders' })
                            }
                          />
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}

            {showCommercialSide && (
              <div className="lg:col-span-5 flex">
                <section className="flex w-full flex-col rounded-lg border border-hairline bg-surface-1 px-5 py-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-medium text-ink">
                        Orders &amp; collections
                      </h2>
                      <p className="text-xs text-ink-subtle mt-0.5">
                        Open exceptions across buy, sell &amp; cash
                      </p>
                    </div>
                    {(hasMod('FINANCE') || hasMod('SALES')) && (
                      <button
                        type="button"
                        onClick={() =>
                          navigatePlaan({ tab: 'finance', section: 'sales-invoices' })
                        }
                        className="text-xs font-medium text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                      >
                        Finance →
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {hasMod('PROCUREMENT') && (
                      <StatusCount
                        label="Overdue POs"
                        value={overduePoCount}
                        dotClass={overduePoCount > 0 ? 'bg-warning' : 'bg-ink-subtle'}
                        onClick={() =>
                          navigatePlaan({
                            tab: 'procurement',
                            section: 'orders',
                            filter: { status: 'ISSUED' },
                          })
                        }
                      />
                    )}
                    {hasMod('DISPATCH') && (
                      <StatusCount
                        label="Overdue dispatches"
                        value={overdueDispatchCount}
                        dotClass={
                          overdueDispatchCount > 0 ? 'bg-destructive' : 'bg-ink-subtle'
                        }
                        onClick={() => navigatePlaan({ tab: 'dispatch' })}
                      />
                    )}
                    {hasMod('FINANCE') && (
                      <StatusCount
                        label="Overdue AR"
                        value={overdueArCount}
                        dotClass={overdueArCount > 0 ? 'bg-warning' : 'bg-ink-subtle'}
                        onClick={() =>
                          navigatePlaan({ tab: 'finance', section: 'sales-invoices' })
                        }
                      />
                    )}
                    {hasMod('FINANCE') && (
                      <StatusCount
                        label="Overdue AP"
                        value={overdueApCount}
                        dotClass={overdueApCount > 0 ? 'bg-warning' : 'bg-ink-subtle'}
                        onClick={() =>
                          navigatePlaan({ tab: 'finance', section: 'purchase-invoices' })
                        }
                      />
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>

          {showFinanceChart && (
            <SalesVsPurchasesCard
              trend={overview.trend}
              metrics={overview.metrics}
              currency={currency}
            />
          )}
        </>
      ) : null}
    </ContentCanvas>
  )
}

function SeriesSummary({
  label,
  swatch,
  latest,
  prev,
  currency,
  positiveIsGood,
}: {
  label: string
  swatch: 'primary' | 'dashed'
  latest: number
  prev: number
  currency: string
  positiveIsGood: boolean
}) {
  const delta = latest - prev
  const showDelta = !(latest === 0 && prev === 0)

  return (
    <div className="flex flex-col sm:items-end">
      <div className="flex items-center gap-1.5 text-xs text-ink-subtle">
        {swatch === 'primary' ? (
          <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
        ) : (
          <span
            className="w-3 border-t-2 border-dashed border-ink-subtle"
            aria-hidden="true"
          />
        )}
        <span>{label}</span>
      </div>
      <div className="mt-0.5 flex items-baseline gap-2">
        <span className="text-sm font-medium tabular-nums text-ink">
          {formatMoney(latest, currency)}
        </span>
        {showDelta ? (
          delta === 0 ? (
            <span className="text-xs text-ink-tertiary">No change</span>
          ) : (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 text-xs font-medium tabular-nums',
                positiveIsGood
                  ? delta > 0
                    ? 'text-success'
                    : 'text-destructive'
                  : 'text-ink-subtle'
              )}
            >
              {delta > 0 ? (
                <ArrowUpRight className="h-3 w-3" />
              ) : (
                <ArrowDownRight className="h-3 w-3" />
              )}
              {delta > 0 ? '+' : '−'}
              {formatCompactAxisMoney(Math.abs(delta), currency)}
            </span>
          )
        ) : null}
      </div>
    </div>
  )
}

function SalesVsPurchasesCard({
  trend,
  metrics,
  currency,
}: {
  trend: DashboardTrendMonth[]
  metrics: DashboardOverview['metrics']
  currency: string
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  const latest = trend.length > 0 ? trend[trend.length - 1] : undefined
  const prev = trend.length > 1 ? trend[trend.length - 2] : undefined
  const latestSales = Number(latest?.salesInvoiced || 0)
  const prevSales = Number(prev?.salesInvoiced || 0)
  const latestPurchases = Number(latest?.purchasesInvoiced || 0)
  const prevPurchases = Number(prev?.purchasesInvoiced || 0)

  const sharedMax = useMemo(
    () =>
      trend.reduce(
        (max, m) =>
          Math.max(max, Number(m.salesInvoiced || 0), Number(m.purchasesInvoiced || 0)),
        0
      ),
    [trend]
  )

  const yTop = sharedMax > 0 ? niceCeiling(sharedMax * 1.12) : 10_000
  const yTicks = [yTop, yTop * 0.75, yTop * 0.5, yTop * 0.25, 0]

  const chartPoints = trend.map((month, idx) => {
    const count = trend.length
    const salesVal = Number(month.salesInvoiced || 0)
    const purchaseVal = Number(month.purchasesInvoiced || 0)
    const xPct = count <= 1 ? 50 : (idx / (count - 1)) * 100
    const salesYPct = 100 - Math.min(100, Math.max(0, (salesVal / yTop) * 100))
    const purchaseYPct = 100 - Math.min(100, Math.max(0, (purchaseVal / yTop) * 100))
    return {
      ...month,
      idx,
      salesVal,
      purchaseVal,
      xPct,
      salesYPct,
      purchaseYPct,
    }
  })

  const svgWidth = 800
  const svgHeight = 200
  const toSvgX = (xPct: number) => (xPct / 100) * svgWidth
  const toSvgY = (yPct: number) => (yPct / 100) * svgHeight

  const salesLinePoints = chartPoints
    .map((p) => `${toSvgX(p.xPct).toFixed(2)},${toSvgY(p.salesYPct).toFixed(2)}`)
    .join(' ')
  const purchasesLinePoints = chartPoints
    .map((p) => `${toSvgX(p.xPct).toFixed(2)},${toSvgY(p.purchaseYPct).toFixed(2)}`)
    .join(' ')

  const salesAreaPath =
    chartPoints.length > 0
      ? `M ${toSvgX(chartPoints[0].xPct).toFixed(2)},${svgHeight} ` +
        chartPoints
          .map((p) => `L ${toSvgX(p.xPct).toFixed(2)},${toSvgY(p.salesYPct).toFixed(2)}`)
          .join(' ') +
        ` L ${toSvgX(chartPoints[chartPoints.length - 1].xPct).toFixed(2)},${svgHeight} Z`
      : ''

  const hoveredItem =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < chartPoints.length
      ? chartPoints[hoveredIndex]
      : null

  const activePoint =
    hoveredItem ?? (chartPoints.length > 0 ? chartPoints[chartPoints.length - 1] : null)

  return (
    <section className="flex w-full flex-col justify-between rounded-lg border border-hairline bg-surface-1 px-5 py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-medium text-ink">Revenue vs. purchases</h2>
          <p className="text-xs text-ink-subtle mt-0.5">
            Monthly invoice trend · last 6 months ({currency})
          </p>
        </div>

        <div className="flex items-center gap-5">
          <SeriesSummary
            label="Revenue (Sales)"
            swatch="primary"
            latest={latestSales}
            prev={prevSales}
            currency={currency}
            positiveIsGood
          />
          <SeriesSummary
            label="Purchases"
            swatch="dashed"
            latest={latestPurchases}
            prev={prevPurchases}
            currency={currency}
            positiveIsGood={false}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-hairline rounded-md border border-hairline bg-surface-2/40 mt-3 overflow-hidden">
        {[
          {
            label: 'Sales invoiced',
            value: metrics.salesInvoiced,
            onClick: () => navigatePlaan({ tab: 'finance', section: 'sales-invoices' }),
          },
          {
            label: 'Purchases invoiced',
            value: metrics.purchasesInvoiced,
            onClick: () => navigatePlaan({ tab: 'finance', section: 'purchase-invoices' }),
          },
          {
            label: 'Customer outstanding',
            value: metrics.customerOutstanding,
            onClick: () => navigatePlaan({ tab: 'reports', reportId: 'customer-outstanding' }),
          },
          {
            label: 'Supplier outstanding',
            value: metrics.supplierOutstanding,
            onClick: () => navigatePlaan({ tab: 'reports', reportId: 'supplier-outstanding' }),
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className="flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-surface-2 transition-colors cursor-pointer"
          >
            <span className="text-xs text-ink-subtle truncate">{item.label}</span>
            <span className="text-xs font-medium tabular-nums text-ink shrink-0">
              {formatMoney(item.value, currency)}
            </span>
          </button>
        ))}
      </div>

      <div className="relative mt-4">
        <div className="flex items-stretch gap-3">
          {/* Interactive Plot Area */}
          <div
            className="relative flex-1 min-w-0"
            onMouseLeave={() => setHoveredIndex(null)}
          >
            <div className="relative h-[200px] w-full">
              {/* Dotted horizontal gridlines */}
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                {yTicks.map((tick, idx) => (
                  <div
                    key={tick}
                    className={cn(
                      'w-full border-t',
                      idx === yTicks.length - 1
                        ? 'border-hairline'
                        : 'border-dashed border-hairline'
                    )}
                  />
                ))}
              </div>

              {sharedMax === 0 && (
                <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center px-3">
                  <div className="rounded-lg border border-hairline-strong bg-surface-2 px-5 py-3.5 text-center">
                    <p className="text-sm font-medium text-ink">
                      No invoice activity yet
                    </p>
                    <p className="text-xs text-ink-subtle mt-0.5">
                      Sales revenue and purchase invoices will plot here as transactions post.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        navigatePlaan({ tab: 'finance', section: 'sales-invoices' })
                      }
                      className="mt-2.5"
                    >
                      Record invoice
                    </Button>
                  </div>
                </div>
              )}

              {/* Dual-series SVG area + dashed comparison line */}
              {chartPoints.length > 0 && (
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full overflow-visible pointer-events-none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="revenueAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {sharedMax > 0 && salesAreaPath && (
                    <path d={salesAreaPath} fill="url(#revenueAreaFill)" />
                  )}

                  {purchasesLinePoints && (
                    <polyline
                      fill="none"
                      stroke="var(--ink-tertiary)"
                      strokeWidth={1.75}
                      strokeDasharray="4 4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      points={purchasesLinePoints}
                    />
                  )}

                  {salesLinePoints && (
                    <polyline
                      fill="none"
                      stroke="var(--primary)"
                      strokeWidth={2.25}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      points={salesLinePoints}
                    />
                  )}
                </svg>
              )}

              {/* Hover vertical crosshair */}
              {hoveredItem && sharedMax > 0 && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-px border-l border-dashed border-hairline-strong"
                  style={{ left: `${hoveredItem.xPct}%` }}
                />
              )}

              {/* Circular point markers (crisp non-distorted HTML dots) */}
              {activePoint && sharedMax > 0 && (
                <>
                  <div
                    className="pointer-events-none absolute z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink-subtle bg-surface-1 transition-all duration-150"
                    style={{
                      left: `${activePoint.xPct}%`,
                      top: `${activePoint.purchaseYPct}%`,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface-1 bg-primary shadow-xs transition-all duration-150"
                    style={{
                      left: `${activePoint.xPct}%`,
                      top: `${activePoint.salesYPct}%`,
                    }}
                  />
                </>
              )}

              {/* Invisible interactive hover columns */}
              <div className="absolute inset-0 z-20 flex">
                {chartPoints.map((pt) => (
                  <div
                    key={pt.monthKey}
                    onMouseEnter={() => sharedMax > 0 && setHoveredIndex(pt.idx)}
                    className={cn(
                      'h-full flex-1',
                      sharedMax > 0 ? 'cursor-crosshair' : ''
                    )}
                  />
                ))}
              </div>

              {/* Interactive hover tooltip showing actual INR values */}
              {hoveredItem && sharedMax > 0 && (
                <div
                  className="pointer-events-none absolute top-2 z-30 min-w-[190px] rounded-lg border border-hairline-strong bg-surface-4 px-3 py-2.5 text-xs shadow-panel"
                  style={
                    hoveredItem.xPct < 55
                      ? { left: `calc(${hoveredItem.xPct}% + 14px)` }
                      : { right: `calc(${100 - hoveredItem.xPct}% + 14px)` }
                  }
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-ink">{hoveredItem.monthLabel}</span>
                    <span className="text-[11px] text-ink-tertiary">{hoveredItem.monthKey}</span>
                  </div>
                  <div className="mt-1.5 space-y-1 tabular-nums">
                    <div className="flex items-center justify-between gap-4">
                      <span className="inline-flex items-center gap-1.5 text-ink-subtle">
                        <span className="h-2 w-2 rounded-full bg-primary" />
                        Revenue
                      </span>
                      <span className="font-medium text-ink">
                        {formatMoney(hoveredItem.salesVal, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="inline-flex items-center gap-1.5 text-ink-subtle">
                        <span className="w-2.5 border-t-2 border-dashed border-ink-subtle" />
                        Purchases
                      </span>
                      <span className="font-medium text-ink">
                        {formatMoney(hoveredItem.purchaseVal, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4 border-t border-hairline pt-1">
                      <span className="text-ink-subtle">Net</span>
                      <span
                        className={cn(
                          'font-medium',
                          hoveredItem.salesVal - hoveredItem.purchaseVal >= 0
                            ? 'text-success'
                            : 'text-destructive'
                        )}
                      >
                        {hoveredItem.salesVal - hoveredItem.purchaseVal > 0 ? '+' : ''}
                        {formatMoney(hoveredItem.salesVal - hoveredItem.purchaseVal, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* X-axis labels aligned directly under points */}
            <div className="relative mt-2.5 h-4">
              {chartPoints.map((pt, idx) => {
                const isLast = idx === chartPoints.length - 1
                const alignClass =
                  idx === 0
                    ? 'translate-x-0 text-left'
                    : isLast
                      ? '-translate-x-full text-right'
                      : '-translate-x-1/2 text-center'
                return (
                  <span
                    key={pt.monthKey}
                    style={{ left: `${pt.xPct}%` }}
                    className={cn(
                      'absolute top-0 text-xs tabular-nums transition-colors whitespace-nowrap',
                      alignClass,
                      hoveredIndex === idx || (hoveredIndex === null && isLast)
                        ? 'font-medium text-ink'
                        : 'text-ink-subtle'
                    )}
                  >
                    {pt.monthLabel}
                  </span>
                )
              })}
            </div>
          </div>

          {/* Right-aligned Y-axis INR ticks */}
          <div className="flex h-[200px] flex-col justify-between text-right text-xs tabular-nums text-ink-subtle shrink-0 select-none pl-1">
            {yTicks.map((tick) => (
              <span key={tick} className="leading-none">
                {formatCompactAxisMoney(tick, currency)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function StatusCount({
  label,
  value,
  dotClass,
  onClick,
}: {
  label: string
  value: number
  dotClass: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group rounded-md border border-hairline bg-surface-2 px-3 py-2.5 text-left hover:border-hairline-strong hover:bg-surface-3 transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-1.5">
        <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotClass)} aria-hidden="true" />
        <p className="text-xs font-medium text-ink-subtle group-hover:text-ink transition-colors truncate">
          {label}
        </p>
      </div>
      <p className="text-[20px] leading-6 font-medium tracking-[-0.2px] tabular-nums mt-1 text-ink">
        {value}
      </p>
    </button>
  )
}
