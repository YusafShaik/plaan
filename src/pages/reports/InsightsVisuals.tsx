import { useState, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from '../../lib/cn'
import { formatMoney, getCurrencySymbol } from '../../lib/format'
import type { DashboardTrendMonth } from '../../types/dashboard'

export interface InsightDrillLink {
  label: string
  onClick: () => void
}

export interface InsightCardProps {
  title: string
  subtitle?: string
  metric: ReactNode
  badge?: ReactNode
  children: ReactNode
  links: InsightDrillLink[]
  className?: string
}

/**
 * Two-plane Linear Insights card: surface-1 shell + recessed plot well + drill-down pills.
 */
export function InsightCard({
  title,
  subtitle,
  metric,
  badge,
  children,
  links,
  className,
}: InsightCardProps) {
  return (
    <section
      className={cn(
        'flex flex-col justify-between rounded-lg border border-hairline bg-surface-1 p-4 transition-colors hover:border-hairline-strong shadow-xs',
        className
      )}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[13px] font-medium text-ink truncate">{title}</h2>
            {subtitle && (
              <p className="text-xs text-ink-subtle truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>

        <div className="text-xl font-semibold tracking-[-0.02em] tabular-nums text-ink">
          {metric}
        </div>

        <div className="rounded-md border border-hairline bg-surface-2 dark:bg-canvas/75 p-3">
          {children}
        </div>
      </div>

      {links.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {links.map((link) => (
            <button
              key={link.label}
              type="button"
              onClick={link.onClick}
              className="group inline-flex h-6 items-center gap-1 rounded-sm border border-hairline bg-surface-2 px-2 text-[11px] font-medium text-ink-muted hover:border-hairline-strong hover:text-ink transition-colors cursor-pointer"
            >
              <span>{link.label}</span>
              <ArrowRight className="h-2.5 w-2.5 text-ink-tertiary group-hover:text-ink group-hover:translate-x-0.5 transition-all" />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function compactMoney(value: number, currency: string) {
  const sym = getCurrencySymbol(currency)
  if (value <= 0) return `${sym}0`
  if (value >= 1_000_000) return `${sym}${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${sym}${Math.round(value / 1_000)}K`
  return `${sym}${Math.round(value)}`
}

function defaultMonths(): DashboardTrendMonth[] {
  const now = new Date()
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
    return {
      monthKey: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      monthLabel: d.toLocaleDateString('en-US', { month: 'short' }),
      salesInvoiced: 0,
      purchasesInvoiced: 0,
    }
  })
}

/** Pure-SVG 6-month Sales vs Purchases grouped bars inside an inset plot well. */
export function InsetGroupedBars({
  trend,
  currency,
}: {
  trend: DashboardTrendMonth[]
  currency: string
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)
  const months = trend.length > 0 ? trend.slice(-6) : defaultMonths()

  const maxVal = months.reduce(
    (max, m) => Math.max(max, Number(m.salesInvoiced || 0), Number(m.purchasesInvoiced || 0)),
    0
  )
  const ceil = maxVal > 0 ? maxVal * 1.15 : 100
  const hovered = hoveredIdx !== null ? months[hoveredIdx] : null

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[11px] text-ink-subtle min-h-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-ink-muted" />
            Sales
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-primary" />
            Purchases
          </span>
        </div>
        {hovered ? (
          <span className="font-mono tabular-nums text-ink">
            {hovered.monthLabel}: {formatMoney(hovered.salesInvoiced, currency, 0)} /{' '}
            {formatMoney(hovered.purchasesInvoiced, currency, 0)}
          </span>
        ) : (
          <span className="font-mono tabular-nums text-ink-tertiary">
            {maxVal > 0 ? `Peak ${compactMoney(maxVal, currency)}` : '0 activity this period'}
          </span>
        )}
      </div>

      <svg
        viewBox="0 0 420 96"
        className="w-full h-[96px] overflow-visible select-none"
        role="img"
        aria-label="Six month sales and purchases trend"
      >
        {[12, 44, 76].map((y, idx) => (
          <line
            key={y}
            x1="0"
            y1={y}
            x2="420"
            y2={y}
            stroke="currentColor"
            strokeDasharray={idx < 2 ? '3 3' : undefined}
            className={idx < 2 ? 'text-hairline' : 'text-hairline-strong'}
            strokeWidth="1"
          />
        ))}

        {months.map((m, idx) => {
          const slotW = 420 / months.length
          const cx = idx * slotW + slotW / 2
          const salesH = maxVal > 0 ? Math.max(2, (Number(m.salesInvoiced || 0) / ceil) * 64) : 2
          const purchH =
            maxVal > 0 ? Math.max(2, (Number(m.purchasesInvoiced || 0) / ceil) * 64) : 2
          const isHovered = hoveredIdx === idx

          return (
            <g
              key={m.monthKey}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-default"
            >
              <rect
                x={idx * slotW + 4}
                y={4}
                width={slotW - 8}
                height={76}
                rx={4}
                className={cn(
                  'transition-opacity fill-surface-3',
                  isHovered ? 'opacity-60' : 'opacity-0'
                )}
              />
              <rect
                x={cx - 11}
                y={76 - salesH}
                width={9}
                height={salesH}
                rx={2}
                className={maxVal > 0 ? 'fill-ink-muted' : 'fill-hairline-strong'}
              />
              <rect
                x={cx + 2}
                y={76 - purchH}
                width={9}
                height={purchH}
                rx={2}
                className={maxVal > 0 ? 'fill-primary' : 'fill-hairline'}
              />
              <text
                x={cx}
                y={92}
                textAnchor="middle"
                className="fill-ink-tertiary text-[10px] font-mono"
              >
                {m.monthLabel}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export interface TrackSegment {
  label: string
  value: number
  displayValue?: string
  barClass: string
  dotClass: string
}

/** Proportional multi-segment horizontal bar + compact tabular legend. */
export function SegmentedTrack({
  segments,
  emptyLabel = 'No records in this view',
}: {
  segments: TrackSegment[]
  emptyLabel?: string
}) {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0)

  return (
    <div className="space-y-2.5">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-3 gap-0.5">
        {total === 0 ? (
          <div className="h-full w-full bg-surface-3" />
        ) : (
          segments
            .filter((s) => s.value > 0)
            .map((seg) => (
              <div
                key={seg.label}
                className={cn('h-full rounded-full transition-all', seg.barClass)}
                style={{ width: `${Math.max(4, (seg.value / total) * 100)}%` }}
                title={`${seg.label}: ${seg.displayValue ?? seg.value}`}
              />
            ))
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {segments.map((seg) => (
            <span key={seg.label} className="inline-flex items-center gap-1.5 text-ink-subtle">
              <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', seg.dotClass)} />
              <span>{seg.label}</span>
              <span className="font-mono text-ink-muted tabular-nums">
                {seg.displayValue ?? seg.value}
              </span>
            </span>
          ))}
        </div>
        {total === 0 && (
          <span className="font-mono text-[10px] text-ink-tertiary">{emptyLabel}</span>
        )}
      </div>
    </div>
  )
}
