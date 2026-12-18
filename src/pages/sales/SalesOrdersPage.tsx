import { useState, useEffect, useCallback } from 'react'
import {
  Ban,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { Badge, type BadgeProps } from '../../components/ui/Badge'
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
  showHeader?: boolean
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  initialFilter?: Record<string, string>
  initialOpenId?: number
  quickSale?: boolean
  showQuickSale?: boolean
  onQuickSale?: () => void
}

export function SalesOrdersPage({
  showHeader = true,
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  initialFilter,
  initialOpenId,
  showQuickSale = false,
  onQuickSale,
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
    <ListPageShell
      title={showHeader ? 'Sales' : undefined}
      description={showHeader ? 'Customer demand, fulfillment status, and order value.' : undefined}
      actions={
        showHeader ? (
          <div className="flex items-center gap-2">
            {showQuickSale && onQuickSale && (
              <Button variant="secondary" size="md" onClick={onQuickSale}>
                <Zap className="h-3.5 w-3.5" />
                Quick sale
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setOrderToEdit(null)
                setIsCreateModalOpen(true)
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              New sales order
            </Button>
          </div>
        ) : undefined
      }
      toolbar={
        <>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search sales orders..."
            className="w-64 sm:w-72"
          />
          <FilterToolbar
            label="Status"
            options={STATUS_FILTERS}
            value={statusFilter}
            onChange={(id) => setStatusFilter(id as SalesOrderStatus | '')}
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
        !isLoading && !error ? (
          <SummaryStrip
            items={[
              {
                label: 'Total orders',
                value: pageData?.totalElements ?? orders.length,
                hint: `${orders.length} shown on page`,
                info: 'Total sales orders matching your active search and status filter.',
              },
              {
                label: 'Confirmed (page)',
                value: orders.filter((o) => o.status === 'CONFIRMED').length,
                hint: 'Ready to dispatch',
                info: 'Sales orders on the current page in Confirmed status.',
              },
              {
                label: 'Fulfilled (page)',
                value: orders.filter((o) => o.status === 'FULLY_DISPATCHED').length,
                tone: 'success',
                hint: 'Dispatched in full',
                info: 'Sales orders on the current page dispatched in full.',
              },
              {
                label: 'Order value (page)',
                value: formatMoney(
                  orders.reduce(
                    (sum, o) => (o.status !== 'CANCELLED' ? sum + (o.totalAmount ?? 0) : sum),
                    0
                  ),
                  baseCurrency
                ),
                hint: 'Excl. cancelled',
                info: 'Combined total of non-cancelled sales orders visible on the current page.',
              },
            ]}
          />
        ) : null
      }
    >
      {isLoading && orders.length === 0 ? (
        <div className="py-20 text-center">
          <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
          <p className="text-sm text-ink-subtle">Loading sales orders...</p>
        </div>
      ) : error ? (
        <div className="py-16 text-center">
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
        <>
            <Table variant="list" bare className="overflow-visible" tableClassName="table-fixed">
            <THead>
              <tr>
                <TH className="w-[12%]">Order no.</TH>
                <TH className="w-[26%]">Customer</TH>
                <TH className="w-[17%]">Warehouse</TH>
                <TH className="w-[13%]">Order date</TH>
                <TH className="w-[7%] text-right">Items</TH>
                <TH className="w-[12%] text-right">Amount</TH>
                <TH className="w-[15%]">Status</TH>
                <TH className="w-[8%] text-right" aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {orders.length === 0 ? (
                <TR>
                  <TD colSpan={8} className="p-0">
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
                      <TD className="whitespace-nowrap">
                        <span className="tabular-nums text-ink">{o.orderNumber}</span>
                      </TD>

                      <TD>
                        <div className="min-w-0">
                          <span className="block font-medium text-ink truncate">
                            {o.customerName}
                          </span>
                          <span className="block text-[12px] text-ink-tertiary truncate">
                            {o.customerCode}
                          </span>
                        </div>
                      </TD>

                      <TD className="truncate text-ink-subtle">{o.warehouseName}</TD>

                      <TD className="whitespace-nowrap text-ink-subtle tabular-nums">
                        {formatShortDate(o.orderDate)}
                      </TD>

                      <TD className="text-right tabular-nums text-ink-subtle">{itemCount}</TD>

                      <TD className="whitespace-nowrap text-right tabular-nums font-normal text-ink">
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
                          className="relative inline-flex items-center justify-end gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {o.status === 'DRAFT' && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleConfirmOrder(o)}
                            >
                              {isBusy ? '...' : 'Confirm'}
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
        </>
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
    </ListPageShell>
  )
}
