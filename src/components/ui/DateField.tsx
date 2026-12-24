import { type InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import {
  controlInput,
  controlInputDense,
  fieldChromeError,
  fieldLabel,
} from './fieldStyles'

export interface DateFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string
  error?: string
  dense?: boolean
}

/**
 * Mercury date field — label outside above the control.
 * Refs: mobbin.com/screens/b201dd4d · af33850e
 */
export function DateField({
  label,
  error,
  dense = false,
  className,
  disabled,
  ...props
}: DateFieldProps) {
  const hasValue =
    (props.value !== undefined && String(props.value) !== '') ||
    (props.defaultValue !== undefined && String(props.defaultValue) !== '')

  return (
    <div className={cn('w-full', className)}>
      <label className={fieldLabel}>{label}</label>
      <input
        type="date"
        disabled={disabled}
        className={cn(
          dense ? controlInputDense : controlInput,
          hasValue ? 'bg-surface-1' : 'bg-surface-2',
          '[color-scheme:light] cursor-pointer',
          error && fieldChromeError,
          disabled && 'opacity-50 cursor-not-allowed'
        )}
        {...props}
      />
      {error ? <p className="mt-1.5 text-[12px] text-destructive">{error}</p> : null}
    </div>
  )
}
