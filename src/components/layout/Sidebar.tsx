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
  X,
  Terminal,
} from 'lucide-react'
import { NavItem } from './NavItem'
import { useAuth } from '../../hooks/useAuth'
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

/** Existing Plan M modules only — no invented product modes. */
const NAV_GROUPS = [
  {
    label: null as string | null,
    items: [
      { id: 'dashboard', label: 'Home', icon: LayoutGrid, shortcut: 'G D' },
      { id: 'approvals', label: 'Tasks', icon: ClipboardCheck, shortcut: 'G V' },
      { id: 'reports', label: 'Reports', icon: BarChart3, shortcut: 'G R' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'procurement', label: 'Procurement', icon: ShoppingCart, shortcut: 'G P' },
      { id: 'inventory', label: 'Inventory', icon: Package, shortcut: 'G I' },
      { id: 'manufacturing', label: 'Manufacturing', icon: Factory, shortcut: 'G M' },
      { id: 'quality', label: 'Quality', icon: ShieldCheck, shortcut: 'G Q' },
    ],
  },
  {
    label: 'Revenue',
    items: [
      { id: 'crm', label: 'Leads', icon: Target, shortcut: 'G C' },
      { id: 'sales', label: 'Sales', icon: CircleDollarSign, shortcut: 'G S' },
      { id: 'dispatch', label: 'Dispatch', icon: Truck, shortcut: 'G L' },
      { id: 'finance', label: 'Finance', icon: Wallet, shortcut: 'G F' },
      { id: 'maintenance', label: 'Maintenance', icon: Wrench, shortcut: 'G W' },
    ],
  },
  {
    label: 'Directory',
    items: [{ id: 'master-data', label: 'Master data', icon: Database, shortcut: 'G A' }],
  },
]

/**
 * Production sidebar — org header, soft active pills, quiet section labels.
 * Design-system playground is intentionally not listed (dev-only route).
 * @see https://mobbin.com/screens/d575358b-679b-4d52-aa98-5026970291b3
 */
export function Sidebar({
  activeTab,
  onTabChange,
  onOpenCommandPalette,
  mobileOpen = false,
  onMobileClose,
}: SidebarProps) {
  const { user, organization, orgConfig } = useAuth()
  const isAdmin = isOrgAdminUser(user)
  const canCustomize = canAccessFlowStudio(user, orgConfig)

  const orgName = organization?.name?.trim() || 'plaan'
  const orgInitial = orgName.charAt(0).toUpperCase() || 'P'

  const handleSelect = (tabId: string) => {
    onTabChange(tabId)
    onMobileClose?.()
  }

  const content = (
    <aside className="flex h-full w-[224px] shrink-0 flex-col border-r border-hairline/70 bg-[#fbfcfd] px-3 py-4 select-none">
      <div className="flex items-center justify-between gap-2 px-2 pb-4">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary-soft text-[11px] font-medium text-primary"
            aria-hidden
          >
            {orgInitial}
          </span>
          <p className="truncate text-[13.5px] font-medium text-ink leading-tight">
            {orgName}
          </p>
        </div>
        {onMobileClose && (
          <button
            type="button"
            onClick={onMobileClose}
            className="lg:hidden rounded-full p-1.5 text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
        {NAV_GROUPS.map((group, gi) => {
          const visibleItems = group.items.filter((item) => {
            if (item.id === 'approvals') {
              return canUseApprovals(user, orgConfig)
            }
            const modKey = TAB_TO_MODULE[item.id]
            if (!modKey) return true
            return isModuleAccessible(user, orgConfig, modKey)
          })
          if (visibleItems.length === 0) return null
          return (
            <div key={group.label ?? `g-${gi}`} className="space-y-0.5">
              {group.label && (
                <p className="px-2.5 pb-1 text-[11px] font-normal text-ink-tertiary">
                  {group.label}
                </p>
              )}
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
              {gi === 0 && onOpenCommandPalette && (
                <NavItem
                  id="command"
                  label="Command"
                  icon={Terminal}
                  shortcut="⌘K"
                  isActive={false}
                  onClick={() => {
                    onMobileClose?.()
                    onOpenCommandPalette()
                  }}
                />
              )}
            </div>
          )
        })}

        <div className="border-t border-hairline pt-3 space-y-0.5">
          {isAdmin && (
            <NavItem
              id="team"
              label="Team & access"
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
    </aside>
  )

  return (
    <>
      <div className="hidden lg:block h-screen shrink-0">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-[150] flex lg:hidden">
          <div
            className={cn('fixed inset-0 bg-black/40 backdrop-blur-[2px]')}
            onClick={onMobileClose}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full shadow-panel">{content}</div>
        </div>
      )}
    </>
  )
}
