import { cn } from '../../lib/cn'

export interface TabItem {
  id: string
  label: string
}

interface TabsProps {
  items: TabItem[]
  value: string
  onChange: (id: string) => void
  className?: string
}

/**
 * Linear module tabs — clean hairline divider with crisp lavender-blue active indicator.
 */
export function UnderlineTabs({
  items,
  value,
  onChange,
  className,
}: TabsProps) {
  return (
    <div
      role="tablist"
      className={cn(
        'flex items-center gap-6 border-b border-hairline',
        className
      )}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative -mb-px inline-flex flex-col items-stretch px-0 pb-2.5 pt-0',
              'bg-transparent border-0 text-[14px] leading-5 font-medium transition-colors cursor-pointer',
              active
                ? 'text-ink'
                : 'text-ink-subtle hover:text-ink-muted'
            )}
          >
            <span>{item.label}</span>
            <span
              aria-hidden
              className={cn(
                'mt-2.5 h-0.5 w-full rounded-full transition-colors',
                active ? 'bg-primary' : 'bg-transparent'
              )}
            />
          </button>
        )
      })}
    </div>
  )
}
