import {
  type SelectHTMLAttributes,
  forwardRef,
  useId,
} from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import {
  fieldChrome,
  fieldChromeError,
  fieldChromeIdle,
} from './fieldStyles'

export interface NativeSelectProps
  extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  hint?: string
  /** Dense table-row control */
  dense?: boolean
}

export const NativeSelect = forwardRef<HTMLSelectElement, NativeSelectProps>(
  (
    { className, label, error, hint, dense = false, id, children, disabled, ...props },
    ref
  ) => {
    const autoId = useId()
    const selectId = id ?? autoId

    if (!label) {
      return (
        <div className={cn('relative inline-flex w-full', className)}>
          <select
            ref={ref}
            id={selectId}
            disabled={disabled}
            className={cn(
              dense ? 'h-9 text-sm' : 'h-8 text-[13px]',
              'w-full rounded-md border border-hairline bg-surface-1 pl-3 pr-8 [&_option]:bg-surface-2 [&_option]:text-ink',
              props.value === ''
                ? 'font-normal text-ink-tertiary'
                : 'font-normal text-ink',
              'hover:border-hairline-strong focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25',
              'cursor-pointer appearance-none disabled:opacity-50 disabled:cursor-not-allowed',
              error && 'border-destructive ring-2 ring-destructive/25'
            )}
            {...props}
          >
            {children}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
        </div>
      )
    }

    if (dense) {
      return (
        <div className={cn('w-full', className)}>
          <label
            htmlFor={selectId}
            className="mb-1 block text-xs font-medium text-ink-subtle"
          >
            {label}
          </label>
          <div className="relative flex w-full">
            <select
              ref={ref}
              id={selectId}
              disabled={disabled}
              className={cn(
                'h-9 w-full rounded-md border border-hairline bg-surface-1 pl-3 pr-8 text-sm [&_option]:bg-surface-2 [&_option]:text-ink',
                props.value === ''
                  ? 'font-normal text-ink-tertiary'
                  : 'font-normal text-ink',
                'hover:border-hairline-strong focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25',
                'cursor-pointer appearance-none disabled:opacity-50 disabled:cursor-not-allowed',
                error && 'border-destructive ring-2 ring-destructive/25'
              )}
              {...props}
            >
              {children}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          </div>
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
        </div>
      )
    }

    return (
      <div className={cn('w-full', className)}>
        <div
          className={cn(
            'group relative flex min-h-14 w-full flex-col justify-center px-3.5 py-2',
            fieldChrome,
            error ? fieldChromeError : fieldChromeIdle,
            disabled && 'opacity-50'
          )}
        >
          <label
            htmlFor={selectId}
            className="text-xs font-medium text-ink-subtle select-none leading-none"
          >
            {label}
          </label>
          <div className="relative mt-1.5">
            <select
              ref={ref}
              id={selectId}
              disabled={disabled}
              className="w-full appearance-none border-0 bg-transparent p-0 pr-6 text-sm text-ink [&_option]:bg-surface-2 [&_option]:text-ink focus:outline-none focus:ring-0 cursor-pointer disabled:cursor-not-allowed"
              {...props}
            >
              {children}
            </select>
            <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          </div>
        </div>
        {hint && !error && (
          <p className="mt-1 text-xs text-ink-subtle">{hint}</p>
        )}
        {error && <p className="mt-1.5 text-xs text-destructive">{error}</p>}
      </div>
    )
  }
)

NativeSelect.displayName = 'NativeSelect'
