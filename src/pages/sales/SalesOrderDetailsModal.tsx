import { useState, useEffect, useCallback } from 'react'
import {
  Ban,
  ChevronRight,
  Download,
  Factory,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Truck,
} from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeProps } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { salesService } from '../../services/salesService'
import { dispatchService } from '../../services/dispatchService'
import { navigatePlaan } from '../../lib/navigate'
import { useAuth } from '../../hooks/useAuth'
import { confirmAction, toast } from '../../lib/feedback'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import type {
  SalesOrder,
  SalesOrderStatus,
  SalesOrderStockAvailability,
} from '../../types/sales'
import type { DispatchOrder } from '../../types/dispatch'
import { CreateDispatchModal } from '../dispatch/CreateDispatchModal'
import { DispatchDetailsModal } from '../dispatch/DispatchDetailsModal'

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

export interface SalesOrderDetailsModalProps {
  isOpen: boolean
  order: SalesOrder | null
  onClose: () => void
  onEdit?: (order: SalesOrder) => void
  onDownloadPdf?: (orderId: number, orderNumber: string) => Promise<void>
  onOrderUpdated?: () => void
}

/**
 * Mercury floating detail drawer for Sales Orders.
 * @see https://mobbin.com/screens/ab396cd3-c0ba-4e77-8120-021479762645
 * @see https://mobbin.com/screens/0a95671a-5255-4450-8351-4ec0c2c88abc
 */
