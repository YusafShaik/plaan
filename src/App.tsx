import { lazy, Suspense, useEffect, useState } from 'react'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './hooks/useAuth'
import { LoginPage } from './pages/LoginPage'
import { AppLayout } from './components/layout/AppLayout'
import { PlatformSidebar } from './components/layout/PlatformSidebar'
import { ContentCanvas } from './components/layout/ContentCanvas'
import { OrganizationsPage } from './pages/platform/OrganizationsPage'
import { FeedbackHost } from './components/ui/FeedbackHost'

const ShopFloorKioskPage = lazy(() =>
  import('./pages/kiosk/ShopFloorKioskPage').then((m) => ({ default: m.ShopFloorKioskPage }))
)
const ExternalPortalPage = lazy(() =>
  import('./pages/portal/ExternalPortalPage').then((m) => ({ default: m.ExternalPortalPage }))
)
function PlatformSettingsView() {
  const { user } = useAuth()
  return (
    <ContentCanvas className="space-y-6 pt-2">
      <div>
        <h1 className="text-headline text-foreground">
          Platform Settings
        </h1>
        <p className="mt-1.5 text-sm text-ink-subtle">
          Global operator preferences.
        </p>
      </div>
      <div className="rounded-lg border border-hairline bg-surface-1 p-6 max-w-lg space-y-4">
        <div className="flex justify-between text-sm">
          <span className="text-ink-subtle">Operator</span>
          <span className="font-medium text-foreground">{user?.email || '—'}</span>
        </div>
        <div className="flex items-center justify-between border-t border-hairline pt-4">
          <div>
            <p className="text-sm font-medium text-foreground">Appearance</p>
            <p className="text-xs text-ink-subtle">Mercury light theme (only mode)</p>
          </div>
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
  }, [activeTab])

  return (
    <div className="flex h-screen w-full bg-canvas text-foreground overflow-hidden">
      <PlatformSidebar activeTab={activeTab} onTabChange={setActiveTab} />

      <main className="flex-1 flex flex-col h-screen overflow-y-auto bg-canvas min-w-0">
        <section className="flex-1 px-4 sm:px-6 lg:px-8 py-6 w-full">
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

  if (window.location.pathname.startsWith('/portal/vendor')) {
    return (
      <Suspense fallback={null}>
        <ExternalPortalPage portalType="vendor" />
      </Suspense>
    )
  }
  if (window.location.pathname.startsWith('/portal/customer')) {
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

  if (window.location.pathname.startsWith('/kiosk') || window.location.hash.startsWith('#/kiosk')) {
    return (
      <Suspense fallback={null}>
        <ShopFloorKioskPage />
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
