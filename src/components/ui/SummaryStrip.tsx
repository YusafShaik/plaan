import type { ReactNode } from 'react'
import { HelpCircle } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface SummaryStripItem {
  label: string
  value: ReactNode
  hint?: string
  /** Hover/focus explanation clarifying scope and calculation */
  info?: string
  tone?: 'default' | 'success' | 'warning' | 'destructive' | 'info'
  onClick?: () => void
}

const toneText: Record<NonNullable<SummaryStripItem['tone']>, string> = {
  default: 'text-ink',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
  info: 'text-primary',
}

function KpiInfoTooltip({ text }: { text: string }) {
  return (
    <span
      role="note"
      tabIndex={0}
      aria-label={text}
      onClick={(e) => e.stopPropagation()}
      className="group/kpi relative inline-flex items-center text-ink-tertiary hover:text-ink focus:outline-none"
    >
      <HelpCircle className="h-3.5 w-3.5" />
      <span
        role="tooltip"
        className="pointer-events-none invisible opacity-0 group-hover/kpi:visible group-hover/kpi:opacity-100 group-focus/kpi:visible group-focus/kpi:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-1.5 z-50 w-56 rounded-lg border border-hairline-strong bg-surface-1 px-3 py-2 text-[12px] font-normal leading-snug text-ink shadow-panel"
      >
        {text}
      </span>
    </span>
  )
}

/**
 * Mercury metric strip.
 * Default (`divided`) = open non-boxed columns with subtle vertical hairlines and bottom divider.
 * Cards = Bill Pay bordered metric tiles.
 * Refs: mobbin.com/screens/aabcc897… · 868560a8… · 4ede51e2…
 */
export function SummaryStrip({
  items,
  loading = false,
  variant = 'divided',
  className,
}: {
  items: SummaryStripItem[]
  loading?: boolean
  variant?: 'default' | 'cards' | 'flush' | 'divided'
  className?: string
}) {
  if (items.length === 0) return null
  const renderValue = (item: SummaryStripItem) => loading
    ? <span aria-hidden="true" className="block h-[1em] w-20 rounded bg-surface-3" />
    : item.value

  if (variant === 'divided') {
    const wrapsGrid = items.length > 5
    return (
      <div
        aria-busy={loading || undefined}
        className={cn(
          wrapsGrid
            ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-8 gap-y-6 pb-6 border-b border-hairline/60'
            : 'grid grid-cols-2 sm:grid-flow-col sm:auto-cols-fr gap-y-4 sm:divide-x sm:divide-hairline/70 pb-5 border-b border-hairline/60',
          className
        )}
      >
        {items.map((item) => {
          const tooltipText = item.info || item.hint
          const cellClass = wrapsGrid
            ? 'min-w-0 flex flex-col justify-between'
            : 'min-w-0 sm:px-6 first:sm:pl-0'
          const inner = (
            <>
              <div className="flex items-start gap-1.5 min-w-0">
                <p className="text-[12.5px] font-medium text-ink-subtle leading-snug">
                  {item.label}
                </p>
                {tooltipText && (
                  <span className="mt-0.5 shrink-0">
                    <KpiInfoTooltip text={tooltipText} />
                  </span>
                )}
              </div>
              <p
                className={cn(
                  'mt-2.5 text-[24px] leading-none font-medium tabular-nums tracking-[-0.025em]',
                  toneText[item.tone ?? 'default']
                )}
              >
                {renderValue(item)}
              </p>
            </>
          )

          if (item.onClick && !loading) {
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={cn(cellClass, 'text-left cursor-pointer hover:opacity-80 transition-opacity')}
              >
                {inner}
              </button>
            )
          }

          return (
            <div key={item.label} className={cellClass}>
              {inner}
            </div>
          )
        })}
      </div>
    )
  }

  if (variant === 'cards' || variant === 'flush') {
    return (
      <div
        aria-busy={loading || undefined}
        className={cn(
          'grid grid-cols-2 lg:grid-cols-4',
          variant === 'cards'
            ? 'gap-3'
            : 'divide-y lg:divide-y-0 lg:divide-x divide-hairline rounded-xl border border-hairline bg-surface-1 overflow-hidden',
          className
        )}
      >
        {items.map((item) => {
          const inner = (
            <div
              className={cn(
                'text-left',
                variant === 'cards'
                  ? 'rounded-xl border border-hairline bg-surface-1 px-5 py-4'
                  : 'px-5 py-4'
              )}
            >
              <p
                className={cn(
                  'text-[24px] leading-none font-normal tabular-nums tracking-[-0.025em] truncate',
                  toneText[item.tone ?? 'default']
                )}
              >
                {renderValue(item)}
              </p>
              <p className="mt-2.5 text-[13px] font-medium text-ink truncate">
                {item.label}
              </p>
              {item.hint && (
                <p className="mt-1 text-[12px] text-ink-tertiary truncate">{item.hint}</p>
              )}
            </div>
          )

          if (item.onClick && !loading) {
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="hover:opacity-90 transition-opacity cursor-pointer text-left"
              >
                {inner}
              </button>
            )
          }

          return <div key={item.label}>{inner}</div>
        })}
      </div>
    )
  }

  /* Mercury Transactions: crisp label (+ optional info popover) -> clean tabular value */
  return (
    <div aria-busy={loading || undefined} className={cn('flex flex-wrap items-start gap-x-10 gap-y-3', className)}>
      {items.map((item) => {
        const block = (
          <div className="min-w-[6.5rem]">
            <div className="flex items-center gap-1">
              <p className="text-[12.5px] font-medium text-ink-subtle leading-none">
                {item.label}
              </p>
              {item.info && <KpiInfoTooltip text={item.info} />}
            </div>
            <p
              className={cn(
                'mt-2 text-[20px] leading-none font-normal tabular-nums tracking-[-0.02em]',
                toneText[item.tone ?? 'default']
              )}
            >
              {renderValue(item)}
            </p>
            {item.hint && (
              <p className="mt-1.5 text-[11.5px] text-ink-tertiary">{item.hint}</p>
            )}
          </div>
        )

        if (item.onClick && !loading) {
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="text-left cursor-pointer hover:opacity-80"
            >
              {block}
            </button>
          )
        }

        return <div key={item.label}>{block}</div>
      })}
    </div>
  )
}
