import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface TabItem {
  id: string
  label: string
  /** Muted count after the label */
  count?: ReactNode
}

interface TabsProps {
  items: TabItem[]
  value: string
  onChange: (id: string) => void
  className?: string
}

/**
 * Mercury sub-tabs (Bill Pay / Payments style):
 * clean inline labels over a light full-width hairline with a crisp 1.5px active underline.
 * @see https://mobbin.com/screens/74fb1222-9a02-416c-b7fd-bb736482ac39
 * @see https://mobbin.com/screens/351a9ec6-0bc3-46a6-9f0b-838504d70c86
 */
export function UnderlineTabs({
  items,
  value,
  onChange,
  className,
}: TabsProps) {
  return (
    <div
      role="tablist"
      className={cn(
        'flex w-full items-center gap-6 border-b border-hairline/60',
        className
      )}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative -mb-px inline-flex shrink-0 flex-col items-stretch px-0 py-0',
              'bg-transparent border-0 text-[13.5px] leading-5 font-medium transition-colors cursor-pointer',
              active ? 'text-ink' : 'text-ink-tertiary hover:text-ink'
            )}
          >
            <span className="inline-flex items-center gap-1.5 pb-2">
              <span>{item.label}</span>
              {item.count != null && item.count !== '' && (
                <span
                  className={cn(
                    'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded px-1 text-[11px] font-medium tabular-nums',
                    active
                      ? 'bg-surface-2 text-ink-subtle'
                      : 'bg-surface-2/70 text-ink-tertiary'
                  )}
                >
                  {item.count}
                </span>
              )}
            </span>
            <span
              aria-hidden
              className={cn(
                'h-[1.5px] w-full transition-colors',
                active ? 'bg-primary' : 'bg-transparent'
              )}
            />
          </button>
        )
      })}
    </div>
  )
}

/**
 * Outline / soft filter tabs — not page section tabs.
 */
export function PillTabs({
  items,
  value,
  onChange,
  className,
}: TabsProps) {
  return (
    <div
      role="tablist"
      className={cn('flex flex-wrap items-center gap-2', className)}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5',
              'text-[13px] font-medium leading-5 transition-colors cursor-pointer',
              active
                ? 'border border-transparent bg-primary-soft text-ink'
                : 'border border-hairline bg-surface-1 text-ink-subtle hover:bg-surface-2 hover:text-ink'
            )}
          >
            <span>{item.label}</span>
            {item.count != null && item.count !== '' && (
              <span className="text-[12px] font-medium tabular-nums text-ink-tertiary">
                {item.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
