import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { consumeNavIntent, onNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { PurchaseOrdersPage } from './PurchaseOrdersPage'
import { GoodsReceiptsPage } from './GoodsReceiptsPage'

export type ProcurementTab = 'orders' | 'grn'

const TABS = [
  { id: 'orders', label: 'Purchase orders' },
  { id: 'grn', label: 'Goods receipts (GRN)' },
]

const TAB_KEY = 'plaan_tab_procurement'

export function ProcurementPage() {
  const [initialIntent] = useState(() => consumeNavIntent('procurement'))
  const [navFilter, setNavFilter] = useState<Record<string, string> | undefined>(
    () => initialIntent?.filter
  )
  const [navOpenId, setNavOpenId] = useState<number | undefined>(() => initialIntent?.openId)
  const [activeTab, setActiveTab] = useState<ProcurementTab>(() => {
    if (initialIntent?.section === 'grn') return 'grn'
    if (initialIntent?.section === 'orders') return 'orders'
    return sessionStorage.getItem(TAB_KEY) === 'grn' ? 'grn' : 'orders'
  })
  const [isPoModalOpen, setIsPoModalOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section !== 'grn'
  )
  const [isGrnModalOpen, setIsGrnModalOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section === 'grn'
  )
  const [preselectedPoId, setPreselectedPoId] = useState<number | undefined>(undefined)

  useEffect(() => {
    return onNavIntent('procurement', (detail) => {
      if (detail.section === 'grn' || detail.section === 'orders') {
        setActiveTab(detail.section)
      }
      if (detail.filter) setNavFilter({ ...detail.filter })
      if (detail.openId) setNavOpenId(detail.openId)
      if (detail.action === 'create') {
        if (detail.section === 'grn') setIsGrnModalOpen(true)
        else {
          setActiveTab('orders')
          setIsPoModalOpen(true)
        }
      }
    })
  }, [])

  useEffect(() => {
    sessionStorage.setItem(TAB_KEY, activeTab)
  }, [activeTab])

  useCreateHotkey(() => {
    if (activeTab === 'grn') setIsGrnModalOpen(true)
    else setIsPoModalOpen(true)
  })

  const handleReceiveGoods = (poId: number) => {
    setPreselectedPoId(poId)
    setActiveTab('grn')
    setIsGrnModalOpen(true)
  }

  const handleGrnModalOpenChange = (open: boolean) => {
    setIsGrnModalOpen(open)
    if (!open) setPreselectedPoId(undefined)
  }

  return (
    <ContentCanvas className="space-y-5 pt-1">
      <header className="space-y-4">
        <PageHeader
          title="Procurement"
          description="Orders, receipts, and inbound stock."
          actions={
            activeTab === 'orders' ? (
              <Button variant="primary" size="sm" onClick={() => setIsPoModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create purchase order
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={() => setIsGrnModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create goods receipt
              </Button>
            )
          }
        />

        <UnderlineTabs
          items={TABS}
          value={activeTab}
          onChange={(id) => {
            setActiveTab(id as ProcurementTab)
            if (id !== 'grn') setPreselectedPoId(undefined)
          }}
        />
      </header>

      <div>
        {activeTab === 'orders' && (
          <PurchaseOrdersPage
            isModalOpen={isPoModalOpen}
            setIsModalOpen={setIsPoModalOpen}
            onReceiveGoods={handleReceiveGoods}
            showHeader={false}
            initialFilter={navFilter}
            initialOpenId={navOpenId}
          />
        )}
        {activeTab === 'grn' && (
          <GoodsReceiptsPage
            isModalOpen={isGrnModalOpen}
            setIsModalOpen={handleGrnModalOpenChange}
            preselectedPoId={preselectedPoId}
            showHeader={false}
          />
        )}
      </div>
    </ContentCanvas>
  )
}
