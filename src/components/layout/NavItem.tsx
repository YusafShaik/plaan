import type { ComponentType } from 'react'
import { cn } from '../../lib/cn'

export interface NavItemProps {
  id: string
  label: string
  icon: ComponentType<{ className?: string }>
  isActive: boolean
  onClick: () => void
  shortcut?: string
}

/** Mercury nav row — quiet rounded-lg active wash, indigo active icon, thin strokes. */
export function NavItem({
  label,
  icon: Icon,
  isActive,
  onClick,
  shortcut,
}: NavItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[13px] leading-5 transition-colors duration-150 cursor-pointer text-left',
        isActive
          ? 'bg-surface-2 font-medium text-ink'
          : 'font-normal text-ink-subtle hover:bg-surface-2/80 hover:text-ink'
      )}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <Icon
          className={cn(
            'h-4 w-4 shrink-0 stroke-[1.6]',
            isActive ? 'text-primary' : 'text-ink-tertiary group-hover:text-ink-muted'
          )}
        />
        <span className="truncate">{label}</span>
      </span>
      {shortcut && (
        <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-ink-tertiary shrink-0 tabular-nums">
          {shortcut}
        </span>
      )}
    </button>
  )
}
