import { useState, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface RecordHeroProps {
  title: string
  secondary?: ReactNode
  status?: ReactNode
  amount?: { label: string; value: string }
}

export function RecordHero({ title, secondary, status, amount }: RecordHeroProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg leading-snug font-medium tracking-tight text-ink [overflow-wrap:anywhere]">{title}</h2>
          {secondary && <p className="mt-0.5 text-xs text-ink-subtle [overflow-wrap:anywhere]">{secondary}</p>}
        </div>
        {status}
      </div>
      {amount && (
        <div>
          <p className="text-xs text-ink-subtle">{amount.label}</p>
          <p className="mt-0.5 text-[27px] leading-tight tracking-tight tabular-nums text-ink [overflow-wrap:anywhere]">{amount.value}</p>
        </div>
      )}
    </div>
  )
}

interface RecordFact {
  label: string
  value: ReactNode
  className?: string
}

export function RecordFacts({ items, emphasized = false }: { items: RecordFact[]; emphasized?: boolean }) {
  return (
    <dl className={cn('grid grid-cols-2 gap-x-4 gap-y-3.5', emphasized && 'rounded-xl border border-hairline bg-surface-2/45 px-3.5 py-3')}>
      {items.map(({ label, value, className }) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-ink-subtle">{label}</dt>
          <dd className={cn('mt-0.5 text-sm font-medium tabular-nums text-ink [overflow-wrap:anywhere]', emphasized && 'text-base', className)}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

interface RecordView {
  id: string
  label: string
  count?: number
  content: ReactNode
}

export function RecordViews({ views, label = 'Record views' }: { views: RecordView[]; label?: string }) {
  const [activeId, setActiveId] = useState(views[0]?.id)
  const active = views.find((view) => view.id === activeId) ?? views[0]

  return (
    <div className="space-y-4">
      <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1 border-b border-hairline pb-2">
        {views.map(({ id, label: viewLabel, count }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === active?.id}
            onClick={() => setActiveId(id)}
            className={cn(
              'inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary',
              id === active?.id ? 'bg-primary-soft text-primary-hover' : 'text-ink-subtle hover:bg-surface-2 hover:text-ink',
            )}
          >
            {viewLabel}
            {count != null && <span className="text-ink-subtle tabular-nums">{count}</span>}
          </button>
        ))}
      </div>
      {active?.content}
    </div>
  )
}
