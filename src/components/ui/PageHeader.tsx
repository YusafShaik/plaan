import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface PageHeaderProps {
  title: string
  description?: ReactNode
  actions?: ReactNode
  eyebrow?: string
  className?: string
}

/**
 * Mercury page header — light 400-weight 28px title, quiet subtitle, airy actions.
 * @see https://mobbin.com/screens/36f606b5-2ee5-4b26-ba14-0204c5295576
 */
export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between',
        className
      )}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-[12px] font-normal text-ink-tertiary">{eyebrow}</p>
        )}
        <h1 className="text-[26px] sm:text-[28px] leading-[1.2] font-normal tracking-[-0.025em] text-ink">
          {title}
        </h1>
        {description != null && description !== '' && (
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-tertiary max-w-2xl">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </header>
  )
}
