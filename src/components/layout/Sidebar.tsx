import { useState, type ComponentType } from 'react'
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
  BarChart3,
  ClipboardCheck,
  GitBranch,
  Settings,
  Users,
  X,
  FileInput,
  FileOutput,
  ArrowUpRight,
  ArrowDownLeft,
  RotateCcw,
  Receipt,
  CreditCard,
  BookOpen,
  Landmark,
  Tag,
} from 'lucide-react'
import { NavItem } from './NavItem'
import { SIDEBAR_SUB_ITEMS } from './navConfig'
import { useAuth } from '../../hooks/useAuth'
import {
  canAccessFlowStudio,
  canUseApprovals,
  isModuleAccessible,
  isOrgAdminUser,
  TAB_TO_MODULE,
} from '../../lib/moduleAccess'
import { cn } from '../../lib/cn'

export type NavMode = 'ops' | 'sales' | 'books'

export interface SidebarProps {
  activeTab: string
  activeSection?: string | null
  onTabChange: (tabId: string) => void
  onSectionChange?: (tabId: string, sectionId: string) => void
  onOpenCommandPalette?: () => void
  mobileOpen?: boolean
  onMobileClose?: () => void
}

interface ModeNavEntry {
  key: string
  tabId: string
  sectionId?: string
  label: string
  icon: ComponentType<{ className?: string }>
  shortcut?: string
  hasAccordion?: boolean
}

const CORE_ITEMS = [
  { id: 'dashboard', label: 'Home', icon: LayoutGrid, shortcut: 'G D' },
  { id: 'approvals', label: 'Tasks', icon: ClipboardCheck, shortcut: 'G V' },
]

const OPS_ITEMS: ModeNavEntry[] = [
  { key: 'procurement', tabId: 'procurement', label: 'Procurement', icon: ShoppingCart, shortcut: 'G P', hasAccordion: true },
  { key: 'inventory', tabId: 'inventory', label: 'Inventory', icon: Package, shortcut: 'G I', hasAccordion: true },
  { key: 'manufacturing', tabId: 'manufacturing', label: 'Manufacturing', icon: Factory, shortcut: 'G M', hasAccordion: true },
  { key: 'quality', tabId: 'quality', label: 'Quality', icon: ShieldCheck, shortcut: 'G Q', hasAccordion: true },
  { key: 'maintenance', tabId: 'maintenance', label: 'Maintenance', icon: Wrench, shortcut: 'G W' },
  { key: 'master-data', tabId: 'master-data', label: 'Master data', icon: Database, shortcut: 'G A', hasAccordion: true },
  { key: 'reports', tabId: 'reports', label: 'Reports', icon: BarChart3, shortcut: 'G R' },
]

const SALES_ITEMS: ModeNavEntry[] = [
  { key: 'crm', tabId: 'crm', label: 'Leads', icon: Target, shortcut: 'G C' },
  { key: 'sales', tabId: 'sales', label: 'Sales', icon: CircleDollarSign, shortcut: 'G S' },
  { key: 'dispatch', tabId: 'dispatch', label: 'Dispatch', icon: Truck, shortcut: 'G L' },
  { key: 'sales-customers', tabId: 'master-data', sectionId: 'customers', label: 'Customers', icon: Users },
  { key: 'sales-price-lists', tabId: 'master-data', sectionId: 'price-lists', label: 'Price lists', icon: Tag },
  { key: 'sales-reports', tabId: 'reports', label: 'Reports', icon: BarChart3 },
]

const BOOKS_ITEMS: ModeNavEntry[] = [
  { key: 'fin-purchase-invoices', tabId: 'finance', sectionId: 'purchase-invoices', label: 'Purchase invoices', icon: FileInput },
  { key: 'fin-sales-invoices', tabId: 'finance', sectionId: 'sales-invoices', label: 'Sales invoices', icon: FileOutput },
  { key: 'fin-payments', tabId: 'finance', sectionId: 'payments', label: 'Payments', icon: ArrowUpRight },
  { key: 'fin-receipts', tabId: 'finance', sectionId: 'receipts', label: 'Receipts', icon: ArrowDownLeft },
  { key: 'fin-credit-notes', tabId: 'finance', sectionId: 'credit-notes', label: 'Credit notes', icon: RotateCcw },
  { key: 'fin-expenses', tabId: 'finance', sectionId: 'expenses', label: 'Expenses', icon: Receipt },
  { key: 'fin-customer-credit', tabId: 'finance', sectionId: 'customer-credit', label: 'Customer credit', icon: CreditCard },
  { key: 'fin-accounting', tabId: 'finance', sectionId: 'accounting', label: 'General ledger', icon: BookOpen },
  { key: 'fin-gst-returns', tabId: 'finance', sectionId: 'gst-returns', label: 'GST returns', icon: Landmark },
]

