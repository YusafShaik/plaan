import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { consumeNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { InspectionTemplatesPage } from './InspectionTemplatesPage'
import { IncomingInspectionsPage } from './IncomingInspectionsPage'
import { FinishedGoodsInspectionsPage } from './FinishedGoodsInspectionsPage'

export type QualityTab =
  | 'incoming-inspections'
  | 'finished-goods-inspections'
  | 'inspection-templates'

const TABS = [
  { id: 'incoming-inspections', label: 'Incoming inspections' },
  { id: 'finished-goods-inspections', label: 'Finished goods inspections' },
  { id: 'inspection-templates', label: 'Inspection templates' },
]

const TAB_KEY = 'plaan_tab_quality'

export function QualityPage() {
  const [intent] = useState(() => consumeNavIntent('quality'))
  const [activeTab, setActiveTab] = useState<QualityTab>(() => {
    if (
      intent?.section === 'incoming-inspections' ||
      intent?.section === 'finished-goods-inspections' ||
      intent?.section === 'inspection-templates'
    ) {
      return intent.section
    }
    const saved = sessionStorage.getItem(TAB_KEY)
    if (
      saved === 'incoming-inspections' ||
      saved === 'finished-goods-inspections' ||
      saved === 'inspection-templates'
    ) {
      return saved
    }
    return 'incoming-inspections'
  })
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'inspection-templates'
  )

  useEffect(() => {
    sessionStorage.setItem(TAB_KEY, activeTab)
  }, [activeTab])

  useCreateHotkey(() => {
    if (activeTab === 'inspection-templates') setIsTemplateModalOpen(true)
  })

  return (
    <ContentCanvas className="space-y-5 pt-1">
      <header className="space-y-4">
        <PageHeader
          title="Quality"
          description="Incoming queues, finished goods checks, and templates."
          actions={
            activeTab === 'inspection-templates' ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsTemplateModalOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                New template
              </Button>
            ) : undefined
          }
        />

        <UnderlineTabs
          items={TABS}
          value={activeTab}
          onChange={(id) => setActiveTab(id as QualityTab)}
        />
      </header>

      <div>
        {activeTab === 'incoming-inspections' && <IncomingInspectionsPage />}
        {activeTab === 'finished-goods-inspections' && <FinishedGoodsInspectionsPage />}
        {activeTab === 'inspection-templates' && (
          <InspectionTemplatesPage
            isModalOpen={isTemplateModalOpen}
            setIsModalOpen={setIsTemplateModalOpen}
          />
        )}
      </div>
    </ContentCanvas>
  )
}
