import { useEffect, useState } from 'react'
import { Plus, Smartphone, Zap } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { consumeNavIntent, onNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { useAuth } from '../../hooks/useAuth'
import { SalesOrdersPage } from './SalesOrdersPage'
import { QuotationsPage } from './QuotationsPage'
import { RetailCheckoutModal } from './RetailCheckoutModal'

export type SalesTab = 'orders' | 'quotations'

const TABS = [
  { id: 'orders', label: 'Sales orders' },
  { id: 'quotations', label: 'Quotations' },
]

const TAB_KEY = 'plaan_tab_sales'

export function SalesPage() {
  const { orgConfig } = useAuth()
  const [initialIntent] = useState(() => consumeNavIntent('sales'))
  const [navOpenId, setNavOpenId] = useState<number | undefined>(() => initialIntent?.openId)
  const [navFilter, setNavFilter] = useState<Record<string, string> | undefined>(
    () => initialIntent?.filter
  )
  const [activeTab, setActiveTab] = useState<SalesTab>(() => {
    if (initialIntent?.section === 'quotations') return 'quotations'
    if (initialIntent?.section === 'orders') return 'orders'
    return sessionStorage.getItem(TAB_KEY) === 'quotations' ? 'quotations' : 'orders'
  })
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section !== 'quotations'
  )
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section === 'quotations'
  )
  const [quickSale, setQuickSale] = useState(false)
  const [isRetailOpen, setIsRetailOpen] = useState(false)
  const [retailRefreshKey, setRetailRefreshKey] = useState(0)

  const showQuickSale =
    orgConfig?.flowPreset === 'RETAIL_GROCERY' ||
    orgConfig?.flowPolicies?.dispatchRequired === false

  useEffect(() => {
    return onNavIntent('sales', (detail) => {
      if (detail.section === 'quotations' || detail.section === 'orders') {
        setActiveTab(detail.section)
      }
      if (detail.filter) setNavFilter({ ...detail.filter })
      if (detail.openId) setNavOpenId(detail.openId)
      if (detail.action === 'create') {
        if (detail.section === 'quotations') {
          setIsQuoteModalOpen(true)
        } else {
          setQuickSale(false)
          setIsOrderModalOpen(true)
        }
      }
    })
  }, [])

  useEffect(() => {
    sessionStorage.setItem(TAB_KEY, activeTab)
  }, [activeTab])

  useCreateHotkey(() => {
    if (activeTab === 'quotations') {
      setIsQuoteModalOpen(true)
    } else {
      setQuickSale(false)
      setIsOrderModalOpen(true)
    }
  })

  return (
    <ContentCanvas className="space-y-5">
      <header className="space-y-4">
        <PageHeader
          title="Sales"
          description="Quotations, customer demand, and order fulfillment."
          actions={
            activeTab === 'quotations' ? (
              <Button variant="primary" size="sm" onClick={() => setIsQuoteModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New quotation
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    window.history.pushState(null, '', '/pos')
                    window.location.reload()
                  }}
                  title="Open mobile-first scan & checkout view (/pos)"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Mobile POS
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsRetailOpen(true)}
                >
                  <Zap className="h-3.5 w-3.5" />
                  Retail sale
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setQuickSale(false)
                    setIsOrderModalOpen(true)
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  New sales order
                </Button>
              </div>
            )
          }
        />

        <UnderlineTabs
          items={TABS}
          value={activeTab}
          onChange={(id) => setActiveTab(id as SalesTab)}
        />
      </header>

      <div>
        {activeTab === 'orders' ? (
          <SalesOrdersPage
            key={retailRefreshKey}
            showHeader={false}
            isModalOpen={isOrderModalOpen}
            setIsModalOpen={(open) => {
              setIsOrderModalOpen(open)
              if (!open) setQuickSale(false)
            }}
            initialFilter={navFilter}
            initialOpenId={navOpenId}
            quickSale={quickSale}
            showQuickSale={showQuickSale}
            onQuickSale={() => {
              setQuickSale(true)
              setIsOrderModalOpen(true)
            }}
          />
        ) : (
          <QuotationsPage
            isModalOpen={isQuoteModalOpen}
            setIsModalOpen={setIsQuoteModalOpen}
            onOpenConvertedOrder={(soId) => {
              setNavOpenId(soId)
              setActiveTab('orders')
            }}
          />
        )}
      </div>

      <RetailCheckoutModal
        isOpen={isRetailOpen}
        onClose={() => setIsRetailOpen(false)}
        onSuccess={() => setRetailRefreshKey((k) => k + 1)}
      />
    </ContentCanvas>
  )
}