const SUB_ROW_HEIGHT = 32 // px — matches h-8 so the sliding indigo rail notch lands pixel-on-center.

function inferModeForRoute(activeTab: string, activeSection: string | null): NavMode | null {
  if (activeTab === 'finance') return 'books'
  if (activeTab === 'crm' || activeTab === 'sales' || activeTab === 'dispatch') return 'sales'
  if (
    activeTab === 'master-data' &&
    (activeSection === 'customers' || activeSection === 'price-lists')
  ) {
    return null // accessible from both Ops and Sales — keep user's current mode
  }
  if (
    activeTab === 'procurement' ||
    activeTab === 'inventory' ||
    activeTab === 'manufacturing' ||
    activeTab === 'quality' ||
    activeTab === 'maintenance' ||
    activeTab === 'master-data'
  ) {
    return 'ops'
  }
  return null
}

/**
 * Latest Mercury-style sidebar:
 * - Segmented `Ops | Sales | Books` mode switcher with sliding indicator pill (like Mercury Banking | Payroll | Books)
 * - Hover icon → chevron morph on parent items with submenus
 * - Smooth CSS grid accordion expand/collapse
 * - Vertical hairline rail with sliding 2px indigo active notch (no chunky gray child pill)
 * - Invisible-at-rest thin scrollbar & pinned bottom utility footer
 */
