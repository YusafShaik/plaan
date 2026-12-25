import { Building2, Inbox, Settings, LogOut } from 'lucide-react'
import { NavItem } from './NavItem'
import { MandrenLogo } from '../ui/MandrenLogo'
import { useAuth } from '../../hooks/useAuth'

export interface PlatformSidebarProps {
  activeTab: string
  onTabChange: (tabId: string) => void
}

/**
 * Mercury-aligned Platform Admin sidebar:
 * - Matches tenant sidebar width (236px) & header height (56px)
 * - Whisper-quiet divider, clean active pills, pinned operator footer
 */
export function PlatformSidebar({ activeTab, onTabChange }: PlatformSidebarProps) {
  const { user, logout } = useAuth()
  const initials = (user?.fullName || 'PA')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')

  return (
    <aside className="flex h-screen w-[236px] shrink-0 flex-col border-r border-hairline/70 bg-surface-1 select-none">
      {/* Header — 56px matches workspace chrome */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-4">
        <MandrenLogo compact />

        <span className="inline-flex items-center rounded-full bg-surface-2 px-2 py-0.5 text-[10.5px] font-medium text-ink-subtle">
          Platform
        </span>
      </div>

      {/* Navigation */}
      <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-3 pt-1 space-y-0.5">
        <NavItem
          id="organizations"
          label="Organizations"
          icon={Building2}
          isActive={activeTab === 'organizations'}
          onClick={() => onTabChange('organizations')}
        />
        <NavItem
          id="sales"
          label="Sales inquiries"
          icon={Inbox}
          isActive={activeTab === 'sales'}
          onClick={() => onTabChange('sales')}
        />
        <NavItem
          id="settings"
          label="Settings"
          icon={Settings}
          isActive={activeTab === 'settings'}
          onClick={() => onTabChange('settings')}
        />
      </div>

      {/* Pinned Operator Footer */}
      <div className="shrink-0 border-t border-hairline/70 px-3 py-3 space-y-2">
        <div className="flex items-center gap-2.5 px-1.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary text-[11px] font-semibold">
            {initials || 'PA'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-medium text-ink leading-tight">
              {user?.fullName || 'Platform Admin'}
            </p>
            {user?.email && <p className="truncate text-[11.5px] text-ink-tertiary">{user.email}</p>}
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-[12.5px] font-normal text-ink-subtle hover:bg-surface-2/75 hover:text-destructive transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5 stroke-[1.6]" />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  )
}
