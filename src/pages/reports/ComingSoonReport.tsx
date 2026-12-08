import { FileBarChart } from 'lucide-react'
import { ReportPageLayout } from './ReportPageLayout'
import type { ReportDefinition } from './reportCatalog'
import { getCategoryById } from './reportCatalog'

export interface ComingSoonReportProps {
  report: ReportDefinition
  onBack: () => void
}

export function ComingSoonReport({ report, onBack }: ComingSoonReportProps) {
  const category = getCategoryById(report.categoryId)

  return (
    <ReportPageLayout
      categoryLabel={category?.label ?? 'Reports'}
      title={report.name}
      description={report.description}
      onBack={onBack}
      showExport
      exportDisabled
    >
      <div className="rounded-lg border border-hairline bg-surface-1 px-6 py-16 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-hairline bg-surface-2 text-ink-subtle">
          <FileBarChart className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-base font-medium text-ink">Coming soon</h2>
        <p className="mt-1.5 text-sm text-ink-subtle max-w-md mx-auto">
          {report.name} will summarize live data from your existing Plaan records.
          Filters, summary metrics and CSV export will appear here when this report is
          enabled.
        </p>
      </div>
    </ReportPageLayout>
  )
}