export function SalesOrderDetailsModal({
  isOpen,
  order,
  onClose,
  onEdit,
  onDownloadPdf,
  onOrderUpdated,
}: SalesOrderDetailsModalProps) {
  const { organization } = useAuth()
  const baseCurrency = organization?.baseCurrency || 'INR'

  const [activeTab, setActiveTab] = useState<'details' | 'fulfillment'>('details')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [currentOrder, setCurrentOrder] = useState<SalesOrder | null>(order)

  const [availability, setAvailability] = useState<SalesOrderStockAvailability | null>(null)
  const [isLoadingAvailability, setIsLoadingAvailability] = useState(false)
  const [availabilityError, setAvailabilityError] = useState<string | null>(null)

  const [dispatches, setDispatches] = useState<DispatchOrder[]>([])
  const [isLoadingDispatches, setIsLoadingDispatches] = useState(false)
  const [isCreateDispatchOpen, setIsCreateDispatchOpen] = useState(false)
  const [selectedDispatch, setSelectedDispatch] = useState<DispatchOrder | null>(null)
  const [isDispatchDetailsOpen, setIsDispatchDetailsOpen] = useState(false)

  const fetchAvailability = useCallback(async (orderId: number) => {
    setIsLoadingAvailability(true)
    setAvailabilityError(null)
    try {
      const res = await salesService.getStockAvailability(orderId)
      setAvailability(res)
    } catch (err: unknown) {
      setAvailabilityError(
        err instanceof Error ? err.message : 'Failed to fetch stock availability.'
      )
    } finally {
      setIsLoadingAvailability(false)
    }
  }, [])

  const fetchDispatches = useCallback(async (orderId: number) => {
    setIsLoadingDispatches(true)
    try {
      const list = await dispatchService.getDispatchOrdersBySalesOrder(orderId)
      setDispatches(list)
    } catch {
      // Non-critical list fetch failure handled silently
    } finally {
      setIsLoadingDispatches(false)
    }
  }, [])

  const refreshOrder = useCallback(
    async (orderId: number) => {
      try {
        const fresh = await salesService.getSalesOrderById(orderId)
        setCurrentOrder(fresh)
      } catch {
        // Keep current snapshot on partial error
      }
      fetchAvailability(orderId)
      fetchDispatches(orderId)
      onOrderUpdated?.()
    },
    [fetchAvailability, fetchDispatches, onOrderUpdated]
  )

  useEffect(() => {
    if (isOpen && order?.id) {
      Promise.resolve().then(() => {
        setActiveTab('details')
        setCurrentOrder(order)
        setActionError(null)
        fetchAvailability(order.id)
        fetchDispatches(order.id)
      })
    } else {
      Promise.resolve().then(() => {
        setCurrentOrder(null)
        setActionError(null)
        setAvailability(null)
        setAvailabilityError(null)
        setDispatches([])
      })
    }
  }, [isOpen, order?.id, order, fetchAvailability, fetchDispatches])

  if (!isOpen || !order) return null

  const displayOrder = currentOrder || order
  const orderCurrency = displayOrder.currency || baseCurrency
  const badge = STATUS_BADGE[displayOrder.status] ?? {
    variant: 'neutral',
    label: displayOrder.status,
  }
  const hasPostedDispatch = dispatches.some((d) => d.status === 'POSTED')
  const showAvailability =
    displayOrder.status !== 'FULLY_DISPATCHED' && displayOrder.status !== 'CANCELLED'

  const totalOrdered = displayOrder.items.reduce((s, it) => s + (it.orderedQuantity || 0), 0)
  const totalDispatched = displayOrder.items.reduce(
    (s, it) => s + (it.dispatchedQuantity || 0),
    0
  )

  const handleConfirm = async () => {
    setIsSubmitting(true)
    setActionError(null)
    try {
      await salesService.confirmSalesOrder(order.id)
      toast.success(`Sales order ${order.orderNumber} confirmed`)
      onOrderUpdated?.()
      onClose()
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to confirm sales order.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCancel = async () => {
    const ok = await confirmAction({
      title: `Cancel sales order ${order.orderNumber}?`,
      description: 'Reserved demand for this order will be released.',
      confirmLabel: 'Cancel order',
      variant: 'destructive',
    })
    if (!ok) return
    setIsSubmitting(true)
    setActionError(null)
    try {
      await salesService.cancelSalesOrder(order.id)
      toast.success(`Sales order ${order.orderNumber} cancelled`)
      onOrderUpdated?.()
      onClose()
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to cancel sales order.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    const ok = await confirmAction({
      title: `Delete draft ${order.orderNumber}?`,
      description: 'This draft sales order will be permanently removed.',
      confirmLabel: 'Delete',
      variant: 'destructive',
    })
    if (!ok) return
    setIsSubmitting(true)
    setActionError(null)
    try {
      await salesService.deleteSalesOrder(order.id)
      toast.success(`Draft ${order.orderNumber} deleted`)
      onOrderUpdated?.()
      onClose()
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete sales order.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="md">
      <div className="space-y-6">
        {/* Top bar — eyebrow + quiet icon tools + close (Mercury ab396cd3) */}
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium uppercase tracking-[0.04em] text-ink-tertiary">
            <FileText className="h-3.5 w-3.5" strokeWidth={1.6} />
            Sales order
          </span>
          <div className="flex items-center gap-1">
            {displayOrder.status === 'DRAFT' && onEdit && (
              <button
                type="button"
                onClick={() => {
                  onEdit(displayOrder)
                  onClose()
                }}
                disabled={isSubmitting}
                title="Edit draft"
                aria-label="Edit draft"
                className="flex h-7 w-7 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5 stroke-[1.6]" />
              </button>
            )}
            {displayOrder.status === 'DRAFT' && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={isSubmitting}
                title="Delete draft"
                aria-label="Delete draft"
                className="flex h-7 w-7 items-center justify-center rounded-full text-ink-tertiary hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 stroke-[1.6]" />
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                setIsSubmitting(true)
                try {
                  if (onDownloadPdf) {
                    await onDownloadPdf(displayOrder.id, displayOrder.orderNumber)
                  } else {
                    await salesService.downloadSalesOrderPdf(
                      displayOrder.id,
                      displayOrder.orderNumber
                    )
                  }
                } catch (err: unknown) {
                  toast.error(err instanceof Error ? err.message : 'Failed to download PDF')
                } finally {
                  setIsSubmitting(false)
                }
              }}
              disabled={isSubmitting}
              title="Download PDF"
              aria-label="Download PDF"
              className="flex h-7 w-7 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 stroke-[1.6]" />
            </button>
            <DrawerCloseButton onClick={onClose} />
          </div>
        </div>

        {/* Hero block — status, order number, amount, action pills (Mercury 0a95671a) */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Badge variant={badge.variant}>{badge.label}</Badge>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="tabular-nums text-[26px] leading-[1.2] font-normal tracking-[-0.025em] text-ink">
                {formatMoney(displayOrder.totalAmount, orderCurrency)}
              </h2>
              <span className="tabular-nums text-[13px] text-ink-tertiary">
                {displayOrder.orderNumber}
              </span>
            </div>
            <p className="text-[13.5px] text-ink-subtle">
              {displayOrder.customerName}
              {displayOrder.customerCode ? ` · ${displayOrder.customerCode}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {displayOrder.status === 'DRAFT' && (
              <>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => void handleConfirm()}
                >
                  {isSubmitting ? 'Confirming...' : 'Confirm order'}
                </Button>
                {onEdit && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => {
                      onEdit(displayOrder)
                      onClose()
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                )}
              </>
            )}

            {(displayOrder.status === 'CONFIRMED' ||
              displayOrder.status === 'PARTIALLY_DISPATCHED') && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setIsCreateDispatchOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                Create dispatch
              </Button>
            )}

            {displayOrder.status === 'CONFIRMED' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSubmitting || hasPostedDispatch}
                title={
                  hasPostedDispatch
                    ? 'Cannot cancel sales order with posted dispatches'
                    : 'Cancel order'
                }
                className="text-destructive hover:text-destructive"
                onClick={() => void handleCancel()}
              >
                <Ban className="h-3.5 w-3.5" />
                Cancel order
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isSubmitting}
              onClick={async () => {
                setIsSubmitting(true)
                try {
                  if (onDownloadPdf) {
                    await onDownloadPdf(displayOrder.id, displayOrder.orderNumber)
                  } else {
                    await salesService.downloadSalesOrderPdf(
                      displayOrder.id,
                      displayOrder.orderNumber
                    )
                  }
                } catch (err: unknown) {
                  toast.error(err instanceof Error ? err.message : 'Failed to download PDF')
                } finally {
                  setIsSubmitting(false)
                }
              }}
            >
              <Download className="h-3.5 w-3.5 text-ink-subtle" />
              PDF
            </Button>
          </div>
        </div>

        {actionError && <Alert variant="destructive">{actionError}</Alert>}

        {/* Mercury Details | Fulfillment tabs (ab396cd3) */}
        <UnderlineTabs
          value={activeTab}
          onChange={(id) => setActiveTab(id as 'details' | 'fulfillment')}
          items={[
            { id: 'details', label: 'Details' },
            {
              id: 'fulfillment',
              label: 'Fulfillment',
              count: dispatches.length > 0 ? dispatches.length : undefined,
            },
          ]}
        />

        {activeTab === 'details' ? (
          <div className="space-y-6">
            {/* Clean 2-col Mercury key-value fields — no gray boxes (ab396cd3) */}
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-[13px]">
              <div>
                <dt className="text-[12px] text-ink-tertiary">Order number</dt>
                <dd className="mt-1 tabular-nums text-ink">{displayOrder.orderNumber}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Status</dt>
                <dd className="mt-1">
                  <Badge variant={badge.variant} size="sm">
                    {badge.label}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Customer</dt>
                <dd className="mt-1 text-ink truncate">{displayOrder.customerName}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Dispatch warehouse</dt>
                <dd className="mt-1 text-ink truncate">{displayOrder.warehouseName}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Order date</dt>
                <dd className="mt-1 tabular-nums text-ink">
                  {formatShortDate(displayOrder.orderDate)}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Expected delivery</dt>
                <dd className="mt-1 tabular-nums text-ink">
                  {displayOrder.expectedDeliveryDate
                    ? formatShortDate(displayOrder.expectedDeliveryDate)
                    : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">PO reference</dt>
                <dd className="mt-1 tabular-nums text-ink truncate">
                  {displayOrder.customerPoReference || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Dispatched</dt>
                <dd className="mt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('fulfillment')}
                    className="inline-flex items-center gap-1 tabular-nums text-primary hover:underline cursor-pointer"
                  >
                    {formatQuantity(totalDispatched)} / {formatQuantity(totalOrdered)}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </dd>
              </div>
            </dl>

            {/* Line items */}
            <section className="space-y-2">
              <h3 className="text-[12px] text-ink-tertiary">Line items</h3>
              <Table variant="list" bare tableClassName="table-fixed">
                <THead>
                  <tr>
                    <TH className="w-[44%]">Item</TH>
                    <TH className="w-[14%] text-right">Qty</TH>
                    <TH className="w-[20%] text-right">Unit price</TH>
                    <TH className="w-[22%] text-right">Amount</TH>
                  </tr>
                </THead>
                <TBody>
                  {displayOrder.items.map((it) => (
                    <TR key={it.id}>
                      <TD className="py-2.5">
                        <p className="text-[13px] text-ink truncate">{it.itemName}</p>
                        <p className="text-[11.5px] text-ink-tertiary">
                          {it.itemCode} · {it.unitOfMeasure}
                        </p>
                        {(it.linkedProductionOrders?.length ?? 0) > 0 && (
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {it.linkedProductionOrders!.map((mo) => (
                              <button
                                key={mo.id}
                                type="button"
                                onClick={() =>
                                  navigatePlaan({
                                    tab: 'manufacturing',
                                    section: 'production-orders',
                                    openId: mo.id,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-surface-3 cursor-pointer"
                              >
                                <Factory className="h-3 w-3" />
                                {mo.orderNumber} · {mo.status}
                              </button>
                            ))}
                          </div>
                        )}
                        {(displayOrder.status === 'CONFIRMED' ||
                          displayOrder.status === 'PARTIALLY_DISPATCHED') &&
                          it.hasActiveBom &&
                          (it.pendingQuantity ?? it.orderedQuantity) > 0 && (
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => {
                                setIsSubmitting(true)
                                setActionError(null)
                                salesService
                                  .createLinkedProductionOrder(displayOrder.id, it.id)
                                  .then((mo) => {
                                    toast.success(`Created linked MTO ${mo.orderNumber}`)
                                    return refreshOrder(displayOrder.id)
                                  })
                                  .then(() => {
                                    onOrderUpdated?.()
                                  })
                                  .catch((err: unknown) => {
                                    setActionError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Failed to create linked production order.'
                                    )
                                  })
                                  .finally(() => setIsSubmitting(false))
                              }}
                              className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-medium text-primary hover:underline cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                              Create Production Order
                            </button>
                          )}
                      </TD>
                      <TD className="py-2.5 text-right tabular-nums text-[13px] text-ink-subtle">
                        {formatQuantity(it.orderedQuantity)}
                      </TD>
                      <TD className="py-2.5 text-right tabular-nums text-[13px] text-ink-subtle">
                        {formatMoney(it.unitPrice, orderCurrency)}
                      </TD>
                      <TD className="py-2.5 text-right tabular-nums text-[13px] text-ink">
                        {formatMoney(it.lineAmount, orderCurrency)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <div className="flex items-center justify-between border-t border-hairline/70 pt-3 text-[13px]">
                <span className="font-medium text-ink">Total</span>
                <span className="font-medium tabular-nums text-ink">
                  {formatMoney(displayOrder.totalAmount, orderCurrency)}
                </span>
              </div>
            </section>

            {(displayOrder.billingAddress || displayOrder.shippingAddress || displayOrder.notes) && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 border-t border-hairline/70 pt-4 text-[13px]">
                {displayOrder.billingAddress && (
                  <div>
                    <dt className="text-[12px] text-ink-tertiary">Billing address</dt>
                    <dd className="mt-1 text-ink-subtle whitespace-pre-wrap">
                      {displayOrder.billingAddress}
                    </dd>
                  </div>
                )}
                {displayOrder.shippingAddress && (
                  <div>
                    <dt className="text-[12px] text-ink-tertiary">Shipping address</dt>
                    <dd className="mt-1 text-ink-subtle whitespace-pre-wrap">
                      {displayOrder.shippingAddress}
                    </dd>
                  </div>
                )}
                {displayOrder.notes && (
                  <div className="sm:col-span-2">
                    <dt className="text-[12px] text-ink-tertiary">Notes</dt>
                    <dd className="mt-1 text-ink-subtle whitespace-pre-wrap">
                      {displayOrder.notes}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            <section className="space-y-2">
              <h3 className="text-[12px] text-ink-tertiary">Order fulfillment</h3>
              <Table variant="list" bare tableClassName="table-fixed">
                <THead>
                  <tr>
                    <TH className="w-[38%]">Item</TH>
                    <TH className="w-[14%] text-right">Ordered</TH>
                    <TH className="w-[16%] text-right">Dispatched</TH>
                    <TH className="w-[14%] text-right">Pending</TH>
                    <TH className="w-[18%] text-right">Progress</TH>
                  </tr>
                </THead>
                <TBody>
                  {displayOrder.items.map((it) => {
                    const ordered = it.orderedQuantity || 0
                    const dispatched = it.dispatchedQuantity || 0
                    const pending = it.pendingQuantity ?? Math.max(0, ordered - dispatched)
                    const percent =
                      ordered > 0 ? Math.min(100, Math.round((dispatched / ordered) * 100)) : 0

                    return (
                      <TR key={it.id}>
                        <TD className="py-2.5">
                          <p className="text-[13px] text-ink truncate">{it.itemName}</p>
                          <p className="text-[11.5px] text-ink-tertiary">{it.itemCode}</p>
                        </TD>
                        <TD className="py-2.5 text-right tabular-nums text-[13px] text-ink-subtle">
                          {formatQuantity(ordered)}
                        </TD>
                        <TD className="py-2.5 text-right tabular-nums text-[13px] text-ink">
                          {formatQuantity(dispatched)}
                        </TD>
                        <TD
                          className={cn(
                            'py-2.5 text-right tabular-nums text-[13px]',
                            pending > 0 ? 'text-warning' : 'text-ink-tertiary'
                          )}
                        >
                          {formatQuantity(pending)}
                        </TD>
                        <TD className="py-2.5 text-right tabular-nums text-[12.5px] text-ink-subtle">
                          {percent}%
                        </TD>
                      </TR>
                    )
                  })}
                </TBody>
              </Table>
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[12px] text-ink-tertiary">Dispatch history</h3>
                <span className="text-[12px] text-ink-tertiary tabular-nums">
                  {dispatches.length} {dispatches.length === 1 ? 'dispatch' : 'dispatches'}
                </span>
              </div>

              {isLoadingDispatches ? (
                <p className="py-4 text-[13px] text-ink-tertiary">
                  Loading dispatch history...
                </p>
              ) : dispatches.length === 0 ? (
                <p className="py-4 text-[13px] text-ink-tertiary">
                  No dispatches recorded yet for this order.
                </p>
              ) : (
                <div className="divide-y divide-hairline/70 border-y border-hairline/70">
                  {dispatches.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setSelectedDispatch(d)
                        setIsDispatchDetailsOpen(true)
                      }}
                      className="flex w-full items-center justify-between py-3 text-left hover:bg-surface-2/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-2 text-ink-subtle">
                          <Truck className="h-3.5 w-3.5" strokeWidth={1.6} />
                        </span>
                        <div>
                          <p className="tabular-nums text-[13px] text-ink">
                            {d.dispatchNumber}
                          </p>
                          <p className="text-[12px] text-ink-tertiary">
                            {formatShortDate(d.dispatchDate)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Badge variant={d.status === 'POSTED' ? 'success' : 'neutral'} size="sm">
                          {d.status === 'POSTED' ? 'Posted' : 'Draft'}
                        </Badge>
                        <ChevronRight className="h-4 w-4 text-ink-tertiary" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {showAvailability && (
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[12px] text-ink-tertiary">Stock availability</h3>
                    {availability && (
                      <Badge
                        size="sm"
                        variant={
                          availability.overallStatus === 'STOCK_SHORTAGE' ? 'warning' : 'success'
                        }
                      >
                        {availability.overallStatus === 'STOCK_SHORTAGE'
                          ? 'Stock shortage'
                          : 'All available'}
                      </Badge>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchAvailability(displayOrder.id)}
                    disabled={isLoadingAvailability}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-primary hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={cn('h-3 w-3', isLoadingAvailability && 'animate-spin')}
                    />
                    Refresh
                  </button>
                </div>

                {availabilityError ? (
                  <Alert variant="destructive">{availabilityError}</Alert>
                ) : (
                  <Table variant="list" bare tableClassName="table-fixed">
                    <THead>
                      <tr>
                        <TH className="w-[30%]">Item</TH>
                        <TH className="w-[12%] text-right">Ordered</TH>
                        <TH className="w-[13%] text-right">On hand</TH>
                        <TH className="w-[13%] text-right">Reserved</TH>
                        <TH className="w-[13%] text-right">Available</TH>
                        <TH className="w-[19%] text-right">Status</TH>
                      </tr>
                    </THead>
                    <TBody>
                      {isLoadingAvailability && !availability ? (
                        <TR>
                          <TD colSpan={6} className="py-5 text-center text-[13px] text-ink-tertiary">
                            Checking warehouse stock levels...
                          </TD>
                        </TR>
                      ) : availability && availability.items.length > 0 ? (
                        availability.items.map((it) => (
                          <TR key={it.itemId}>
                            <TD className="py-2.5">
                              <p className="text-[13px] text-ink truncate">{it.itemName}</p>
                              <p className="text-[11.5px] text-ink-tertiary">{it.itemCode}</p>
                            </TD>
                            <TD className="py-2.5 text-right tabular-nums text-[13px]">
                              {formatQuantity(it.orderedQuantity)}
                            </TD>
                            <TD className="py-2.5 text-right tabular-nums text-[13px]">
                              {formatQuantity(it.physicalOnHandQuantity ?? it.onHandQuantity)}
                            </TD>
                            <TD className="py-2.5 text-right tabular-nums text-[13px] text-ink-subtle">
                              {formatQuantity(it.reservedQuantity ?? 0)}
                            </TD>
                            <TD className="py-2.5 text-right tabular-nums text-[13px] font-medium">
                              {formatQuantity(it.availableQuantity ?? it.onHandQuantity)}
                            </TD>
                            <TD className="py-2.5 text-right">
                              {it.status === 'AVAILABLE' && (
                                <Badge variant="success" size="sm">Available</Badge>
                              )}
                              {it.status === 'PARTIALLY_AVAILABLE' && (
                                <Badge variant="warning" size="sm">Partial</Badge>
                              )}
                              {it.status === 'NOT_AVAILABLE' && (
                                <Badge variant="destructive" size="sm">Unavailable</Badge>
                              )}
                            </TD>
                          </TR>
                        ))
                      ) : (
                        <TR>
                          <TD colSpan={6} className="py-4 text-center text-[13px] text-ink-tertiary">
                            No items to evaluate.
                          </TD>
                        </TR>
                      )}
                    </TBody>
                  </Table>
                )}
              </section>
            )}
          </div>
        )}

        <CreateDispatchModal
          isOpen={isCreateDispatchOpen}
          onClose={() => setIsCreateDispatchOpen(false)}
          onSuccess={() => refreshOrder(displayOrder.id)}
          preselectedSalesOrder={displayOrder}
        />

        <DispatchDetailsModal
          isOpen={isDispatchDetailsOpen}
          dispatch={selectedDispatch}
          onClose={() => {
            setIsDispatchDetailsOpen(false)
            setSelectedDispatch(null)
          }}
          onDispatchUpdated={() => refreshOrder(displayOrder.id)}
        />
      </div>
    </Drawer>
  )
}
