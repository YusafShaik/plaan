import { useState } from 'react'
import { ArrowRight, ChevronRight, History, Search } from 'lucide-react'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { PageHeader } from '../../components/ui/PageHeader'
import { cn } from '../../lib/cn'
import { navigatePlaan } from '../../lib/navigate'
import { REPORTS, REPORT_CATEGORIES, getCategoryById, getReportById, readLastReport, type ReportCategoryId, type ReportDefinition } from './reportCatalog'

const QUICK_TASKS = [
  { id: 'customer-outstanding', title: 'Collect unpaid invoices', description: 'See who owes you and which invoices are overdue.' },
  { id: 'stock-summary', title: 'Check available stock', description: 'Find stock you can use, by item and warehouse.' },
  { id: 'pending-purchase-orders', title: 'Track supplier deliveries', description: 'See what is still expected and what is running late.' },
]

function openReport(report: ReportDefinition) {
  navigatePlaan({ tab: 'reports', reportId: report.id })
}

interface ReportsLibraryProps {
  search: string
  onSearchChange: (search: string) => void
  category: 'all' | ReportCategoryId
  onCategoryChange: (category: 'all' | ReportCategoryId) => void
}

export function ReportsLibrary({ search, onSearchChange, category, onCategoryChange }: ReportsLibraryProps) {
  const [lastReport] = useState(readLastReport)
  const terms = search.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const reports = REPORTS.filter((report) => {
    if (!report.available || (category !== 'all' && report.categoryId !== category)) return false
    const task = QUICK_TASKS.find((entry) => entry.id === report.id)
    const words = [report.name, report.description, getCategoryById(report.categoryId)?.label, task?.title, task?.description]
      .join(' ').toLowerCase()
    return terms.every((term) => words.includes(term))
  })
  const isBrowsing = terms.length === 0 && category === 'all'

  return (
    <ContentCanvas className="space-y-7 pt-1" maxWidth={1160}>
      <PageHeader
        title="Reports"
        description="Find answers about cash, inventory, and operations."
        actions={lastReport && (
          <Button variant="secondary" size="sm" onClick={() => openReport(lastReport)}>
            <History className="size-4" />
            Last opened · {lastReport.name}
          </Button>
        )}
      />

      <section aria-labelledby="report-library-title" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="report-library-title" className="text-[17px] font-medium text-ink">Report library</h2>
          <SearchInput value={search} onChange={onSearchChange} placeholder="Search reports…" className="w-full sm:w-64" />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Report categories">
          {[{ id: 'all', label: 'All reports' } as const, ...REPORT_CATEGORIES].map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-pressed={entry.id === category}
              onClick={() => onCategoryChange(entry.id)}
              className={cn(
                'cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none',
                entry.id === category ? 'border-primary/20 bg-primary-soft text-primary-hover' : 'border-hairline bg-surface-1 text-ink-subtle hover:bg-surface-2'
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>

        {isBrowsing && (
          <section aria-label="Common tasks" className="grid gap-3 md:grid-cols-3">
            {QUICK_TASKS.map((task) => {
              const report = getReportById(task.id)
              if (!report?.available) return null
              const Icon = getCategoryById(report.categoryId)?.icon
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => openReport(report)}
                  className="group grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 rounded-xl border border-hairline bg-surface-1 p-3 text-left shadow-xs transition-colors hover:border-primary/35 hover:bg-surface-2/50 focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none md:min-h-28 md:grid-cols-[1fr_auto] md:p-4"
                >
                  <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    {Icon && <Icon aria-hidden className="size-4" />}
                  </span>
                  <span className="md:col-span-2 md:row-start-2">
                    <span className="block text-sm font-medium text-ink">{task.title}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-ink-subtle">{task.description}</span>
                  </span>
                  <ArrowRight aria-hidden className="size-4 text-ink-tertiary group-hover:text-primary md:col-start-2 md:row-start-1" />
                </button>
              )
            })}
          </section>
        )}

        <div className={cn('grid items-start gap-x-8 gap-y-6', reports.length > 1 && 'lg:grid-cols-2')}>
          {REPORT_CATEGORIES.map(({ id, label, icon: Icon }) => {
            const group = reports.filter((report) => report.categoryId === id)
            if (group.length === 0) return null
            return (
              <section key={id} aria-labelledby={`report-group-${id}`}>
                <h3 id={`report-group-${id}`} className="flex items-center gap-2 border-b border-hairline px-1 pb-2 text-xs font-medium text-ink-subtle">
                  <Icon className="size-3.5" />{label}
                </h3>
                <ul className="divide-y divide-hairline/60">
                  {group.map((report) => (
                    <li key={report.id}>
                      <button type="button" onClick={() => openReport(report)} className="group flex w-full cursor-pointer items-center justify-between gap-4 rounded-lg px-2 py-3 text-left hover:bg-surface-2/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-ink">{report.name}</span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-ink-subtle">{report.description}</span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-ink-tertiary group-hover:text-primary" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
          {reports.length === 0 && (
            <div role="status" className="flex flex-col items-center gap-3 rounded-xl border border-hairline px-4 py-10 text-center">
              <Search className="size-5 text-ink-tertiary" />
              <p className="text-sm text-ink-subtle">No reports match these filters.</p>
              <Button size="sm" variant="secondary" onClick={() => { onSearchChange(''); onCategoryChange('all') }}>Show all reports</Button>
            </div>
          )}
        </div>
      </section>
    </ContentCanvas>
  )
}
