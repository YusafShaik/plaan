import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface ContentCanvasProps {
  children: ReactNode
  className?: string
  /**
   * Centered reading width (default `--content-max` / 1060px) for forms & dashboards.
   * Pass `maxWidth="none"` (or `wide`) on high-column tables and Gantt boards so
   * they use the full available pane width like Mercury's Transactions/Invoices views.
   */
  maxWidth?: number | string
  wide?: boolean
}

/** Main content column — centered reading width by default, fluid full-width when `wide`. */
export function ContentCanvas({
  children,
  className,
  maxWidth = 'var(--content-max)',
  wide = false,
}: ContentCanvasProps) {
  const isFluid = wide || maxWidth === 'none' || maxWidth === '100%'
  const width = typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth

  return (
    <div
      className={cn('w-full', !isFluid && 'mx-auto', className)}
      style={isFluid ? undefined : { maxWidth: width }}
    >
      {children}
    </div>
  )
}
