import { useState, useEffect, useCallback } from 'react'
import {
  CheckCircle2,
  CircleDollarSign,
  Download,
  Plus,
  RotateCcw,
  Zap,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PanelLoading } from '../../components/ui/Panel'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { Badge, type BadgeProps } from '../../components/ui/Badge'
import {
  Table,
  TableDetailLayout,
  THead,
  TBody,
  TR,
  TH,
  TD,
  RowActions,
  RowActionButton,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { useTableCursor } from '../../hooks/useWorkspaceHotkeys'
import { CreateSalesOrderModal } from './CreateSalesOrderModal'
import { SalesOrderDetailsModal } from './SalesOrderDetailsModal'
import { salesService } from '../../services/salesService'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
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
  refreshKey?: number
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
  refreshKey,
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
    }, search.trim() ? 200 : 0)
    return () => clearTimeout(timer)
  }, [loadOrders, search, refreshKey])

  const handleOpenEdit = (order: SalesOrder) => {
    setOrderToEdit(order)
    setIsCreateModalOpen(true)
  }

  const handleOpenDetails = async (order: SalesOrder) => {
    setSelectedOrder(order)
    setIsDetailsModalOpen(true)
    try {
      const detailed = await salesService.getSalesOrderById(order.id)
      setSelectedOrder((current) => current?.id === order.id ? detailed : current)
    } catch {
      // Keep summary order data visible if detail refresh fails
    }
  }

  const handleConfirmOrder = async (order: SalesOrder) => {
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
      stickyContent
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
        !error ? (
          <SummaryStrip
            loading={isLoading && orders.length === 0}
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
        <PanelLoading message="Loading sales orders..." />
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
            <TableDetailLayout
              open={isDetailsModalOpen && !!selectedOrder}
              detail={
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
              }
            >
              <Table variant="list" bare>
              <THead>
                <tr>
                  <TH className="w-[12%]">Order no.</TH>
                  <TH className="w-[24%]">Customer</TH>
                  <TH data-detail-secondary className="w-[16%]">Warehouse</TH>
                  <TH data-detail-secondary className="w-[13%]">Order date</TH>
                  <TH data-detail-secondary className="w-[7%] text-right">Items</TH>
                  <TH className="w-[13%] text-right">Amount</TH>
                  <TH className="w-[15%] text-right">Status</TH>
                  <TH className="w-[1%] text-right" aria-label="Actions" />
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
                        selected={isDetailsModalOpen && selectedOrder?.id === o.id}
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

                        <TD data-detail-secondary className="truncate text-ink-subtle">{o.warehouseName}</TD>

                        <TD data-detail-secondary className="whitespace-nowrap text-ink-subtle tabular-nums">
                          {formatShortDate(o.orderDate)}
                        </TD>

                        <TD data-detail-secondary className="text-right tabular-nums text-ink-subtle">{itemCount}</TD>

                        <TD className="whitespace-nowrap text-right tabular-nums font-normal text-ink">
                          {formatMoney(o.totalAmount, o.currency || baseCurrency)}
                        </TD>

                        <TD className="whitespace-nowrap text-right">
                          {o.approvalState === 'PENDING_APPROVAL' && o.status === 'DRAFT' ? (
                            <Badge variant="warning" size="sm">Pending approval</Badge>
                          ) : (
                            <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                          )}
                        </TD>

                        <TD className="w-[1%] whitespace-nowrap text-right">
                          <RowActions>
                            {o.status === 'DRAFT' && (
                              <RowActionButton
                                label="Confirm order"
                                icon={<CheckCircle2 />}
                                tone="primary"
                                disabled={isBusy}
                                onClick={() => void handleConfirmOrder(o)}
                              />
                            )}
                            <RowActionButton
                              label="Download PDF"
                              icon={<Download />}
                              onClick={() => {
                                void salesService
                                  .downloadSalesOrderPdf(o.id, o.orderNumber)
                                  .catch((err: unknown) =>
                                    toast.error(
                                      err instanceof Error ? err.message : 'Failed to download PDF.'
                                    )
                                  )
                              }}
                            />
                          </RowActions>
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
            </TableDetailLayout>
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

    </ListPageShell>
  )
}
