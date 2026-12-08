import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export type BadgeVariant =
  | 'success'
  | 'warning'
  | 'info'
  | 'destructive'
  | 'neutral'
  | 'brand'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  /** Show a status dot before the label */
  dot?: boolean
  size?: 'sm' | 'md'
}

const variantStyles: Record<BadgeVariant, string> = {
  success: 'bg-success-soft text-success border-success/25',
  warning: 'bg-warning-soft text-warning border-warning/25',
  info: 'bg-info-soft text-primary-hover border-primary/30',
  destructive: 'bg-destructive-soft text-destructive border-destructive/25',
  neutral: 'bg-surface-2 text-ink-muted border-hairline',
  brand: 'bg-brand-soft text-primary-hover border-primary/30',
}

/** Linear status-badge: pill radius, surface-2 / subtle tint, hairline border, 12px caption */
export function Badge({
  variant = 'neutral',
  dot = true,
  size = 'md',
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium border whitespace-nowrap',
        size === 'sm' ? 'h-[22px] px-2 text-xs' : 'h-6 px-2.5 text-xs',
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 rounded-full bg-current shrink-0"
          aria-hidden
        />
      )}
      {children}
    </span>
  )
}

export type StatusTone =
  | 'success'
  | 'warning'
  | 'info'
  | 'destructive'
  | 'neutral'

/** Compact status text for dense cells */
export function StatusText({
  tone = 'neutral',
  className,
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: StatusTone }) {
  const tones: Record<StatusTone, string> = {
    success: 'text-success',
    warning: 'text-warning',
    info: 'text-primary-hover',
    destructive: 'text-destructive',
    neutral: 'text-ink-subtle',
  }
  return (
    <span
      className={cn('text-xs font-medium', tones[tone], className)}
      {...props}
    >
      {children}
    </span>
  )
}

/** Map common domain statuses → Badge variant */
export function statusToBadgeVariant(
  status: string
): BadgeVariant {
  const s = status.toUpperCase()
  if (
    ['CONFIRMED', 'ACTIVE', 'POSTED', 'COMPLETED', 'ISSUED', 'RECEIVED'].some(
      (x) => s.includes(x)
    )
  )
    return 'success'
  if (
    ['DRAFT', 'PENDING', 'PARTIAL', 'OPEN', 'WAITING'].some((x) =>
      s.includes(x)
    )
  )
    return 'warning'
  if (
    ['IN_PROGRESS', 'RELEASED', 'IN PROGRESS', 'PROCESSING'].some((x) =>
      s.includes(x)
    )
  )
    return 'info'
  if (
    ['CANCELLED', 'CANCELED', 'INACTIVE', 'FAILED', 'REJECTED', 'VOID'].some(
      (x) => s.includes(x)
    )
  )
    return 'destructive'
  return 'neutral'
}
