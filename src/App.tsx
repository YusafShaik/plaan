import { lazy, Suspense, useEffect, useState } from 'react'
import { Palette, ShieldCheck, UserRound } from 'lucide-react'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './hooks/useAuth'
import { LoginPage } from './pages/LoginPage'
import { AppLayout } from './components/layout/AppLayout'
import { PlatformSidebar } from './components/layout/PlatformSidebar'
import { ContentCanvas } from './components/layout/ContentCanvas'
import { PageHeader } from './components/ui/PageHeader'
import { Badge } from './components/ui/Badge'
import { OrganizationsPage } from './pages/platform/OrganizationsPage'
import { FeedbackHost } from './components/ui/FeedbackHost'
import { cn } from './lib/cn'

const ShopFloorKioskPage = lazy(() =>
  import('./pages/kiosk/ShopFloorKioskPage').then((m) => ({ default: m.ShopFloorKioskPage }))
)
const MobilePosPage = lazy(() =>
  import('./pages/sales/MobilePosPage').then((m) => ({ default: m.MobilePosPage }))
)
const ExternalPortalPage = lazy(() =>
  import('./pages/portal/ExternalPortalPage').then((m) => ({ default: m.ExternalPortalPage }))
)
function PlatformSettingsView() {
  const { user } = useAuth()
  const [section, setSection] = useState<'general' | 'access' | 'appearance'>('general')

  const navItems: Array<{ id: 'general' | 'access' | 'appearance'; label: string; icon: typeof UserRound }> = [
    { id: 'general', label: 'Operator profile', icon: UserRound },
    { id: 'access', label: 'Access & scope', icon: ShieldCheck },
    { id: 'appearance', label: 'Appearance', icon: Palette },
  ]

  return (
    <ContentCanvas maxWidth={1280} className="space-y-6">
      <PageHeader
        title="Platform settings"
        description="Global operator profile, access scope, and console defaults."
      />

      <div className="grid grid-cols-1 lg:grid-cols-[224px_minmax(0,1fr)] gap-7 lg:gap-9 items-start pt-1">
        <aside className="lg:sticky lg:top-6 space-y-1">
          <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-[0.04em] text-ink-tertiary">
            Console
          </p>
          <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = section === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={cn(
                    'flex shrink-0 lg:w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors cursor-pointer whitespace-nowrap',
                    isActive
                      ? 'bg-surface-2 font-medium text-ink'
                      : 'font-normal text-ink-subtle hover:bg-surface-2/60 hover:text-ink'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 stroke-[1.7]',
                      isActive ? 'text-primary' : 'text-ink-tertiary'
                    )}
                  />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
        </aside>

        <div className="max-w-[720px] min-w-0 space-y-5">
          {section === 'general' ? (
            <>
              <div className="border-b border-hairline/70 pb-4">
                <h2 className="text-[17px] font-medium tracking-[-0.015em] text-ink">Operator profile</h2>
                <p className="mt-1 text-[13px] text-ink-subtle">
                  Identity used when creating tenant organizations and configuring workspace flows.
                </p>
              </div>
              <dl className="divide-y divide-hairline/65 border-b border-hairline/65 text-[13.5px]">
                <div className="flex items-center justify-between gap-4 py-4">
                  <dt className="text-ink-subtle">Full name</dt>
                  <dd className="font-medium text-ink">{user?.fullName || 'Platform Administrator'}</dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-4">
                  <dt className="text-ink-subtle">Email</dt>
                  <dd className="font-medium text-ink">{user?.email || '—'}</dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-4">
                  <dt className="text-ink-subtle">Role</dt>
                  <dd>
                    <Badge variant="brand" size="sm">Platform Admin</Badge>
                  </dd>
                </div>
              </dl>
            </>
          ) : section === 'access' ? (
            <>
              <div className="border-b border-hairline/70 pb-4">
                <h2 className="text-[17px] font-medium tracking-[-0.015em] text-ink">Access &amp; scope</h2>
                <p className="mt-1 text-[13px] text-ink-subtle">
                  Permissions granted to this console session across tenant workspaces.
                </p>
              </div>
              <dl className="divide-y divide-hairline/65 border-b border-hairline/65 text-[13.5px]">
                <div className="flex items-center justify-between gap-4 py-4">
                  <div>
                    <dt className="font-medium text-ink">Tenant provisioning</dt>
                    <dd className="mt-0.5 text-[12.5px] text-ink-subtle">Create, suspend, and reactivate customer organizations.</dd>
                  </div>
                  <Badge variant="success" size="sm">Enabled</Badge>
                </div>
                <div className="flex items-center justify-between gap-4 py-4">
                  <div>
                    <dt className="font-medium text-ink">Flow Studio override</dt>
                    <dd className="mt-0.5 text-[12.5px] text-ink-subtle">Configure approval flows, modules, and fields for any workspace.</dd>
                  </div>
                  <Badge variant="success" size="sm">Enabled</Badge>
                </div>
                <div className="flex items-center justify-between gap-4 py-4">
                  <div>
                    <dt className="font-medium text-ink">Admin password reset</dt>
                    <dd className="mt-0.5 text-[12.5px] text-ink-subtle">Issue temporary passwords for tenant Org Admins.</dd>
                  </div>
                  <Badge variant="success" size="sm">Enabled</Badge>
                </div>
              </dl>
            </>
          ) : (
            <>
              <div className="border-b border-hairline/70 pb-4">
                <h2 className="text-[17px] font-medium tracking-[-0.015em] text-ink">Appearance</h2>
                <p className="mt-1 text-[13px] text-ink-subtle">
                  Visual theme and layout density applied across the Platform console.
                </p>
              </div>
              <dl className="divide-y divide-hairline/65 border-b border-hairline/65 text-[13.5px]">
                <div className="flex items-center justify-between gap-4 py-4">
                  <div>
                    <dt className="font-medium text-ink">Theme</dt>
                    <dd className="mt-0.5 text-[12.5px] text-ink-subtle">Locked to clean light mode to match tenant workspaces.</dd>
                  </div>
                  <Badge variant="neutral" size="sm">Light</Badge>
                </div>
                <div className="flex items-center justify-between gap-4 py-4">
                  <div>
                    <dt className="font-medium text-ink">Studio layout</dt>
                    <dd className="mt-0.5 text-[12.5px] text-ink-subtle">Vertical section rail with side-by-side canvas and inspector.</dd>
                  </div>
                  <Badge variant="neutral" size="sm">Split view</Badge>
                </div>
              </dl>
            </>
          )}
        </div>
      </div>
    </ContentCanvas>
  )
}

