import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { getSidebarSubItem } from '../../components/layout/navConfig'
import { consumeNavIntent, onNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { StockOverviewPage } from './StockOverviewPage'
import { StockLedgerPage } from './StockLedgerPage'
import { StockTransfersPage } from './StockTransfersPage'
import { StockAdjustmentsPage } from './StockAdjustmentsPage'
import { InventoryValuationPage } from './InventoryValuationPage'
import { TraceabilityPage } from './TraceabilityPage'
import { CycleCountsPage } from './CycleCountsPage'
import { LowStockAlertsPage } from './LowStockAlertsPage'

export type InventoryTab =
  | 'overview'
  | 'ledger'
  | 'valuation'
  | 'traceability'
  | 'cycle-counts'
  | 'reorder-alerts'
  | 'transfers'
  | 'adjustments'

const INVENTORY_SECTIONS = new Set<InventoryTab>([
  'overview',
  'ledger',
  'valuation',
  'traceability',
  'cycle-counts',
  'reorder-alerts',
  'transfers',
  'adjustments',
])

const TAB_KEY = 'plaan_tab_inventory'

interface InventoryFocus {
  tab?: InventoryTab
  itemId?: number
  warehouseId?: number
}

function readFocus(): InventoryFocus | null {
  try {
    const raw = sessionStorage.getItem('plaan_inventory_focus')
    if (!raw) return null
    sessionStorage.removeItem('plaan_inventory_focus')
    return JSON.parse(raw) as InventoryFocus
  } catch {
    return null
  }
}

export interface InventoryPreselect {
  itemId?: number
  warehouseId?: number
}

function toPreselect(raw?: Record<string, string | number>): InventoryPreselect | null {
  if (!raw) return null
  const itemId = raw.itemId !== undefined ? Number(raw.itemId) : undefined
  const warehouseId = raw.warehouseId !== undefined ? Number(raw.warehouseId) : undefined
  return itemId || warehouseId ? { itemId, warehouseId } : null
}

export interface InventoryPageProps {
  initialSection?: string | null
  onInitialSectionConsumed?: () => void
  onActiveSectionChange?: (section: string) => void
}

export function InventoryPage({
  initialSection = null,
  onInitialSectionConsumed,
  onActiveSectionChange,
}: InventoryPageProps = {}) {
  const [initialFocus] = useState<InventoryFocus | null>(() => readFocus())
  const [initialIntent] = useState(() => consumeNavIntent('inventory'))
  const [navFilter, setNavFilter] = useState<Record<string, string> | undefined>(
    () => initialIntent?.filter
  )
  const [transferPreselect, setTransferPreselect] = useState<InventoryPreselect | null>(() =>
    initialIntent?.section === 'transfers' ? toPreselect(initialIntent.preselect) : null
  )
  const [adjustmentPreselect, setAdjustmentPreselect] = useState<InventoryPreselect | null>(() =>
    initialIntent?.section === 'adjustments' ? toPreselect(initialIntent.preselect) : null
  )

  const [activeTab, setActiveTab] = useState<InventoryTab>(() => {
    if (initialIntent?.section && INVENTORY_SECTIONS.has(initialIntent.section as InventoryTab)) {
      return initialIntent.section as InventoryTab
    }
    if (initialSection && INVENTORY_SECTIONS.has(initialSection as InventoryTab)) {
      return initialSection as InventoryTab
    }
    if (initialFocus) {
      if (initialFocus.tab === 'ledger' || initialFocus.itemId) return 'ledger'
      if (
        initialFocus.tab === 'transfers' ||
        initialFocus.tab === 'adjustments' ||
        initialFocus.tab === 'valuation' ||
        initialFocus.tab === 'reorder-alerts'
      ) {
        return initialFocus.tab
      }
      return 'overview'
    }
    const saved = sessionStorage.getItem(TAB_KEY)
    if (
      saved === 'overview' ||
      saved === 'ledger' ||
      saved === 'valuation' ||
      saved === 'traceability' ||
      saved === 'cycle-counts' ||
      saved === 'reorder-alerts' ||
      saved === 'transfers' ||
      saved === 'adjustments'
    ) {
      return saved
    }
    return 'overview'
  })

  const [ledgerItemId, setLedgerItemId] = useState<number | null>(
    () => initialFocus?.itemId ?? null
  )
  const [ledgerWarehouseId, setLedgerWarehouseId] = useState<number | null>(
    () => initialFocus?.warehouseId ?? null
  )
  const [isOpeningStockOpen, setIsOpeningStockOpen] = useState(
    () =>
      initialIntent?.action === 'create' &&
      (!initialIntent?.section || initialIntent.section === 'overview')
  )
  const [isTransferOpen, setIsTransferOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section === 'transfers'
  )
  const [isAdjustmentOpen, setIsAdjustmentOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section === 'adjustments'
  )
  const [isCycleCountModalOpen, setIsCycleCountModalOpen] = useState(false)

  useEffect(() => {
    return onNavIntent('inventory', (detail) => {
      if (detail.section && INVENTORY_SECTIONS.has(detail.section as InventoryTab)) {
        if (detail.section !== 'ledger') {
          setLedgerItemId(null)
          setLedgerWarehouseId(null)
        }
        setActiveTab(detail.section as InventoryTab)
      }
      if (detail.filter) setNavFilter({ ...detail.filter })
      if (detail.action === 'create') {
        const pre = toPreselect(detail.preselect)
        if (detail.section === 'transfers') {
          setTransferPreselect(pre)
          setIsTransferOpen(true)
        } else if (detail.section === 'adjustments') {
          setAdjustmentPreselect(pre)
          setIsAdjustmentOpen(true)
        } else {
          setActiveTab('overview')
          setIsOpeningStockOpen(true)
        }
      }
    })
  }, [])

  useEffect(() => {
    if (!initialSection || !INVENTORY_SECTIONS.has(initialSection as InventoryTab)) return
    Promise.resolve().then(() => {
      if (initialSection !== 'ledger') {
        setLedgerItemId(null)
        setLedgerWarehouseId(null)
      }
      setActiveTab(initialSection as InventoryTab)
      onInitialSectionConsumed?.()
    })
  }, [initialSection, onInitialSectionConsumed])

  useEffect(() => {
    sessionStorage.setItem(TAB_KEY, activeTab)
    onActiveSectionChange?.(activeTab)
  }, [activeTab, onActiveSectionChange])

  useCreateHotkey(() => {
    if (activeTab === 'overview') setIsOpeningStockOpen(true)
    else if (activeTab === 'transfers') setIsTransferOpen(true)
    else if (activeTab === 'adjustments') setIsAdjustmentOpen(true)
    else if (activeTab === 'cycle-counts') setIsCycleCountModalOpen(true)
  })

  const handleInspectLedger = (itemId: number, warehouseId: number) => {
    setLedgerItemId(itemId)
    setLedgerWarehouseId(warehouseId)
    setActiveTab('ledger')
  }

  const meta = getSidebarSubItem('inventory', activeTab)
  const isWide =
    activeTab === 'overview' || activeTab === 'ledger' || activeTab === 'cycle-counts'

  return (
    <ContentCanvas wide={isWide} className="space-y-6">
      <PageHeader
        title={meta?.label ?? 'Inventory'}
        description={meta?.description ?? 'Stock across warehouses.'}
        actions={
          activeTab === 'overview' ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsOpeningStockOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Opening stock
            </Button>
          ) : activeTab === 'transfers' ? (
            <Button variant="primary" size="sm" onClick={() => setIsTransferOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New transfer
            </Button>
          ) : activeTab === 'adjustments' ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsAdjustmentOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              New adjustment
            </Button>
          ) : activeTab === 'cycle-counts' ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsCycleCountModalOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Generate cycle count
            </Button>
          ) : undefined
        }
      />

      <div>
        {activeTab === 'overview' && (
          <StockOverviewPage
            showHeader={false}
            isModalOpen={isOpeningStockOpen}
            setIsModalOpen={setIsOpeningStockOpen}
            onInspectLedger={handleInspectLedger}
            initialFilter={navFilter}
          />
        )}
        {activeTab === 'ledger' && (
          <StockLedgerPage
            initialItemId={ledgerItemId}
            initialWarehouseId={ledgerWarehouseId}
          />
        )}
        {activeTab === 'valuation' && <InventoryValuationPage />}

        {activeTab === 'traceability' && <TraceabilityPage />}

        {activeTab === 'cycle-counts' && (
          <CycleCountsPage
            isGenerateOpen={isCycleCountModalOpen}
            setIsGenerateOpen={setIsCycleCountModalOpen}
          />
        )}
        {activeTab === 'reorder-alerts' && <LowStockAlertsPage />}
        {activeTab === 'transfers' && (
          <StockTransfersPage
            isModalOpen={isTransferOpen}
            setIsModalOpen={(open) => {
              setIsTransferOpen(open)
              if (!open) setTransferPreselect(null)
            }}
            preselect={transferPreselect}
          />
        )}
        {activeTab === 'adjustments' && (
          <StockAdjustmentsPage
            isModalOpen={isAdjustmentOpen}
            setIsModalOpen={(open) => {
              setIsAdjustmentOpen(open)
              if (!open) setAdjustmentPreselect(null)
            }}
            preselect={adjustmentPreselect}
          />
        )}
      </div>
    </ContentCanvas>
  )
}
