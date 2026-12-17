import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ListFilter } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface FilterToolbarOption {
  id: string
  label: string
}

export interface FilterToolbarProps {
  options: FilterToolbarOption[]
  value: string
  onChange: (id: string) => void
  label?: string
  className?: string
}

/**
 * Mercury dropdown filter trigger (Saved views / Date / Amount style).
 * Soft 8px button + clean popover menu instead of Linear status pill strips.
 * @see https://mobbin.com/screens/868560a8-9acb-41d7-9708-82730b1257ad
 */
export function FilterToolbar({
  options,
  value,
  onChange,
  label = 'Filter',
  className,
}: FilterToolbarProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onPointerDown)
    }
  }, [open])

  const selected = options.find((opt) => opt.id === value) ?? options[0]
  const isFiltered = Boolean(value) && value !== (options[0]?.id ?? '')

  return (
    <div ref={rootRef} className={cn('relative inline-block', className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-medium transition-colors cursor-pointer',
          isFiltered
            ? 'border-transparent bg-primary-soft text-primary'
            : 'border-hairline bg-surface-1 text-ink-subtle hover:border-hairline-strong hover:bg-surface-2 hover:text-ink'
        )}
      >
        <ListFilter className="h-3.5 w-3.5 shrink-0 stroke-[1.75]" aria-hidden />
        <span className="truncate">
          {isFiltered && selected ? `${label}: ${selected.label}` : label}
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 transition-transform duration-150',
            open && 'rotate-180'
          )}
          aria-hidden
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={label}
          className="absolute left-0 top-full z-40 mt-1.5 max-h-72 min-w-[200px] max-w-[300px] overflow-y-auto rounded-lg border border-hairline bg-surface-1 py-1 shadow-panel"
        >
          {options.map((opt) => {
            const active = opt.id === value
            return (
              <li key={opt.id || 'all'}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(opt.id)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[13px] transition-colors cursor-pointer',
                    active
                      ? 'bg-surface-2 font-medium text-ink'
                      : 'text-ink-subtle hover:bg-surface-2/70 hover:text-ink'
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={2} />
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
