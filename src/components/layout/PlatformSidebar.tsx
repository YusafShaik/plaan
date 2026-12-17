import { Building2, Settings, LogOut } from 'lucide-react'
import { NavItem } from './NavItem'
import { useAuth } from '../../hooks/useAuth'

export interface PlatformSidebarProps {
  activeTab: string
  onTabChange: (tabId: string) => void
}

export function PlatformSidebar({ activeTab, onTabChange }: PlatformSidebarProps) {
  const { user, logout } = useAuth()

  return (
    <aside className="flex h-screen w-[224px] shrink-0 flex-col border-r border-hairline/70 bg-[#fbfcfd] px-3 py-4 select-none">
      <div className="flex items-center justify-between gap-2 px-2 pb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary-soft text-[11px] font-medium text-primary"
            aria-hidden
          >
            P
          </span>
          <span className="truncate text-[13.5px] font-medium text-ink">plaan</span>
        </div>

        <span className="inline-flex items-center rounded-full bg-primary-soft px-2 py-0.5 text-[10.5px] font-medium text-primary">
          Platform
        </span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-0.5">
        <p className="px-2.5 pb-1 text-[11px] font-normal text-ink-tertiary">Administration</p>
        <NavItem
          id="organizations"
          label="Organizations"
          icon={Building2}
          isActive={activeTab === 'organizations'}
          onClick={() => onTabChange('organizations')}
        />
        <NavItem
          id="settings"
          label="Settings"
          icon={Settings}
          isActive={activeTab === 'settings'}
          onClick={() => onTabChange('settings')}
        />
      </div>

      <div className="mt-3 border-t border-hairline pt-3 space-y-2.5">
        <div className="flex items-center gap-2.5 px-1.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 border border-hairline text-ink text-xs font-medium">
            PA
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-ink">
              {user?.fullName || 'Platform Admin'}
            </p>
            <p className="truncate text-xs text-ink-subtle">
              {user?.email || 'platform@plaan.io'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-1">
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-ink-subtle hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </aside>
  )
}
