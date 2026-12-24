import { useEffect, useRef, useState } from 'react'
import { LogOut, Search } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { cn } from '../../lib/cn'

export interface TopBarProps {
  onOpenCommandPalette?: () => void
  className?: string
}

/**
 * Mercury global chrome: flush borderless search bar + top-right user menu.
 * @see https://mobbin.com/screens/5873981a-7b4a-41f8-ac4f-d7017d5382c8
 */
export function TopBar({ onOpenCommandPalette, className }: TopBarProps) {
  const { user, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const initial = user?.fullName?.trim().charAt(0).toUpperCase() || 'U'

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onPointerDown)
    }
  }, [menuOpen])

  return (
    <header
      className={cn(
        'sticky top-0 z-30 hidden lg:block bg-canvas/95 backdrop-blur-sm border-b border-hairline/40 px-6 lg:px-8',
        className
      )}
    >
      <div className="flex h-14 w-full items-center justify-between gap-4">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex h-9 w-full max-w-sm items-center gap-2.5 rounded-lg bg-transparent px-2 text-[13.5px] text-ink-tertiary hover:bg-surface-2/70 hover:text-ink-subtle transition-colors cursor-pointer"
        >
          <Search className="h-4 w-4 shrink-0 stroke-[1.5]" />
          <span className="truncate">Search for anything</span>
          <kbd className="ml-auto hidden sm:inline-flex items-center rounded border border-hairline/80 bg-surface-1 px-1.5 py-0.5 text-[10.5px] text-ink-tertiary tabular-nums">
            ⌘K
          </kbd>
        </button>

        <div ref={menuRef} className="relative flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="Account menu"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-[12px] font-medium text-primary hover:opacity-90 transition-opacity cursor-pointer"
          >
            {initial}
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-40 mt-2 w-56 overflow-hidden rounded-lg border border-hairline bg-surface-1 py-1.5 shadow-panel"
            >
              <div className="border-b border-hairline px-3 py-2">
                <p className="truncate text-[13px] font-medium text-ink">
                  {user?.fullName || 'User'}
                </p>
                {user?.email && (
                  <p className="truncate text-[11.5px] text-ink-tertiary">
                    {user.email}
                  </p>
                )}
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  logout()
                }}
                className="mt-1 flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-ink-subtle hover:bg-surface-2 hover:text-destructive transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 stroke-[1.6]" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
