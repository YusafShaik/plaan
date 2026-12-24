import type { ComponentType } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface NavItemProps {
  id: string
  label: string
  icon: ComponentType<{ className?: string }>
  isActive: boolean
  /** True when the item owns an accordion submenu — morphs the icon to a chevron on hover. */
  hasSubmenu?: boolean
  /** True when the item's submenu is currently expanded. */
  isExpanded?: boolean
  onClick: () => void
  shortcut?: string
  badge?: string | number
}

/**
 * Mercury sidebar row:
 * - Quiet rounded-lg wash on active leaf items (never double-washed with an active child).
 * - Smooth icon-to-chevron morph on hover for parent items with submenus.
 * - Subtle right-aligned shortcut hint or count badge.
 */
export function NavItem({
  label,
  icon: Icon,
  isActive,
  hasSubmenu = false,
  isExpanded = false,
  onClick,
  shortcut,
  badge,
}: NavItemProps) {
  const showActiveText = isActive || isExpanded

  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={hasSubmenu ? isExpanded : undefined}
      className={cn(
        'group flex h-[34px] w-full items-center justify-between gap-2 rounded-lg px-2.5 text-[13px] leading-5 cursor-pointer text-left',
        'transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.99]',
        isActive && !hasSubmenu
          ? 'bg-surface-2 font-medium text-ink'
          : isActive && hasSubmenu && !isExpanded
            ? 'bg-surface-2/85 font-medium text-ink'
            : isExpanded
              ? 'font-medium text-ink hover:bg-surface-2/60'
              : 'font-normal text-ink-subtle hover:bg-surface-2/65 hover:text-ink'
      )}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        {hasSubmenu ? (
          <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
            <Icon
              className={cn(
                'h-4 w-4 stroke-[1.6] transition-[opacity,transform,color] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
                showActiveText ? 'text-primary' : 'text-ink-tertiary group-hover:text-ink-muted',
                'group-hover:opacity-0 group-hover:scale-75 group-focus-visible:opacity-0 group-focus-visible:scale-75'
              )}
            />
            <ChevronRight
              aria-hidden
              className={cn(
                'absolute h-3.5 w-3.5 stroke-[2] transition-[opacity,transform,color] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
                showActiveText ? 'text-primary' : 'text-ink-subtle',
                'opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 group-focus-visible:opacity-100 group-focus-visible:scale-100',
                isExpanded && 'rotate-90'
              )}
            />
          </span>
        ) : (
          <Icon
            className={cn(
              'h-4 w-4 shrink-0 stroke-[1.6] transition-colors duration-150',
              showActiveText ? 'text-primary' : 'text-ink-tertiary group-hover:text-ink-muted'
            )}
          />
        )}
        <span className="truncate">{label}</span>
      </span>

      {badge !== undefined && badge !== '' ? (
        <span className="text-[11.5px] font-normal text-ink-tertiary tabular-nums shrink-0">
          {badge}
        </span>
      ) : shortcut ? (
        <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 text-[10px] text-ink-tertiary shrink-0 tabular-nums">
          {shortcut}
        </span>
      ) : null}
    </button>
  )
}
