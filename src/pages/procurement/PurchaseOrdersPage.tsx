import { useEffect, useState, useCallback, useRef } from 'react'
import {
  ShoppingCart,
  Download,
  RotateCcw,
  Plus,
  Send,
  Ban,
  Eye,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  Copy,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { ActionMenu, PanelError, PanelLoading } from '../../components/ui/Panel'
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
import { CreatePurchaseOrderModal } from './CreatePurchaseOrderModal'
import { PurchaseOrderDetailsModal } from './PurchaseOrderDetailsModal'
import { procurementService } from '../../services/procurementService'
import { useAuth } from '../../hooks/useAuth'
import { useTableCursor } from '../../hooks/useWorkspaceHotkeys'
import { confirmAction, toast } from '../../lib/feedback'
import { downloadCsv, fetchAllForExport } from '../../lib/export'
import { formatMoney, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import type { PageResponse } from '../../types/masterData'
import type {
  PurchaseOrder,
  PurchaseOrderSummary,
  PurchaseOrderStatus,
} from '../../types/procurement'

const STATUS_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'ISSUED', label: 'Issued' },
  { id: 'PARTIALLY_RECEIVED', label: 'Partially received' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

const STATUS_BADGE: Record<PurchaseOrderStatus, { variant: BadgeVariant; label: string }> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  ISSUED: { variant: 'info', label: 'Issued' },
  PARTIALLY_RECEIVED: { variant: 'warning', label: 'Partially received' },
  COMPLETED: { variant: 'success', label: 'Completed' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface PurchaseOrdersPageProps {
  showHeader?: boolean
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  onReceiveGoods?: (orderId: number) => void
  initialFilter?: Record<string, string>
  initialOpenId?: number
  preselectItem?: { itemId: number; quantity?: number } | null
}

export function PurchaseOrdersPage({
  showHeader = true,
  isModalOpen,
  setIsModalOpen,
  onReceiveGoods,
  initialFilter,
  initialOpenId,
  preselectItem = null,
}: PurchaseOrdersPageProps = {}) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const [internalCreateModalOpen, setInternalCreateModalOpen] = useState(false)
  const isCreateOpen = isModalOpen !== undefined ? isModalOpen : internalCreateModalOpen
  const setCreateOpen = setIsModalOpen || setInternalCreateModalOpen

  const [orderToEdit, setOrderToEdit] = useState<PurchaseOrder | null>(null)
  const [duplicateFrom, setDuplicateFrom] = useState<PurchaseOrder | null>(null)
  const [downloadingPoId, setDownloadingPoId] = useState<number | null>(null)
  const [isExporting, setIsExporting] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null)
  const [openMenuPoId, setOpenMenuPoId] = useState<number | null>(null)

  const [orders, setOrders] = useState<PurchaseOrder[]>([])
  const [summary, setSummary] = useState<PurchaseOrderSummary | null>(null)
  const [pageData, setPageData] = useState<PageResponse<PurchaseOrder> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>(
    () => initialFilter?.status || 'all'
  )
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const menuContainerRef = useRef<HTMLDivElement>(null)

  const { cursorIndex } = useTableCursor(
    orders,
    (po) => setSelectedOrder(po),
    isCreateOpen || Boolean(selectedOrder)
  )

  useEffect(() => {
    if (!initialFilter?.status) return
    const nextStatus = initialFilter.status
    Promise.resolve().then(() => setSelectedStatusFilter(nextStatus))
  }, [initialFilter])

  useEffect(() => {
    if (!initialOpenId) return
    procurementService
      .getPurchaseOrderById(initialOpenId)
      .then(setSelectedOrder)
      .catch(() => {})
  }, [initialOpenId])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuPoId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const loadSummary = useCallback(() => {
    procurementService
      .getSummary()
      .then(setSummary)
      .catch((err) => console.error('Failed to load PO summary', err))
  }, [])

  const loadOrders = useCallback(
    (page = 0) => {
      setIsLoading(true)
      setError(null)

      const status: PurchaseOrderStatus | undefined =
        selectedStatusFilter === 'all'
          ? undefined
          : (selectedStatusFilter as PurchaseOrderStatus)

      procurementService
        .getPurchaseOrders({
          search: search.trim() || undefined,
          status,
          page,
          size: pageSize,
        })
        .then((res) => {
          setOrders(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load purchase orders.')
          setIsLoading(false)
        })
    },
    [search, selectedStatusFilter, pageSize]
  )

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadOrders(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [loadOrders])

  const handleStatusTransition = async (
    orderId: number,
    targetStatus: PurchaseOrderStatus,
    requireConfirm = false,
    poNumber?: string
  ) => {
    if (requireConfirm && targetStatus === 'CANCELLED') {
      const confirmed = await confirmAction({
        title: `Cancel ${poNumber || 'purchase order'}?`,
        description:
          'This purchase order will be marked cancelled and removed from open pipeline.',
        confirmLabel: 'Cancel order',
        variant: 'destructive',
      })
      if (!confirmed) return
    }

    try {
      await procurementService.updateStatus(orderId, targetStatus)
      loadSummary()
      loadOrders(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update order status')
    }
  }

  const handleDownloadPdf = async (poId: number, poNumber: string) => {
    try {
      setDownloadingPoId(poId)
      await procurementService.downloadPurchaseOrderPdf(poId, poNumber)
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to download purchase order PDF'
      )
    } finally {
      setDownloadingPoId(null)
    }
  }

  const handleExport = async () => {
    if (orders.length === 0 || isExporting) return
    setIsExporting(true)
    try {
      const status: PurchaseOrderStatus | undefined =
        selectedStatusFilter === 'all'
          ? undefined
          : (selectedStatusFilter as PurchaseOrderStatus)
      const all = await fetchAllForExport(
        (size) =>
          procurementService.getPurchaseOrders({
            search: search.trim() || undefined,
            status,
            page: 0,
            size,
          }),
        pageData?.totalElements
      )
      downloadCsv(
        `purchase_orders_export_${new Date().toISOString().split('T')[0]}.csv`,
        [
          'PO Number',
          'Supplier',
          'Receiving Warehouse',
          'Order Date',
          'Expected Delivery',
          'Items Count',
          'Total Amount',
          'Status',
        ],
        all.map((o) => [
          o.poNumber,
          o.supplierName,
          o.warehouseName,
          o.orderDate,
          o.expectedDeliveryDate || '',
          o.itemsCount,
          o.totalAmount,
          o.status,
        ])
      )
    } catch {
      toast.error('Failed to export purchase orders.')
    } finally {
      setIsExporting(false)
    }
  }

  const hasActiveFilters = selectedStatusFilter !== 'all' || search.trim() !== ''

  const clearAllFilters = () => {
    setSelectedStatusFilter('all')
    setSearch('')
  }

  const totalCount = pageData?.totalElements ?? orders.length

  const openPipeline =
    (summary?.draftCount ?? orders.filter((o) => o.status === 'DRAFT').length) +
    (summary?.issuedCount ?? orders.filter((o) => o.status === 'ISSUED').length) +
    (summary?.partiallyReceivedCount ??
      orders.filter((o) => o.status === 'PARTIALLY_RECEIVED').length)

  const committedValue =
    summary?.totalValue ??
    orders.reduce((acc, o) => (o.status !== 'CANCELLED' ? acc + o.totalAmount : acc), 0)

  return (
    <ListPageShell
      title={showHeader ? 'Purchase orders' : undefined}
      description={showHeader ? 'Supplier commitments and inbound deliveries.' : undefined}
      actions={
        showHeader ? (
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setOrderToEdit(null)
              setDuplicateFrom(null)
              setCreateOpen(true)
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Create purchase order
          </Button>
        ) : undefined
      }
      toolbar={
        <>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search PO number or supplier..."
            className="w-64 sm:w-72"
          />
          <FilterToolbar
            label="Status"
            options={STATUS_FILTERS}
            value={selectedStatusFilter}
            onChange={setSelectedStatusFilter}
          />
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearAllFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExport}
            disabled={orders.length === 0 || isExporting}
            isLoading={isExporting}
            className="ml-auto"
            title="Export all matching orders as CSV"
          >
            <Download className="h-3.5 w-3.5 text-ink-subtle" />
            Export
          </Button>
        </>
      }
      metrics={
        !isLoading && !error ? (
          <SummaryStrip
            items={[
              {
                label: 'Total orders',
                value: summary?.totalOrders ?? totalCount,
                hint: `${orders.length} shown on page`,
                info: 'Total purchase orders across your organization (including cancelled orders).',
              },
              {
                label: 'Open orders',
                value: openPipeline,
                hint: 'Draft, issued & partial',
                info: summary
                  ? 'Purchase orders still awaiting full delivery (Draft, Issued, or Partially Received).'
                  : 'Open purchase orders on this page.',
              },
              {
                label: 'Completed',
                value:
                  summary?.completedCount ??
                  orders.filter((o) => o.status === 'COMPLETED').length,
                tone:
                  (summary?.completedCount ??
                    orders.filter((o) => o.status === 'COMPLETED').length) > 0
                    ? 'success'
                    : 'default',
                hint: 'Received in full',
                info: summary
                  ? 'All purchase orders whose ordered items have been received in full.'
                  : 'Completed purchase orders on this page.',
              },
              {
                label: 'Order value',
                value: formatMoney(committedValue, currency),
                hint: 'Excl. cancelled POs',
                info: summary
                  ? 'Combined total of all non-cancelled purchase orders (open and completed).'
                  : 'Combined total of non-cancelled orders shown on this page.',
              },
            ]}
          />
        ) : null
      }
    >
      <div className="w-full" ref={menuContainerRef}>
        {isLoading && orders.length === 0 ? (
          <PanelLoading message="Loading purchase orders..." />
        ) : error ? (
          <PanelError message={error} onRetry={() => loadOrders(0)} />
        ) : (
          <>
              <Table variant="list" bare className="overflow-visible" tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-[12%]">PO number</TH>
                  <TH className="w-[25%]">Supplier</TH>
                  <TH className="w-[15%]">Warehouse</TH>
                  <TH className="w-[12%]">Order date</TH>
                  <TH className="w-[7%] text-right">Items</TH>
                  <TH className="w-[12%] text-right">Total</TH>
                  <TH className="w-[10%]">Status</TH>
                  <TH className="w-[7%] text-right" aria-label="Actions" />
                </tr>
              </THead>
              <TBody>
                {orders.length === 0 ? (
                  <TR className="hover:bg-transparent">
                    <TD colSpan={8} className="p-0">
                      <TableEmptyState
                        icon={<ShoppingCart className="h-5 w-5" />}
                        title="No purchase orders found"
                        description={
                          hasActiveFilters
                            ? 'No purchase orders match your current search or status filter.'
                            : 'Create a purchase order to commit stock from suppliers and schedule receipts.'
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
                              onClick={() => {
                                setOrderToEdit(null)
                                setDuplicateFrom(null)
                                setCreateOpen(true)
                              }}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Create purchase order
                            </Button>
                          )
                        }
                      />
                    </TD>
                  </TR>
                ) : (
                  orders.map((po, idx) => {
                    const badge = STATUS_BADGE[po.status] ?? {
                      variant: 'neutral',
                      label: po.status,
                    }
                    const canReceive =
                      (po.status === 'ISSUED' || po.status === 'PARTIALLY_RECEIVED') &&
                      !!onReceiveGoods

                    return (
                      <TR
                        key={po.id}
                        onClick={() => {
                          setOpenMenuPoId(null)
                          setSelectedOrder(po)
                        }}
                        clickable
                        className={cn(
                          'group',
                          cursorIndex === idx && 'bg-surface-2 ring-1 ring-inset ring-primary/40'
                        )}
                      >
                        <TD className="whitespace-nowrap">
                          <span className="tabular-nums text-ink">{po.poNumber}</span>
                        </TD>

                        <TD>
                          <div className="min-w-0">
                            <span className="block font-medium text-ink truncate">
                              {po.supplierName}
                            </span>
                            <span className="block text-[12px] text-ink-tertiary truncate">
                              {po.supplierCode}
                            </span>
                          </div>
                        </TD>

                        <TD className="truncate text-ink-subtle">{po.warehouseName}</TD>

                        <TD className="whitespace-nowrap tabular-nums text-ink-subtle">
                          {formatShortDate(po.orderDate)}
                        </TD>

                        <TD className="text-right tabular-nums text-ink-subtle">
                          {po.itemsCount}
                        </TD>

                        <TD className="whitespace-nowrap text-right tabular-nums text-ink">
                          {formatMoney(po.totalAmount, currency)}
                        </TD>

                        <TD>
                          <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                        </TD>

                        <TD className="px-3 text-right whitespace-nowrap">
                          <div
                            className="relative inline-flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {po.status === 'DRAFT' && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleStatusTransition(po.id, 'ISSUED')}
                                title="Issue purchase order"
                              >
                                <Send className="h-3 w-3" />
                                Issue
                              </Button>
                            )}

                            {canReceive && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => onReceiveGoods!(po.id)}
                                title="Create goods receipt for this order"
                              >
                                <PackageCheck className="h-3 w-3" />
                                Receive
                              </Button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuPoId((prev) => (prev === po.id ? null : po.id))
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-3 hover:text-ink cursor-pointer transition-colors"
                              aria-label="More order actions"
                              aria-expanded={openMenuPoId === po.id}
                            >
                              {downloadingPoId === po.id ? (
                                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                              ) : (
                                <MoreHorizontal className="h-4 w-4" />
                              )}
                            </button>

                            {openMenuPoId === po.id && (
                              <ActionMenu>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuPoId(null)
                                    setSelectedOrder(po)
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                                  View details
                                </button>
                                {po.status === 'DRAFT' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuPoId(null)
                                      setDuplicateFrom(null)
                                      setOrderToEdit(po)
                                      setCreateOpen(true)
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-ink-subtle" />
                                    Edit draft
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuPoId(null)
                                    setOrderToEdit(null)
                                    setDuplicateFrom(po)
                                    setCreateOpen(true)
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                                >
                                  <Copy className="h-3.5 w-3.5 text-ink-subtle" />
                                  Duplicate PO
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuPoId(null)
                                    handleDownloadPdf(po.id, po.poNumber)
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5 text-ink-subtle" />
                                  Download PDF
                                </button>
                                {po.status !== 'CANCELLED' && po.status !== 'COMPLETED' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuPoId(null)
                                      handleStatusTransition(
                                        po.id,
                                        'CANCELLED',
                                        true,
                                        po.poNumber
                                      )
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                    Cancel order
                                  </button>
                                )}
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
                totalElements={totalCount}
                count={orders.length}
                itemLabel="purchase orders"
                onPageChange={loadOrders}
                pageSize={pageSize}
                onPageSizeChange={(sz) => {
                  setPageSize(sz)
                  setCurrentPage(0)
                }}
              />
            )}
          </>
        )}
      </div>

      {/* Create / Edit / Duplicate Purchase Order Modal */}
      <CreatePurchaseOrderModal
        isOpen={isCreateOpen}
        orderToEdit={orderToEdit}
        duplicateFrom={duplicateFrom}
        preselectItem={preselectItem}
        onClose={() => {
          setCreateOpen(false)
          setOrderToEdit(null)
          setDuplicateFrom(null)
        }}
        onSuccess={() => {
          loadSummary()
          loadOrders(0)
        }}
      />

      {/* View Purchase Order Details Drawer */}
      <PurchaseOrderDetailsModal
        isOpen={!!selectedOrder}
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onDownloadPdf={handleDownloadPdf}
        onReceiveGoods={onReceiveGoods}
        onEditDraft={(po) => {
          setDuplicateFrom(null)
          setOrderToEdit(po)
          setCreateOpen(true)
        }}
        onDuplicate={(po) => {
          setOrderToEdit(null)
          setDuplicateFrom(po)
          setCreateOpen(true)
        }}
        onStatusChange={async (id, status) => {
          await handleStatusTransition(id, status)
          procurementService
            .getPurchaseOrderById(id)
            .then(setSelectedOrder)
            .catch(() => setSelectedOrder(null))
        }}
      />
    </ListPageShell>
  )
}
