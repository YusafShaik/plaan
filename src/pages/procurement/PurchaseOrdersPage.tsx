import { useEffect, useState, useCallback } from 'react'
import {
  ShoppingCart,
  Download,
  RotateCcw,
  Plus,
  Send,
  PackageCheck,
  Pencil,
  Clock,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Badge } from '../../components/ui/Badge'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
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
import { CreatePurchaseOrderModal } from './CreatePurchaseOrderModal'
import {
  PurchaseOrderDetailsModal,
  formatApprovalTarget,
  resolvePoBadge,
} from './PurchaseOrderDetailsModal'
import { procurementService } from '../../services/procurementService'
import { orgConfigService } from '../../services/orgConfigService'
import { useAuth } from '../../hooks/useAuth'
import { useTableCursor } from '../../hooks/useWorkspaceHotkeys'
import { confirmAction, toast } from '../../lib/feedback'
import { downloadCsv, fetchAllForExport } from '../../lib/export'
import { formatMoney, formatShortDate } from '../../lib/format'
import { navigatePlaan } from '../../lib/navigate'
import { cn } from '../../lib/cn'
import type { PageResponse } from '../../types/masterData'
import type { ApprovalRequest, OrgUser } from '../../types/config'
import type {
  PurchaseOrder,
  PurchaseOrderSummary,
  PurchaseOrderStatus,
} from '../../types/procurement'

