import {
  LayoutGrid,
  Database,
  ShoppingCart,
  Package,
  Factory,
  ShieldCheck,
  CircleDollarSign,
  Target,
  Truck,
  Wrench,
  Wallet,
  BarChart3,
  ClipboardCheck,
  GitBranch,
  Settings,
  Users,
  LogOut,
  Search,
  Moon,
  Sun,
  X,
} from 'lucide-react'
import { NavItem } from './NavItem'
import { useAuth } from '../../hooks/useAuth'
import { useThemeMode } from '../../hooks/useThemeMode'
import {
  canAccessFlowStudio,
  canUseApprovals,
  isModuleAccessible,
  isOrgAdminUser,
  TAB_TO_MODULE,
} from '../../lib/moduleAccess'
import { cn } from '../../lib/cn'

export interface SidebarProps {
  activeTab: string
  onTabChange: (tabId: string) => void
  onOpenCommandPalette?: () => void
  mobileOpen?: boolean
  onMobileClose?: () => void
}

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid, shortcut: 'G D' },
      { id: 'approvals', label: 'Approvals', icon: ClipboardCheck, shortcut: 'G V' },
      { id: 'reports', label: 'Reports', icon: BarChart3, shortcut: 'G R' },
    ],
  },
  {
    label: 'Supply & Production',
    items: [
      { id: 'procurement', label: 'Procurement', icon: ShoppingCart, shortcut: 'G P' },
      { id: 'inventory', label: 'Inventory', icon: Package, shortcut: 'G I' },
      { id: 'manufacturing', label: 'Manufacturing', icon: Factory, shortcut: 'G M' },
      { id: 'quality', label: 'Quality', icon: ShieldCheck, shortcut: 'G Q' },
    ],
  },
  {
    label: 'Revenue & Assets',
    items: [
      { id: 'crm', label: 'Leads & CRM', icon: Target, shortcut: 'G C' },
      { id: 'sales', label: 'Sales', icon: CircleDollarSign, shortcut: 'G S' },
      { id: 'dispatch', label: 'Dispatch', icon: Truck, shortcut: 'G L' },
      { id: 'finance', label: 'Finance', icon: Wallet, shortcut: 'G F' },
      { id: 'maintenance', label: 'Maintenance', icon: Wrench, shortcut: 'G W' },
    ],
  },
  {
    label: 'Directory',
    items: [{ id: 'master-data', label: 'Master Data', icon: Database, shortcut: 'G A' }],
  },
]

export function Sidebar({
  activeTab,
  onTabChange,
  onOpenCommandPalette,
  mobileOpen = false,
  onMobileClose,
}: SidebarProps) {
  const { user, organization, orgConfig, logout } = useAuth()
  const { isDark, toggle } = useThemeMode()
  const isAdmin = isOrgAdminUser(user)
  const canCustomize = canAccessFlowStudio(user, orgConfig)

  const userInitial = user?.fullName
    ? user.fullName.trim().charAt(0).toUpperCase()
    : 'U'

  const handleSelect = (tabId: string) => {
    onTabChange(tabId)
    onMobileClose?.()
  }

  const content = (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-hairline bg-canvas p-3.5 select-none">
      {/* Compact Brand + Workspace Header */}
      <div className="flex items-center justify-between gap-2 px-1.5 pb-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-primary text-primary-foreground text-xs font-semibold">
            <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6-1.41-1.41z" />
            </svg>
          </div>
          <div className="min-w-0">
            <span className="block text-[14px] font-semibold tracking-[-0.2px] text-ink leading-none">
              plaan
            </span>
            {organization && (
              <span className="mt-0.5 block truncate text-xs text-ink-subtle">
                {organization.name}
              </span>
            )}
          </div>
        </div>

        {onMobileClose && (
          <button
            type="button"
            onClick={onMobileClose}
            className="lg:hidden rounded-sm p-1 text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Cmd+K Quick Jump */}
      {onOpenCommandPalette && (
        <button
          type="button"
          onClick={() => {
            onMobileClose?.()
            onOpenCommandPalette()
          }}
          className="mb-4 flex h-8 w-full items-center justify-between rounded-md border border-hairline bg-surface-1 px-2.5 text-xs text-ink-subtle hover:border-hairline-strong hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-ink-tertiary" />
            <span>Jump to...</span>
          </span>
          <kbd className="rounded-xs border border-hairline bg-surface-2 px-1.5 py-0.5 font-mono text-xs font-medium text-ink-subtle tabular-nums">
            ⌘K
          </kbd>
        </button>
      )}

      {/* Grouped Navigation */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => {
            if (item.id === 'approvals') {
              return canUseApprovals(user, orgConfig)
            }
            const modKey = TAB_TO_MODULE[item.id]
            return isModuleAccessible(user, orgConfig, modKey)
          })
          if (visibleItems.length === 0) return null
          return (
            <div key={group.label} className="space-y-0.5">
              <p className="px-2.5 pb-1 text-eyebrow">{group.label}</p>
              {visibleItems.map((item) => (
                <NavItem
                  key={item.id}
                  id={item.id}
                  label={item.label}
                  icon={item.icon}
                  shortcut={item.shortcut}
                  isActive={activeTab === item.id}
                  onClick={() => handleSelect(item.id)}
                />
              ))}
            </div>
          )
        })}

        <div className="border-t border-hairline pt-2.5 space-y-0.5">
          {isAdmin && (
            <NavItem
              id="team"
              label="Team & Access"
              icon={Users}
              isActive={activeTab === 'team'}
              onClick={() => handleSelect('team')}
            />
          )}
          {canCustomize && (
            <NavItem
              id="customize"
              label="Flow Studio"
              icon={GitBranch}
              isActive={activeTab === 'customize'}
              onClick={() => handleSelect('customize')}
            />
          )}
          <NavItem
            id="settings"
            label="Settings"
            icon={Settings}
            isActive={activeTab === 'settings'}
            onClick={() => handleSelect('settings')}
          />
        </div>
      </div>

      {/* Compact User & Actions Footer */}
      <div className="mt-3 border-t border-hairline pt-3 space-y-2.5">
        <div className="flex items-center gap-2.5 px-1.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 border border-hairline-strong text-ink text-xs font-medium">
            {userInitial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-ink">
              {user?.fullName || 'User'}
            </p>
            <p className="truncate text-xs text-ink-subtle">
              {user?.email || ''}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={toggle}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 rounded-sm border border-hairline bg-surface-1 px-2.5 py-1 text-xs font-medium text-ink-subtle hover:border-hairline-strong hover:text-ink transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{isDark ? 'Light' : 'Dark'}</span>
          </button>

          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-xs font-medium text-ink-subtle hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </aside>
  )

  return (
    <>
      <div className="hidden lg:block h-screen shrink-0">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-[150] flex lg:hidden">
          <div
            className={cn('fixed inset-0 bg-black/75 backdrop-blur-xs')}
            onClick={onMobileClose}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  )
}
