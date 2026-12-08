import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Activity,
  ArrowRightLeft,
  Calendar,
  Gauge,
  Hash,
  Layers,
  Download,
  Eye,
  MoreHorizontal,
  Package,
  PackageCheck,
  Pencil,
  Ban,
  Trash2,
  RotateCcw,
  Plus,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { FilterChips } from '../../components/ui/FilterChips'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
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
import { useTableCursor } from '../../hooks/useWorkspaceHotkeys'
import { manufacturingService } from '../../services/manufacturingService'
import { fetchAllForExport } from '../../lib/export'
import { confirmAction, toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import { CreateProductionOrderModal } from './CreateProductionOrderModal'
import { ProductionOrderDetailsModal } from './ProductionOrderDetailsModal'
import type { ProductionOrder, ProductionOrderStatus } from '../../types/manufacturing'
import type { PageResponse } from '../../types/masterData'

const ORDER_STATUS_FILTERS: Array<{ id: string; label: string }> = [
  { id: '', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'RELEASED', label: 'Released' },
  { id: 'IN_PROGRESS', label: 'In progress' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CLOSED', label: 'Closed' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

const STATUS_BADGE: Record<ProductionOrderStatus, { variant: BadgeVariant; label: string }> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  RELEASED: { variant: 'info', label: 'Released' },
  IN_PROGRESS: { variant: 'warning', label: 'In progress' },
  COMPLETED: { variant: 'success', label: 'Completed' },
  CLOSED: { variant: 'neutral', label: 'Closed' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface ProductionOrdersPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  initialFilter?: Record<string, string>
  initialOpenId?: number
}

export function ProductionOrdersPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  initialFilter,
  initialOpenId,
}: ProductionOrdersPageProps = {}) {
  const [orders, setOrders] = useState<ProductionOrder[]>([])
  const [pageData, setPageData] = useState<PageResponse<ProductionOrder> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProductionOrderStatus | ''>(
    () => (initialFilter?.status as ProductionOrderStatus) || ''
  )
  const [shortageOnly, setShortageOnly] = useState(
    () => initialFilter?.shortage === 'true' || initialFilter?.readiness === 'SHORTAGE'
  )
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)

  useEffect(() => {
    if (!initialFilter) return
    Promise.resolve().then(() => {
      if (initialFilter.status !== undefined) {
        setStatusFilter(initialFilter.status as ProductionOrderStatus | '')
      }
      if (initialFilter.shortage !== undefined || initialFilter.readiness !== undefined) {
        setShortageOnly(
          initialFilter.shortage === 'true' || initialFilter.readiness === 'SHORTAGE'
        )
      }
    })
  }, [initialFilter])

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateModalOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateModalOpen = setControlledModalOpen || setInternalModalOpen
  const [editingDraft, setEditingDraft] = useState<ProductionOrder | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<ProductionOrder | null>(null)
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

  const loadOrders = useCallback(
    (page = 0) => {
      if (shortageOnly) {
        fetchAllForExport((size) =>
          manufacturingService.getProductionOrders({
            search: search.trim() || undefined,
            status: statusFilter ? statusFilter : undefined,
            page: 0,
            size,
            sortBy: 'createdAt',
            direction: 'desc',
          })
        )
          .then((all) => {
            setError(null)
            setOrders(all)
            setPageData(null)
            setCurrentPage(0)
            setIsLoading(false)
          })
          .catch((err: unknown) => {
            setError(err instanceof Error ? err.message : 'Failed to load production orders.')
            setIsLoading(false)
          })
        return
      }
      manufacturingService
        .getProductionOrders({
          search: search.trim() || undefined,
          status: statusFilter ? statusFilter : undefined,
          page,
          size: pageSize,
          sortBy: 'createdAt',
          direction: 'desc',
        })
        .then((res) => {
          setError(null)
          setOrders(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load production orders.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, shortageOnly, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      loadOrders(0)
    }, 0)
    return () => clearTimeout(timer)
  }, [loadOrders])

  const handleReleaseOrder = async (id: number) => {
    try {
      await manufacturingService.releaseProductionOrder(id)
      loadOrders(currentPage)
      setIsDetailsModalOpen(false)
      setSelectedOrder(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to release production order')
    }
  }

  const handleCancelOrder = async (id: number) => {
    const ok = await confirmAction({
      title: 'Cancel production order?',
      description: 'This production order will be cancelled.',
      confirmLabel: 'Cancel order',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await manufacturingService.cancelProductionOrder(id)
      loadOrders(currentPage)
      setIsDetailsModalOpen(false)
      setSelectedOrder(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel production order')
    }
  }

  const handleDeleteDraftOrder = async (id: number) => {
    const ok = await confirmAction({
      title: 'Delete draft production order?',
      description: 'This draft production order will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await manufacturingService.deleteDraftProductionOrder(id)
      loadOrders(currentPage)
      setIsDetailsModalOpen(false)
      setSelectedOrder(null)
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to delete draft production order'
      )
    }
  }

  const handleOpenDetails = async (order: ProductionOrder) => {
    setSelectedOrder(order)
    setIsDetailsModalOpen(true)
    try {
      const detailed = await manufacturingService.getProductionOrderById(order.id)
      setSelectedOrder(detailed)
    } catch (err) {
      console.error(err)
    }
  }

  const handleOpenEdit = (order: ProductionOrder) => {
    setIsDetailsModalOpen(false)
    setSelectedOrder(null)
    setEditingDraft(order)
    setIsCreateModalOpen(true)
  }

  useEffect(() => {
    if (!initialOpenId) return
    manufacturingService
      .getProductionOrderById(initialOpenId)
      .then((detailed) => {
        setSelectedOrder(detailed)
        setIsDetailsModalOpen(true)
      })
      .catch(() => {})
  }, [initialOpenId])

  const visibleOrders = shortageOnly
    ? orders.filter(
        (o) => o.overallAvailability === 'MATERIAL_SHORTAGE' || (o.shortageCount ?? 0) > 0
      )
    : orders

  const { cursorIndex } = useTableCursor(
    visibleOrders,
    (o) => void handleOpenDetails(o),
    isCreateModalOpen || isDetailsModalOpen
  )

  const releasedCount = orders.filter((o) => o.status === 'RELEASED').length
  const inProgressCount = orders.filter((o) => o.status === 'IN_PROGRESS').length
  const shortageCount = orders.filter(
    (o) => o.overallAvailability === 'MATERIAL_SHORTAGE' || (o.shortageCount ?? 0) > 0
  ).length

  const hasActiveFilters = Boolean(search.trim() || statusFilter || shortageOnly)
  const clearAllFilters = () => {
    setSearch('')
    setStatusFilter('')
    setShortageOnly(false)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search production orders..."
        />

        <FilterChips
          options={ORDER_STATUS_FILTERS}
          value={statusFilter}
          onChange={(id) => setStatusFilter(id as ProductionOrderStatus | '')}
          ariaLabel="Filter by status"
        />

        <button
          type="button"
          onClick={() => setShortageOnly((prev) => !prev)}
          aria-pressed={shortageOnly}
          className={cn(
            'h-8 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border inline-flex items-center gap-1.5',
            shortageOnly
              ? 'bg-destructive-soft border-destructive/40 text-destructive'
              : 'border-hairline bg-surface-1 text-ink-subtle hover:text-ink hover:bg-surface-2'
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              shortageCount > 0 ? 'bg-destructive' : 'bg-ink-tertiary'
            )}
          />
          Shortages only
        </button>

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
        {isLoading && orders.length === 0 ? (
          <div className="py-20 text-center rounded-lg border border-hairline bg-surface-1">
            <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="mt-3 text-xs text-ink-subtle">Loading production orders...</p>
          </div>
        ) : error ? (
          <div className="py-16 text-center rounded-lg border border-hairline bg-surface-1">
            <p className="text-sm font-medium text-destructive">{error}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setIsLoading(true)
                loadOrders(0)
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
                  label: 'Total orders',
                  value: pageData?.totalElements ?? orders.length,
                  hint: `${visibleOrders.length} displayed`,
                },
                {
                  label: 'Released',
                  value: releasedCount,
                  tone: releasedCount > 0 ? 'info' : 'default',
                  hint: 'Queued for material issue',
                },
                {
                  label: 'In progress',
                  value: inProgressCount,
                  tone: inProgressCount > 0 ? 'warning' : 'default',
                  hint: 'Active shop floor runs',
                },
                {
                  label: 'Material shortages',
                  value: shortageCount,
                  tone: shortageCount > 0 ? 'destructive' : 'default',
                  hint: shortageOnly ? 'Filtered to shortages' : 'Click to isolate shortages',
                  onClick: () => setShortageOnly((prev) => !prev),
                },
              ]}
            />
            <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
              <Table variant="grid" className="border-0 rounded-none overflow-visible" tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-10 text-center">#</TH>
                  <TH className="w-[10%]" icon={<Hash />}>Order no.</TH>
                  <TH className="w-[22%]" icon={<Package />}>Product &amp; BOM</TH>
                  <TH className="w-[9%] text-right" icon={<Layers />}>Qty</TH>
                  <TH className="w-[9%]" icon={<Calendar />}>Due</TH>
                  <TH className="w-[10%]" icon={<Activity />}>Materials</TH>
                  <TH className="w-[12%]" icon={<Gauge />}>Progress</TH>
                  <TH className="w-[9%]" icon={<ArrowRightLeft />}>Route</TH>
                  <TH className="w-[9%]" icon={<Activity />}>Status</TH>
                  <TH className="w-[10%] text-right">Actions</TH>
                </tr>
              </THead>
              <TBody>
                {visibleOrders.length === 0 ? (
                  <TR>
                    <TD colSpan={10} className="p-0">
                      <TableEmptyState
                        icon={<Layers className="h-5 w-5" />}
                        title="No production orders found"
                        description={
                          hasActiveFilters
                            ? 'No production orders match your current search or filters.'
                            : 'Create a production order to release material reservations and track output.'
                        }
                        action={
                          hasActiveFilters ? (
                            <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reset filters
                            </Button>
                          ) : (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => setIsCreateModalOpen(true)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Create production order
                            </Button>
                          )
                        }
                      />
                    </TD>
                  </TR>
                ) : (
                  visibleOrders.map((o, idx) => {
                    const badge = STATUS_BADGE[o.status] ?? {
                      variant: 'neutral',
                      label: o.status,
                    }
                    const hasShortage =
                      o.overallAvailability === 'MATERIAL_SHORTAGE' || (o.shortageCount ?? 0) > 0
                    const pct = Math.min(100, Math.max(0, Math.round(o.productionProgress ?? 0)))

                    return (
                      <TR
                        key={o.id}
                        clickable
                        onClick={() => {
                          setOpenMenuId(null)
                          handleOpenDetails(o)
                        }}
                        className={cn(
                          cursorIndex === idx && 'bg-surface-2 ring-1 ring-inset ring-primary/40'
                        )}
                      >
                        <TD className="text-center font-mono text-[11px] text-ink-tertiary">
                          {currentPage * pageSize + idx + 1}
                        </TD>
                        <TD>
                          <span className="text-ref-link">{o.orderNumber}</span>
                        </TD>

                        <TD>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-medium text-ink truncate">{o.productName}</span>
                            <span className="text-[11px] font-mono text-ink-tertiary truncate shrink-0">
                              {o.bomCode}
                            </span>
                          </div>
                        </TD>

                        <TD className="text-right tabular-nums font-medium">
                          {formatQuantity(o.productionQuantity)}{' '}
                          <span className="text-[11px] font-normal text-ink-subtle uppercase">
                            {o.unitOfMeasure}
                          </span>
                        </TD>

                        <TD className="tabular-nums text-xs text-ink-subtle">
                          {o.plannedEndDate ? formatShortDate(o.plannedEndDate) : '—'}
                        </TD>

                        <TD>
                          {o.status === 'CLOSED' || o.status === 'CANCELLED' ? (
                            <span className="text-xs text-ink-tertiary">—</span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs">
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 rounded-full shrink-0',
                                  hasShortage ? 'bg-destructive' : 'bg-success'
                                )}
                              />
                              <span className={hasShortage ? 'text-destructive font-medium' : 'text-ink-muted'}>
                                {hasShortage
                                  ? `${o.shortageCount ?? 1} shortage${(o.shortageCount ?? 1) === 1 ? '' : 's'}`
                                  : 'Ready'}
                              </span>
                            </span>
                          )}
                        </TD>

                        <TD>
                          <InlineProgress
                            value={pct}
                            tone={pct >= 100 ? 'success' : 'brand'}
                          />
                        </TD>

                        <TD title={`${o.sourceWarehouseName} -> ${o.finishedGoodsWarehouseName}`}>
                          <span className="text-ref text-ink-muted truncate block">
                            {o.sourceWarehouseCode} → {o.finishedGoodsWarehouseCode}
                          </span>
                        </TD>

                        <TD>
                          <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                        </TD>

                        <TD className="px-3 text-right whitespace-nowrap">
                          <div
                            className="relative inline-flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {o.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => handleReleaseOrder(o.id)}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-hairline bg-surface-1 px-2 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                                title="Release production order"
                              >
                                <PackageCheck className="h-3 w-3 text-ink-subtle" />
                                Release
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuId((prev) => (prev === o.id ? null : o.id))
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer transition-colors"
                              aria-label="More order actions"
                              aria-expanded={openMenuId === o.id}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>

                            {openMenuId === o.id && (
                              <div className="absolute right-0 top-full z-40 mt-1 w-40 rounded-lg border border-hairline-strong bg-surface-4 py-1 shadow-panel text-left">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    handleOpenDetails(o)
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                                  View details
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    void manufacturingService
                                      .downloadProductionOrderPdf(o.id, o.orderNumber)
                                      .catch((err: unknown) =>
                                        toast.error(
                                          err instanceof Error
                                            ? err.message
                                            : 'Failed to download job traveler PDF.'
                                        )
                                      )
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5 text-ink-subtle" />
                                  Job Traveler PDF
                                </button>
                                {o.status === 'DRAFT' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null)
                                        handleOpenEdit(o)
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
                                        handleDeleteDraftOrder(o.id)
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      Delete draft
                                    </button>
                                  </>
                                )}
                                {o.status === 'RELEASED' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null)
                                      handleCancelOrder(o.id)
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                    Cancel order
                                  </button>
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
              {visibleOrders.length > 0 && (
                <TFoot>
                  <tr>
                    <TD colSpan={3} className="text-xs text-ink-subtle">
                      Page summary · {visibleOrders.length} job{visibleOrders.length === 1 ? '' : 's'}
                    </TD>
                    <TD className="text-right tabular-nums font-semibold text-ink">
                      {formatQuantity(
                        visibleOrders.reduce((s, o) => s + (o.productionQuantity ?? 0), 0)
                      )}
                    </TD>
                    <TD colSpan={2} />
                    <TD className="text-xs text-ink-subtle">
                      Avg{' '}
                      {Math.round(
                        visibleOrders.reduce((s, o) => s + (o.productionProgress ?? 0), 0) /
                          visibleOrders.length
                      )}
                      %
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
                count={visibleOrders.length}
                itemLabel="production orders"
                pageSize={pageSize}
                onPageSizeChange={(nextSize) => {
                  setIsLoading(true)
                  setPageSize(nextSize)
                }}
                onPageChange={(nextPage) => {
                  setIsLoading(true)
                  loadOrders(nextPage)
                }}
              />
            )}
            </div>
          </div>
        )}
      </div>

      <CreateProductionOrderModal
        isOpen={isCreateModalOpen}
        initialDraft={editingDraft}
        onClose={() => {
          setIsCreateModalOpen(false)
          setEditingDraft(null)
        }}
        onSuccess={() => {
          loadOrders(currentPage)
        }}
      />

      <ProductionOrderDetailsModal
        isOpen={isDetailsModalOpen}
        order={selectedOrder}
        onClose={() => {
          setIsDetailsModalOpen(false)
          setSelectedOrder(null)
        }}
        onEdit={handleOpenEdit}
        onRelease={handleReleaseOrder}
        onCancel={handleCancelOrder}
        onDelete={handleDeleteDraftOrder}
        onOrderUpdated={() => loadOrders(currentPage)}
      />
    </div>
  )
}
