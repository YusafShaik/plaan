import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ClipboardCheck,
  Download,
  Eye,
  MoreHorizontal,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SearchInput } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { ActionMenu } from '../../components/ui/Panel'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  InlineProgress,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { qualityService } from '../../services/qualityService'
import { IncomingInspectionForm } from './IncomingInspectionForm'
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
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)
  const menuContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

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
    <>
      <ListPageShell
        toolbar={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search GRN, item, supplier..."
              className="w-64 sm:w-72"
            />
            <FilterToolbar
              label="Status"
              options={STATUS_FILTERS.map((f) => ({ id: f.value, label: f.label }))}
              value={statusFilter}
              onChange={(id) => setStatusFilter(id as IncomingInspectionStatus | '')}
            />
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </>
        }
        metrics={
          <SummaryStrip
            items={[
              {
                label: 'Total inspections',
                value: pageData?.totalElements ?? inspections.length,
                hint: `${inspections.length} shown on page`,
                info: 'Total incoming material inspections matching your current filters.',
              },
              {
                label: 'Pending (page)',
                value: inspections.filter((r) => r.status !== 'COMPLETED').length,
                tone: inspections.some((r) => r.status !== 'COMPLETED') ? 'warning' : 'default',
                hint: 'Awaiting QC decision',
                info: 'Incoming lots on this page not yet signed off as Completed.',
              },
              {
                label: 'Completed (page)',
                value: inspections.filter((r) => r.status === 'COMPLETED').length,
                tone: 'success',
                hint: 'Disposition recorded',
                info: 'Completed incoming inspections on the current page.',
              },
              {
                label: 'Inspected qty (page)',
                value: formatQuantity(
                  inspections.reduce((s, r) => s + (r.receivedQuantity ?? 0), 0)
                ),
                tone: 'info',
                hint: 'Sum on this page',
                info: 'Total received lot units across inspections shown on this page.',
              },
            ]}
          />
        }
      >
        <div className="w-full" ref={menuContainerRef}>
          {error && (
            <div className="mb-4">
              <Alert variant="destructive">{error}</Alert>
            </div>
          )}

          <Table variant="list" bare className="overflow-visible" tableClassName="table-fixed">
            <THead>
              <tr>
                <TH className="w-[13%]">QC / GRN</TH>
                <TH className="w-[22%]">Item</TH>
                <TH className="w-[20%]">Supplier &amp; store</TH>
                <TH className="w-[12%]">Date</TH>
                <TH className="w-[10%] text-right">Qty</TH>
                <TH className="w-[9%]">Pass yield</TH>
                <TH className="w-[9%]">Status</TH>
                <TH className="w-[5%] text-right" aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {isLoading && inspections.length === 0 ? (
                <TR>
                  <TD colSpan={8} className="py-16 text-center text-ink-subtle">
                    <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
                    Loading incoming inspections...
                  </TD>
                </TR>
              ) : inspections.length === 0 ? (
                <TR className="hover:bg-transparent">
                  <TD colSpan={8} className="p-0">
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
                  const openUp = idx === inspections.length - 1 && inspections.length > 1
                  return (
                    <TR key={row.id} clickable onClick={() => setSelectedId(row.id)}>
                      <TD>
                        <div className="min-w-0">
                          <span className="text-ref-link block truncate">{row.inspectionNumber}</span>
                          <span className="block truncate text-xs text-ink-tertiary tabular-nums mt-0.5">
                            {row.grnNumber}
                          </span>
                        </div>
                      </TD>
                      <TD>
                        <div className="min-w-0">
                          <p className="font-medium text-ink truncate">{row.itemName}</p>
                          <p className="text-xs text-ink-tertiary tabular-nums truncate mt-0.5">
                            {row.itemCode}
                          </p>
                        </div>
                      </TD>
                      <TD>
                        <div className="min-w-0">
                          <p className="text-ink truncate">{row.supplierName}</p>
                          <p className="text-xs text-ink-tertiary truncate mt-0.5">
                            {row.warehouseName}
                          </p>
                        </div>
                      </TD>
                      <TD className="whitespace-nowrap text-ink-subtle tabular-nums">
                        {formatShortDate(row.inspectionDate)}
                      </TD>
                      <TD className="whitespace-nowrap text-right tabular-nums font-medium">
                        {formatQuantity(row.receivedQuantity)}{' '}
                        <span className="text-[11px] font-normal text-ink-tertiary uppercase">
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
                      <TD className="text-right">
                        <div
                          className="relative inline-flex justify-end"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === row.id ? null : row.id))
                            }
                            aria-label="Inspection actions"
                            aria-expanded={openMenuId === row.id}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>

                          {openMenuId === row.id && (
                            <ActionMenu className={openUp ? 'top-auto bottom-full mt-0 mb-1' : ''}>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null)
                                  setSelectedId(row.id)
                                }}
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                                {row.status === 'COMPLETED' ? 'View inspection' : 'Inspect lot'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null)
                                  void qualityService
                                    .downloadIncomingInspectionPdf(row.id, row.inspectionNumber)
                                    .catch((err: unknown) =>
                                      toast.error(
                                        err instanceof Error ? err.message : 'Failed to download PDF.'
                                      )
                                    )
                                }}
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5 text-ink-subtle" />
                                Download QC PDF
                              </button>
                            </ActionMenu>
                          )}
                        </div>
                      </TD>
                    </TR>
                  )
                })
              )}
            </TBody>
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
      </ListPageShell>

      <IncomingInspectionForm
        isOpen={selectedId != null}
        inspectionId={selectedId}
        onClose={() => {
          setSelectedId(null)
          load(currentPage)
        }}
        onCompleted={() => {
          load(currentPage)
        }}
      />
    </>
  )
}
