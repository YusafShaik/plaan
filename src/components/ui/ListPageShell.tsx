import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { PageHeader } from './PageHeader'

export interface ListPageShellProps {
  title?: string
  description?: ReactNode
  eyebrow?: string
  actions?: ReactNode
  toolbar?: ReactNode
  metrics?: ReactNode
  stickyContent?: boolean
  children: ReactNode
  className?: string
}

/**
 * Mercury list/transactions composition:
 * large title → outline filter toolbar → metric row → soft white table card.
 * @see https://mobbin.com/screens/868560a8-9acb-41d7-9708-82730b1257ad
 */
export function ListPageShell({
  title,
  description,
  eyebrow,
  actions,
  toolbar,
  metrics,
  stickyContent,
  children,
  className,
}: ListPageShellProps) {
  return (
    <div className={cn('space-y-6', className)}>
      {title ? (
        <PageHeader
          title={title}
          description={description}
          eyebrow={eyebrow}
          actions={actions}
        />
      ) : null}
      {toolbar && (
        <div className="flex flex-wrap items-center gap-2">{toolbar}</div>
      )}
      {metrics}
      {/* Mercury Cards: list sits on canvas — no rounded outer box */}
      <div className={stickyContent ? 'min-w-0' : 'overflow-x-auto'}>{children}</div>
    </div>
  )
}
