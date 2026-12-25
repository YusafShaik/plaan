import {
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
  type ReactNode,
  forwardRef,
  useId,
} from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import {
  controlInput,
  controlInputDense,
  controlReadOnly,
  controlTextarea,
  fieldChromeError,
  fieldHint,
  fieldLabel,
} from './fieldStyles'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  rightElement?: ReactNode
  leftElement?: ReactNode
  hint?: string
  /** Dense filter / toolbar control (h-9) */
  dense?: boolean
}

/**
 * Mercury input — label outside above the field (never inside the border).
 * Refs: mobbin.com/screens/b201dd4d · af33850e · 561ea683
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      label,
      error,
      rightElement,
      leftElement,
      hint,
      dense = false,
      type = 'text',
      disabled,
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = useId()
    const inputId = id ?? (label ? generatedId : undefined)
    const hasValue =
      (props.value !== undefined && String(props.value) !== '') ||
      (props.defaultValue !== undefined && String(props.defaultValue) !== '')

    return (
      <div className="w-full">
        {label ? <label className={fieldLabel} htmlFor={inputId}>{label}</label> : null}
        <div className="relative w-full">
          <input
            ref={ref}
            id={inputId}
            type={type}
            disabled={disabled}
            className={cn(
              dense ? controlInputDense : controlInput,
              hasValue && 'bg-surface-1',
              leftElement && 'pl-8',
              rightElement && 'pr-10',
              error && fieldChromeError,
              disabled && 'opacity-50 cursor-not-allowed',
              className
            )}
            {...props}
          />
          {leftElement && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-ink-subtle">
              {leftElement}
            </span>
          )}
          {rightElement ? (
            <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
              <div className="pointer-events-auto flex items-center">{rightElement}</div>
            </div>
          ) : null}
        </div>
        {hint && !error ? <p className={fieldHint}>{hint}</p> : null}
        {error ? <p className="mt-1.5 text-[12px] text-destructive">{error}</p> : null}
      </div>
    )
  }
)

Input.displayName = 'Input'

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  error?: string
  hint?: string
}

/** Mercury multiline field — label outside above the control. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, hint, disabled, id, ...props }, ref) => {
    const generatedId = useId()
    const inputId = id ?? (label ? generatedId : undefined)
    const hasValue =
      (props.value !== undefined && String(props.value) !== '') ||
      (props.defaultValue !== undefined && String(props.defaultValue) !== '')

    return (
      <div className="w-full">
        {label ? <label className={fieldLabel} htmlFor={inputId}>{label}</label> : null}
        <textarea
          ref={ref}
          id={inputId}
          disabled={disabled}
          className={cn(
            controlTextarea,
            hasValue && 'bg-surface-1',
            error && fieldChromeError,
            disabled && 'opacity-50 cursor-not-allowed',
            className
          )}
          {...props}
        />
        {hint && !error ? <p className={fieldHint}>{hint}</p> : null}
        {error ? <p className="mt-1.5 text-[12px] text-destructive">{error}</p> : null}
      </div>
    )
  }
)

Textarea.displayName = 'Textarea'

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
        className="flex h-8 w-full rounded-md border border-hairline bg-surface-1 pl-9 pr-8 text-[13px] text-ink placeholder:text-ink-tertiary hover:border-hairline-strong focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors"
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
        <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-xs border border-hairline bg-surface-2 px-1.5 py-0.5 text-xs text-ink-tertiary tabular-nums">
          /
        </kbd>
      )}
    </div>
  )
}

export interface ReadOnlyFieldProps {
  label: string
  value: ReactNode
  suffix?: ReactNode
  muted?: boolean
  className?: string
  valueClassName?: string
}

/** Read-only form value matching Mercury Input/Select alignment (label outside above h-10 box). */
export function ReadOnlyField({
  label,
  value,
  suffix,
  muted = false,
  className,
  valueClassName,
}: ReadOnlyFieldProps) {
  return (
    <div className={cn('w-full', className)}>
      <span className={fieldLabel}>{label}</span>
      <div className={controlReadOnly}>
        <span
          className={cn(
            'truncate',
            muted ? 'text-ink-tertiary' : 'text-ink',
            valueClassName
          )}
        >
          {value}
        </span>
        {suffix ? <span className="shrink-0 text-xs text-ink-tertiary">{suffix}</span> : null}
      </div>
    </div>
  )
}
