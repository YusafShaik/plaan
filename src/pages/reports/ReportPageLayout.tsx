import type { ReactNode } from 'react'
import { Download } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { Select } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { navigatePlaan } from '../../lib/navigate'
import { DEFAULT_REPORT_ID, REPORTS, getCategoryById, saveLastReportId } from './reportCatalog'

export interface ReportPageLayoutProps {
  categoryLabel?: string
  title: string
  description?: string
  onBack?: () => void
  /** Show Export CSV control; disabled when onExport is omitted. */
  showExport?: boolean
  exportDisabled?: boolean
  onExport?: () => void
  filters?: ReactNode
  summary?: ReactNode
  children: ReactNode
  footer?: ReactNode
}

/**
 * Mercury Reports shell (Cards + form field language):
 * title → open KPI strip → filters (labels outside inputs) → bare table.
 * Preserve all report switcher / export / data props.
 */
export function ReportPageLayout({
  title,
  description,
  showExport = true,
  exportDisabled = false,
  onExport,
  filters,
  summary,
  children,
  footer,
}: ReportPageLayoutProps) {
  const matched = REPORTS.find((r) => r.name.toLowerCase() === title.trim().toLowerCase())

  const switcherOptions = REPORTS.filter((r) => r.available).map((r) => ({
    value: r.id,
    label: r.name,
    meta: getCategoryById(r.categoryId)?.label,
  }))

  return (
    <ContentCanvas wide className="space-y-6 pt-1">
      <PageHeader
        title={title}
        description={description}
        actions={
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-56 sm:w-64">
              <Select
                label="Report"
                dense
                searchable
                value={matched?.id ?? DEFAULT_REPORT_ID}
                onChange={(nextId) => {
                  if (nextId && nextId !== matched?.id) {
                    saveLastReportId(nextId)
                    navigatePlaan({ tab: 'reports', reportId: nextId })
                  }
                }}
                options={switcherOptions}
                placeholder={title}
              />
            </div>
            {showExport ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={exportDisabled || !onExport}
                onClick={onExport}
                title="Export all matching records as CSV"
                className="gap-1.5 mb-0.5"
              >
                <Download className="h-3.5 w-3.5 text-ink-subtle" />
                Export CSV
              </Button>
            ) : null}
          </div>
        }
      />

      {summary ? <div>{summary}</div> : null}

      {filters ? <div className="space-y-4">{filters}</div> : null}

      {/* Mercury Cards: table floats — no outer rounded card shell */}
      <div className="overflow-x-auto">{children}</div>

      {footer ? <div>{footer}</div> : null}
    </ContentCanvas>
  )
}

export interface ReportSummaryCardsProps {
  items: Array<{ label: string; value: string | number }>
}

/** Open metric strip above report filters & tables */
export function ReportSummaryCards({ items }: ReportSummaryCardsProps) {
  if (items.length === 0) return null
  return <SummaryStrip items={items} />
}
