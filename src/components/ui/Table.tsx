import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'
import { RecordPaneContext } from './recordPaneContext'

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

export function TableDetailLayout({ children, detail, open }: { children: ReactNode; detail: ReactNode; open: boolean }) {
  return (
    <div className={cn('min-w-0', open && 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(320px,39%)] lg:items-start lg:gap-4')}>
      <div className={cn('min-w-0', open && 'lg:[&_.table-detail-optional]:hidden lg:[&_[data-detail-secondary]]:hidden lg:[&_.table-wrapper]:overflow-x-auto')}>
        {children}
      </div>
      <div className="min-w-0 lg:sticky lg:top-20">
        <RecordPaneContext.Provider value={open}>{detail}</RecordPaneContext.Provider>
      </div>
    </div>
  )
}

export function TR({
  className,
  clickable,
  selected,
  onClick,
  onKeyDown,
  tabIndex,
  ...props
}: HTMLAttributes<HTMLTableRowElement> & {
  clickable?: boolean
  selected?: boolean
}) {
  return (
    <tr
      className={cn(
        'group relative transition-colors motion-reduce:transition-none hover:z-30 hover:bg-surface-2/65 focus-within:z-30',
        selected && 'bg-surface-2 hover:bg-surface-2 [&>td:first-child]:shadow-[inset_2px_0_var(--primary)]',
        clickable && 'cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
        className
      )}
      tabIndex={tabIndex ?? (clickable && onClick ? 0 : undefined)}
      onClick={onClick}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (!clickable || !onClick || event.defaultPrevented || event.target !== event.currentTarget) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          event.currentTarget.click()
        }
      }}
      {...props}
    />
  )
}

export function TableLoadingRows({ columns, message = 'Loading records' }: { columns: number; message?: string }) {
  return (
    <>
      <tr className="sr-only"><td colSpan={columns}><span role="status">{message}</span></td></tr>
      {Array.from({ length: 5 }, (_, row) => (
        <tr key={row} aria-hidden="true">
          {Array.from({ length: columns }, (_, column) => (
            <td key={column} className="h-12 px-3">
              <div className={cn('h-2.5 rounded-full bg-surface-3', column % 2 ? 'w-3/4 max-w-32' : 'w-3/5 max-w-20')} />
            </td>
          ))}
        </tr>
      ))}
    </>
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

/**
 * Mercury floating row action overlay — keeps rows calm at rest (no `•••` menus
 * or repeated pill buttons), and reveals crisp icon actions on row hover/focus.
 * Use inside the last `<TD className="relative">` of a `<TR>`.
 */
export function RowHoverActions({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'pointer-events-none absolute right-2 top-1.5 bottom-1.5 my-auto max-h-[46px] z-20 translate-x-1 opacity-0',
        'inline-flex items-stretch gap-1 rounded-[10px] border border-hairline bg-surface-1/95 p-1 shadow-[0_6px_20px_-4px_rgba(15,23,42,0.12),0_2px_6px_-2px_rgba(15,23,42,0.06)] backdrop-blur-sm',
        'transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
        'group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:opacity-100',
        'group-focus-within:pointer-events-auto group-focus-within:translate-x-0 group-focus-within:opacity-100',
        className
      )}
    >
      {children}
    </div>
  )
}

/**
 * Mercury trailing inline row actions — placed in a dedicated rightmost `<TD>` column
 * so crisp icon actions sit cleanly at the end of the row without overlapping cell text.
 */
export function RowActions({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'inline-flex items-center justify-end gap-0.5 text-ink-tertiary',
        '[@media(hover:hover)_and_(pointer:fine)]:group-[tr]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity motion-reduce:transition-none',
        className
      )}
    >
      {children}
    </div>
  )
}

/**
 * Mercury floating white tooltip pill — shared by table row hover actions and Studio controls.
 * Place inside a `relative group/btn` button (no native `title` attribute).
 */
