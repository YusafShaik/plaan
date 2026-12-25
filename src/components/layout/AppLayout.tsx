import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Menu, Search } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { getSidebarSubItem } from './navConfig'
import { TopBar } from './TopBar'
import { CommandPalette } from './CommandPalette'
import { ContentCanvas } from './ContentCanvas'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { MandrenLogo } from '../ui/MandrenLogo'
import { PageHeader } from '../ui/PageHeader'
import { UnderlineTabs } from '../ui/Tabs'
import { Checkbox } from '../ui/Checkbox'
import { orgConfigService } from '../../services/orgConfigService'
import { toast } from '../../lib/feedback'
import { DashboardPage } from '../../pages/dashboard/DashboardPage'
import { MasterDataPage } from '../../pages/master-data/MasterDataPage'
import { ProcurementPage } from '../../pages/procurement/ProcurementPage'
import { InventoryPage } from '../../pages/inventory/InventoryPage'
import { ManufacturingPage } from '../../pages/manufacturing/ManufacturingPage'
import { LeadsPage } from '../../pages/crm/LeadsPage'
import { SalesPage } from '../../pages/sales/SalesPage'
import { DispatchPage } from '../../pages/dispatch/DispatchPage'
import { FinancePage } from '../../pages/finance/FinancePage'
import { QualityPage } from '../../pages/quality/QualityPage'
import { MaintenancePage } from '../../pages/maintenance/MaintenancePage'
import { ReportsPage } from '../../pages/reports/ReportsPage'
import { ApprovalsPage } from '../../pages/approvals/ApprovalsPage'
import { FlowStudioPage } from '../../pages/platform/FlowStudioPage'
import { DesignGalleryPage } from '../../pages/design/DesignGalleryPage'
import { TeamAndRolesPage } from '../../pages/team/TeamAndRolesPage'
import { PdfStudioPage } from '../../pages/settings/PdfStudioPage'
import { useAuth } from '../../hooks/useAuth'
import { canAccessFlowStudio, isOrgAdminUser, isTabAccessible } from '../../lib/moduleAccess'
import { useWorkspaceHotkeys } from '../../hooks/useWorkspaceHotkeys'
import type { PlaanNavigateDetail } from '../../lib/navigate'

export interface AppLayoutProps {
  children?: ReactNode
}

const TAB_TITLES: Record<string, string> = {
  dashboard: 'Home',
  approvals: 'Tasks',
  'master-data': 'Master data',
  procurement: 'Procurement',
  inventory: 'Inventory',
  manufacturing: 'Manufacturing',
  quality: 'Quality',
  crm: 'Leads',
  sales: 'Sales',
  dispatch: 'Dispatch',
  maintenance: 'Maintenance',
  finance: 'Finance',
  reports: 'Reports',
  team: 'Team & access',
  customize: 'Flow Studio',
  settings: 'Settings',
  'design-system': 'Design system',
}

const VALID_TABS = new Set(Object.keys(TAB_TITLES))

