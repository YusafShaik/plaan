import { useId, useState, type ReactNode } from 'react'
import { ArrowLeft, CalendarDays, ChevronDown, Download, ListFilter, Search } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { SummaryStrip, type SummaryStripItem } from '../../components/ui/SummaryStrip'
import { TableDetailLayout, TableEmptyState } from '../../components/ui/Table'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { cn } from '../../lib/cn'
import { formatShortDate } from '../../lib/format'

export interface ReportPeriod {
  from: string
  to: string
  onChange: (from: string, to: string) => void
}

export interface ReportPageLayoutProps {
  categoryLabel?: string
  title: string
  description?: string
  onBack?: () => void
  showExport?: boolean
  exportDisabled?: boolean
  onExport?: () => void
  filters?: ReactNode
  quickFilters?: ReactNode
  filterCount?: number
  onClearFilters?: () => void
  period?: ReportPeriod
  summary?: ReactNode
  breakdown?: ReactNode
  error?: string | null
  isLoading?: boolean
  resultCount?: number
  recordDetails?: { open: boolean; content: ReactNode }
  children: ReactNode
  footer?: ReactNode
}

function formatIsoDay(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function ReportPeriodControl({ period, onCustom }: { period: ReportPeriod; onCustom: () => void }) {
  const today = new Date()
  const year = today.getFullYear()
  const month = today.getMonth()
  const todayIso = formatIsoDay(today)
  const presets = [
    { id: 'month', label: 'This month', from: formatIsoDay(new Date(year, month, 1)), to: todayIso },
    { id: 'last-month', label: 'Last month', from: formatIsoDay(new Date(year, month - 1, 1)), to: formatIsoDay(new Date(year, month, 0)) },
    { id: '30-days', label: 'Last 30 days', from: formatIsoDay(new Date(year, month, today.getDate() - 29)), to: todayIso },
  ]
  const active = presets.find(({ from, to }) => from === period.from && to === period.to)
  const rangeLabel = period.from && period.to
    ? `${formatShortDate(period.from)} – ${formatShortDate(period.to)}`
    : period.from ? `From ${formatShortDate(period.from)}` : period.to ? `Through ${formatShortDate(period.to)}` : 'All dates'
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <label className="relative inline-flex max-w-full items-center text-ink-subtle">
        <CalendarDays aria-hidden className="pointer-events-none absolute left-2.5 size-3.5" />
        <select
          aria-label="Report period"
          value={active?.id ?? 'current-range'}
          onChange={(event) => {
            const preset = presets.find(({ id }) => id === event.target.value)
            if (preset) period.onChange(preset.from, preset.to)
            else onCustom()
          }}
          className="h-8 max-w-full cursor-pointer appearance-none rounded-md border border-hairline bg-surface-1 pl-8 pr-8 text-xs font-medium text-ink hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary"
        >
          {!active && <option value="current-range">{period.from || period.to ? 'Custom range' : 'All dates'}</option>}
          {presets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          <option value="custom">Custom dates…</option>
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 size-3.5" />
      </label>
      {(period.from || period.to) && <span className="text-xs text-ink-tertiary">{rangeLabel}</span>}
    </div>
  )
}

export function ReportPageLayout({
  categoryLabel,
  title,
  description,
  onBack,
  showExport = true,
  exportDisabled = false,
  onExport,
  filters,
  quickFilters,
  filterCount = 0,
  onClearFilters,
  period,
  summary,
  breakdown,
  error,
  isLoading = false,
  resultCount,
  recordDetails,
  children,
  footer,
}: ReportPageLayoutProps) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [view, setView] = useState<'records' | 'breakdown'>('records')
  const filtersId = useId()
  const hasBreakdown = breakdown !== undefined
  const selectedView = hasBreakdown ? view : 'records'
  const noRecords = resultCount === 0 && !isLoading
  const recordsUnavailable = error && resultCount === undefined && !isLoading

  return (
    <ContentCanvas wide className="space-y-5 pt-1">
      {(onBack || categoryLabel) && (
        <nav aria-label="Report location" className="flex flex-wrap items-center gap-2 text-xs text-ink-tertiary">
          {onBack && (
            <button type="button" onClick={onBack} className="inline-flex cursor-pointer items-center gap-1.5 rounded text-ink-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-primary">
              <ArrowLeft className="size-3.5" />All reports
            </button>
          )}
          {categoryLabel && <span className={cn(onBack && 'border-l border-hairline pl-2')}>{categoryLabel}</span>}
        </nav>
      )}

      <PageHeader
        title={title}
        description={description}
        actions={showExport && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={exportDisabled || !onExport}
            onClick={onExport}
            title="Export all matching records as CSV"
          >
            <Download className="size-3.5" />Export CSV
          </Button>
        )}
      />

      {(filters || period || quickFilters) && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {period && <ReportPeriodControl period={period} onCustom={() => setFiltersOpen(true)} />}
            {quickFilters}
            {filters && (
              <button
                type="button"
                aria-expanded={filtersOpen}
                aria-controls={filtersId}
                onClick={() => setFiltersOpen((open) => !open)}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary',
                  filtersOpen || filterCount ? 'border-primary/20 bg-primary-soft text-primary-hover' : 'border-hairline bg-surface-1 text-ink-subtle hover:bg-surface-2'
                )}
              >
                <ListFilter className="size-3.5" />Filters
                {filterCount > 0 && <span className="rounded bg-surface-1 px-1 tabular-nums">{filterCount}</span>}
                <ChevronDown className={cn('size-3.5', filtersOpen && 'rotate-180')} />
              </button>
            )}
            {onClearFilters && filterCount > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={onClearFilters}>Clear filters</Button>
            )}
          </div>
          {filters && (
            <div id={filtersId} hidden={!filtersOpen} className="rounded-xl border border-hairline bg-surface-2/35 p-4 sm:p-5">
              {filters}
            </div>
          )}
        </div>
      )}

      {summary}
      {error && <Alert variant="destructive">{error}</Alert>}

      <section aria-label="Report results" className="space-y-3">
        {(hasBreakdown || resultCount !== undefined || isLoading) && (
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
            {hasBreakdown ? (
              <div role="group" aria-label="Result view" className="inline-flex rounded-lg bg-surface-2 p-0.5">
                {(['records', 'breakdown'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={selectedView === option}
                    onClick={() => setView(option)}
                    className={cn('cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary', selectedView === option ? 'bg-surface-1 text-ink shadow-xs' : 'text-ink-subtle hover:text-ink')}
                  >
                    {option === 'records' ? 'Records' : 'Breakdown'}
                  </button>
                ))}
              </div>
            ) : null}
            <span role="status" className="ml-auto text-xs tabular-nums text-ink-tertiary">
              {isLoading ? 'Updating results…' : resultCount !== undefined ? `${resultCount.toLocaleString()} ${resultCount === 1 ? 'record' : 'records'}` : ''}
            </span>
          </div>
        )}
        <div aria-busy={isLoading}>
          <div hidden={selectedView !== 'records'} className="min-w-0">
            {noRecords && (
              <div className="rounded-xl border border-hairline px-4">
                <TableEmptyState
                  icon={<Search aria-hidden className="size-5" />}
                  title="No records found"
                  description={period ? 'Try another date range or adjust your filters.' : filterCount ? 'Try changing or clearing your filters.' : undefined}
                />
              </div>
            )}
            <TableDetailLayout
              open={selectedView === 'records' && Boolean(recordDetails?.open)}
              detail={selectedView === 'records' ? recordDetails?.content : null}
            >
              {!noRecords && !recordsUnavailable && children}
              {!noRecords && footer}
            </TableDetailLayout>
          </div>
          {selectedView === 'breakdown' && (
            <div className="rounded-xl border border-hairline bg-surface-1 p-4 sm:p-5">
              {breakdown || (!error && <p className="py-5 text-center text-sm text-ink-subtle">{isLoading ? 'Updating breakdown…' : 'No breakdown for these filters.'}</p>)}
            </div>
          )}
        </div>
      </section>
    </ContentCanvas>
  )
}

export function ReportSummaryCards({ items }: { items: SummaryStripItem[] }) {
  if (items.length === 0) return null
  return <SummaryStrip items={items} className="rounded-xl border border-hairline bg-surface-1 p-4 shadow-xs sm:p-5" />
}
