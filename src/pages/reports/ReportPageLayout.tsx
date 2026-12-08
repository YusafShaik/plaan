import type { ReactNode } from 'react'
import { Download } from 'lucide-react'
import { Button } from '../../components/ui/Button'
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
 * Shared Linear shell for reports: report switcher dropdown + CSV export,
 * standalone KPI summary strip, filter controls, and data table card.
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
    <ContentCanvas className="space-y-4 pt-1">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-headline text-ink">{title}</h1>
          {description && (
            <p className="mt-1 text-sm text-ink-subtle max-w-2xl">
              {description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="w-60 sm:w-68">
            <Select
              dense
              searchable
              aria-label="Switch report"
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

          {showExport && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={exportDisabled || !onExport}
              onClick={onExport}
              title="Export all matching records as CSV"
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5 text-ink-subtle" />
              Export CSV
            </Button>
          )}
        </div>
      </div>

      {summary && <div>{summary}</div>}

      {filters && <div className="space-y-3">{filters}</div>}

      <div>{children}</div>

      {footer && <div>{footer}</div>}
    </ContentCanvas>
  )
}

export interface ReportSummaryCardsProps {
  items: Array<{ label: string; value: string | number }>
}

/** Standalone single-row summary strip displayed above report filters & tables. */
export function ReportSummaryCards({ items }: ReportSummaryCardsProps) {
  if (items.length === 0) return null
  return <SummaryStrip items={items} />
}
