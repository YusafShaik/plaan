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
 * Linear restrained filter strip — active chip uses surface-3 + hairline-strong
 * so the primary lavender CTA remains the sole chromatic focal point.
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
      className={cn('inline-flex flex-wrap items-center gap-1', className)}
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
              'h-8 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border',
              active
                ? 'bg-surface-3 border-hairline-strong text-ink'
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
