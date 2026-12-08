import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface SummaryStripItem {
  label: string
  value: ReactNode
  hint?: string
  tone?: 'default' | 'success' | 'warning' | 'destructive' | 'info'
  onClick?: () => void
}

const toneText: Record<NonNullable<SummaryStripItem['tone']>, string> = {
  default: 'text-ink',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
  info: 'text-primary-hover',
}

/**
 * Compact single-row metric strip (`default`) or flush 4-column hairline-divided
 * KPI header (`flush`) that docks cleanly above data tables.
 */
export function SummaryStrip({
  items,
  variant = 'default',
  className,
}: {
  items: SummaryStripItem[]
  variant?: 'default' | 'cards' | 'flush'
  className?: string
}) {
  if (items.length === 0) return null

  if (variant === 'cards' || variant === 'flush') {
    return (
      <div
        className={cn(
          'grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-hairline bg-surface-1 overflow-hidden',
          variant === 'cards'
            ? 'rounded-lg border border-hairline'
            : 'rounded-t-lg border-b border-hairline',
          className
        )}
      >
        {items.map((item) => {
          const inner = (
            <div className="px-4 py-3 text-left">
              <p className="text-xs font-medium text-ink-subtle truncate">{item.label}</p>
              <p
                className={cn(
                  'mt-1 text-[20px] leading-tight font-semibold tabular-nums tracking-[-0.4px] truncate',
                  toneText[item.tone ?? 'default']
                )}
              >
                {item.value}
              </p>
              {item.hint && (
                <p className="mt-0.5 text-xs text-ink-tertiary truncate">{item.hint}</p>
              )}
            </div>
          )

          if (item.onClick) {
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="hover:bg-surface-2/70 transition-colors cursor-pointer text-left"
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

  return (
    <div
      className={cn(
        'flex flex-wrap items-center divide-x divide-hairline rounded-lg border border-hairline bg-surface-1 min-h-10 overflow-hidden',
        className
      )}
    >
      {items.map((item) => {
        const inner = (
          <div className="flex items-center gap-2 px-3.5 py-2">
            <span className="text-xs text-ink-subtle whitespace-nowrap">
              {item.label}
            </span>
            <span
              className={cn(
                'text-sm font-medium tabular-nums whitespace-nowrap',
                toneText[item.tone ?? 'default']
              )}
            >
              {item.value}
            </span>
          </div>
        )

        if (item.onClick) {
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="hover:bg-surface-2 transition-colors cursor-pointer text-left"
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
