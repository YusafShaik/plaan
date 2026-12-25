import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, Check, ChevronDown, LineChart, Receipt, Table2 } from 'lucide-react'
import { cn } from '../../lib/cn'
import { formatMoney, getCurrencySymbol } from '../../lib/format'
import { navigatePlaan, type PlaanNavigateDetail } from '../../lib/navigate'
import { dashboardService } from '../../services/dashboardService'
import type { DashboardInvoiceDay, DashboardMetrics, DashboardOverview } from '../../types/dashboard'

const RANGES = [
  { label: 'Last 7 days', days: 7 },
  { label: 'Last 30 days', days: 30 },
  { label: 'Last 90 days', days: 90 },
  { label: 'Last 365 days', days: 365 },
  { label: 'Week to date', period: 'week' },
  { label: 'Month to date', period: 'month' },
  { label: 'Quarter to date', period: 'quarter' },
  { label: 'Year to date', period: 'year' },
] as const

const TABLE_ROWS: { key: keyof DashboardMetrics; label: string; target: PlaanNavigateDetail }[] = [
  { key: 'salesInvoiced', label: 'Sales invoiced', target: { tab: 'finance', section: 'sales-invoices' } },
  { key: 'purchasesInvoiced', label: 'Purchases invoiced', target: { tab: 'finance', section: 'purchase-invoices' } },
  { key: 'customerOutstanding', label: 'Customer outstanding', target: { tab: 'reports', reportId: 'customer-outstanding' } },
  { key: 'supplierOutstanding', label: 'Supplier outstanding', target: { tab: 'reports', reportId: 'supplier-outstanding' } },
]

const DAY_MS = 86_400_000
const PLOT_WIDTH = 500
const PLOT_HEIGHT = 150
const shortDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' })
const compactAmount = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

function startOfRange(end: Date, range: (typeof RANGES)[number]) {
  if ('days' in range) return new Date(end.getTime() - (range.days - 1) * DAY_MS)
  if (range.period === 'week') return new Date(end.getTime() - ((end.getUTCDay() + 6) % 7) * DAY_MS)

  const month = end.getUTCMonth()
  const firstMonth = range.period === 'year' ? 0 : range.period === 'quarter' ? month - month % 3 : month
  return new Date(Date.UTC(end.getUTCFullYear(), firstMonth, 1))
}

function buildSeries(activity: DashboardInvoiceDay[], endDate: string, range: (typeof RANGES)[number]) {
  const end = new Date(endDate + 'T00:00:00Z')
  const start = startOfRange(end, range)
  const byDate = new Map(activity.map((day) => [day.date, day]))
  let sales = 0
  let purchases = 0
  const days = []
  for (let time = start.getTime(); time <= end.getTime(); time += DAY_MS) {
    const entry = byDate.get(new Date(time).toISOString().slice(0, 10))
    const dailySales = Number(entry?.salesInvoiced ?? 0)
    const dailyPurchases = Number(entry?.purchasesInvoiced ?? 0)
    sales += dailySales
    purchases += dailyPurchases
    days.push({ time, sales, dailySales, dailyPurchases })
  }
  const min = Math.min(0, ...days.map((day) => day.sales))
  const max = Math.max(0, ...days.map((day) => day.sales))
  const points = days.map((day, index) => ({
    ...day,
    x: days.length === 1 ? PLOT_WIDTH / 2 : PLOT_WIDTH * index / (days.length - 1),
    y: PLOT_HEIGHT * (0.79 - 0.65 * (day.sales - min) / (max - min || 1)),
  }))
  return { points, sales, purchases }
}

function plotPath(points: { x: number; y: number }[]) {
  const first = points[0]
  if (!first) return ''
  if (points.length === 1) return `M 0 ${first.y} H ${PLOT_WIDTH}`
  return points.slice(1).reduce((path, next, index) => {
    const prev = points[index]
    const mid = (prev.x + next.x) / 2
    return `${path} C ${mid} ${prev.y}, ${mid} ${next.y}, ${next.x} ${next.y}`
  }, `M ${first.x} ${first.y}`)
}

