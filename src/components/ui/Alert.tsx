import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export type AlertVariant =
  | 'default'
  | 'destructive'
  | 'success'
  | 'warning'
  | 'info'

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant
}

const variantStyles: Record<AlertVariant, string> = {
  default: 'border-hairline bg-surface-2 text-ink',
  destructive:
    'border-destructive/30 bg-destructive-soft text-destructive',
  success: 'border-success/30 bg-success-soft text-success',
  warning: 'border-warning/30 bg-warning-soft text-warning',
  info: 'border-primary/30 bg-brand-soft text-primary-hover',
}

export function Alert({
  variant = 'default',
  className,
  children,
  ...props
}: AlertProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm',
        variantStyles[variant],
        className
      )}
      {...props}
    >
      <div className="flex-1">{children}</div>
    </div>
  )
}
