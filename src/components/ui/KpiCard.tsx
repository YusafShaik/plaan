import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'

export type KpiTone =
  | 'default'
  | 'muted'
  | 'success'
  | 'warning'
  | 'info'
  | 'destructive'

export interface KpiCardProps {
  label: string
  value: ReactNode
  hint?: ReactNode
  tone?: KpiTone
  onClick?: () => void
  className?: string
}

const valueTone: Record<KpiTone, string> = {
  default: 'text-ink',
  muted: 'text-ink-subtle',
  success: 'text-success',
  warning: 'text-warning',
  info: 'text-primary-hover',
  destructive: 'text-destructive',
}

/**
 * Linear feature-card metric tile — 12px radius, surface-1 panel,
 * hairline border, surface-2 hover lift without drop shadows.
 */
export function KpiCard({
  label,
  value,
  hint,
  tone = 'default',
  onClick,
  className,
}: KpiCardProps) {
  const renderBody = (interactive: boolean) => (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-ink-subtle">{label}</p>
        {interactive && (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-tertiary transition-all group-hover:text-ink group-hover:translate-x-0.5" />
        )}
      </div>
      <div className="mt-2">
        <p
          className={cn(
            'text-[22px] leading-[1.25] font-medium tracking-[-0.4px] tabular-nums',
            valueTone[tone]
          )}
        >
          {value}
        </p>
        {hint != null && hint !== '' && (
          <p className="mt-1 text-xs text-ink-subtle">{hint}</p>
        )}
      </div>
    </>
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          'group flex min-h-[92px] flex-col justify-between rounded-lg border border-hairline bg-surface-1 px-4 py-3.5 text-left hover:bg-surface-2 hover:border-hairline-strong transition-colors duration-150 cursor-pointer',
          className
        )}
      >
        {renderBody(true)}
      </button>
    )
  }

  return (
    <div
      className={cn(
        'flex min-h-[92px] flex-col justify-between rounded-lg border border-hairline bg-surface-1 px-4 py-3.5',
        className
      )}
    >
      {renderBody(false)}
    </div>
  )
}

export interface KpiCardGridProps {
  children: ReactNode
  className?: string
  columns?: 3 | 4
}

export function KpiCardGrid({
  children,
  className,
  columns = 4,
}: KpiCardGridProps) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-3',
        columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-3 lg:grid-cols-4',
        className
      )}
    >
      {children}
    </div>
  )
}