function PlatformLayout() {
  const [activeTab, setActiveTab] = useState<string>(() =>
    window.location.hash.includes('settings') ? 'settings' : 'organizations'
  )

  useEffect(() => {
    const targetHash = `#/${activeTab}`
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash)
    }
    document.title = activeTab === 'organizations' ? 'Organizations' : 'Platform settings'
  }, [activeTab])

  return (
    <div className="flex h-screen w-full bg-canvas text-foreground overflow-hidden">
      <PlatformSidebar activeTab={activeTab} onTabChange={setActiveTab} />

      <main className="flex-1 flex flex-col h-screen overflow-y-auto overflow-x-hidden bg-canvas min-w-0">
        <section className="flex-1 px-4 sm:px-6 lg:px-8 pt-7 pb-8 w-full min-w-0">
          {activeTab === 'organizations' ? (
            <OrganizationsPage />
          ) : (
            <PlatformSettingsView />
          )}
        </section>
      </main>
    </div>
  )
}

function MainContent() {
  const { isAuthenticated, user } = useAuth()
  const pathname = window.location.pathname
  const isVendorPortal = pathname.startsWith('/portal/vendor')
  const isCustomerPortal = pathname.startsWith('/portal/customer')
  const isKiosk =
    isAuthenticated &&
    user &&
    user.role !== 'ROLE_PLATFORM_ADMIN' &&
    (pathname.startsWith('/kiosk') || window.location.hash.startsWith('#/kiosk'))
  const isMobilePos =
    isAuthenticated &&
    user &&
    user.role !== 'ROLE_PLATFORM_ADMIN' &&
    (pathname.startsWith('/pos') ||
      pathname.startsWith('/mobile-sales') ||
      window.location.hash.startsWith('#/pos'))

  useEffect(() => {
    if (isVendorPortal) document.title = 'Vendor portal'
    else if (isCustomerPortal) document.title = 'Customer portal'
    else if (isKiosk) document.title = 'Shop-floor kiosk'
    else if (isMobilePos) document.title = 'Mobile POS'
  }, [isVendorPortal, isCustomerPortal, isKiosk, isMobilePos])

  if (isVendorPortal) {
    return (
      <Suspense fallback={null}>
        <ExternalPortalPage portalType="vendor" />
      </Suspense>
    )
  }
  if (isCustomerPortal) {
    return (
      <Suspense fallback={null}>
        <ExternalPortalPage portalType="customer" />
      </Suspense>
    )
  }

  if (!isAuthenticated || !user) {
    return <LoginPage />
  }

  if (user.role === 'ROLE_PLATFORM_ADMIN') {
    return <PlatformLayout />
  }

  if (isKiosk) {
    return (
      <Suspense fallback={null}>
        <ShopFloorKioskPage />
      </Suspense>
    )
  }

  if (isMobilePos) {
    return (
      <Suspense fallback={null}>
        <MobilePosPage />
      </Suspense>
    )
  }

  return <AppLayout />
}

export default function App() {
  useEffect(() => {
    document.documentElement.classList.remove('dark')
    localStorage.setItem('plaan_theme', 'light')
  }, [])

  return (
    <AuthProvider>
      <MainContent />
      <FeedbackHost />
    </AuthProvider>
  )
}