const STATUS_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'OVERDUE', label: 'Overdue' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'ISSUED', label: 'Issued' },
  { id: 'PARTIALLY_RECEIVED', label: 'Partially received' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

function getLocalTodayIso() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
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

  const [orders, setOrders] = useState<PurchaseOrder[]>([])
  const [pendingApprovals, setPendingApprovals] = useState<Record<number, ApprovalRequest>>({})
  const [orgUsers, setOrgUsers] = useState<OrgUser[]>([])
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

      const isOverdueFilter = selectedStatusFilter === 'OVERDUE'
      const status: PurchaseOrderStatus | undefined =
        selectedStatusFilter === 'all' || isOverdueFilter
          ? undefined
          : (selectedStatusFilter as PurchaseOrderStatus)

      Promise.all([
        procurementService.getPurchaseOrders({
          search: search.trim() || undefined,
          status,
          overdue: isOverdueFilter ? true : undefined,
          page,
          size: pageSize,
        }),
        orgConfigService
          .getApprovalRequests({ status: 'PENDING', entityType: 'PURCHASE_ORDER' })
          .catch(() => []),
        orgConfigService.getOrgUsers().catch(() => []),
      ])
        .then(([res, approvalList, usersList]) => {
          setOrders(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          const byPo: Record<number, ApprovalRequest> = {}
          for (const req of approvalList) {
            if (!byPo[req.entityId]) byPo[req.entityId] = req
          }
          setPendingApprovals(byPo)
          setOrgUsers(usersList)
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
    }, search.trim() ? 250 : 0)
    return () => clearTimeout(timer)
  }, [loadOrders, search])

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
      const isOverdueFilter = selectedStatusFilter === 'OVERDUE'
      const status: PurchaseOrderStatus | undefined =
        selectedStatusFilter === 'all' || isOverdueFilter
          ? undefined
          : (selectedStatusFilter as PurchaseOrderStatus)
      const all = await fetchAllForExport(
        (size) =>
          procurementService.getPurchaseOrders({
            search: search.trim() || undefined,
            status,
            overdue: isOverdueFilter ? true : undefined,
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
      stickyContent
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
        !error ? (
          <SummaryStrip
            loading={isLoading && orders.length === 0}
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
      <div className="w-full">
        <TableDetailLayout
          open={!!selectedOrder}
          detail={
            <PurchaseOrderDetailsModal
              isOpen={!!selectedOrder}
              order={selectedOrder}
              approvalRequest={selectedOrder ? pendingApprovals[selectedOrder.id] ?? null : null}
              orgUsers={orgUsers}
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
                  .then((order) => setSelectedOrder((current) => current?.id === id ? order : current))
                  .catch(() => {})
              }}
            />
          }
        >
          {isLoading && orders.length === 0 ? (
            <PanelLoading message="Loading purchase orders..." />
          ) : error ? (
            <PanelError message={error} onRetry={() => loadOrders(0)} />
          ) : (
            <>
                <Table variant="list" bare tableClassName="table-fixed md:table-auto">
                <THead>
                  <tr>
                    <TH className="max-md:px-2 md:w-[11%]">
                      <span className="md:hidden">Purchase order</span>
                      <span className="hidden md:inline">PO number</span>
                    </TH>
                    <TH className="hidden w-[23%] md:table-cell">Supplier</TH>
                    <TH data-detail-secondary className="hidden w-[15%] md:table-cell">Warehouse</TH>
                    <TH data-detail-secondary className="hidden w-[11%] md:table-cell">Order date</TH>
                    <TH data-detail-secondary className="hidden w-[6%] text-right md:table-cell">Items</TH>
                    <TH className="hidden w-[11%] text-right md:table-cell">Total</TH>
                    <TH className="w-[38%] text-right max-md:px-1 md:w-[15%]">
                      <span className="md:hidden">Total and status</span>
                      <span className="hidden md:inline">Status</span>
                    </TH>
                    <TH className="w-11 text-right md:w-[8%]" aria-label="Actions" />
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
                      const badge = resolvePoBadge(po)
                      const isOverdue =
                        (po.status === 'ISSUED' || po.status === 'PARTIALLY_RECEIVED') &&
                        Boolean(po.expectedDeliveryDate) &&
                        po.expectedDeliveryDate! < getLocalTodayIso()
                      const hasPendingGrn = Boolean(po.pendingGrnId && po.pendingGrnNumber)
                      const isPendingApproval =
                        po.status === 'DRAFT' && po.approvalState === 'PENDING_APPROVAL'
                      const pendingReq = pendingApprovals[po.id]
                      const approverNames = pendingReq
                        ? pendingReq.steps
                            .filter(
                              (s) =>
                                s.stepOrder === pendingReq.currentStepOrder &&
                                s.status === 'PENDING'
                            )
                            .map((s) => formatApprovalTarget(s, orgUsers))
                        : []
                      const canReceive =
                        (po.status === 'ISSUED' || po.status === 'PARTIALLY_RECEIVED') &&
                        !hasPendingGrn &&
                        !!onReceiveGoods

                      return (
                        <TR
                          key={po.id}
                          onClick={() => {
                            setSelectedOrder(po)
                          }}
                          clickable
                          selected={selectedOrder?.id === po.id}
                          className={cn(
                            'group',
                            cursorIndex === idx && 'bg-surface-2 ring-1 ring-inset ring-primary/40'
                          )}
                        >
                          <TD className="max-md:px-2 md:whitespace-nowrap">
                            <span className="tabular-nums text-ink">{po.poNumber}</span>
                            <p className="mt-1 text-xs leading-snug text-ink-subtle wrap-anywhere md:hidden">{po.supplierName}</p>
                          </TD>

                          <TD className="hidden md:table-cell">
                            <div className="min-w-0">
                              <span className="block font-medium text-ink truncate">
                                {po.supplierName}
                              </span>
                              <span className="block text-[12px] text-ink-tertiary truncate">
                                {po.supplierCode}
                              </span>
                            </div>
                          </TD>

                          <TD data-detail-secondary className="hidden truncate text-ink-subtle md:table-cell">{po.warehouseName}</TD>

                          <TD data-detail-secondary className="hidden whitespace-nowrap tabular-nums text-ink-subtle md:table-cell">
                            {formatShortDate(po.orderDate)}
                          </TD>

                          <TD data-detail-secondary className="hidden text-right tabular-nums text-ink-subtle md:table-cell">
                            {po.itemsCount}
                          </TD>

                          <TD className="hidden whitespace-nowrap text-right tabular-nums text-ink md:table-cell">
                            {formatMoney(po.totalAmount, currency)}
                          </TD>

                          <TD className="text-right max-md:px-1 md:whitespace-nowrap">
                            <p className="mb-1 font-medium tabular-nums wrap-anywhere md:hidden">{formatMoney(po.totalAmount, currency)}</p>
                            <Badge variant={badge.variant} size="sm" className="max-md:h-auto max-md:py-0.5 max-md:leading-tight max-md:whitespace-normal">{badge.label}</Badge>
                            {hasPendingGrn && (
                              <p className="mt-0.5 text-[11px] font-medium text-warning">
                                {po.pendingGrnNumber} pending approval
                              </p>
                            )}
                            {isOverdue && po.expectedDeliveryDate && (
                              <p className="mt-0.5 text-[11px] text-destructive">
                                Overdue · due {formatShortDate(po.expectedDeliveryDate)}
                              </p>
                            )}
                            {isPendingApproval && approverNames.length > 0 && (
                              <p className="mt-0.5 text-[11px] text-ink-tertiary truncate max-w-[160px] ml-auto">
                                Awaiting {approverNames.join(' / ')}
                              </p>
                            )}
                          </TD>
                          <TD className="whitespace-nowrap text-right max-md:px-0 md:w-[1%]">
                            <RowActions className="max-md:flex-col max-md:opacity-100!">
                              {po.status === 'DRAFT' && !isPendingApproval ? (
                                <RowActionButton
                                  label="Issue order"
                                  icon={<Send />}
                                  tone="primary"
                                  onClick={() => handleStatusTransition(po.id, 'ISSUED')}
                                />
                              ) : po.status === 'DRAFT' && isPendingApproval ? (
                                <RowActionButton
                                  label="Edit draft"
                                  icon={<Pencil />}
                                  onClick={() => {
                                    setDuplicateFrom(null)
                                    setOrderToEdit(po)
                                    setCreateOpen(true)
                                  }}
                                />
                              ) : hasPendingGrn ? (
                                <RowActionButton
                                  label={`View ${po.pendingGrnNumber}`}
                                  icon={<Clock />}
                                  onClick={() =>
                                    navigatePlaan({
                                      tab: 'procurement',
                                      section: 'grn',
                                      openId: po.pendingGrnId!,
                                    })
                                  }
                                />
                              ) : canReceive ? (
                                <RowActionButton
                                  label="Receive goods"
                                  icon={<PackageCheck />}
                                  tone="primary"
                                  onClick={() => onReceiveGoods!(po.id)}
                                />
                              ) : null}
                              <RowActionButton
                                label="Download PDF"
                                icon={
                                  downloadingPoId === po.id ? (
                                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                                  ) : (
                                    <Download />
                                  )
                                }
                                disabled={downloadingPoId === po.id}
                                onClick={() => handleDownloadPdf(po.id, po.poNumber)}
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
        </TableDetailLayout>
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

    </ListPageShell>
  )
}
