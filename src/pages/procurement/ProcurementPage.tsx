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
import { RequisitionsAndRfqsPage } from './RequisitionsAndRfqsPage'
import { RtvDebitNotesPage } from './RtvDebitNotesPage'

export type ProcurementTab = 'orders' | 'grn' | 'requisitions' | 'rtv-debit-notes'

const TABS = [
  { id: 'orders', label: 'Purchase orders' },
  { id: 'requisitions', label: 'Requisitions & RFQs' },
  { id: 'grn', label: 'Goods receipts (GRN)' },
  { id: 'rtv-debit-notes', label: 'RTV & Debit notes' },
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
    if (initialIntent?.section === 'requisitions') return 'requisitions'
    if (initialIntent?.section === 'rtv-debit-notes') return 'rtv-debit-notes'
    if (initialIntent?.section === 'orders') return 'orders'
    const saved = sessionStorage.getItem(TAB_KEY)
    if (saved === 'grn' || saved === 'requisitions' || saved === 'rtv-debit-notes') return saved
    return 'orders'
  })
  const [isPoModalOpen, setIsPoModalOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section !== 'grn'
  )
  const [isGrnModalOpen, setIsGrnModalOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section === 'grn'
  )
  const [isDebitNoteModalOpen, setIsDebitNoteModalOpen] = useState(false)
  const [preselectedPoId, setPreselectedPoId] = useState<number | undefined>(undefined)
  const [poPreselectItem, setPoPreselectItem] = useState<{ itemId: number; quantity?: number } | null>(
    () => {
      const pre = initialIntent?.preselect
      if (initialIntent?.action === 'create' && pre?.itemId) {
        return {
          itemId: Number(pre.itemId),
          quantity: pre.quantity !== undefined ? Number(pre.quantity) : undefined,
        }
      }
      return null
    }
  )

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
          if (detail.preselect?.itemId) {
            setPoPreselectItem({
              itemId: Number(detail.preselect.itemId),
              quantity:
                detail.preselect.quantity !== undefined
                  ? Number(detail.preselect.quantity)
                  : undefined,
            })
          }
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
    else if (activeTab === 'rtv-debit-notes') setIsDebitNoteModalOpen(true)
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
            ) : activeTab === 'grn' ? (
              <Button variant="primary" size="sm" onClick={() => setIsGrnModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create goods receipt
              </Button>
            ) : activeTab === 'rtv-debit-notes' ? (
              <Button variant="primary" size="sm" onClick={() => setIsDebitNoteModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Issue debit note
              </Button>
            ) : undefined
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
            setIsModalOpen={(open) => {
              setIsPoModalOpen(open)
              if (!open) setPoPreselectItem(null)
            }}
            preselectItem={poPreselectItem}
            onReceiveGoods={handleReceiveGoods}
            showHeader={false}
            initialFilter={navFilter}
            initialOpenId={navOpenId}
          />
        )}
        {activeTab === 'requisitions' && <RequisitionsAndRfqsPage />}
        {activeTab === 'grn' && (
          <GoodsReceiptsPage
            isModalOpen={isGrnModalOpen}
            setIsModalOpen={handleGrnModalOpenChange}
            preselectedPoId={preselectedPoId}
            showHeader={false}
          />
        )}
        {activeTab === 'rtv-debit-notes' && (
          <RtvDebitNotesPage
            isModalOpen={isDebitNoteModalOpen}
            setIsModalOpen={setIsDebitNoteModalOpen}
          />
        )}
      </div>
    </ContentCanvas>
  )
}
