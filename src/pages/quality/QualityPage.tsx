import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { getSidebarSubItem } from '../../components/layout/navConfig'
import { consumeNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { InspectionTemplatesPage } from './InspectionTemplatesPage'
import { IncomingInspectionsPage } from './IncomingInspectionsPage'
import { FinishedGoodsInspectionsPage } from './FinishedGoodsInspectionsPage'
import { IpqcRecordsPage, NcrCapaPage } from './IpqcAndNcrPanels'

export type QualityTab =
  | 'incoming-inspections'
  | 'in-process-qc'
  | 'finished-goods-inspections'
  | 'ncr-capa'
  | 'inspection-templates'

const QUALITY_SECTIONS = new Set<QualityTab>([
  'incoming-inspections',
  'in-process-qc',
  'finished-goods-inspections',
  'ncr-capa',
  'inspection-templates',
])

const TAB_KEY = 'plaan_tab_quality'

export interface QualityPageProps {
  initialSection?: string | null
  onInitialSectionConsumed?: () => void
  onActiveSectionChange?: (section: string) => void
}

export function QualityPage({
  initialSection = null,
  onInitialSectionConsumed,
  onActiveSectionChange,
}: QualityPageProps = {}) {
  const [intent] = useState(() => consumeNavIntent('quality'))
  const [activeTab, setActiveTab] = useState<QualityTab>(() => {
    if (intent?.section && QUALITY_SECTIONS.has(intent.section as QualityTab)) {
      return intent.section as QualityTab
    }
    if (initialSection && QUALITY_SECTIONS.has(initialSection as QualityTab)) {
      return initialSection as QualityTab
    }
    const saved = sessionStorage.getItem(TAB_KEY)
    if (saved && QUALITY_SECTIONS.has(saved as QualityTab)) {
      return saved as QualityTab
    }
    return 'incoming-inspections'
  })
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'inspection-templates'
  )
  const [isNcrModalOpen, setIsNcrModalOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'ncr-capa'
  )

  useEffect(() => {
    if (!initialSection || !QUALITY_SECTIONS.has(initialSection as QualityTab)) return
    Promise.resolve().then(() => {
      setActiveTab(initialSection as QualityTab)
      onInitialSectionConsumed?.()
    })
  }, [initialSection, onInitialSectionConsumed])

  useEffect(() => {
    sessionStorage.setItem(TAB_KEY, activeTab)
    onActiveSectionChange?.(activeTab)
  }, [activeTab, onActiveSectionChange])

  useCreateHotkey(() => {
    if (activeTab === 'inspection-templates') setIsTemplateModalOpen(true)
    if (activeTab === 'ncr-capa') setIsNcrModalOpen(true)
  })

  const meta = getSidebarSubItem('quality', activeTab)

  return (
    <ContentCanvas className="space-y-6">
      <PageHeader
        title={meta?.label ?? 'Quality'}
        description={meta?.description ?? 'Incoming queues, finished goods checks, and templates.'}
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
          ) : activeTab === 'ncr-capa' ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsNcrModalOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              New NCR
            </Button>
          ) : undefined
        }
      />

      <div>
        {activeTab === 'incoming-inspections' && <IncomingInspectionsPage />}
        {activeTab === 'in-process-qc' && <IpqcRecordsPage />}
        {activeTab === 'finished-goods-inspections' && <FinishedGoodsInspectionsPage />}
        {activeTab === 'ncr-capa' && (
          <NcrCapaPage isCreateOpen={isNcrModalOpen} setIsCreateOpen={setIsNcrModalOpen} />
        )}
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
