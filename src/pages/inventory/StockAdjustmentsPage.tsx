import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Activity,
  Ban,
  Calendar,
  Eye,
  Hash,
  Layers,
  MessageSquare,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  Warehouse,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TFoot,
  TR,
  TH,
  TD,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { inventoryService } from '../../services/inventoryService'
import { confirmAction, toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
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
        />

        <div
          className="inline-flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Filter by status"
        >
          {ADJUSTMENT_STATUS_FILTERS.map((opt) => {
            const active = statusFilter === opt.id
            return (
              <button
                key={opt.id || 'all'}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={cn(
                  'h-8 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border',
                  active
                    ? 'bg-surface-3 border-hairline-strong text-ink'
                    : 'border-hairline bg-surface-1 text-ink-subtle hover:text-ink hover:bg-surface-2'
                )}
              >
                {opt.label}
              </button>
            )
          })}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="inline-flex items-center gap-1 text-xs text-ink-subtle hover:text-ink underline underline-offset-4 cursor-pointer px-1"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      <div className="w-full" ref={menuContainerRef}>
        {isLoading && adjustments.length === 0 ? (
          <div className="py-20 text-center rounded-lg border border-hairline bg-surface-1">
            <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="mt-3 text-xs text-ink-subtle">Loading stock adjustments...</p>
          </div>
        ) : error ? (
          <div className="py-16 text-center rounded-lg border border-hairline bg-surface-1">
            <p className="text-sm font-medium text-destructive">{error}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setIsLoading(true)
                loadAdjustments(0)
              }}
              className="mt-3"
            >
              Retry
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <SummaryStrip
              variant="cards"
              items={[
                {
                  label: 'Total adjustments',
                  value: pageData?.totalElements ?? adjustments.length,
                  hint: `${adjustments.length} shown on page`,
                },
                {
                  label: 'Posted',
                  value: adjustments.filter((a) => a.status === 'POSTED').length,
                  hint: 'Inventory reconciled',
                  tone: 'success',
                },
                {
                  label: 'Drafts',
                  value: adjustments.filter((a) => a.status === 'DRAFT').length,
                  hint: 'Pending posting',
                  tone: adjustments.some((a) => a.status === 'DRAFT') ? 'warning' : 'default',
                },
                {
                  label: 'Net variance',
                  value: (() => {
                    const diff = adjustments.reduce((s, a) => s + Number(a.totalDifference || 0), 0)
                    return `${diff > 0 ? '+' : ''}${formatQuantity(diff)}`
                  })(),
                  hint: 'Current page total',
                  tone: 'info',
                },
              ]}
            />
            <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
              <Table className="border-0 rounded-none overflow-visible" tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-[4%] text-center">#</TH>
                  <TH icon={<Hash />} className="w-[12%]">Reference</TH>
                  <TH icon={<Warehouse />} className="w-[20%]">Warehouse</TH>
                  <TH icon={<MessageSquare />} className="w-[20%]">Reason</TH>
                  <TH icon={<Calendar />} className="w-[11%]">Date</TH>
                  <TH icon={<Layers />} className="w-[10%] text-right">Items</TH>
                  <TH icon={<Activity />} className="w-[11%] pl-6">Status</TH>
                  <TH className="w-[12%] px-3 text-right">Actions</TH>
                </tr>
              </THead>
              <TBody>
                {adjustments.length === 0 ? (
                  <TR>
                    <TD colSpan={8} className="p-0">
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
                  adjustments.map((a, idx) => {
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
                        <TD className="text-center font-mono text-xs text-ink-tertiary">
                          {currentPage * pageSize + idx + 1}
                        </TD>

                        <TD>
                          <span className="text-ref-link">{a.adjustmentNumber}</span>
                        </TD>

                        <TD>
                          <p className="truncate">
                            <span className="font-medium text-ink">{a.warehouseName}</span>
                            <span className="ml-1.5 text-xs font-mono text-ink-subtle">
                              {a.warehouseCode}
                            </span>
                          </p>
                        </TD>

                        <TD className="font-medium truncate">{a.reason}</TD>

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

                        <TD className="px-3 text-right whitespace-nowrap">
                          <div
                            className="relative inline-flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {a.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => handlePostAdjustment(a.id)}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-hairline bg-surface-1 px-2 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                                title="Post adjustment"
                              >
                                <PackageCheck className="h-3 w-3 text-ink-subtle" />
                                Post
                              </button>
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
              {adjustments.length > 0 && (
                <TFoot>
                  <tr>
                    <td colSpan={5} className="text-ink-subtle">
                      Page summary · {adjustments.length} {adjustments.length === 1 ? 'adjustment' : 'adjustments'}
                    </td>
                    <td className="text-right tabular-nums font-medium text-ink">
                      {adjustments.reduce((s, a) => s + Number(a.totalItems || 0), 0)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </TFoot>
              )}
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
