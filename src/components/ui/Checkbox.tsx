import { type InputHTMLAttributes, forwardRef, useId } from 'react'
import { Check } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  label?: string
  size?: 'sm' | 'md'
}

/** Mercury: soft-square checkbox, indigo when checked */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, size = 'md', disabled, id, ...props }, ref) => {
    const autoId = useId()
    const inputId = id ?? autoId
    const box = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'
    const icon = size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3'
    return (
      <label
        htmlFor={inputId}
        className={cn(
          'inline-flex items-center gap-2 cursor-pointer select-none',
          disabled && 'opacity-50 cursor-not-allowed',
          className
        )}
      >
        <span className={cn('relative inline-flex shrink-0', box)}>
          <input
            ref={ref}
            id={inputId}
            type="checkbox"
            disabled={disabled}
            className="peer absolute inset-0 z-10 opacity-0 cursor-pointer disabled:cursor-not-allowed"
            {...props}
          />
          <span
            className={cn(
              'pointer-events-none flex h-full w-full items-center justify-center rounded border border-hairline-strong bg-surface-1 transition-colors',
              'peer-focus-visible:ring-2 peer-focus-visible:ring-primary/30',
              'peer-checked:border-primary peer-checked:bg-primary'
            )}
            aria-hidden
          />
          <Check
            className={cn(
              'pointer-events-none absolute inset-0 m-auto text-white opacity-0 transition-opacity peer-checked:opacity-100',
              icon
            )}
            strokeWidth={3}
            aria-hidden
          />
        </span>
        {label && <span className="text-sm text-ink">{label}</span>}
      </label>
    )
  }
)

Checkbox.displayName = 'Checkbox'