function RangeMenu({ range, onChange }: { range: number; onChange: (index: number) => void }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const items = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (open) items.current?.querySelectorAll('button')[range]?.focus()
  }, [open, range])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      close()
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    if (!open) {
      setOpen(true)
      return
    }
    const buttons = Array.from(items.current?.querySelectorAll('button') ?? [])
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
    buttons[next]?.focus()
  }

  return (
    <div className="relative min-w-0" onKeyDown={handleKeys} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className="-ml-1.5 inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
      >
        {RANGES[range].label}
        <ChevronDown className="size-3.5 shrink-0" />
      </button>
      {open && (
        <div ref={items} id={id} role="menu" aria-label="Date range" className="absolute top-full left-0 z-30 mt-1 w-44 max-h-[min(17rem,42vh)] overflow-auto rounded-lg border border-hairline bg-surface-1 p-1 shadow-panel">
          {RANGES.map(({ label }, index) => (
            <button
              key={label}
              type="button"
              role="menuitemradio"
              aria-checked={range === index}
              tabIndex={-1}
              onClick={() => {
                onChange(index)
                close()
              }}
              className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-surface-2 focus:bg-surface-2 focus:outline-none cursor-pointer"
            >
              {label}
              {range === index && <Check className="size-3.5 text-primary" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function InvoiceTotals({ sales, purchases, currency, daily }: { sales: number; purchases: number; currency: string; daily: boolean }) {
  const format = (amount: number) => {
    if (!daily && Math.abs(amount) >= 1000) {
      return `${amount < 0 ? '−' : ''}${getCurrencySymbol(currency)}${compactAmount.format(Math.abs(amount))}`
    }
    return formatMoney(amount, currency, daily ? 2 : 0)
  }
  const showBoth = !daily || (!sales && !purchases)
  return (
    <div className="ml-auto flex min-w-0 items-center gap-x-2.5 whitespace-nowrap tabular-nums">
      {(showBoth || sales !== 0) && <span className="inline-flex min-w-0 items-center gap-1" title={`Sales invoiced: ${formatMoney(sales, currency)}`}>
        <ArrowUpRight className="size-3.5 shrink-0 text-success" aria-label="Sales invoiced" />
        <span className="truncate">{format(sales)}</span>
      </span>}
      {(showBoth || purchases !== 0) && <span className="inline-flex min-w-0 items-center gap-1" title={`Purchases invoiced: ${formatMoney(purchases, currency)}`}>
        <ArrowDownRight className="size-3.5 shrink-0 text-destructive" aria-label="Purchases invoiced" />
        <span className="truncate">{purchases > 0 ? '−' : ''}{format(purchases)}</span>
      </span>}
    </div>
  )
}

export function SalesInvoicedCard({ overview, currency }: { overview: DashboardOverview; currency: string }) {
  const [view, setView] = useState<'graph' | 'table'>('graph')
  const [range, setRange] = useState(1)
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const [legacyActivity, setLegacyActivity] = useState<{ date: string; days: DashboardInvoiceDay[] | null }>()
  const gradientId = useId()
  const { invoiceActivity, periodTo, periodLabel, metrics } = overview

  useEffect(() => {
    if (invoiceActivity) return
    let cancelled = false
    dashboardService.getInvoiceActivity(periodTo).then(
      (days) => { if (!cancelled) setLegacyActivity({ date: periodTo, days }) },
      () => { if (!cancelled) setLegacyActivity({ date: periodTo, days: null }) },
    )
    return () => {
      cancelled = true
    }
  }, [invoiceActivity, periodTo])

  const activity = invoiceActivity ?? (legacyActivity?.date === periodTo ? legacyActivity.days : undefined)
  const series = useMemo(() => activity && buildSeries(activity, periodTo, RANGES[range]), [activity, periodTo, range])
  const points = series?.points
  const active = activeIndex === null ? undefined : points?.[activeIndex]
  const amount = view === 'table' ? metrics.salesInvoiced : active?.sales ?? series?.sales
  const formatted = amount === undefined ? '—' : formatMoney(amount, currency)
  const [whole, decimals] = formatted.split('.')
  const line = points ? plotPath(points) : ''
  const tickCount = Math.min(5, Math.max(0, (points?.length ?? 0) - 2))
  const tickIndexes = Array.from({ length: tickCount }, (_, i) =>
    Math.round((i + 1) * ((points?.length ?? 1) - 1) / (tickCount + 1))
  )

  function scrub(event: PointerEvent<HTMLDivElement>) {
    if (!points) return
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const fraction = Math.min(1, Math.max(0, (event.clientX - left) / width))
    setActiveIndex(Math.round(fraction * (points.length - 1)))
  }

  function scrubKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!points || !['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape'].includes(event.key)) return
    event.preventDefault()
    const last = points.length - 1
    const current = activeIndex ?? last
    const delta = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 1
    setActiveIndex(event.key === 'Escape' ? null : event.key === 'Home' ? 0 : event.key === 'End' ? last
      : Math.max(0, Math.min(last, current + delta)))
  }

  return (
    <div data-sales-invoiced className="@container relative flex h-[320px] min-w-0 flex-col rounded-[14px] border border-hairline bg-surface-1 shadow-xs">
      <div className="relative px-4 pt-5 @sm:px-6">
        <div className="flex min-h-7 items-center gap-2 pr-20">
          <p className="text-[14px] font-medium text-ink">Sales invoiced</p>
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary" aria-hidden="true">
            <Receipt className="size-3.5" />
          </span>
        </div>
        <div role="group" aria-label="Chart view" className="absolute top-5 right-4 inline-flex rounded-lg border border-hairline bg-surface-2 @sm:right-6">
          {([{ id: 'graph', label: 'Graph view', Icon: LineChart }, { id: 'table', label: 'Data view', Icon: Table2 }] as const).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setView(id)
                setActiveIndex(null)
              }}
              aria-label={label}
              aria-pressed={view === id}
              className={cn(
                'flex h-8 w-9 items-center justify-center rounded-[7px] border border-transparent cursor-pointer transition-colors motion-reduce:transition-none focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-primary',
                view === id ? 'border-hairline bg-surface-1 text-primary shadow-xs' : 'text-ink-tertiary hover:text-ink'
              )}
            >
              <Icon className="size-4" strokeWidth={1.7} />
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label={`Open sales invoices, ${formatted}`}
          onClick={() => navigatePlaan(TABLE_ROWS[0].target)}
          className="mt-1 flex h-10 max-w-full items-start rounded text-left text-[28px] leading-9 tracking-[-0.03em] tabular-nums text-ink @sm:text-[30px] cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
        >
          <span className="truncate">{whole}</span>{decimals && <span className="text-[0.7em] leading-[1.45]">.{decimals}</span>}
        </button>
      </div>

      {view === 'table' ? (
        <div className="mt-2 flex min-h-0 flex-1 flex-col border-t border-hairline">
          <dl className="flex-1 space-y-0.5 px-4 py-3 @sm:px-6">
            {TABLE_ROWS.map(({ key, label, target }) => (
              <div key={key} className="flex items-baseline justify-between gap-2 py-0.5 text-[13px]">
                <dt className="min-w-0">
                  <button type="button" className="text-left text-ink-subtle hover:text-ink hover:underline cursor-pointer" onClick={() => navigatePlaan(target)}>{label}</button>
                </dt>
                <dd className="shrink-0 tabular-nums text-ink">{formatMoney(metrics[key], currency)}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-hairline px-4 py-3 text-xs leading-snug text-ink-tertiary @sm:px-6">
            Sales and purchases include posted invoices for {periodLabel || 'the current month'}. Outstanding amounts include unpaid invoices across all periods.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-1 flex h-8 shrink-0 items-center justify-between gap-x-2 px-4 text-[13px] text-ink-subtle @sm:px-6">
            {active ? <time className="shrink-0 whitespace-nowrap" dateTime={new Date(active.time).toISOString().slice(0, 10)}>{fullDate.format(active.time)}</time>
              : <RangeMenu range={range} onChange={(index) => {
                setRange(index)
                setActiveIndex(null)
              }} />}
            {series && <InvoiceTotals sales={active?.dailySales ?? series.sales} purchases={active?.dailyPurchases ?? series.purchases} currency={currency} daily={!!active} />}
          </div>
          {points?.length ? (
            <>
              <div
                role="slider"
                aria-label="Sales invoiced by date"
                aria-valuemin={0}
                aria-valuemax={points.length - 1}
                aria-valuenow={activeIndex ?? points.length - 1}
                aria-valuetext={`${fullDate.format((active ?? points[points.length - 1]).time)}, ${formatted}`}
                tabIndex={0}
                className="relative mt-2 min-h-0 flex-1 touch-pan-y cursor-crosshair focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                onPointerMove={scrub}
                onPointerDown={scrub}
                onPointerLeave={(event) => {
                  if (event.pointerType !== 'touch') setActiveIndex(null)
                }}
                onPointerCancel={() => setActiveIndex(null)}
                onKeyDown={scrubKeys}
                onBlur={() => setActiveIndex(null)}
              >
                <svg aria-hidden="true" viewBox={`0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full text-primary">
                  <defs>
                    <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x2="0" y2={PLOT_HEIGHT}>
                      <stop stopColor="currentColor" stopOpacity=".2" />
                      <stop offset="100%" stopColor="currentColor" stopOpacity=".035" />
                    </linearGradient>
                  </defs>
                  <path d={`${line} L ${PLOT_WIDTH} ${PLOT_HEIGHT} H 0 Z`} fill={`url(#${gradientId})`} />
                  <path d={line} fill="none" stroke="currentColor" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
                </svg>
                {active && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 w-px bg-primary/60"
                    style={{ left: `clamp(4px, ${active.x / PLOT_WIDTH * 100}%, calc(100% - 4px))`, top: `${active.y / PLOT_HEIGHT * 100}%` }}
                  >
                    <span className="absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary bg-surface-1" />
                  </div>
                )}
              </div>
              <div aria-hidden="true" className="relative h-8 shrink-0 border-t border-hairline/60 text-[11px] text-ink-tertiary">
                {tickIndexes.map((index, i) => (
                  <span key={index} className={cn('absolute top-2 -translate-x-1/2 whitespace-nowrap', (i === 1 || i === 3) && 'hidden @xs:block')} style={{ left: `${points[index].x / PLOT_WIDTH * 100}%` }}>
                    {shortDate.format(points[index].time)}
                  </span>
                ))}
                {!tickCount && <span className="absolute inset-x-0 top-2 text-center">{shortDate.format(points[0].time)}</span>}
              </div>
            </>
          ) : (
            <p role="status" className="m-auto px-4 text-center text-xs text-ink-tertiary">
              {activity === null ? 'Invoice history is unavailable.' : 'Loading invoice history…'}
            </p>
          )}
        </>
      )}
    </div>
  )
}
