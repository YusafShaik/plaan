import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'

/**
 * Mercury list table — airy rows, muted headers.
 * `bare`: no rounded border box (Transactions floats on canvas).
 * `variant="list"`: document-like. `variant="grid"`: denser chrome.
 * Never wrap ledger tables in a rounded card shell — Mobbin 868560a8 / user Transactions refs.
 */
export function Table({
  className,
  tableClassName,
  variant = 'list',
  /** Default true — Mercury Cards/Transactions float on canvas. Opt into a shell with bare={false}. */
  bare = true,
  ...props
}: HTMLAttributes<HTMLTableElement> & {
  tableClassName?: string
  variant?: 'default' | 'grid' | 'list'
  /** No outer rounded border — list floats on canvas (default). Set false only for rare enclosed grids. */
  bare?: boolean
}) {
  return (
    <div
      className={cn(
        'table-wrapper w-full overflow-x-auto',
        bare ? 'bg-transparent' : 'rounded-xl border border-hairline bg-surface-1',
        className
      )}
    >
      <table
        className={cn(
          'w-full text-left border-collapse text-sm',
          variant === 'grid' && 'table-grid',
          tableClassName
        )}
        {...props}
      />
    </div>
  )
}

export function THead({
  className,
  ...props
}: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn('border-b border-hairline/60', className)}
      {...props}
    />
  )
}

export function TBody({
  className,
  ...props
}: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody
      className={cn('divide-y divide-hairline/45', className)}
      {...props}
    />
  )
}

export function TR({
  className,
  clickable,
  selected,
  ...props
}: HTMLAttributes<HTMLTableRowElement> & {
  clickable?: boolean
  selected?: boolean
}) {
  return (
    <tr
      className={cn(
        'transition-colors hover:bg-surface-2/65',
        selected && 'bg-primary-soft hover:bg-primary-soft',
        clickable && 'cursor-pointer',
        className
      )}
      {...props}
    />
  )
}

export function TH({
  className,
  icon,
  children,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { icon?: ReactNode }) {
  return (
    <th
      className={cn(
        'py-2 px-3 text-[12px] font-normal text-ink-tertiary tracking-normal',
        className
      )}
      {...props}
    >
      {icon ? (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="text-ink-tertiary [&>svg]:h-3 [&>svg]:w-3 shrink-0" aria-hidden>
            {icon}
          </span>
          <span>{children}</span>
        </span>
      ) : (
        children
      )}
    </th>
  )
}

export function TFoot({
  className,
  ...props
}: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tfoot
      className={cn(
        'border-t border-hairline bg-transparent text-xs font-normal text-ink-subtle tabular-nums',
        className
      )}
      {...props}
    />
  )
}

export function InlineProgress({
  value,
  label,
  tone = 'brand',
  className,
}: {
  value: number
  label?: string
  tone?: 'brand' | 'success' | 'warning' | 'destructive'
  className?: string
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)))
  const barTone =
    tone === 'success'
      ? 'bg-success'
      : tone === 'warning'
        ? 'bg-warning'
        : tone === 'destructive'
          ? 'bg-destructive'
          : 'bg-primary'
  return (
    <div className={cn('inline-flex items-center gap-2', className)}>
      <div className="h-1.5 w-14 rounded-full bg-surface-3 overflow-hidden shrink-0">
        <div
          className={cn('h-full rounded-full transition-all', barTone)}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="text-xs tabular-nums text-ink-muted">{label ?? `${clamped}%`}</span>
    </div>
  )
}

export function TD({
  className,
  ...props
}: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn('py-3.5 px-3 text-[13.5px] font-normal text-ink align-middle', className)}
      {...props}
    />
  )
}

/** Mercury circular entity mark beside To/From cells — Mobbin d14e9441 */
export function EntityMark({
  label,
  className,
}: {
  label: string
  className?: string
}) {
  const initial = (label || '?').trim().charAt(0).toUpperCase() || '?'
  return (
    <span
      className={cn(
        'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-medium text-ink-subtle',
        className
      )}
      aria-hidden
    >
      {initial}
    </span>
  )
}

export function MoneyIn({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <span className={cn('tabular-nums text-success font-medium', className)}>
      {children}
    </span>
  )
}

export function RefCode({
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn('text-ref text-ink-muted', className)} {...props} />
  )
}

export function RefLink({
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('text-ref-link', className)} {...props} />
}

export function TableEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-ink-subtle">
          {icon}
        </div>
      )}
      <p className="text-[15px] font-medium text-ink">{title}</p>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-ink-subtle">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function TablePagination({
  page,
  totalPages,
  totalElements,
  itemLabel = 'records',
  onPageChange,
  pageSize,
  onPageSizeChange,
  className,
}: {
  page: number
  totalPages: number
  totalElements: number
  count?: number
  itemLabel?: string
  onPageChange: (nextPage: number) => void
  pageSize?: number
  onPageSizeChange?: (nextSize: number) => void
  className?: string
}) {
  if (totalElements === 0 && totalPages <= 1) return null
  const safeTotalPages = Math.max(1, totalPages)
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 pt-3 text-[12.5px] text-ink-tertiary bg-transparent',
        className
      )}
    >
      <div className="flex items-center gap-3">
        <span className="tabular-nums">
          {totalElements} {itemLabel}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(0, page - 1))}
            disabled={page === 0}
            className="flex h-6 w-6 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-2 hover:text-ink disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(safeTotalPages - 1, page + 1))}
            disabled={page >= safeTotalPages - 1}
            className="flex h-6 w-6 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-2 hover:text-ink disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            aria-label="Next page"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {onPageSizeChange && pageSize !== undefined && totalElements > 10 && (
        <div className="inline-flex items-center gap-1" role="group" aria-label="Rows per page">
          {[10, 25, 50].map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => onPageSizeChange(sz)}
              className={cn(
                'h-6 rounded-md px-2 text-[11.5px] transition-colors cursor-pointer tabular-nums',
                pageSize === sz
                  ? 'bg-surface-2 font-medium text-ink'
                  : 'text-ink-tertiary hover:bg-surface-2 hover:text-ink'
              )}
            >
              {sz}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