export function ActionTooltip({
  label,
  tone = 'default',
  align = 'right',
}: {
  label: string
  tone?: 'default' | 'destructive'
  align?: 'center' | 'right'
}) {
  const isDestructive = tone === 'destructive'
  const isCenter = align === 'center'
  return (
    <span
      role="tooltip"
      className={cn(
        'pointer-events-none absolute bottom-[calc(100%+9px)] z-50 scale-[0.95] translate-y-1 opacity-0',
        isCenter
          ? 'left-1/2 -translate-x-1/2 origin-bottom'
          : 'right-0 origin-bottom-right',
        'inline-flex items-center gap-1.5 rounded-[9px] border border-hairline bg-surface-1/98 px-2.5 py-1.5 text-[12px] font-medium leading-none tracking-[-0.005em] whitespace-nowrap backdrop-blur-sm',
        'shadow-[0_8px_24px_-4px_rgba(15,23,42,0.12),0_2px_6px_-1px_rgba(15,23,42,0.06)]',
        'transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[opacity,transform]',
        'group-hover/btn:delay-75 group-hover/btn:scale-100 group-hover/btn:translate-y-0 group-hover/btn:opacity-100',
        'group-focus-visible/btn:delay-0 group-focus-visible/btn:scale-100 group-focus-visible/btn:translate-y-0 group-focus-visible/btn:opacity-100',
        isDestructive ? 'text-destructive/90' : 'text-ink'
      )}
    >
      {isDestructive && (
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-destructive/75" aria-hidden />
      )}
      <span>{label}</span>
      <span
        aria-hidden
        className={cn(
          'absolute -bottom-[4.5px] h-2 w-2 rotate-45 border-r border-b border-hairline bg-surface-1',
          isCenter ? 'left-1/2 -translate-x-1/2' : 'right-3'
        )}
      />
    </span>
  )
}

export function RowActionButton({
  label,
  icon,
  onClick,
  disabled,
  tone = 'default',
}: {
  label: string
  icon: ReactNode
  onClick: () => void
  disabled?: boolean
  tone?: 'default' | 'primary' | 'success' | 'destructive'
}) {
  const isDestructive = tone === 'destructive'
  const toneClass =
    isDestructive
      ? 'text-ink-muted hover:bg-destructive-soft hover:text-destructive focus-visible:bg-destructive-soft focus-visible:text-destructive'
      : tone === 'success'
        ? 'text-ink-muted hover:bg-success-soft hover:text-success focus-visible:bg-success-soft focus-visible:text-success'
        : tone === 'primary'
          ? 'text-ink-muted hover:bg-primary-soft hover:text-primary focus-visible:bg-primary-soft focus-visible:text-primary'
          : 'text-ink-muted hover:bg-surface-2 hover:text-ink focus-visible:bg-surface-2 focus-visible:text-ink'

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cn(
        'group/btn relative inline-flex h-full min-h-[34px] min-w-[36px] items-center justify-center rounded-[7px] px-2 transition-colors duration-150 cursor-pointer focus-visible:outline-none disabled:opacity-40 disabled:pointer-events-none [&>svg]:h-[17px] [&>svg]:w-[17px] [&>svg]:stroke-[1.75]',
        toneClass
      )}
    >
      {icon}
      <ActionTooltip label={label} tone={isDestructive ? 'destructive' : 'default'} />
    </button>
  )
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
  const resolvedLabel =
    totalElements === 1
      ? itemLabel.endsWith('ches') || itemLabel.endsWith('shes')
        ? itemLabel.slice(0, -2)
        : itemLabel.endsWith('s') && !itemLabel.endsWith('ss')
          ? itemLabel.slice(0, -1)
          : itemLabel
      : itemLabel
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 pt-3 text-[12.5px] text-ink-tertiary bg-transparent',
        className
      )}
    >
      <div className="flex items-center gap-3">
        <span className="tabular-nums">
          {totalElements} {resolvedLabel}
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
