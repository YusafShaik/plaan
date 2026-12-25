import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { getSidebarSubItem } from '../../components/layout/navConfig'
import { consumeNavIntent, onNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { PurchaseOrdersPage } from './PurchaseOrdersPage'
import { GoodsReceiptsPage } from './GoodsReceiptsPage'
import { RequisitionsAndRfqsPage } from './RequisitionsAndRfqsPage'
import { RtvDebitNotesPage } from './RtvDebitNotesPage'

export type ProcurementTab = 'orders' | 'grn' | 'requisitions' | 'rtv-debit-notes'

const PROCUREMENT_SECTIONS = new Set<ProcurementTab>([
  'orders',
  'requisitions',
  'grn',
  'rtv-debit-notes',
])

const TAB_KEY = 'plaan_tab_procurement'

export interface ProcurementPageProps {
  initialSection?: string | null
  onInitialSectionConsumed?: () => void
  onActiveSectionChange?: (section: string) => void
}

export function ProcurementPage({
  initialSection = null,
  onInitialSectionConsumed,
  onActiveSectionChange,
}: ProcurementPageProps = {}) {
  const [initialIntent] = useState(() => consumeNavIntent('procurement'))
  const [navFilter, setNavFilter] = useState<Record<string, string> | undefined>(
    () => initialIntent?.filter
  )
  const [navRecord, setNavRecord] = useState(() => initialIntent?.openId
    ? { id: initialIntent.openId, section: initialIntent.section === 'grn' ? 'grn' : 'orders' }
    : null)
  const [activeTab, setActiveTab] = useState<ProcurementTab>(() => {
    if (initialIntent?.section && PROCUREMENT_SECTIONS.has(initialIntent.section as ProcurementTab)) {
      return initialIntent.section as ProcurementTab
    }
    if (initialSection && PROCUREMENT_SECTIONS.has(initialSection as ProcurementTab)) {
      return initialSection as ProcurementTab
    }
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
  const [isPrModalOpen, setIsPrModalOpen] = useState(false)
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
      if (detail.section && PROCUREMENT_SECTIONS.has(detail.section as ProcurementTab)) {
        if (detail.section !== 'grn') setPreselectedPoId(undefined)
        setActiveTab(detail.section as ProcurementTab)
      }
      if (detail.filter) setNavFilter({ ...detail.filter })
      if (detail.openId) setNavRecord({ id: detail.openId, section: detail.section === 'grn' ? 'grn' : 'orders' })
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
    if (!initialSection || !PROCUREMENT_SECTIONS.has(initialSection as ProcurementTab)) return
    Promise.resolve().then(() => {
      if (initialSection !== 'grn') setPreselectedPoId(undefined)
      setActiveTab(initialSection as ProcurementTab)
      onInitialSectionConsumed?.()
    })
  }, [initialSection, onInitialSectionConsumed])

  useEffect(() => {
    sessionStorage.setItem(TAB_KEY, activeTab)
    onActiveSectionChange?.(activeTab)
  }, [activeTab, onActiveSectionChange])

  useCreateHotkey(() => {
    if (activeTab === 'grn') setIsGrnModalOpen(true)
    else if (activeTab === 'rtv-debit-notes') setIsDebitNoteModalOpen(true)
    else if (activeTab === 'requisitions') setIsPrModalOpen(true)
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

  const handleReceiptOpened = useCallback((id: number) => {
    setNavRecord((current) => current?.section === 'grn' && current.id === id ? null : current)
  }, [])

  const meta = getSidebarSubItem('procurement', activeTab)

  return (
    <ContentCanvas className="space-y-6">
      <PageHeader
        title={meta?.label ?? 'Procurement'}
        description={meta?.description ?? 'Orders, receipts, and inbound stock.'}
        actions={
          activeTab === 'orders' ? (
            <Button variant="primary" size="sm" onClick={() => setIsPoModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Create purchase order
            </Button>
          ) : activeTab === 'requisitions' ? (
            <Button variant="primary" size="sm" onClick={() => setIsPrModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New requisition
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
            initialOpenId={navRecord?.section === 'orders' ? navRecord.id : undefined}
          />
        )}
        {activeTab === 'requisitions' && (
          <RequisitionsAndRfqsPage
            isPrModalOpen={isPrModalOpen}
            setIsPrModalOpen={setIsPrModalOpen}
          />
        )}
        {activeTab === 'grn' && (
          <GoodsReceiptsPage
            isModalOpen={isGrnModalOpen}
            setIsModalOpen={handleGrnModalOpenChange}
            preselectedPoId={preselectedPoId}
            initialOpenId={navRecord?.section === 'grn' ? navRecord.id : undefined}
            onInitialOpenConsumed={handleReceiptOpened}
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
