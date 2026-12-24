import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { getSidebarSubItem } from '../../components/layout/navConfig'
import { consumeNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { ItemsPage } from './ItemsPage'
import { SuppliersPage } from './SuppliersPage'
import { WarehousesPage } from './WarehousesPage'
import { CustomersPage } from './CustomersPage'
import { PriceListsPage } from './PriceListsPage'

export type MasterDataTab = 'items' | 'suppliers' | 'warehouses' | 'customers' | 'price-lists'

const MASTER_DATA_SECTIONS = new Set<MasterDataTab>([
  'items',
  'suppliers',
  'warehouses',
  'customers',
  'price-lists',
])

const TAB_KEY = 'plaan_tab_master_data'

export interface MasterDataPageProps {
  initialSection?: string | null
  onInitialSectionConsumed?: () => void
  onActiveSectionChange?: (section: string) => void
}

export function MasterDataPage({
  initialSection = null,
  onInitialSectionConsumed,
  onActiveSectionChange,
}: MasterDataPageProps = {}) {
  const [intent] = useState(() => consumeNavIntent('master-data'))
  const [activeTab, setActiveTab] = useState<MasterDataTab>(() => {
    if (intent?.section && MASTER_DATA_SECTIONS.has(intent.section as MasterDataTab)) {
      return intent.section as MasterDataTab
    }
    if (initialSection && MASTER_DATA_SECTIONS.has(initialSection as MasterDataTab)) {
      return initialSection as MasterDataTab
    }
    const saved = sessionStorage.getItem(TAB_KEY)
    if (saved && MASTER_DATA_SECTIONS.has(saved as MasterDataTab)) {
      return saved as MasterDataTab
    }
    return 'items'
  })
  const [isItemModalOpen, setIsItemModalOpen] = useState(
    () => intent?.action === 'create' && (!intent?.section || intent.section === 'items')
  )
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'suppliers'
  )
  const [isWarehouseModalOpen, setIsWarehouseModalOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'warehouses'
  )
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'customers'
  )
  const [isPriceListModalOpen, setIsPriceListModalOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'price-lists'
  )

  useEffect(() => {
    if (!initialSection || !MASTER_DATA_SECTIONS.has(initialSection as MasterDataTab)) return
    Promise.resolve().then(() => {
      setActiveTab(initialSection as MasterDataTab)
      onInitialSectionConsumed?.()
    })
  }, [initialSection, onInitialSectionConsumed])

  useEffect(() => {
    sessionStorage.setItem(TAB_KEY, activeTab)
    onActiveSectionChange?.(activeTab)
  }, [activeTab, onActiveSectionChange])

  useCreateHotkey(() => {
    if (activeTab === 'items') setIsItemModalOpen(true)
    else if (activeTab === 'suppliers') setIsSupplierModalOpen(true)
    else if (activeTab === 'warehouses') setIsWarehouseModalOpen(true)
    else if (activeTab === 'price-lists') setIsPriceListModalOpen(true)
    else setIsCustomerModalOpen(true)
  })

  const meta = getSidebarSubItem('master-data', activeTab)

  return (
    <ContentCanvas className="space-y-6">
      <PageHeader
        title={meta?.label ?? 'Master data'}
        description={meta?.description ?? 'Items, suppliers, customers, warehouses, and price lists.'}
        actions={
          activeTab === 'items' ? (
            <Button variant="primary" size="sm" onClick={() => setIsItemModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add item
            </Button>
          ) : activeTab === 'suppliers' ? (
            <Button variant="primary" size="sm" onClick={() => setIsSupplierModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add supplier
            </Button>
          ) : activeTab === 'warehouses' ? (
            <Button variant="primary" size="sm" onClick={() => setIsWarehouseModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add warehouse
            </Button>
          ) : activeTab === 'price-lists' ? (
            <Button variant="primary" size="sm" onClick={() => setIsPriceListModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add price list
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={() => setIsCustomerModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add customer
            </Button>
          )
        }
      />

      <div>
        {activeTab === 'items' && (
          <ItemsPage
            isModalOpen={isItemModalOpen}
            setIsModalOpen={setIsItemModalOpen}
            showHeader={false}
          />
        )}
        {activeTab === 'suppliers' && (
          <SuppliersPage
            isModalOpen={isSupplierModalOpen}
            setIsModalOpen={setIsSupplierModalOpen}
            showHeader={false}
          />
        )}
        {activeTab === 'warehouses' && (
          <WarehousesPage
            isModalOpen={isWarehouseModalOpen}
            setIsModalOpen={setIsWarehouseModalOpen}
            showHeader={false}
          />
        )}
        {activeTab === 'customers' && (
          <CustomersPage
            isModalOpen={isCustomerModalOpen}
            setIsModalOpen={setIsCustomerModalOpen}
            showHeader={false}
          />
        )}
        {activeTab === 'price-lists' && (
          <PriceListsPage
            isModalOpen={isPriceListModalOpen}
            setIsModalOpen={setIsPriceListModalOpen}
          />
        )}
      </div>
    </ContentCanvas>
  )
}
