import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Ban,
  Eye,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { inventoryService } from '../../services/inventoryService'
import { confirmAction, toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { CreateStockAdjustmentModal } from './CreateStockAdjustmentModal'
import { StockAdjustmentDetailsModal } from './StockAdjustmentDetailsModal'
import type { StockAdjustment, StockAdjustmentStatus } from '../../types/inventory'
import type { PageResponse } from '../../types/masterData'

const ADJUSTMENT_STATUS_FILTERS: Array<{ id: StockAdjustmentStatus | ''; label: string }> = [
  { id: '', label: 'All' },
  { id: 'POSTED', label: 'Posted' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

const STATUS_BADGE: Record<StockAdjustmentStatus, { variant: BadgeVariant; label: string }> = {
  POSTED: { variant: 'success', label: 'Posted' },
  DRAFT: { variant: 'warning', label: 'Draft' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface StockAdjustmentsPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  preselect?: { itemId?: number; warehouseId?: number } | null
}

export function StockAdjustmentsPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  preselect = null,
}: StockAdjustmentsPageProps = {}) {
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([])
  const [pageData, setPageData] = useState<PageResponse<StockAdjustment> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StockAdjustmentStatus | ''>('')
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateModalOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateModalOpen = setControlledModalOpen || setInternalModalOpen
  const [editingDraft, setEditingDraft] = useState<StockAdjustment | null>(null)
  const [selectedAdjustment, setSelectedAdjustment] = useState<StockAdjustment | null>(null)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)

  const menuContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const loadAdjustments = useCallback(
    (page = 0) => {
      inventoryService
        .getStockAdjustments({
          search: search.trim() || undefined,
          status: statusFilter ? statusFilter : undefined,
          page,
          size: pageSize,
          sortBy: 'createdAt',
          direction: 'desc',
        })
        .then((res) => {
          setError(null)
          setAdjustments(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(
            err instanceof Error ? err.message : 'Failed to load stock adjustments.'
          )
          setIsLoading(false)
        })
    },
    [search, statusFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAdjustments(0)
    }, 0)
    return () => clearTimeout(timer)
  }, [loadAdjustments])

  const handlePostAdjustment = async (id: number) => {
    try {
      await inventoryService.postStockAdjustment(id)
      loadAdjustments(currentPage)
      setIsDetailsModalOpen(false)
      setSelectedAdjustment(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to post adjustment')
    }
  }

  const handleCancelAdjustment = async (id: number) => {
    const ok = await confirmAction({
      title: 'Cancel draft stock adjustment?',
      description: 'This draft stock adjustment will be marked as cancelled.',
      confirmLabel: 'Cancel adjustment',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await inventoryService.cancelStockAdjustment(id)
      loadAdjustments(currentPage)
      setIsDetailsModalOpen(false)
      setSelectedAdjustment(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel adjustment')
    }
  }

  const hasActiveFilters = Boolean(search.trim() || statusFilter)
  const clearAllFilters = () => {
    setSearch('')
    setStatusFilter('')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search adjustments..."
          className="w-64 sm:w-72"
        />

        <FilterToolbar
          label="Status"
          options={ADJUSTMENT_STATUS_FILTERS}
          value={statusFilter}
          onChange={(id) => setStatusFilter(id as StockAdjustmentStatus | '')}
        />

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearAllFilters}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      <div className="w-full" ref={menuContainerRef}>
        {isLoading && adjustments.length === 0 ? (
          <PanelLoading message="Loading stock adjustments..." />
        ) : error ? (
          <PanelError
            message={error}
            onRetry={() => {
              setIsLoading(true)
              loadAdjustments(0)
            }}
          />
        ) : (
          <div className="space-y-5">
            <SummaryStrip
              items={[
                {
                  label: 'Total adjustments',
                  value: pageData?.totalElements ?? adjustments.length,
                  hint: `${adjustments.length} shown on page`,
                  info: 'Total stock adjustments matching your active search and filters.',
                },
                {
                  label: 'Posted (page)',
                  value: adjustments.filter((a) => a.status === 'POSTED').length,
                  hint: 'Inventory updated',
                  info: 'Posted stock adjustments on this page whose deltas updated stock balances.',
                  tone: 'success',
                },
                {
                  label: 'Drafts (page)',
                  value: adjustments.filter((a) => a.status === 'DRAFT').length,
                  hint: 'Not yet posted',
                  info: 'Draft adjustments on this page awaiting posting.',
                  tone: adjustments.some((a) => a.status === 'DRAFT') ? 'warning' : 'default',
                },
                {
                  label: 'Net variance (page)',
                  value: (() => {
                    const diff = adjustments.reduce((s, a) => s + Number(a.totalDifference || 0), 0)
                    return `${diff > 0 ? '+' : ''}${formatQuantity(diff)}`
                  })(),
                  hint: 'Net qty delta on page',
                  info: 'Sum of quantity increases minus reductions across adjustments on this page.',
                  tone: 'info',
                },
              ]}
            />
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH className="w-[14%]">Reference</TH>
                  <TH className="w-[21%]">Warehouse</TH>
                  <TH className="w-[21%]">Reason</TH>
                  <TH className="w-[12%]">Date</TH>
                  <TH className="w-[11%] text-right">Items</TH>
                  <TH className="w-[11%] pl-6">Status</TH>
                  <TH className="w-[10%] text-right" aria-label="Actions" />
                </tr>
              </THead>
              <TBody>
                {adjustments.length === 0 ? (
                  <TR className="hover:bg-transparent">
                    <TD colSpan={7} className="p-0">
                      <TableEmptyState
                        icon={<SlidersHorizontal className="h-5 w-5" />}
                        title="No stock adjustments found"
                        description={
                          hasActiveFilters
                            ? 'No stock adjustments match your current search or status filter.'
                            : 'Reconcile physical inventory counts with system balances using "+ New adjustment" above while preserving an audit trail.'
                        }
                        action={
                          hasActiveFilters ? (
                            <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reset filters
                            </Button>
                          ) : undefined
                        }
                      />
                    </TD>
                  </TR>
                ) : (
                  adjustments.map((a) => {
                    const badge = STATUS_BADGE[a.status] ?? {
                      variant: 'neutral',
                      label: a.status,
                    }

                    return (
                      <TR
                        key={a.id}
                        clickable
                        onClick={() => {
                          setOpenMenuId(null)
                          if (a.status === 'DRAFT') {
                            setEditingDraft(a)
                            setIsCreateModalOpen(true)
                          } else {
                            setSelectedAdjustment(a)
                            setIsDetailsModalOpen(true)
                          }
                        }}
                      >
                        <TD className="whitespace-nowrap">
                          <span className="text-ref-link">{a.adjustmentNumber}</span>
                        </TD>

                        <TD>
                          <p className="truncate">
                            <span className="font-medium text-ink">{a.warehouseName}</span>
                            <span className="ml-1.5 text-xs tabular-nums text-ink-tertiary">
                              {a.warehouseCode}
                            </span>
                          </p>
                        </TD>

                        <TD className="font-medium text-ink truncate max-w-[200px]">{a.reason}</TD>

                        <TD className="tabular-nums text-ink-subtle font-normal whitespace-nowrap">
                          {formatShortDate(a.adjustmentDate)}
                        </TD>

                        <TD className="text-right tabular-nums whitespace-nowrap">
                          <span className="font-medium">{a.totalItems}</span>
                          <span className="text-xs text-ink-subtle ml-1">
                            ({a.totalDifference > 0 ? `+${formatQuantity(a.totalDifference)}` : formatQuantity(a.totalDifference)})
                          </span>
                        </TD>

                        <TD className="pl-6">
                          <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                        </TD>

                        <TD className="text-right whitespace-nowrap">
                          <div
                            className="relative inline-flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {a.status === 'DRAFT' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handlePostAdjustment(a.id)}
                                title="Post adjustment"
                              >
                                <PackageCheck className="h-3.5 w-3.5 text-ink-subtle" />
                                Post
                              </Button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuId((prev) => (prev === a.id ? null : a.id))
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer transition-colors"
                              aria-label="More adjustment actions"
                              aria-expanded={openMenuId === a.id}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>

                            {openMenuId === a.id && (
                              <div className="absolute right-0 top-full z-40 mt-1 w-40 rounded-lg border border-hairline-strong bg-surface-4 py-1 shadow-panel text-left">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    setSelectedAdjustment(a)
                                    setIsDetailsModalOpen(true)
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                                  View details
                                </button>
                                {a.status === 'DRAFT' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null)
                                        setEditingDraft(a)
                                        setIsCreateModalOpen(true)
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                    >
                                      <Pencil className="h-3.5 w-3.5 text-ink-subtle" />
                                      Edit draft
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null)
                                        handleCancelAdjustment(a.id)
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                    >
                                      <Ban className="h-3.5 w-3.5" />
                                      Cancel draft
                                    </button>
                                  </>
                                )}
                              </div>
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
                count={adjustments.length}
                itemLabel="adjustments"
                pageSize={pageSize}
                onPageSizeChange={(sz) => {
                  setPageSize(sz)
                  setCurrentPage(0)
                }}
                onPageChange={(nextPage) => {
                  setIsLoading(true)
                  loadAdjustments(nextPage)
                }}
              />
            )}
          </div>
        )}
      </div>

      <CreateStockAdjustmentModal
        isOpen={isCreateModalOpen}
        initialDraft={editingDraft}
        initialPreselect={preselect}
        onClose={() => {
          setIsCreateModalOpen(false)
          setEditingDraft(null)
        }}
        onSuccess={() => {
          loadAdjustments(currentPage)
        }}
      />

      <StockAdjustmentDetailsModal
        isOpen={isDetailsModalOpen}
        adjustment={selectedAdjustment}
        onClose={() => {
          setIsDetailsModalOpen(false)
          setSelectedAdjustment(null)
        }}
        onPost={handlePostAdjustment}
        onCancel={handleCancelAdjustment}
      />
    </div>
  )
}
