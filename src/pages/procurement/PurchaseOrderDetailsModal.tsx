import { useEffect, useState } from 'react'
import {
  Download,
  Send,
  Ban,
  Building2,
  Warehouse as WarehouseIcon,
  FileText,
  PackageCheck,
  Pencil,
  Copy,
} from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentPreviewModal } from '../../components/ui/DocumentPreviewModal'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { procurementService } from '../../services/procurementService'
import { toPurchaseOrderPreview } from '../../lib/documentPreviews'
import { confirmAction } from '../../lib/feedback'
import { formatMoney, formatQuantity, formatShortDate, getCurrencySymbol } from '../../lib/format'
import type { PurchaseOrder, PurchaseOrderStatus, StockMovement } from '../../types/procurement'

const STATUS_BADGE: Record<PurchaseOrderStatus, { variant: BadgeVariant; label: string }> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  ISSUED: { variant: 'info', label: 'Issued' },
  PARTIALLY_RECEIVED: { variant: 'warning', label: 'Partially received' },
  COMPLETED: { variant: 'success', label: 'Completed' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface PurchaseOrderDetailsModalProps {
  isOpen: boolean
  order: PurchaseOrder | null
  onClose: () => void
  onStatusChange?: (orderId: number, status: PurchaseOrderStatus) => Promise<void>
  onDownloadPdf?: (orderId: number, poNumber: string) => Promise<void>
  onReceiveGoods?: (orderId: number) => void
  onEditDraft?: (order: PurchaseOrder) => void
  onDuplicate?: (order: PurchaseOrder) => void
}

export function PurchaseOrderDetailsModal({
  isOpen,
  order,
  onClose,
  onStatusChange,
  onDownloadPdf,
  onReceiveGoods,
  onEditDraft,
  onDuplicate,
}: PurchaseOrderDetailsModalProps) {
  const { organization } = useAuth()
  const [isProcessing, setIsProcessing] = useState(false)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [movementsState, setMovementsState] = useState<{
    orderId: number
    items: StockMovement[]
  } | null>(null)

  useEffect(() => {
    if (!isOpen || !order) return
    const targetId = order.id
    let cancelled = false
    procurementService
      .getStockMovementsForPo(targetId)
      .then((res) => {
        if (!cancelled) setMovementsState({ orderId: targetId, items: res })
      })
      .catch(() => {
        if (!cancelled) setMovementsState({ orderId: targetId, items: [] })
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, order])

  if (!isOpen || !order) return null

  const movements = movementsState?.orderId === order.id ? movementsState.items : []

  const currency = order.currency || organization?.baseCurrency || 'INR'
  const currencySymbol = getCurrencySymbol(currency)
  const badge = STATUS_BADGE[order.status] ?? { variant: 'neutral', label: order.status }
  const canReceive = order.status === 'ISSUED' || order.status === 'PARTIALLY_RECEIVED'

  const handleDownload = () => {
    setIsPreviewOpen(true)
  }

  const handleStatus = async (status: PurchaseOrderStatus) => {
    if (!onStatusChange) return
    if (status === 'CANCELLED') {
      const confirmed = await confirmAction({
        title: `Cancel ${order.poNumber}?`,
        description: 'This purchase order will be marked cancelled and excluded from open pipeline.',
        confirmLabel: 'Cancel order',
        variant: 'destructive',
      })
      if (!confirmed) return
    }
    setIsProcessing(true)
    try {
      await onStatusChange(order.id, status)
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="lg">
      <div className="space-y-5 pb-4">
        {/* Header */}
        <div className="flex flex-col gap-3 pb-4 border-b border-hairline sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-semibold tracking-[-0.4px] text-ink font-mono">
                {order.poNumber}
              </h2>
              <Badge variant={badge.variant}>{badge.label}</Badge>
            </div>
            <p className="mt-1 text-xs text-ink-subtle">
              Order date:{' '}
              <span className="text-ink font-medium">
                {formatShortDate(order.orderDate)}
              </span>
              {order.expectedDeliveryDate && (
                <>
                  {' · '}Expected delivery:{' '}
                  <span className="text-ink font-medium">
                    {formatShortDate(order.expectedDeliveryDate)}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {order.status === 'DRAFT' && onEditDraft && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onClose()
                  onEditDraft(order)
                }}
                disabled={isProcessing}
              >
                <Pencil className="h-3.5 w-3.5 text-ink-subtle" />
                Edit draft
              </Button>
            )}

            {onDuplicate && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onClose()
                  onDuplicate(order)
                }}
                disabled={isProcessing}
              >
                <Copy className="h-3.5 w-3.5 text-ink-subtle" />
                Duplicate
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownload}
              disabled={isProcessing}
            >
              <Download className="h-3.5 w-3.5 text-ink-subtle" />
              PDF
            </Button>

            {order.status === 'DRAFT' && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleStatus('ISSUED')}
                disabled={isProcessing}
              >
                <Send className="h-3.5 w-3.5" />
                Issue order
              </Button>
            )}

            {canReceive && onReceiveGoods && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  onClose()
                  onReceiveGoods(order.id)
                }}
                disabled={isProcessing}
              >
                <PackageCheck className="h-3.5 w-3.5" />
                Receive goods
              </Button>
            )}

            {order.status !== 'CANCELLED' && order.status !== 'COMPLETED' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleStatus('CANCELLED')}
                disabled={isProcessing}
                className="text-destructive border-destructive/30 hover:bg-destructive-soft"
              >
                <Ban className="h-3.5 w-3.5" />
                Cancel
              </Button>
            )}

            <DrawerCloseButton onClick={onClose} />
          </div>
        </div>

        {/* 2-Column Info Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-lg border border-hairline bg-surface-2 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink-subtle mb-1.5">
              <Building2 className="h-3.5 w-3.5" />
              <span>Supplier</span>
            </div>
            <p className="text-sm font-medium text-ink">{order.supplierName}</p>
            <p className="text-ref text-ink-subtle mt-0.5">{order.supplierCode}</p>
          </div>

          <div className="rounded-lg border border-hairline bg-surface-2 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink-subtle mb-1.5">
              <WarehouseIcon className="h-3.5 w-3.5" />
              <span>Receiving warehouse</span>
            </div>
            <p className="text-sm font-medium text-ink">{order.warehouseName}</p>
            <p className="text-ref text-ink-subtle mt-0.5">{order.warehouseCode}</p>
          </div>
        </div>

        {/* Items Table */}
        <div className="space-y-2">
          <span className="text-eyebrow block">Order items ({order.itemsCount})</span>

          <Table tableClassName="table-fixed">
            <THead>
              <tr>
                <TH className="py-2.5 px-3 w-[6%] text-center">#</TH>
                <TH className="py-2.5 px-3 w-[42%]">Item &amp; code</TH>
                <TH className="py-2.5 px-2.5 w-[10%] text-center">UOM</TH>
                <TH className="py-2.5 px-2.5 w-[10%] text-right">Qty</TH>
                <TH className="py-2.5 px-2.5 w-[15%] text-right">
                  Rate ({currencySymbol})
                </TH>
                <TH className="py-2.5 px-3 w-[17%] text-right">Amount</TH>
              </tr>
            </THead>
            <TBody>
              {order.items && order.items.length > 0 ? (
                order.items.map((item, idx) => (
                  <TR key={item.id}>
                    <TD className="py-2.5 px-3 text-center text-xs tabular-nums text-ink-subtle">
                      {idx + 1}
                    </TD>
                    <TD className="py-2.5 px-3">
                      <p className="text-xs font-medium text-ink truncate">
                        {item.itemName}
                      </p>
                      <p className="text-ref text-ink-subtle">{item.itemCode}</p>
                    </TD>
                    <TD className="py-2.5 px-2.5 text-center">
                      <span className="inline-block px-1.5 py-0.5 rounded-sm border border-hairline bg-surface-2 font-mono text-[11px] font-medium text-ink-subtle uppercase">
                        {item.unitOfMeasure}
                      </span>
                    </TD>
                    <TD className="py-2.5 px-2.5 text-right text-xs tabular-nums font-medium text-ink">
                      {formatQuantity(item.quantity)}
                    </TD>
                    <TD className="py-2.5 px-2.5 text-right text-xs tabular-nums font-medium text-ink">
                      {formatMoney(item.unitPrice, currency)}
                    </TD>
                    <TD className="py-2.5 px-3 text-right text-xs tabular-nums font-medium text-ink">
                      {formatMoney(item.lineAmount, currency)}
                    </TD>
                  </TR>
                ))
              ) : (
                <TR className="hover:bg-transparent">
                  <TD colSpan={6} className="py-6 text-center text-xs text-ink-subtle">
                    {order.itemsCount} line items recorded
                  </TD>
                </TR>
              )}
            </TBody>
          </Table>
        </div>

        {/* Linked Goods Receipt History */}
        {movements.length > 0 && (
          <div className="space-y-2">
            <span className="text-eyebrow block">
              Linked receipts ({movements.length})
            </span>
            <div className="rounded-lg border border-hairline bg-surface-2 divide-y divide-hairline">
              {movements.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-primary-hover shrink-0">
                      {m.grnNumber}
                    </span>
                    <span className="text-ink truncate">{m.itemName}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    <span className="text-success font-medium">
                      +{formatQuantity(m.quantity)} {m.unitOfMeasure}
                    </span>
                    <span className="text-ink-subtle">
                      {formatShortDate(m.movementDate || m.createdAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Notes & Order Total */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-7 rounded-lg border border-hairline bg-surface-2 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink-subtle mb-1">
              <FileText className="h-3.5 w-3.5" />
              <span>Notes &amp; instructions</span>
            </div>
            <p className="text-xs text-ink mt-1 whitespace-pre-wrap">
              {order.notes || 'No special instructions recorded.'}
            </p>
          </div>

          <div className="sm:col-span-5 rounded-lg border border-hairline bg-surface-2 p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-ink-subtle font-medium">
              <span>Order total</span>
              <span className="font-mono">{currency}</span>
            </div>
            <div className="text-right mt-2">
              <span className="text-card-title tabular-nums text-ink">
                {formatMoney(order.totalAmount, currency)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <DocumentPreviewModal
        isOpen={isPreviewOpen}
        document={
          isPreviewOpen
            ? {
                ...toPurchaseOrderPreview(order, organization?.name || 'Plaan', currency),
                ...(onDownloadPdf
                  ? { onDownloadPdf: () => onDownloadPdf(order.id, order.poNumber) }
                  : {}),
              }
            : null
        }
        onClose={() => setIsPreviewOpen(false)}
      />
    </Drawer>
  )
}
