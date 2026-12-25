import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Button } from './Button'

export function Panel({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-lg border border-hairline bg-surface-1',
        className
      )}
      {...props}
    />
  )
}

export function PanelLoading({ message = 'Loading...' }: { message?: string }) {
  return (
    <div role="status" className="divide-y divide-hairline/45 border-y border-hairline/60">
      <span className="sr-only">{message}</span>
      {Array.from({ length: 5 }, (_, row) => (
        <div key={row} aria-hidden="true" className="grid h-12 grid-cols-3 items-center gap-6 px-3 sm:grid-cols-4">
          <span className="h-2.5 w-3/4 max-w-32 rounded-full bg-surface-3" />
          <span className="h-2.5 w-2/3 max-w-40 rounded-full bg-surface-3" />
          <span className="hidden h-2.5 w-1/2 max-w-24 rounded-full bg-surface-3 sm:block" />
          <span className="ml-auto h-2.5 w-2/3 max-w-20 rounded-full bg-surface-3" />
        </div>
      ))}
    </div>
  )
}

export function PanelError({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="py-16 text-center rounded-lg border border-hairline bg-surface-1 px-4">
      <p className="text-sm font-medium text-destructive">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-3">
          Retry
        </Button>
      )}
    </div>
  )
}

export function ActionMenu({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'absolute right-0 top-full z-40 mt-1 w-44 rounded-lg border border-hairline-strong bg-surface-4 py-1 shadow-panel text-left',
        className
      )}
    >
      {children}
    </div>
  )
}
