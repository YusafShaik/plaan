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
    <div className="py-20 text-center rounded-lg border border-hairline bg-surface-1">
      <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      <p className="mt-3 text-xs text-ink-subtle">{message}</p>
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
