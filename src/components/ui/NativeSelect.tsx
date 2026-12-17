import {
  type SelectHTMLAttributes,
  forwardRef,
  useId,
} from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import {
  controlInput,
  controlInputDense,
  fieldChromeError,
  fieldHint,
  fieldLabel,
} from './fieldStyles'

export interface NativeSelectProps
  extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  hint?: string
  /** Dense table-row control */
  dense?: boolean
}

/**
 * Mercury native select — label outside above the control.
 * Refs: mobbin.com/screens/b201dd4d · af33850e
 */
export const NativeSelect = forwardRef<HTMLSelectElement, NativeSelectProps>(
  (
    { className, label, error, hint, dense = false, id, children, disabled, ...props },
    ref
  ) => {
    const autoId = useId()
    const selectId = id ?? autoId

    return (
      <div className={cn('w-full', className)}>
        {label ? (
          <label htmlFor={selectId} className={fieldLabel}>
            {label}
          </label>
        ) : null}
        <div className="relative flex w-full">
          <select
            ref={ref}
            id={selectId}
            disabled={disabled}
            className={cn(
              dense ? controlInputDense : controlInput,
              'appearance-none pr-8 [&_option]:bg-surface-2 [&_option]:text-ink',
              'hover:border-hairline-strong cursor-pointer',
              props.value === '' ? 'text-ink-tertiary' : 'text-ink',
              error && fieldChromeError,
              disabled && 'opacity-50 cursor-not-allowed'
            )}
            {...props}
          >
            {children}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
        </div>
        {hint && !error ? <p className={fieldHint}>{hint}</p> : null}
        {error ? <p className="mt-1.5 text-[12px] text-destructive">{error}</p> : null}
      </div>
    )
  }
)

NativeSelect.displayName = 'NativeSelect'
