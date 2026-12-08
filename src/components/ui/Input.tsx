import {
  type InputHTMLAttributes,
  type ReactNode,
  forwardRef,
  useState,
} from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import {
  fieldChrome,
  fieldChromeError,
  fieldChromeFocus,
  fieldChromeIdle,
} from './fieldStyles'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  rightElement?: ReactNode
  hint?: string
  /** Dense table-row control (h-9), label rendered outside if provided */
  dense?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      label,
      error,
      rightElement,
      hint,
      dense = false,
      type = 'text',
      onFocus,
      onBlur,
      value,
      defaultValue,
      disabled,
      ...props
    },
    ref
  ) => {
    const [isFocused, setIsFocused] = useState(false)

    if (dense) {
      return (
        <div className="w-full">
          {label && (
            <span className="mb-1 block text-xs font-medium text-ink-subtle">
              {label}
            </span>
          )}
          <input
            ref={ref}
            type={type}
            value={value}
            defaultValue={defaultValue}
            disabled={disabled}
            onFocus={onFocus}
            onBlur={onBlur}
            className={cn(
              'flex h-9 w-full rounded-md border border-hairline bg-surface-1 px-3 text-sm text-ink',
              'placeholder:text-ink-tertiary focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25',
              'disabled:cursor-not-allowed disabled:opacity-50',
              error && 'border-destructive ring-2 ring-destructive/25',
              className
            )}
            {...props}
          />
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
        </div>
      )
    }

    if (label) {
      return (
        <div className="w-full">
          <div
            className={cn(
              'group relative flex min-h-14 w-full flex-col justify-center px-3.5 py-2',
              fieldChrome,
              error
                ? fieldChromeError
                : isFocused
                  ? fieldChromeFocus
                  : fieldChromeIdle,
              disabled && 'opacity-50 cursor-not-allowed',
              className
            )}
          >
            <span className="text-xs font-medium text-ink-subtle select-none leading-none">
              {label}
            </span>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                ref={ref}
                type={type}
                value={value}
                defaultValue={defaultValue}
                disabled={disabled}
                onFocus={(e) => {
                  setIsFocused(true)
                  onFocus?.(e)
                }}
                onBlur={(e) => {
                  setIsFocused(false)
                  onBlur?.(e)
                }}
                className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-ink placeholder:text-ink-tertiary focus:border-0 focus:outline-none focus:ring-0 disabled:cursor-not-allowed"
                {...props}
              />
              {rightElement && (
                <div className="flex items-center shrink-0">{rightElement}</div>
              )}
            </div>
          </div>
          {hint && !error && (
            <p className="mt-1 text-xs text-ink-subtle">{hint}</p>
          )}
          {error && <p className="mt-1.5 text-xs text-destructive">{error}</p>}
        </div>
      )
    }

    return (
      <div className="w-full">
        <input
          type={type}
          ref={ref}
          value={value}
          defaultValue={defaultValue}
          disabled={disabled}
          onFocus={onFocus}
          onBlur={onBlur}
          className={cn(
            'flex h-10 w-full px-3 py-2 text-sm text-ink placeholder:text-ink-tertiary',
            'focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25',
            'disabled:cursor-not-allowed disabled:opacity-50',
            fieldChrome,
            error ? fieldChromeError : fieldChromeIdle,
            className
          )}
          {...props}
        />
        {hint && !error && (
          <p className="mt-1 text-xs text-ink-subtle">{hint}</p>
        )}
        {error && <p className="mt-1.5 text-xs text-destructive">{error}</p>}
      </div>
    )
  }
)

Input.displayName = 'Input'

export interface SearchInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

/** Standard toolbar search field */
export function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  className,
}: SearchInputProps) {
  return (
    <div className={cn('relative w-64 sm:w-72', className)}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-subtle pointer-events-none" />
      <input
        type="text"
        data-plaan-search="true"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="flex h-8 w-full rounded-md border border-hairline bg-surface-1 pl-9 pr-8 text-[13px] text-ink placeholder:text-ink-tertiary hover:border-hairline-strong focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition-colors"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-xs border border-hairline bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-ink-tertiary tabular-nums">
          /
        </kbd>
      )}
    </div>
  )
}
