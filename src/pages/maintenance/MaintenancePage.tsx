import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { consumeNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { EquipmentPage } from './EquipmentPage'
import { MaintenancePlansPage } from './MaintenancePlansPage'
import { WorkOrdersPage } from './WorkOrdersPage'

export type MaintenanceTab = 'work-orders' | 'equipment' | 'maintenance-plans'

const TABS = [
  { id: 'work-orders', label: 'Work orders' },
  { id: 'equipment', label: 'Equipment' },
  { id: 'maintenance-plans', label: 'Maintenance plans' },
]

const TAB_KEY = 'plaan_tab_maintenance'

export interface MaintenancePageProps {
  initialSection?: string | null
  onInitialSectionConsumed?: () => void
}

export function MaintenancePage({
  initialSection = null,
  onInitialSectionConsumed,
}: MaintenancePageProps = {}) {
  const [intent] = useState(() => consumeNavIntent('maintenance'))
  const [activeTab, setActiveTab] = useState<MaintenanceTab>(() => {
    if (
      intent?.section === 'work-orders' ||
      intent?.section === 'equipment' ||
      intent?.section === 'maintenance-plans'
    ) {
      return intent.section
    }
    if (
      initialSection === 'work-orders' ||
      initialSection === 'equipment' ||
      initialSection === 'maintenance-plans'
    ) {
      return initialSection
    }
    const saved = sessionStorage.getItem(TAB_KEY)
    if (
      saved === 'work-orders' ||
      saved === 'equipment' ||
      saved === 'maintenance-plans'
    ) {
      return saved
    }
    return 'work-orders'
  })
  const [isEquipmentOpen, setIsEquipmentOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'equipment'
  )
  const [isPlanOpen, setIsPlanOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'maintenance-plans'
  )
  const [isWorkOrderOpen, setIsWorkOrderOpen] = useState(
    () =>
      intent?.action === 'create' &&
      (!intent?.section || intent.section === 'work-orders')
  )

  useEffect(() => {
    sessionStorage.setItem(TAB_KEY, activeTab)
  }, [activeTab])

  useEffect(() => {
    if (
      initialSection !== 'equipment' &&
      initialSection !== 'maintenance-plans' &&
      initialSection !== 'work-orders'
    ) {
      return
    }
    const timer = window.setTimeout(() => {
      setActiveTab(initialSection)
      onInitialSectionConsumed?.()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [initialSection, onInitialSectionConsumed])

  useCreateHotkey(() => {
    if (activeTab === 'equipment') setIsEquipmentOpen(true)
    else if (activeTab === 'maintenance-plans') setIsPlanOpen(true)
    else setIsWorkOrderOpen(true)
  })

  return (
    <ContentCanvas className="space-y-5 pt-1">
      <header className="space-y-4">
        <PageHeader
          title="Maintenance"
          description="Work orders, equipment health, and preventive plans."
          actions={
            activeTab === 'equipment' ? (
              <Button variant="primary" size="sm" onClick={() => setIsEquipmentOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New equipment
              </Button>
            ) : activeTab === 'maintenance-plans' ? (
              <Button variant="primary" size="sm" onClick={() => setIsPlanOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New plan
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={() => setIsWorkOrderOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New work order
              </Button>
            )
          }
        />

        <UnderlineTabs
          items={TABS}
          value={activeTab}
          onChange={(id) => setActiveTab(id as MaintenanceTab)}
        />
      </header>

      <div>
        {activeTab === 'work-orders' && (
          <WorkOrdersPage
            isModalOpen={isWorkOrderOpen}
            setIsModalOpen={setIsWorkOrderOpen}
          />
        )}
        {activeTab === 'equipment' && (
          <EquipmentPage
            isModalOpen={isEquipmentOpen}
            setIsModalOpen={setIsEquipmentOpen}
          />
        )}
        {activeTab === 'maintenance-plans' && (
          <MaintenancePlansPage
            isModalOpen={isPlanOpen}
            setIsModalOpen={setIsPlanOpen}
          />
        )}
      </div>
    </ContentCanvas>
  )
}
