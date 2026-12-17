import { type ButtonHTMLAttributes, forwardRef } from 'react'
import { cn } from '../../lib/cn'

export interface SwitchProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  checked?: boolean
  onCheckedChange?: (checked: boolean) => void
  label?: string
}

/** Mercury: track soft / indigo when on; circular thumb */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  (
    {
      className,
      checked = false,
      onCheckedChange,
      label,
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange?.(!checked)}
        className={cn(
          'inline-flex items-center gap-2 cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed',
          className
        )}
        {...props}
      >
        <span
          className={cn(
            'relative h-5 w-9 rounded-full transition-colors duration-150',
            checked ? 'bg-primary' : 'bg-surface-3'
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150',
              checked && 'translate-x-4'
            )}
          />
        </span>
        {label && <span className="text-sm text-ink">{label}</span>}
      </button>
    )
  }
)

Switch.displayName = 'Switch'
