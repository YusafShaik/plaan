import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { getSidebarSubItem } from '../../components/layout/navConfig'
import { consumeNavIntent, onNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { BillOfMaterialsPage } from './BillOfMaterialsPage'
import { ProductionOrdersPage } from './ProductionOrdersPage'
import { SubcontractOrdersPage } from './SubcontractOrdersPage'
import { RoutingsPage } from './RoutingsPage'
import { JobCostingReportPage } from './JobCostingReportPage'
import { MrpWorkbenchPage } from './MrpWorkbenchPage'
import { EngineeringChangeOrdersPage } from './EngineeringChangeOrdersPage'
import { SchedulingGanttPage } from './SchedulingGanttPage'
import { EngineeringProjectsPage } from './EngineeringProjectsPage'

export type ManufacturingTab =
  | 'production-orders'
  | 'bom'
  | 'eco'
  | 'routings'
  | 'subcontract'
  | 'job-costing'
  | 'mrp'
  | 'scheduler'
  | 'engineering-projects'

const MANUFACTURING_SECTIONS = new Set<ManufacturingTab>([
  'production-orders',
  'scheduler',
  'bom',
  'eco',
  'routings',
  'subcontract',
  'job-costing',
  'mrp',
  'engineering-projects',
])

const TAB_KEY = 'plaan_tab_manufacturing'

export interface ManufacturingPageProps {
  initialSection?: string | null
  onInitialSectionConsumed?: () => void
  onActiveSectionChange?: (section: string) => void
}

export function ManufacturingPage({
  initialSection = null,
  onInitialSectionConsumed,
  onActiveSectionChange,
}: ManufacturingPageProps = {}) {
  const [initialIntent] = useState(() => consumeNavIntent('manufacturing'))
  const [navFilter, setNavFilter] = useState<Record<string, string> | undefined>(
    () => initialIntent?.filter
  )
  const [navOpenId, setNavOpenId] = useState<number | undefined>(() => initialIntent?.openId)
  const [activeTab, setActiveTab] = useState<ManufacturingTab>(() => {
    if (initialIntent?.section === 'bom') return 'bom'
    if (initialIntent?.section === 'eco') return 'eco'
    if (initialIntent?.section === 'routings') return 'routings'
    if (initialIntent?.section === 'subcontract') return 'subcontract'
    if (initialIntent?.section === 'job-costing') return 'job-costing'
    if (initialIntent?.section === 'mrp') return 'mrp'
    if (initialIntent?.section === 'scheduler') return 'scheduler'
    if (initialIntent?.section === 'engineering-projects') return 'engineering-projects'
    if (initialIntent?.section === 'production-orders') return 'production-orders'
    if (
      initialSection === 'bom' ||
      initialSection === 'eco' ||
      initialSection === 'routings' ||
      initialSection === 'production-orders' ||
      initialSection === 'subcontract' ||
      initialSection === 'job-costing' ||
      initialSection === 'mrp' ||
      initialSection === 'scheduler' ||
      initialSection === 'engineering-projects'
    ) {
      return initialSection
    }
    const saved = sessionStorage.getItem(TAB_KEY)
    if (
      saved === 'bom' ||
      saved === 'eco' ||
      saved === 'routings' ||
      saved === 'subcontract' ||
      saved === 'job-costing' ||
      saved === 'mrp' ||
      saved === 'scheduler' ||
      saved === 'engineering-projects'
    )
      return saved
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
  const [isEcoModalOpen, setIsEcoModalOpen] = useState(false)

  useEffect(() => {
    return onNavIntent('manufacturing', (detail) => {
      if (
        detail.section === 'bom' ||
        detail.section === 'routings' ||
        detail.section === 'production-orders' ||
        detail.section === 'subcontract' ||
        detail.section === 'job-costing' ||
        detail.section === 'mrp' ||
        detail.section === 'engineering-projects'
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
    onActiveSectionChange?.(activeTab)
  }, [activeTab, onActiveSectionChange])

  useEffect(() => {
    if (!initialSection || !MANUFACTURING_SECTIONS.has(initialSection as ManufacturingTab)) {
      return
    }
    const timer = setTimeout(() => {
      setActiveTab(initialSection as ManufacturingTab)
      onInitialSectionConsumed?.()
    }, 0)
    return () => clearTimeout(timer)
  }, [initialSection, onInitialSectionConsumed])

  useCreateHotkey(() => {
    if (activeTab === 'bom') setIsBomModalOpen(true)
    else if (activeTab === 'routings') setIsRoutingModalOpen(true)
    else if (activeTab === 'subcontract') setIsSubcontractModalOpen(true)
    else if (activeTab === 'eco') setIsEcoModalOpen(true)
    else if (activeTab === 'production-orders') setIsOrderModalOpen(true)
  })

  const meta = getSidebarSubItem('manufacturing', activeTab)
  const isWide = activeTab === 'scheduler'

  return (
    <ContentCanvas wide={isWide} className="space-y-6">
      {activeTab !== 'engineering-projects' && (
        <PageHeader
          title={meta?.label ?? 'Manufacturing'}
          description={meta?.description ?? 'Production orders, BOMs, routings, and subcontract jobs.'}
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
            ) : activeTab === 'eco' ? (
              <Button variant="primary" size="sm" onClick={() => setIsEcoModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New ECO
              </Button>
            ) : activeTab === 'production-orders' ? (
              <Button variant="primary" size="sm" onClick={() => setIsOrderModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create production order
              </Button>
            ) : undefined
          }
        />
      )}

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
        {activeTab === 'job-costing' && <JobCostingReportPage />}
        {activeTab === 'eco' && (
          <EngineeringChangeOrdersPage
            isModalOpen={isEcoModalOpen}
            setIsModalOpen={setIsEcoModalOpen}
            showCreateButton={false}
          />
        )}
        {activeTab === 'mrp' && <MrpWorkbenchPage />}
        {activeTab === 'scheduler' && <SchedulingGanttPage />}
        {activeTab === 'engineering-projects' && <EngineeringProjectsPage />}
      </div>
    </ContentCanvas>
  )
}
