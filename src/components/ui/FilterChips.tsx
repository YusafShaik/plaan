import { cn } from '../../lib/cn'

export interface FilterChipOption {
  id: string
  label: string
}

export interface FilterChipsProps {
  options: FilterChipOption[]
  value: string
  onChange: (id: string) => void
  ariaLabel?: string
  className?: string
}

/**
 * Mercury filter chips — active uses primary-soft indigo wash; inactive soft outline.
 */
export function FilterChips({
  options,
  value,
  onChange,
  ariaLabel = 'Filter',
  className,
}: FilterChipsProps) {
  return (
    <div
      className={cn('inline-flex flex-wrap items-center gap-1.5', className)}
      role="group"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const active = value === opt.id
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            className={cn(
              'h-8 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border',
              active
                ? 'bg-primary-soft border-transparent text-ink'
                : 'bg-surface-1 border-hairline text-ink-subtle hover:bg-surface-2 hover:text-ink'
            )}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
