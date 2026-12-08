import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Building2,
  Calendar,
  ClipboardCheck,
  Download,
  Gauge,
  Hash,
  Layers,
  Package,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TFoot,
  TR,
  TH,
  TD,
  InlineProgress,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { Alert } from '../../components/ui/Alert'
import { IncomingInspectionForm } from './IncomingInspectionForm'
import { qualityService } from '../../services/qualityService'
import { toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import type { IncomingInspection, IncomingInspectionStatus } from '../../types/quality'
import type { PageResponse } from '../../types/masterData'

const STATUS_FILTERS: { value: IncomingInspectionStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'COMPLETED', label: 'Completed' },
]

function statusBadge(status: IncomingInspectionStatus) {
  if (status === 'COMPLETED') return <Badge variant="success">Completed</Badge>
  if (status === 'DRAFT') return <Badge variant="neutral">Draft</Badge>
  return <Badge variant="warning">Pending</Badge>
}

export function IncomingInspectionsPage() {
  const [inspections, setInspections] = useState<IncomingInspection[]>([])
  const [pageData, setPageData] = useState<PageResponse<IncomingInspection> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<IncomingInspectionStatus | ''>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)

  const load = useCallback(
    (page = 0) => {
      setError(null)
      qualityService
        .getIncomingInspections({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          page,
          size: pageSize,
        })
        .then((res) => {
          setInspections(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load incoming inspections.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => load(0), 200)
    return () => clearTimeout(timer)
  }, [load])

  const hasFilters = Boolean(search || statusFilter)

  const clearFilters = () => {
    setSearch('')
    setStatusFilter('')
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search GRN, item, supplier..."
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((pill) => {
              const active = statusFilter === pill.value
              return (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => setStatusFilter(pill.value)}
                  className={cn(
                    'h-8 px-3 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-surface-3 text-ink border-hairline-strong'
                      : 'bg-surface-1 text-ink-subtle border-hairline hover:text-ink hover:bg-surface-2'
                  )}
                >
                  {pill.label}
                </button>
              )
            })}
          </div>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <SummaryStrip
        variant="cards"
        items={[
          {
            label: 'Total inspections',
            value: pageData?.totalElements ?? inspections.length,
            hint: `${inspections.length} shown on page`,
          },
          {
            label: 'Pending / Draft',
            value: inspections.filter((r) => r.status !== 'COMPLETED').length,
            tone:
              inspections.some((r) => r.status !== 'COMPLETED') ? 'warning' : 'default',
            hint: 'Awaiting QC clearance',
          },
          {
            label: 'Completed',
            value: inspections.filter((r) => r.status === 'COMPLETED').length,
            tone: 'success',
            hint: 'Lot disposition signed',
          },
          {
            label: 'Total inspected qty',
            value: formatQuantity(
              inspections.reduce((s, r) => s + (r.receivedQuantity ?? 0), 0)
            ),
            tone: 'info',
            hint: 'Inbound receipt lots',
          },
        ]}
      />

      <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
        <Table variant="grid" className="border-0 rounded-none overflow-visible" tableClassName="table-fixed">
          <THead>
            <tr>
              <TH className="w-10 text-center">#</TH>
              <TH className="w-[14%]" icon={<Hash />}>QC / GRN</TH>
              <TH className="w-[22%]" icon={<Package />}>Item</TH>
              <TH className="w-[18%]" icon={<Building2 />}>Supplier &amp; store</TH>
              <TH className="w-[10%]" icon={<Calendar />}>Date</TH>
              <TH className="w-[9%] text-right" icon={<Layers />}>Qty</TH>
              <TH className="w-[11%]" icon={<Gauge />}>Pass yield</TH>
              <TH className="w-[8%]" icon={<Activity />}>Status</TH>
              <TH className="w-[10%] text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {isLoading && inspections.length === 0 ? (
              <TR>
                <TD colSpan={9} className="py-16 text-center text-ink-subtle">
                  <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
                  Loading incoming inspections...
                </TD>
              </TR>
            ) : inspections.length === 0 ? (
              <TR>
                <TD colSpan={9} className="p-0">
                  <TableEmptyState
                    icon={<ClipboardCheck className="h-5 w-5" />}
                    title="No incoming inspections found"
                    description={
                      hasFilters
                        ? 'No incoming inspections match your current search or status filter.'
                        : 'Pending inspections are created automatically when a Goods Receipt is posted for items with an active Incoming template.'
                    }
                    action={
                      hasFilters ? (
                        <Button variant="secondary" size="sm" onClick={clearFilters}>
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reset filters
                        </Button>
                      ) : undefined
                    }
                  />
                </TD>
              </TR>
            ) : (
              inspections.map((row, idx) => {
                const yieldPct =
                  row.receivedQuantity > 0 && row.acceptedQuantity != null
                    ? Math.round((row.acceptedQuantity / row.receivedQuantity) * 100)
                    : 0
                return (
                  <TR key={row.id} clickable onClick={() => setSelectedId(row.id)}>
                    <TD className="text-center font-mono text-[11px] text-ink-tertiary">
                      {currentPage * pageSize + idx + 1}
                    </TD>
                    <TD>
                      <span className="text-ref-link">{row.inspectionNumber}</span>
                      <span className="ml-1.5 text-[11px] font-mono text-ink-tertiary">
                        {row.grnNumber}
                      </span>
                    </TD>
                    <TD>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-ink truncate">{row.itemName}</span>
                        <span className="text-[11px] font-mono text-ink-tertiary shrink-0">
                          {row.itemCode}
                        </span>
                      </div>
                    </TD>
                    <TD>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-ink truncate">{row.supplierName}</span>
                        <span className="text-xs text-ink-tertiary truncate shrink-0">
                          · {row.warehouseName}
                        </span>
                      </div>
                    </TD>
                    <TD className="text-ink-subtle tabular-nums">
                      {formatShortDate(row.inspectionDate)}
                    </TD>
                    <TD className="text-right tabular-nums font-medium">
                      {formatQuantity(row.receivedQuantity)}{' '}
                      <span className="text-[11px] font-normal text-ink-subtle uppercase">
                        {row.unitOfMeasure}
                      </span>
                    </TD>
                    <TD>
                      <InlineProgress
                        value={row.status === 'COMPLETED' ? yieldPct : 0}
                        tone={
                          row.status !== 'COMPLETED'
                            ? 'brand'
                            : yieldPct >= 95
                              ? 'success'
                              : yieldPct >= 75
                                ? 'warning'
                                : 'destructive'
                        }
                      />
                    </TD>
                    <TD>{statusBadge(row.status)}</TD>
                    <TD className="px-3 text-right">
                      <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          title="Download Inspection PDF"
                          onClick={() => {
                            void qualityService
                              .downloadIncomingInspectionPdf(row.id, row.inspectionNumber)
                              .catch((err: unknown) =>
                                toast.error(
                                  err instanceof Error ? err.message : 'Failed to download PDF.'
                                )
                              )
                          }}
                        >
                          <Download className="h-3.5 w-3.5 text-ink-subtle" />
                        </Button>
                        <Button
                          type="button"
                          variant={row.status === 'COMPLETED' ? 'ghost' : 'outline'}
                          size="sm"
                          onClick={() => setSelectedId(row.id)}
                        >
                          {row.status === 'COMPLETED' ? 'View' : 'Inspect'}
                        </Button>
                      </div>
                    </TD>
                  </TR>
                )
              })
            )}
          </TBody>
          {inspections.length > 0 && (
            <TFoot>
              <tr>
                <TD colSpan={5} className="text-xs text-ink-subtle">
                  Page summary · {inspections.length} inspection{inspections.length === 1 ? '' : 's'}
                </TD>
                <TD className="text-right tabular-nums font-semibold text-ink">
                  {formatQuantity(
                    inspections.reduce((s, r) => s + (r.receivedQuantity ?? 0), 0)
                  )}
                </TD>
                <TD colSpan={3} />
              </tr>
            </TFoot>
          )}
        </Table>

        {pageData && (
          <TablePagination
            page={currentPage}
            totalPages={pageData.totalPages}
            totalElements={pageData.totalElements}
            count={inspections.length}
            itemLabel="inspections"
            pageSize={pageSize}
            onPageSizeChange={(sz) => {
              setPageSize(sz)
              setCurrentPage(0)
            }}
            onPageChange={(nextPage) => load(nextPage)}
          />
        )}
      </div>

      <IncomingInspectionForm
        isOpen={selectedId != null}
        inspectionId={selectedId}
        onClose={() => {
          setSelectedId(null)
          load(currentPage)
        }}
        onCompleted={() => {
          setSelectedId(null)
          load(0)
        }}
      />
    </div>
  )
}