function readHashRoute(): { tab: string; reportId: string | null; section: string | null } {
  const raw = window.location.hash.replace(/^#\/?/, '')
  if (!raw) return { tab: 'dashboard', reportId: null, section: null }
  const [pathPart, queryPart] = raw.split('?')
  const segments = pathPart.split('/').filter(Boolean)
  const tab = segments[0] && VALID_TABS.has(segments[0]) ? segments[0] : 'dashboard'
  const params = new URLSearchParams(queryPart || '')
  return {
    tab,
    reportId: tab === 'reports' ? segments[1] ?? params.get('reportId') : null,
    section: params.get('section'),
  }
}

function writeHashRoute(tab: string, reportId?: string | null, section?: string | null) {
  let next = `#/${tab}`
  if (tab === 'reports' && reportId) next += `/${reportId}`
  if (section) next += `?section=${encodeURIComponent(section)}`
  if (window.location.hash !== next) {
    window.history.pushState(null, '', next)
  }
}

function SettingsView() {
  const { user, organization, orgConfig, refreshOrgConfig } = useAuth()
  const isAdmin = isOrgAdminUser(user)
  const settings = orgConfig?.workspaceSettings
  const [settingsTab, setSettingsTab] = useState<'general' | 'pdf'>('general')
  const [supplierPrefix, setSupplierPrefix] = useState(settings?.supplierCodePrefix ?? 'SUP-')
  const [warehousePrefix, setWarehousePrefix] = useState(settings?.warehouseCodePrefix ?? 'WH-')
  const [taxEnabled, setTaxEnabled] = useState(settings?.taxEnabled ?? false)
  const [gstin, setGstin] = useState(settings?.gstin ?? '')
  const [defaultGstPercent, setDefaultGstPercent] = useState(
    settings?.defaultGstPercent != null ? String(settings.defaultGstPercent) : ''
  )
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSupplierPrefix(settings?.supplierCodePrefix ?? 'SUP-')
      setWarehousePrefix(settings?.warehouseCodePrefix ?? 'WH-')
      setTaxEnabled(settings?.taxEnabled ?? false)
      setGstin(settings?.gstin ?? '')
      setDefaultGstPercent(
        settings?.defaultGstPercent != null ? String(settings.defaultGstPercent) : ''
      )
    }, 0)
    return () => window.clearTimeout(timer)
  }, [settings])

  const handleSaveWorkspace = async (e: FormEvent) => {
    e.preventDefault()
    if (!isAdmin) return
    const gst = defaultGstPercent.trim() === '' ? null : Number(defaultGstPercent)
    if (gst != null && (Number.isNaN(gst) || gst < 0 || gst > 100)) {
      toast.error('Default GST % must be between 0 and 100.')
      return
    }
    setSaving(true)
    try {
      await orgConfigService.updateOwnConfig({
        workspaceSettings: {
          supplierCodePrefix: supplierPrefix.trim() || 'SUP-',
          warehouseCodePrefix: warehousePrefix.trim() || 'WH-',
          taxEnabled,
          gstin: gstin.trim() || null,
          defaultGstPercent: gst,
          pdfTemplates: settings?.pdfTemplates,
        },
      })
      await refreshOrgConfig()
      toast.success('Workspace settings saved')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ContentCanvas
      maxWidth={settingsTab === 'pdf' ? 1280 : 'var(--content-max)'}
      className="space-y-6 pt-1"
    >
      <PageHeader
        title="Settings"
        description="Workspace details, document series, tax profile, and PDF templates."
      />

      <UnderlineTabs
        value={settingsTab}
        onChange={(id) => setSettingsTab(id as 'general' | 'pdf')}
        items={[
          { id: 'general', label: 'General' },
          { id: 'pdf', label: 'PDF Studio' },
        ]}
      />

      {settingsTab === 'pdf' ? (
        <PdfStudioPage />
      ) : (
        <>

      <div className="grid grid-cols-1 md:grid-cols-2 items-start gap-4">
        <section className="rounded-lg border border-hairline bg-surface-1 p-6 space-y-3">
          <h2 className="text-sm font-medium text-ink">Workspace</h2>
          <dl className="divide-y divide-hairline text-sm">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-subtle">Organization</dt>
              <dd className="font-medium text-ink">{organization?.name || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-subtle">Base currency</dt>
              <dd className="tabular-nums text-ink">
                {organization?.baseCurrency || 'INR'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 pt-2.5">
              <dt className="text-ink-subtle">Signed in as</dt>
              <dd className="font-medium text-ink">{user?.email || '—'}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-hairline bg-surface-1 p-6 space-y-3">
          <h2 className="text-sm font-medium text-ink">Appearance &amp; shortcuts</h2>
          <div className="divide-y divide-hairline">
            <div className="flex items-center justify-between pb-3">
              <div>
                <p className="text-sm font-medium text-ink">Theme</p>
                <p className="text-xs text-ink-subtle">Mercury light theme (only mode)</p>
              </div>
            </div>
            <div className="pt-3 space-y-2 text-xs text-ink-subtle">
              <div className="flex items-center justify-between">
                <span>Command palette &amp; live record search</span>
                <kbd className="rounded-xs border border-hairline bg-surface-2 px-2 py-0.5 text-xs font-medium text-ink tabular-nums">
                  ⌘K / Ctrl+K
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Create in active view · Focus search</span>
                <div className="flex items-center gap-1.5">
                  <kbd className="rounded-xs border border-hairline bg-surface-2 px-2 py-0.5 text-xs text-ink tabular-nums">
                    C
                  </kbd>
                  <kbd className="rounded-xs border border-hairline bg-surface-2 px-2 py-0.5 text-xs text-ink tabular-nums">
                    /
                  </kbd>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span>Row cursor &amp; open inspector</span>
                <kbd className="rounded-xs border border-hairline bg-surface-2 px-2 py-0.5 text-xs text-ink tabular-nums">
                  J / K · ↵
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Go to module (e.g. Dashboard / Procurement)</span>
                <kbd className="rounded-xs border border-hairline bg-surface-2 px-2 py-0.5 text-xs text-ink tabular-nums">
                  G then D / P / I / M
                </kbd>
              </div>
            </div>
          </div>
        </section>
      </div>

      {isAdmin && (
        <form
          onSubmit={handleSaveWorkspace}
          className="rounded-md border border-hairline bg-surface-1 p-6 space-y-5 max-w-3xl"
        >
          <div>
            <h2 className="text-sm font-medium text-ink">Document series &amp; tax</h2>
            <p className="mt-1 text-xs text-ink-subtle">
              Prefixes for auto-generated supplier and warehouse codes. Tax fields
              prepare GST on finance documents (full line tax comes next).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Supplier code prefix"
              value={supplierPrefix}
              onChange={(e) => setSupplierPrefix(e.target.value)}
              placeholder="SUP-"
              disabled={saving}
            />
            <Input
              label="Warehouse code prefix"
              value={warehousePrefix}
              onChange={(e) => setWarehousePrefix(e.target.value)}
              placeholder="WH-"
              disabled={saving}
            />
          </div>

          <Checkbox
            label="Enable tax profile (GST foundation)"
            checked={taxEnabled}
            onChange={(e) => setTaxEnabled(e.target.checked)}
            disabled={saving}
          />

          {taxEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Organization GSTIN"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="22AAAAA0000A1Z5"
                disabled={saving}
              />
              <Input
                label="Default GST %"
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={defaultGstPercent}
                onChange={(e) => setDefaultGstPercent(e.target.value)}
                placeholder="18"
                disabled={saving}
              />
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>
              Save settings
            </Button>
          </div>
        </form>
      )}
        </>
      )}
    </ContentCanvas>
  )
}

export function AppLayout({ children }: AppLayoutProps) {
  const { user, orgConfig } = useAuth()
  const isAdmin = isOrgAdminUser(user)
  const canCustomize = canAccessFlowStudio(user, orgConfig)
  const initial = readHashRoute()
  const [activeTab, setActiveTab] = useState<string>(initial.tab)
  const [navReportId, setNavReportId] = useState<string | null>(initial.reportId)
  const [navSection, setNavSection] = useState<string | null>(initial.section)
  const [sidebarSection, setSidebarSection] = useState<string | null>(initial.section)
  const [isPaletteOpen, setIsPaletteOpen] = useState(false)
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const { chordPending } = useWorkspaceHotkeys(!isPaletteOpen)
  const main = useRef<HTMLElement>(null)
  const content = useRef<HTMLElement>(null)
  const previousScreen = useRef({ tab: activeTab, section: sidebarSection, report: navReportId })
  const screenAnimation = useRef<Animation | null>(null)

  useLayoutEffect(() => {
    const previous = previousScreen.current
    previousScreen.current = { tab: activeTab, section: sidebarSection, report: navReportId }
    const changedTab = previous.tab !== activeTab
    const changedSection = previous.section !== sidebarSection && previous.section !== null
    const changedReport = previous.report !== navReportId
    if (!changedTab && !changedSection && !changedReport) return

    main.current?.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    screenAnimation.current?.cancel()
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      screenAnimation.current = content.current?.animate(
        [{ opacity: 0.8 }, { opacity: 1 }],
        { duration: 160, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
      ) ?? null
    }
  }, [activeTab, sidebarSection, navReportId])

  useEffect(() => {
    const subItem = sidebarSection ? getSidebarSubItem(activeTab, sidebarSection) : undefined
    const pageTitle = subItem?.label ?? TAB_TITLES[activeTab]
    document.title = pageTitle ? `${pageTitle} · Mandren` : 'Mandren'
  }, [activeTab, sidebarSection])

  useEffect(() => {
    if (!isTabAccessible(user, orgConfig, activeTab)) {
      const timer = window.setTimeout(() => {
        setActiveTab('dashboard')
        setNavReportId(null)
        setNavSection(null)
        writeHashRoute('dashboard')
      }, 0)
      return () => window.clearTimeout(timer)
    }
  }, [activeTab, user, orgConfig])

  useEffect(() => {
    const onNavigate = (event: Event) => {
      const detail = (event as CustomEvent<PlaanNavigateDetail>).detail
      if (!detail?.tab) return
      const tab = isTabAccessible(user, orgConfig, detail.tab) ? detail.tab : 'dashboard'
      setActiveTab(tab)
      setNavReportId(tab === detail.tab ? detail.reportId ?? null : null)
      setNavSection(tab === detail.tab ? detail.section ?? null : null)
      setSidebarSection(tab === detail.tab ? detail.section ?? null : null)
      writeHashRoute(tab, tab === detail.tab ? detail.reportId : null, tab === detail.tab ? detail.section : null)
    }
    const onPopOrHash = () => {
      const next = readHashRoute()
      const tab = isTabAccessible(user, orgConfig, next.tab) ? next.tab : 'dashboard'
      setActiveTab(tab)
      setNavReportId(tab === next.tab ? next.reportId : null)
      setNavSection(tab === next.tab ? next.section : null)
      setSidebarSection(tab === next.tab ? next.section : null)
      if (tab !== next.tab) writeHashRoute('dashboard')
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setIsPaletteOpen((open) => !open)
      }
    }

    window.addEventListener('plaan_navigate', onNavigate)
    window.addEventListener('hashchange', onPopOrHash)
    window.addEventListener('popstate', onPopOrHash)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('plaan_navigate', onNavigate)
      window.removeEventListener('hashchange', onPopOrHash)
      window.removeEventListener('popstate', onPopOrHash)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [user, orgConfig])

  const handleTabChange = (tab: string) => {
    const next = isTabAccessible(user, orgConfig, tab) ? tab : 'dashboard'
    setActiveTab(next)
    setNavReportId(null)
    setNavSection(null)
    setSidebarSection(null)
    writeHashRoute(next)
  }

  const handleSectionChange = useCallback(
    (tab: string, section: string) => {
      const next = isTabAccessible(user, orgConfig, tab) ? tab : 'dashboard'
      setActiveTab(next)
      setNavReportId(null)
      setNavSection(section)
      setSidebarSection(section)
      writeHashRoute(next, null, section)
    },
    [user, orgConfig]
  )

  const handleModuleSectionSync = useCallback((section: string) => {
    setSidebarSection(section)
  }, [])

  const clearNavHints = useCallback(() => {
    setNavReportId(null)
    setNavSection(null)
  }, [])

  return (
    <div className="flex h-screen w-full bg-canvas text-ink overflow-hidden">
      <Sidebar
        activeTab={activeTab}
        activeSection={sidebarSection}
        onTabChange={handleTabChange}
        onSectionChange={handleSectionChange}
        onOpenCommandPalette={() => setIsPaletteOpen(true)}
        mobileOpen={isMobileNavOpen}
        onMobileClose={() => setIsMobileNavOpen(false)}
      />

      <main ref={main} className="flex-1 flex flex-col h-screen overflow-x-hidden overflow-y-auto bg-canvas min-w-0 [scrollbar-gutter:stable]">
        <TopBar onOpenCommandPalette={() => setIsPaletteOpen(true)} />

        <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-hairline bg-surface-1 px-4 py-2.5 lg:hidden">
          <button
            type="button"
            onClick={() => setIsMobileNavOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
          >
            <Menu className="h-4 w-4" />
            <span>Menu</span>
          </button>
          <MandrenLogo compact />
          <button
            type="button"
            onClick={() => setIsPaletteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface-1 px-3 py-1.5 text-xs text-ink-subtle hover:bg-surface-2 cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search</span>
          </button>
        </div>

        <section ref={content} data-workspace-screen className="flex-1 px-4 sm:px-6 lg:px-8 pt-6 pb-10 w-full">
          {children ? (
            children
          ) : activeTab === 'dashboard' ? (
            <DashboardPage />
          ) : activeTab === 'master-data' ? (
            <MasterDataPage
              initialSection={navSection}
              onInitialSectionConsumed={clearNavHints}
              onActiveSectionChange={handleModuleSectionSync}
            />
          ) : activeTab === 'procurement' ? (
            <ProcurementPage
              initialSection={navSection}
              onInitialSectionConsumed={clearNavHints}
              onActiveSectionChange={handleModuleSectionSync}
            />
          ) : activeTab === 'inventory' ? (
            <InventoryPage
              initialSection={navSection}
              onInitialSectionConsumed={clearNavHints}
              onActiveSectionChange={handleModuleSectionSync}
            />
          ) : activeTab === 'manufacturing' ? (
            <ManufacturingPage
              initialSection={navSection}
              onInitialSectionConsumed={clearNavHints}
              onActiveSectionChange={handleModuleSectionSync}
            />
          ) : activeTab === 'crm' ? (
            <LeadsPage
              initialSection={navSection}
              onInitialSectionConsumed={clearNavHints}
            />
          ) : activeTab === 'sales' ? (
            <SalesPage />
          ) : activeTab === 'dispatch' ? (
            <DispatchPage />
          ) : activeTab === 'finance' ? (
            <FinancePage
              initialSection={navSection}
              onInitialSectionConsumed={clearNavHints}
              onActiveSectionChange={handleModuleSectionSync}
            />
          ) : activeTab === 'quality' ? (
            <QualityPage
              initialSection={navSection}
              onInitialSectionConsumed={clearNavHints}
              onActiveSectionChange={handleModuleSectionSync}
            />
          ) : activeTab === 'maintenance' ? (
            <MaintenancePage
              initialSection={navSection}
              onInitialSectionConsumed={clearNavHints}
            />
          ) : activeTab === 'approvals' ? (
            <ApprovalsPage />
          ) : activeTab === 'team' && isAdmin ? (
            <TeamAndRolesPage />
          ) : activeTab === 'team' ? (
            <DashboardPage />
          ) : activeTab === 'customize' && canCustomize ? (
            <FlowStudioPage />
          ) : activeTab === 'customize' ? (
            <DashboardPage />
          ) : activeTab === 'reports' ? (
            <ReportsPage
              initialReportId={navReportId}
            />
          ) : activeTab === 'design-system' ? (
            <DesignGalleryPage />
          ) : (
            <SettingsView />
          )}
        </section>
      </main>

      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
      />

      {chordPending && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[250] flex items-center gap-2 rounded-md border border-hairline-strong bg-surface-3 px-3 py-1.5 text-xs text-ink shadow-panel"
        >
          <kbd className="text-primary-hover font-medium tabular-nums">G</kbd>
          <span className="text-ink-subtle">→ D Dash · P Proc · I Inv · M Mfg · Q QC · C CRM · S Sales · F Fin</span>
        </div>
      )}
    </div>
  )
}
