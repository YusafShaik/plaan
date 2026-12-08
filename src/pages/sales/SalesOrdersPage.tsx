import { useState, useEffect, useCallback } from 'react'
import {
  Activity,
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Eye,
  Hash,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Warehouse,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { FilterChips } from '../../components/ui/FilterChips'
import { Badge, type BadgeProps } from '../../components/ui/Badge'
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
import { useTableCursor } from '../../hooks/useWorkspaceHotkeys'
import { CreateSalesOrderModal } from './CreateSalesOrderModal'
import { SalesOrderDetailsModal } from './SalesOrderDetailsModal'
import { salesService } from '../../services/salesService'
import { useAuth } from '../../hooks/useAuth'
import { confirmAction, toast } from '../../lib/feedback'
import { formatMoney, formatShortDate } from '../../lib/format'
import type { SalesOrder, SalesOrderStatus } from '../../types/sales'
import type { PageResponse } from '../../types/masterData'

const STATUS_FILTERS: { id: string; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'CONFIRMED', label: 'Confirmed' },
  { id: 'PARTIALLY_DISPATCHED', label: 'Partially dispatched' },
  { id: 'FULLY_DISPATCHED', label: 'Fully dispatched' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

const STATUS_BADGE: Record<
  SalesOrderStatus,
  { variant: NonNullable<BadgeProps['variant']>; label: string }
> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  CONFIRMED: { variant: 'info', label: 'Confirmed' },
  PARTIALLY_DISPATCHED: { variant: 'warning', label: 'Partially dispatched' },
  FULLY_DISPATCHED: { variant: 'success', label: 'Fully dispatched' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface SalesOrdersPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  initialFilter?: Record<string, string>
  initialOpenId?: number
  quickSale?: boolean
}

export function SalesOrdersPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  initialFilter,
  initialOpenId,
  quickSale = false,
}: SalesOrdersPageProps = {}) {
  const { organization } = useAuth()
  const baseCurrency = organization?.baseCurrency || 'INR'

  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [pageData, setPageData] = useState<PageResponse<SalesOrder> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<SalesOrderStatus | ''>(
    () => (initialFilter?.status as SalesOrderStatus) || ''
  )

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)
  const [processingId, setProcessingId] = useState<number | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateModalOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateModalOpen = setControlledModalOpen || setInternalModalOpen
  const [orderToEdit, setOrderToEdit] = useState<SalesOrder | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)

  const loadOrders = useCallback(
    (page = 0) => {
      setError(null)
      salesService
        .getSalesOrders({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          page,
          size: pageSize,
          sortBy: 'createdAt',
          direction: 'desc',
        })
        .then((res) => {
          setOrders(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load sales orders.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      loadOrders(0)
    }, 200)
    return () => clearTimeout(timer)
  }, [loadOrders])

  useEffect(() => {
    if (openMenuId === null) return
    const handleOutside = () => setOpenMenuId(null)
    window.addEventListener('click', handleOutside)
    return () => window.removeEventListener('click', handleOutside)
  }, [openMenuId])

  const handleOpenEdit = (order: SalesOrder) => {
    setOpenMenuId(null)
    setOrderToEdit(order)
    setIsCreateModalOpen(true)
  }

  const handleOpenDetails = async (order: SalesOrder) => {
    setOpenMenuId(null)
    setSelectedOrder(order)
    setIsDetailsModalOpen(true)
    try {
      const detailed = await salesService.getSalesOrderById(order.id)
      setSelectedOrder(detailed)
    } catch {
      // Keep summary order data visible if detail refresh fails
    }
  }

  const handleConfirmOrder = async (order: SalesOrder) => {
    setOpenMenuId(null)
    setProcessingId(order.id)
    try {
      await salesService.confirmSalesOrder(order.id)
      toast.success(`Sales order ${order.orderNumber} confirmed`)
      loadOrders(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to confirm sales order.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleCancelOrder = async (order: SalesOrder) => {
    setOpenMenuId(null)
    const ok = await confirmAction({
      title: `Cancel sales order ${order.orderNumber}?`,
      description: 'This sales order will be marked as cancelled.',
      confirmLabel: 'Cancel order',
      variant: 'destructive',
    })
    if (!ok) return
    setProcessingId(order.id)
    try {
      await salesService.cancelSalesOrder(order.id)
      toast.success(`Sales order ${order.orderNumber} cancelled`)
      loadOrders(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel sales order.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleDeleteDraft = async (order: SalesOrder) => {
    setOpenMenuId(null)
    const ok = await confirmAction({
      title: `Delete draft order ${order.orderNumber}?`,
      description: 'This draft sales order will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    setProcessingId(order.id)
    try {
      await salesService.deleteSalesOrder(order.id)
      toast.success(`Draft sales order ${order.orderNumber} deleted`)
      loadOrders(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete draft order.')
    } finally {
      setProcessingId(null)
    }
  }

  useEffect(() => {
    if (!initialOpenId) return
    salesService
      .getSalesOrderById(initialOpenId)
      .then((detailed) => {
        setSelectedOrder(detailed)
        setIsDetailsModalOpen(true)
      })
      .catch(() => {})
  }, [initialOpenId])

  const { cursorIndex } = useTableCursor(
    orders,
    (o) => void handleOpenDetails(o),
    isCreateModalOpen || isDetailsModalOpen
  )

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
            placeholder="Search sales orders..."
          />

          <FilterChips
            options={STATUS_FILTERS}
            value={statusFilter}
            onChange={(id) => setStatusFilter(id as SalesOrderStatus | '')}
            ariaLabel="Filter by status"
          />

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {isLoading && orders.length === 0 ? (
        <div className="py-20 text-center rounded-lg border border-hairline bg-surface-1">
          <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
          <p className="text-xs text-ink-subtle">Loading sales orders...</p>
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
                hint: `${orders.length} shown on page`,
              },
              {
                label: 'Confirmed',
                value: orders.filter((o) => o.status === 'CONFIRMED').length,
                tone: 'info',
                hint: 'Ready for dispatch',
              },
              {
                label: 'Fulfilled',
                value: orders.filter((o) => o.status === 'FULLY_DISPATCHED').length,
                tone: 'success',
                hint: 'Shipped in full',
              },
              {
                label: 'Page order value',
                value: formatMoney(
                  orders.reduce(
                    (sum, o) => (o.status !== 'CANCELLED' ? sum + (o.totalAmount ?? 0) : sum),
                    0
                  ),
                  baseCurrency
                ),
                hint: 'Active commitments',
              },
            ]}
          />
          <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
            <Table variant="grid" className="border-0 rounded-none overflow-visible" tableClassName="table-fixed">
            <THead>
              <tr>
                <TH className="w-10 text-center">#</TH>
                <TH className="w-[13%]" icon={<Hash />}>Order no.</TH>
                <TH className="w-[23%]" icon={<Building2 />}>Customer</TH>
                <TH className="w-[14%]" icon={<Warehouse />}>Warehouse</TH>
                <TH className="w-[10%]" icon={<Calendar />}>Order date</TH>
                <TH className="w-[7%] text-right" icon={<Layers />}>Items</TH>
                <TH className="w-[12%] text-right" icon={<CircleDollarSign />}>Amount</TH>
                <TH className="w-[11%]" icon={<Activity />}>Status</TH>
                <TH className="w-[12%] text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {orders.length === 0 ? (
                <TR>
                  <TD colSpan={9} className="p-0">
                    <TableEmptyState
                      icon={<CircleDollarSign className="h-5 w-5" />}
                      title="No sales orders found"
                      description={
                        hasFilters
                          ? 'No sales orders match your current search or status filter.'
                          : 'Record customer order requirements, delivery dates, and pricing.'
                      }
                      action={
                        hasFilters ? (
                          <Button variant="secondary" size="sm" onClick={clearFilters}>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset filters
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setOrderToEdit(null)
                              setIsCreateModalOpen(true)
                            }}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            New sales order
                          </Button>
                        )
                      }
                    />
                  </TD>
                </TR>
              ) : (
                orders.map((o, idx) => {
                  const badge = STATUS_BADGE[o.status] ?? {
                    variant: 'neutral',
                    label: o.status,
                  }
                  const isBusy = processingId === o.id
                  const itemCount = o.itemsCount ?? o.items?.length ?? 0

                  return (
                    <TR
                      key={o.id}
                      clickable
                      onClick={() => void handleOpenDetails(o)}
                      className={
                        cursorIndex === idx
                          ? 'bg-surface-2 ring-1 ring-inset ring-primary/40'
                          : undefined
                      }
                    >
                      <TD className="text-center font-mono text-[11px] text-ink-tertiary">
                        {currentPage * pageSize + idx + 1}
                      </TD>
                      <TD>
                        <span className="text-ref-link">{o.orderNumber}</span>
                      </TD>

                      <TD>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-ink truncate">{o.customerName}</span>
                          <span className="text-[11px] font-mono text-ink-tertiary shrink-0">
                            {o.customerCode}
                          </span>
                        </div>
                      </TD>

                      <TD className="truncate text-ink-muted">{o.warehouseName}</TD>

                      <TD className="text-ink-subtle tabular-nums">
                        {formatShortDate(o.orderDate)}
                      </TD>

                      <TD className="text-right tabular-nums font-medium">{itemCount}</TD>

                      <TD className="text-right tabular-nums font-medium">
                        {formatMoney(o.totalAmount, o.currency || baseCurrency)}
                      </TD>

                      <TD>
                        {o.approvalState === 'PENDING_APPROVAL' && o.status === 'DRAFT' ? (
                          <Badge variant="warning" size="sm">Pending approval</Badge>
                        ) : (
                          <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                        )}
                      </TD>

                      <TD className="px-3 text-right">
                        <div
                          className="relative inline-flex items-center justify-end gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {o.status === 'DRAFT' ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleConfirmOrder(o)}
                            >
                              {isBusy ? '...' : 'Confirm'}
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleOpenDetails(o)}
                            >
                              View
                            </Button>
                          )}

                          <button
                            type="button"
                            onClick={() => setOpenMenuId(openMenuId === o.id ? null : o.id)}
                            aria-label="Sales order actions"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-ink-subtle hover:border-hairline hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>

                          {openMenuId === o.id && (
                            <div className="absolute right-0 top-9 z-40 w-44 rounded-lg border border-hairline-strong bg-surface-4 shadow-panel py-1 text-left">
                              <button
                                type="button"
                                onClick={() => void handleOpenDetails(o)}
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                                View details
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null)
                                  void salesService
                                    .downloadSalesOrderPdf(o.id, o.orderNumber)
                                    .catch((err: unknown) =>
                                      toast.error(
                                        err instanceof Error ? err.message : 'Failed to download PDF.'
                                      )
                                    )
                                }}
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5 text-ink-subtle" />
                                Download PDF
                              </button>

                              {o.status === 'DRAFT' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(o)}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-ink-subtle" />
                                    Edit draft
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleConfirmOrder(o)}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 text-ink-subtle" />
                                    Confirm order
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteDraft(o)}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete draft
                                  </button>
                                </>
                              )}

                              {o.status === 'CONFIRMED' && (
                                <button
                                  type="button"
                                  onClick={() => void handleCancelOrder(o)}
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
            {orders.length > 0 && (
              <TFoot>
                <tr>
                  <TD colSpan={5} className="text-xs text-ink-subtle">
                    Page summary · {orders.length} order{orders.length === 1 ? '' : 's'}
                  </TD>
                  <TD className="text-right tabular-nums text-ink">
                    {orders.reduce((s, o) => s + (o.itemsCount ?? o.items?.length ?? 0), 0)}
                  </TD>
                  <TD className="text-right tabular-nums font-semibold text-ink">
                    {formatMoney(
                      orders.reduce((s, o) => s + (o.totalAmount ?? 0), 0),
                      baseCurrency
                    )}
                  </TD>
                  <TD colSpan={2} />
                </tr>
              </TFoot>
            )}
          </Table>

          {pageData && (
            <TablePagination
              page={currentPage}
              totalPages={pageData.totalPages}
              totalElements={pageData.totalElements}
              count={orders.length}
              itemLabel="orders"
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              onPageChange={(nextPage) => loadOrders(nextPage)}
            />
          )}
          </div>
        </div>
      )}

      <CreateSalesOrderModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false)
          setOrderToEdit(null)
        }}
        onSuccess={() => {
          loadOrders(currentPage)
        }}
        orderToEdit={orderToEdit}
        quickSale={quickSale && !orderToEdit}
      />

      <SalesOrderDetailsModal
        isOpen={isDetailsModalOpen}
        order={selectedOrder}
        onClose={() => {
          setIsDetailsModalOpen(false)
          setSelectedOrder(null)
        }}
        onEdit={(ord) => {
          setIsDetailsModalOpen(false)
          handleOpenEdit(ord)
        }}
        onOrderUpdated={() => {
          loadOrders(currentPage)
        }}
      />
    </div>
  )
}
