import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { consumeNavIntent, onNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { BillOfMaterialsPage } from './BillOfMaterialsPage'
import { ProductionOrdersPage } from './ProductionOrdersPage'
import { SubcontractOrdersPage } from './SubcontractOrdersPage'
import { RoutingsPage } from './RoutingsPage'

export type ManufacturingTab = 'production-orders' | 'bom' | 'routings' | 'subcontract'

const TABS = [
  { id: 'production-orders', label: 'Production orders' },
  { id: 'bom', label: 'Bill of materials' },
  { id: 'routings', label: 'Routings' },
  { id: 'subcontract', label: 'Subcontract' },
]

const TAB_KEY = 'plaan_tab_manufacturing'

export interface ManufacturingPageProps {
  initialSection?: string | null
  onInitialSectionConsumed?: () => void
}

export function ManufacturingPage({
  initialSection = null,
  onInitialSectionConsumed,
}: ManufacturingPageProps = {}) {
  const [initialIntent] = useState(() => consumeNavIntent('manufacturing'))
  const [navFilter, setNavFilter] = useState<Record<string, string> | undefined>(
    () => initialIntent?.filter
  )
  const [navOpenId, setNavOpenId] = useState<number | undefined>(() => initialIntent?.openId)
  const [activeTab, setActiveTab] = useState<ManufacturingTab>(() => {
    if (initialIntent?.section === 'bom') return 'bom'
    if (initialIntent?.section === 'routings') return 'routings'
    if (initialIntent?.section === 'subcontract') return 'subcontract'
    if (initialIntent?.section === 'production-orders') return 'production-orders'
    if (
      initialSection === 'bom' ||
      initialSection === 'routings' ||
      initialSection === 'production-orders' ||
      initialSection === 'subcontract'
    ) {
      return initialSection
    }
    const saved = sessionStorage.getItem(TAB_KEY)
    if (saved === 'bom' || saved === 'routings' || saved === 'subcontract') return saved
    return 'production-orders'
  })
  const [isBomModalOpen, setIsBomModalOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section === 'bom'
  )
  const [isRoutingModalOpen, setIsRoutingModalOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section === 'routings'
  )
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(
    () =>
      initialIntent?.action === 'create' &&
      initialIntent?.section !== 'bom' &&
      initialIntent?.section !== 'routings' &&
      initialIntent?.section !== 'subcontract'
  )
  const [isSubcontractModalOpen, setIsSubcontractModalOpen] = useState(
    () => initialIntent?.action === 'create' && initialIntent?.section === 'subcontract'
  )

  useEffect(() => {
    return onNavIntent('manufacturing', (detail) => {
      if (
        detail.section === 'bom' ||
        detail.section === 'routings' ||
        detail.section === 'production-orders' ||
        detail.section === 'subcontract'
      ) {
        setActiveTab(detail.section)
      }
      if (detail.filter) setNavFilter({ ...detail.filter })
      if (detail.openId) setNavOpenId(detail.openId)
      if (detail.action === 'create') {
        if (detail.section === 'bom') setIsBomModalOpen(true)
        else if (detail.section === 'routings') {
          setActiveTab('routings')
          setIsRoutingModalOpen(true)
        } else if (detail.section === 'subcontract') {
          setActiveTab('subcontract')
          setIsSubcontractModalOpen(true)
        } else {
          setActiveTab('production-orders')
          setIsOrderModalOpen(true)
        }
      }
    })
  }, [])

  useEffect(() => {
    sessionStorage.setItem(TAB_KEY, activeTab)
  }, [activeTab])

  useEffect(() => {
    if (
      initialSection !== 'production-orders' &&
      initialSection !== 'bom' &&
      initialSection !== 'routings' &&
      initialSection !== 'subcontract'
    ) {
      return
    }
    const timer = setTimeout(() => {
      setActiveTab(initialSection)
      onInitialSectionConsumed?.()
    }, 0)
    return () => clearTimeout(timer)
  }, [initialSection, onInitialSectionConsumed])

  useCreateHotkey(() => {
    if (activeTab === 'bom') setIsBomModalOpen(true)
    else if (activeTab === 'routings') setIsRoutingModalOpen(true)
    else if (activeTab === 'subcontract') setIsSubcontractModalOpen(true)
    else setIsOrderModalOpen(true)
  })

  return (
    <ContentCanvas className="space-y-5 pt-1">
      <header className="space-y-4">
        <PageHeader
          title="Manufacturing"
          description="Production orders, BOMs, routings, and subcontract jobs."
          actions={
            activeTab === 'bom' ? (
              <Button variant="primary" size="sm" onClick={() => setIsBomModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create BOM
              </Button>
            ) : activeTab === 'routings' ? (
              <Button variant="primary" size="sm" onClick={() => setIsRoutingModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create routing
              </Button>
            ) : activeTab === 'subcontract' ? (
              <Button variant="primary" size="sm" onClick={() => setIsSubcontractModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New subcontract job
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={() => setIsOrderModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create production order
              </Button>
            )
          }
        />
        <UnderlineTabs
          items={TABS}
          value={activeTab}
          onChange={(id) => setActiveTab(id as ManufacturingTab)}
        />
      </header>

      <div>
        {activeTab === 'production-orders' && (
          <ProductionOrdersPage
            isModalOpen={isOrderModalOpen}
            setIsModalOpen={setIsOrderModalOpen}
            initialFilter={navFilter}
            initialOpenId={navOpenId}
          />
        )}
        {activeTab === 'bom' && (
          <BillOfMaterialsPage
            isModalOpen={isBomModalOpen}
            setIsModalOpen={setIsBomModalOpen}
          />
        )}
        {activeTab === 'routings' && (
          <RoutingsPage
            isModalOpen={isRoutingModalOpen}
            setIsModalOpen={setIsRoutingModalOpen}
          />
        )}
        {activeTab === 'subcontract' && (
          <SubcontractOrdersPage
            isModalOpen={isSubcontractModalOpen}
            setIsModalOpen={setIsSubcontractModalOpen}
          />
        )}
      </div>
    </ContentCanvas>
  )
}
