import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Button } from './Button'

export function Table({
  className,
  tableClassName,
  variant = 'grid',
  ...props
}: HTMLAttributes<HTMLTableElement> & {
  tableClassName?: string
  variant?: 'default' | 'grid'
}) {
  return (
    <div
      className={cn(
        'table-wrapper w-full overflow-x-auto rounded-lg border border-hairline bg-surface-1',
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
      className={cn('border-b border-hairline bg-surface-2', className)}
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
      className={cn('divide-y divide-hairline', className)}
      {...props}
    />
  )
}

export function TR({
  className,
  clickable,
  ...props
}: HTMLAttributes<HTMLTableRowElement> & { clickable?: boolean }) {
  return (
    <tr
      className={cn(
        'transition-colors hover:bg-surface-2',
        clickable && 'cursor-pointer',
        className
      )}
      {...props}
    />
  )
}

/** Linear table header cell — subtle ink, medium weight, optional compact 12px icon */
export function TH({
  className,
  icon,
  children,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { icon?: ReactNode }) {
  return (
    <th
      className={cn(
        'py-2.5 px-3 text-xs font-medium text-ink-subtle tracking-normal',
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

/** Optional pinned aggregation row footer for spreadsheet-style grids */
export function TFoot({
  className,
  ...props
}: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tfoot
      className={cn(
        'border-t border-hairline-strong bg-surface-2 text-xs font-medium text-ink-muted tabular-nums',
        className
      )}
      {...props}
    />
  )
}

/** Inline micro progress bar for dense grid cells (orders, QC, payments, stock) */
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

/** Linear table body cell */
export function TD({
  className,
  ...props
}: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        'py-3.5 px-4 text-sm font-normal text-ink',
        className
      )}
      {...props}
    />
  )
}

/** Non-clickable reference code (Linear Mono) */
export function RefCode({
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn('text-ref text-ink-muted', className)} {...props} />
  )
}

/** Clickable reference code — lavender-blue interactive link */
export function RefLink({
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('text-ref-link', className)} {...props} />
}

/** Linear empty state for tables and lists */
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
    <div className="flex flex-col items-center justify-center py-12 text-center">
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-hairline bg-surface-2 text-ink-subtle">
          {icon}
        </div>
      )}
      <p className="text-sm font-medium text-ink">{title}</p>
      {description && (
        <p className="mt-1 max-w-lg text-xs text-ink-subtle">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Unified pagination bar for list tables with optional rows-per-page selector */
export function TablePagination({
  page,
  totalPages,
  totalElements,
  count,
  itemLabel = 'records',
  onPageChange,
  pageSize,
  onPageSizeChange,
  className,
}: {
  page: number
  totalPages: number
  totalElements: number
  count: number
  itemLabel?: string
  onPageChange: (nextPage: number) => void
  pageSize?: number
  onPageSizeChange?: (nextSize: number) => void
  className?: string
}) {
  if (totalElements === 0 && totalPages <= 1) return null
  const safeTotalPages = Math.max(1, totalPages)
  const startIdx = count > 0 && pageSize ? page * pageSize + 1 : count > 0 ? 1 : 0
  const endIdx = count > 0 && pageSize ? Math.min(page * pageSize + count, totalElements) : count
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 rounded-b-lg border-t border-hairline px-4 py-2.5 text-xs text-ink-subtle bg-surface-2',
        className
      )}
    >
      <div className="flex items-center gap-3">
        <span className="tabular-nums">
          Showing {startIdx}–{endIdx} of {totalElements} {itemLabel}
        </span>
        {onPageSizeChange && pageSize !== undefined && (
          <div className="inline-flex items-center gap-1" role="group" aria-label="Rows per page">
            {[10, 25, 50].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onPageSizeChange(sz)}
                className={cn(
                  'h-6 rounded-md px-2 font-mono text-xs border transition-colors cursor-pointer tabular-nums',
                  pageSize === sz
                    ? 'bg-surface-3 border-hairline-strong text-ink'
                    : 'bg-surface-1 border-hairline text-ink-subtle hover:text-ink'
                )}
              >
                {sz}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(Math.max(0, page - 1))}
          disabled={page === 0}
          className="h-7 w-7 p-0"
          aria-label="Previous page"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <span className="px-2 tabular-nums text-ink font-medium">
          {page + 1} / {safeTotalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(Math.min(safeTotalPages - 1, page + 1))}
          disabled={page >= safeTotalPages - 1}
          className="h-7 w-7 p-0"
          aria-label="Next page"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  )
}