export function Sidebar({
  activeTab,
  activeSection = null,
  onTabChange,
  onSectionChange,
  mobileOpen = false,
  onMobileClose,
}: SidebarProps) {
  const { user, organization, orgConfig } = useAuth()
  const isAdmin = isOrgAdminUser(user)
  const canCustomize = canAccessFlowStudio(user, orgConfig)

  const orgName = organization?.name?.trim() || 'Workspace'
  const orgInitials = orgName.split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0].toUpperCase())
    .join('')

  const filterEntries = (entries: ModeNavEntry[]) =>
    entries.filter((entry) => {
      const modKey = TAB_TO_MODULE[entry.tabId]
      if (!modKey) return true
      return isModuleAccessible(user, orgConfig, modKey)
    })

  const opsItems = filterEntries(OPS_ITEMS)
  const salesItems = filterEntries(SALES_ITEMS)
  const booksItems = filterEntries(BOOKS_ITEMS)

  const availableModes: Array<{ id: NavMode; label: string; items: ModeNavEntry[] }> = [
    ...(opsItems.length > 0 ? [{ id: 'ops' as const, label: 'Ops', items: opsItems }] : []),
    ...(salesItems.length > 0 ? [{ id: 'sales' as const, label: 'Sales', items: salesItems }] : []),
    ...(booksItems.length > 0 ? [{ id: 'books' as const, label: 'Books', items: booksItems }] : []),
  ]

  const [manualMode, setManualMode] = useState<NavMode>('ops')
  const [routeKey, setRouteKey] = useState(`${activeTab}:${activeSection ?? ''}`)
  const [openMenuId, setOpenMenuId] = useState<string | null>(
    SIDEBAR_SUB_ITEMS[activeTab] ? activeTab : null
  )

  // Sync mode & open accordion when the route itself changes externally (React-idiomatic render sync)
  const currentRouteKey = `${activeTab}:${activeSection ?? ''}`
  if (currentRouteKey !== routeKey) {
    setRouteKey(currentRouteKey)
    const inferred = inferModeForRoute(activeTab, activeSection)
    if (inferred && availableModes.some((m) => m.id === inferred)) {
      setManualMode(inferred)
    }
    if (SIDEBAR_SUB_ITEMS[activeTab]) {
      setOpenMenuId(activeTab)
    } else if (activeTab === 'finance') {
      setOpenMenuId(null)
    }
  }

  const activeMode = availableModes.some((m) => m.id === manualMode)
    ? manualMode
    : availableModes[0]?.id ?? 'ops'
  const activeModeIndex = Math.max(
    0,
    availableModes.findIndex((m) => m.id === activeMode)
  )
  const currentModeItems =
    availableModes.find((m) => m.id === activeMode)?.items ?? []

  const handleSelectTab = (tabId: string) => {
    onTabChange(tabId)
    onMobileClose?.()
  }

  const handleSelectSection = (tabId: string, sectionId: string) => {
    if (onSectionChange) {
      onSectionChange(tabId, sectionId)
    } else {
      onTabChange(tabId)
    }
    onMobileClose?.()
  }

  const handleParentClick = (entry: ModeNavEntry) => {
    const hasSub = Boolean(entry.hasAccordion && SIDEBAR_SUB_ITEMS[entry.tabId]?.length)
    if (!hasSub) {
      setOpenMenuId(null)
      if (entry.sectionId) {
        handleSelectSection(entry.tabId, entry.sectionId)
      } else {
        handleSelectTab(entry.tabId)
      }
      return
    }

    if (openMenuId === entry.tabId) {
      // Smoothly collapse if already open
      setOpenMenuId(null)
      return
    }

    // Open submenu smoothly & navigate into module if not already there
    setOpenMenuId(entry.tabId)
    if (activeTab !== entry.tabId) {
      onTabChange(entry.tabId)
    }
  }

  const isEntryActive = (entry: ModeNavEntry): boolean => {
    if (entry.sectionId) {
      const resolvedFinanceSection =
        activeTab === 'finance'
          ? activeSection || SIDEBAR_SUB_ITEMS.finance[0]?.id
          : null
      if (entry.tabId === 'finance') {
        return activeTab === 'finance' && resolvedFinanceSection === entry.sectionId
      }
      return activeTab === entry.tabId && activeSection === entry.sectionId
    }
    return activeTab === entry.tabId
  }

  const visibleCoreItems = CORE_ITEMS.filter((item) => {
    if (item.id === 'approvals') return canUseApprovals(user, orgConfig)
    return true
  })

  const content = (
    <aside className="flex h-full w-[236px] shrink-0 flex-col border-r border-hairline/70 bg-[#fbfcfd] select-none">
      {/* Org Header — matches TopBar height (56px) so hairlines align cleanly */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-[11px] font-semibold text-primary-hover">
            {orgInitials}
          </span>
          <span title={orgName} className="truncate text-[14px] leading-5 font-semibold text-ink">
            {orgName}
          </span>
        </div>
        {onMobileClose && (
          <button
            type="button"
            onClick={onMobileClose}
            className="lg:hidden shrink-0 rounded-full p-1.5 text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Mercury-style Segmented Switcher (Ops | Sales | Books) */}
      {availableModes.length > 1 && (
        <div className="shrink-0 px-3 pb-3">
          <div
            role="tablist"
            aria-label="Workspace mode"
            className="relative grid rounded-lg bg-surface-2/85 p-[3px]"
            style={{ gridTemplateColumns: `repeat(${availableModes.length}, minmax(0, 1fr))` }}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute top-[3px] bottom-[3px] left-[3px] rounded-[6px] bg-surface-1 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-hairline/70 transition-transform motion-reduce:transition-none duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
              style={{
                width: `calc((100% - 6px) / ${availableModes.length})`,
                transform: `translateX(${activeModeIndex * 100}%)`,
              }}
            />
            {availableModes.map((mode) => {
              const selected = mode.id === activeMode
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setManualMode(mode.id)}
                  className={cn(
                    'relative z-10 h-7 rounded-[6px] text-[12px] leading-none transition-colors motion-reduce:transition-none duration-150 cursor-pointer',
                    selected
                      ? 'font-medium text-ink'
                      : 'font-normal text-ink-subtle hover:text-ink'
                  )}
                >
                  {mode.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Scrollable Middle Navigation (whisper-thin scroll only on hover) */}
      <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-3 pb-2">
        {/* Core pinned links */}
        <div className="space-y-0.5">
          {visibleCoreItems.map((item) => (
            <NavItem
              key={item.id}
              id={item.id}
              label={item.label}
              icon={item.icon}
              shortcut={item.shortcut}
              isActive={activeTab === item.id}
              onClick={() => handleSelectTab(item.id)}
            />
          ))}
        </div>

        {/* Single quiet divider like Mercury */}
        <div className="my-3 border-t border-hairline/70 mx-1" />

        {/* Active mode items */}
        <div key={activeMode} className="space-y-0.5 animate-workspace-enter">
          {currentModeItems.map((entry) => {
            const subItems = entry.hasAccordion ? SIDEBAR_SUB_ITEMS[entry.tabId] : undefined
            const hasSub = Boolean(subItems?.length)
            const isExpanded = hasSub && openMenuId === entry.tabId
            const entryActive = isEntryActive(entry)

            const resolvedSection =
              hasSub && activeTab === entry.tabId && subItems
                ? subItems.some((s) => s.id === activeSection)
                  ? activeSection
                  : subItems[0].id
                : null
            const activeSubIndex =
              subItems && resolvedSection
                ? subItems.findIndex((s) => s.id === resolvedSection)
                : -1

            return (
              <div key={entry.key}>
                <NavItem
                  id={entry.key}
                  label={entry.label}
                  icon={entry.icon}
                  shortcut={entry.shortcut}
                  isActive={entryActive}
                  hasSubmenu={hasSub}
                  isExpanded={isExpanded}
                  onClick={() => handleParentClick(entry)}
                />

                {hasSub && subItems && (
                  <div
                    className={cn(
                      'grid transition-[grid-template-rows,opacity] motion-reduce:transition-none duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
                      isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    )}
                  >
                    <div className="overflow-hidden">
                      <div className="relative ml-[17px] mt-0.5 mb-1.5">
                        {/* Continuous subtle hairline rail */}
                        <span
                          aria-hidden
                          className="absolute left-0 top-1 bottom-1 w-px bg-[#dcdce5]"
                        />
                        {/* Sliding 2px indigo active notch (exact Mercury signature) */}
                        <span
                          aria-hidden
                          className={cn(
                            'absolute left-[-0.5px] top-0 h-[18px] w-[2px] rounded-full bg-primary transition-[transform,opacity] motion-reduce:transition-none duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
                            activeSubIndex >= 0 ? 'opacity-100' : 'opacity-0'
                          )}
                          style={{
                            transform: `translateY(${Math.max(0, activeSubIndex) * SUB_ROW_HEIGHT + 7}px)`,
                          }}
                        />

                        {subItems.map((sub) => {
                          const isSubActive =
                            activeTab === entry.tabId && resolvedSection === sub.id
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              tabIndex={isExpanded ? 0 : -1}
                              onClick={() => handleSelectSection(entry.tabId, sub.id)}
                              className={cn(
                                'flex h-8 w-full items-center pl-4 pr-2 text-left text-[13px] leading-5 cursor-pointer',
                                'transition-[color,transform] motion-reduce:transition-none duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
                                isSubActive
                                  ? 'font-medium text-ink'
                                  : 'font-normal text-ink-subtle hover:text-ink hover:translate-x-[1.5px]'
                              )}
                            >
                              <span className="truncate">{sub.label}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Pinned Utility Footer */}
      <div className="shrink-0 border-t border-hairline/70 px-3 py-2.5 space-y-0.5">
        {isAdmin && (
          <NavItem
            id="team"
            label="Team & access"
            icon={Users}
            isActive={activeTab === 'team'}
            onClick={() => handleSelectTab('team')}
          />
        )}
        {canCustomize && (
          <NavItem
            id="customize"
            label="Flow Studio"
            icon={GitBranch}
            isActive={activeTab === 'customize'}
            onClick={() => handleSelectTab('customize')}
          />
        )}
        <NavItem
          id="settings"
          label="Settings"
          icon={Settings}
          isActive={activeTab === 'settings'}
          onClick={() => handleSelectTab('settings')}
        />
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
