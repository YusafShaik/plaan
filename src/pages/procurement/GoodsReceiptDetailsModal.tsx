import { useState } from 'react'
import { Download, Ban, PackageCheck } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { procurementService } from '../../services/procurementService'
import { ApprovalTimelineCard } from './PurchaseOrderDetailsModal'
import { toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import type { ApprovalRequest } from '../../types/config'
import type { GoodsReceipt, GoodsReceiptStatus } from '../../types/procurement'

const GRN_STATUS_BADGE: Record<GoodsReceiptStatus, { variant: BadgeVariant; label: string }> = {
  POSTED: { variant: 'success', label: 'Posted' },
  DRAFT: { variant: 'neutral', label: 'Draft' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface GoodsReceiptDetailsModalProps {
  isOpen: boolean
  receipt: GoodsReceipt | null
  approvalRequest?: ApprovalRequest | null
  onClose: () => void
  onPost?: (receiptId: number) => Promise<void>
  onCancel?: (receiptId: number) => Promise<void>
  onDownloadPdf?: (receiptId: number, grnNumber: string) => Promise<void>
}

/**
 * Mercury floating detail drawer for Goods Receipts (GRN).
 * @see https://mobbin.com/screens/ab396cd3-c0ba-4e77-8120-021479762645
 */
export function GoodsReceiptDetailsModal({
  isOpen,
  receipt,
  approvalRequest = null,
  onClose,
  onPost,
  onCancel,
  onDownloadPdf,
}: GoodsReceiptDetailsModalProps) {
  const [isProcessing, setIsProcessing] = useState(false)

  if (!isOpen || !receipt) return null

  const isPendingApproval =
    receipt.status === 'DRAFT' && receipt.approvalState === 'PENDING_APPROVAL'
  const isRejected = receipt.status === 'DRAFT' && receipt.approvalState === 'REJECTED'
  const badge = isPendingApproval
    ? { variant: 'warning' as const, label: 'Pending approval' }
    : isRejected
      ? { variant: 'destructive' as const, label: 'Rejected' }
      : GRN_STATUS_BADGE[receipt.status] ?? {
          variant: 'neutral',
          label: receipt.status,
        }

  const handlePost = async () => {
    if (!onPost) return
    setIsProcessing(true)
    try {
      await onPost(receipt.id)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleCancel = async () => {
    if (!onCancel) return
    setIsProcessing(true)
    try {
      await onCancel(receipt.id)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDownloadPdf = async () => {
    setIsProcessing(true)
    try {
      if (onDownloadPdf) {
        await onDownloadPdf(receipt.id, receipt.grnNumber)
      } else {
        await procurementService.downloadGoodsReceiptPdf(receipt.id, receipt.grnNumber)
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to download PDF')
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="md">
      <div className="space-y-6">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium uppercase tracking-[0.04em] text-ink-tertiary">
            <PackageCheck className="h-3.5 w-3.5" strokeWidth={1.6} />
            Goods receipt
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isProcessing}
              title="Download PDF"
              aria-label="Download PDF"
              className="flex h-7 w-7 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 stroke-[1.6]" />
            </button>
            <DrawerCloseButton onClick={onClose} />
          </div>
        </div>

        {/* Hero block */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Badge variant={badge.variant}>{badge.label}</Badge>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="tabular-nums text-[26px] leading-[1.2] font-normal tracking-[-0.025em] text-ink">
                {receipt.grnNumber}
              </h2>
              <span className="tabular-nums text-[13px] text-ink-tertiary">
                {receipt.poNumber}
              </span>
            </div>
            <p className="text-[13.5px] text-ink-subtle">
              {receipt.supplierName}
              {receipt.supplierCode ? ` · ${receipt.supplierCode}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {receipt.status === 'DRAFT' && (
              <>
                {!isPendingApproval && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handlePost}
                    disabled={isProcessing}
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    Post GRN
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleCancel}
                  disabled={isProcessing}
                  className="text-destructive hover:text-destructive"
                >
                  <Ban className="h-3.5 w-3.5" />
                  Cancel
                </Button>
              </>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownloadPdf}
              disabled={isProcessing}
            >
              <Download className="h-3.5 w-3.5 text-ink-subtle" />
              Download PDF
            </Button>
          </div>
        </div>

        <ApprovalTimelineCard
          approvalRequest={approvalRequest}
          isPendingFallback={isPendingApproval}
        />

        {/* Key-value details */}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-hairline/70 pt-5 text-[13px]">
          <div>
            <dt className="text-[12px] text-ink-tertiary">GRN number</dt>
            <dd className="mt-1 tabular-nums text-ink">{receipt.grnNumber}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-ink-tertiary">Purchase order</dt>
            <dd className="mt-1 tabular-nums text-ink">{receipt.poNumber}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-ink-tertiary">Supplier</dt>
            <dd className="mt-1 text-ink truncate">{receipt.supplierName}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-ink-tertiary">Receiving warehouse</dt>
            <dd className="mt-1 text-ink truncate">{receipt.warehouseName}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-ink-tertiary">Receipt date</dt>
            <dd className="mt-1 tabular-nums text-ink">
              {formatShortDate(receipt.receiptDate)}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-ink-tertiary">Delivery note</dt>
            <dd className="mt-1 tabular-nums text-ink truncate">
              {receipt.deliveryNoteNumber || '—'}
            </dd>
          </div>
        </dl>

        {/* Received items */}
        <section className="space-y-2">
          <h3 className="text-[12px] text-ink-tertiary">
            Received items ({receipt.itemsCount})
          </h3>
          <Table variant="list" bare tableClassName="table-fixed">
            <THead>
              <tr>
                <TH className="w-[46%]">Item</TH>
                <TH className="w-[18%] text-right">Ordered</TH>
                <TH className="w-[18%] text-right">Received</TH>
                <TH className="w-[18%] text-right">Remaining</TH>
              </tr>
            </THead>
            <TBody>
              {receipt.items && receipt.items.length > 0 ? (
                receipt.items.map((item) => (
                  <TR key={item.id}>
                    <TD className="py-2.5">
                      <p className="text-[13px] text-ink truncate">{item.itemName}</p>
                      <p className="text-[11.5px] text-ink-tertiary">
                        {item.itemCode} · {item.unitOfMeasure}
                      </p>
                    </TD>
                    <TD className="py-2.5 text-right text-[13px] tabular-nums text-ink-subtle">
                      {formatQuantity(item.orderedQuantity)}
                    </TD>
                    <TD className="py-2.5 text-right text-[13px] tabular-nums text-success">
                      +{formatQuantity(item.receivedQuantity)}
                    </TD>
                    <TD className="py-2.5 text-right text-[13px] tabular-nums text-ink">
                      {formatQuantity(item.remainingQuantity)}
                    </TD>
                  </TR>
                ))
              ) : (
                <TR className="hover:bg-transparent">
                  <TD colSpan={4} className="py-5 text-center text-[13px] text-ink-tertiary">
                    No line items recorded
                  </TD>
                </TR>
              )}
            </TBody>
          </Table>
        </section>

        {receipt.notes && (
          <dl className="border-t border-hairline/70 pt-4 text-[13px]">
            <dt className="text-[12px] text-ink-tertiary">Notes &amp; delivery remarks</dt>
            <dd className="mt-1 text-ink-subtle whitespace-pre-wrap">{receipt.notes}</dd>
          </dl>
        )}
      </div>
    </Drawer>
  )
}
