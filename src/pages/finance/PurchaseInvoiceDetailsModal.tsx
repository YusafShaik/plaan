import { useState } from 'react'
import {
  CheckCircle2,
  Download,
  Edit,
  FileText,
  Trash2,
  Wallet,
} from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentAttachmentsPanel } from '../../components/ui/DocumentAttachmentsPanel'
import { DocumentPreviewModal } from '../../components/ui/DocumentPreviewModal'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD, RefCode } from '../../components/ui/Table'
import { financeService } from '../../services/financeService'
import { toPurchaseInvoicePreview } from '../../lib/documentPreviews'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { confirmAction } from '../../lib/feedback'
import { formatGstBreakdownLine, resolveGstBreakdown } from '../../lib/tax'
import { getPaymentStatusMeta, PAYMENT_METHOD_LABELS } from './financeHelpers'
import type { PurchaseInvoice } from '../../types/finance'

export interface PurchaseInvoiceDetailsModalProps {
  isOpen: boolean
  invoice: PurchaseInvoice | null
  onClose: () => void
  onEdit?: (invoice: PurchaseInvoice) => void
  onPost?: (invoiceId: number) => Promise<void>
  onDelete?: (invoiceId: number) => Promise<void>
  onRecordPayment?: (invoice: PurchaseInvoice) => void
}

export function PurchaseInvoiceDetailsModal({
  isOpen,
  invoice,
  onClose,
  onEdit,
  onPost,
  onDelete,
  onRecordPayment,
}: PurchaseInvoiceDetailsModalProps) {
  const { organization, orgConfig } = useAuth()
  const currency = organization?.baseCurrency
  const orgGstin = orgConfig?.workspaceSettings?.gstin ?? null
  const [isProcessing, setIsProcessing] = useState(false)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)

  if (!isOpen || !invoice) return null

  const isPosted = invoice.status === 'POSTED'
  const paymentMeta = getPaymentStatusMeta(invoice.paymentStatus)
  const paymentHistory = invoice.paymentHistory || []
  const percentPaid =
    invoice.totalAmount > 0
      ? Math.round((invoice.paidAmount / invoice.totalAmount) * 1000) / 10
      : 0
  const canRecordPayment = isPosted && invoice.outstandingAmount > 0
  const gstBreakdown = resolveGstBreakdown(invoice.taxAmount, orgGstin, invoice.supplierTaxId)

  const handleDownloadPdf = () => {
    setIsPreviewOpen(true)
  }

  const handlePost = async () => {
    if (!onPost) return
    setIsProcessing(true)
    try {
      await onPost(invoice.id)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDelete = async () => {
    if (!onDelete) return
    const ok = await confirmAction({
      title: `Delete draft invoice ${invoice.invoiceNumber}?`,
      description: 'This draft purchase invoice will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    setIsProcessing(true)
    try {
      await onDelete(invoice.id)
      onClose()
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="lg">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary tabular-nums">
            Purchase invoice · {invoice.invoiceNumber}
          </span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="tabular-nums text-[24px] font-normal tracking-tight text-ink">
              {formatMoney(invoice.totalAmount, currency, 2)}
            </h2>
            <Badge variant={isPosted ? 'success' : 'neutral'} size="sm">
              {isPosted ? 'Posted' : 'Draft'}
            </Badge>
            {isPosted && (
              <Badge variant={paymentMeta.variant} size="sm">{paymentMeta.label}</Badge>
            )}
          </div>
          <p className="text-sm text-ink-subtle">
            <span className="font-medium text-ink">{invoice.supplierName}</span>
            {' · Bill '}
            <span className="tabular-nums">{invoice.supplierInvoiceNumber}</span>
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {!isPosted && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => {
                    onClose()
                    onEdit?.(invoice)
                  }}
                >
                  <Edit className="h-3.5 w-3.5" />
                  Edit draft
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => void handlePost()}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Post invoice
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => void handleDelete()}
                  className="text-destructive hover:bg-destructive-soft"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </>
            )}

            {canRecordPayment && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => onRecordPayment?.(invoice)}
              >
                <Wallet className="h-3.5 w-3.5" />
                Record payment
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isProcessing}
              onClick={() => void handleDownloadPdf()}
            >
              <Download className="h-3.5 w-3.5 text-ink-subtle" />
              Download PDF
            </Button>
          </div>
        </div>

        <SummaryStrip
          items={[
            {
              label: 'Invoice total',
              value: formatMoney(invoice.totalAmount, currency, 2),
              hint: `Sub ${formatMoney(invoice.subtotal, currency, 2)} · ${formatGstBreakdownLine(gstBreakdown, (n) => formatMoney(n, currency, 2))}`,
            },
            {
              label: 'Total paid',
              value: formatMoney(invoice.paidAmount, currency, 2),
              tone: invoice.paidAmount > 0 ? 'success' : 'default',
              hint: `${percentPaid}% paid`,
            },
            {
              label: 'Outstanding',
              value: formatMoney(invoice.outstandingAmount, currency, 2),
              tone: invoice.outstandingAmount > 0 && isPosted ? 'warning' : 'default',
              hint: isPosted ? paymentMeta.label : 'Draft balance',
            },
          ]}
        />

        <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px]">
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Supplier bill no.</span>
            <RefCode>{invoice.supplierInvoiceNumber}</RefCode>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Invoice date</span>
            <span className="tabular-nums text-ink">{formatShortDate(invoice.invoiceDate)}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Payment due</span>
            <span className="tabular-nums text-ink">
              {invoice.paymentDueDate ? formatShortDate(invoice.paymentDueDate) : 'Not set'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Goods receipt</span>
            <RefCode>{invoice.grnNumber}</RefCode>
          </div>
        </div>

        {isPosted && (
          <section className="space-y-2.5">
            <h3 className="text-[12.5px] font-medium text-ink-subtle">Payment history</h3>
            {paymentHistory.length === 0 ? (
              <p className="text-xs text-ink-subtle py-3">
                No payments recorded yet.
              </p>
            ) : (
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Reference</TH>
                    <TH>Date</TH>
                    <TH>Method</TH>
                    <TH className="text-right">Amount</TH>
                  </tr>
                </THead>
                <TBody>
                  {paymentHistory.map((p) => (
                    <TR key={p.id}>
                      <TD>
                        <RefCode>{p.paymentNumber}</RefCode>
                      </TD>
                      <TD className="text-ink-subtle tabular-nums whitespace-nowrap">
                        {formatShortDate(p.paymentDate)}
                      </TD>
                      <TD className="text-ink-subtle">
                        {PAYMENT_METHOD_LABELS[p.paymentMethod]}
                      </TD>
                      <TD className="text-right tabular-nums font-medium whitespace-nowrap">
                        {formatMoney(p.amount, currency, 2)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </section>
        )}

        <section className="space-y-2.5">
          <h3 className="text-[12.5px] font-medium text-ink-subtle">Line items</h3>
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Item</TH>
                <TH className="text-right">Qty</TH>
                <TH className="pl-4">UOM</TH>
                <TH className="text-right">Unit price</TH>
                <TH className="text-right">Amount</TH>
              </tr>
            </THead>
            <TBody>
              {invoice.items.map((it) => (
                <TR key={it.id}>
                  <TD>
                    <p className="font-medium text-ink truncate">{it.itemName}</p>
                    <p className="text-xs text-ref text-ink-tertiary">
                      {it.itemCode}
                      {it.hsnCode ? ` · HSN ${it.hsnCode}` : ''}
                      {it.gstPercent ? ` · ${it.gstPercent}% GST` : ''}
                      {it.discountAmount ? ` · Disc ${formatMoney(it.discountAmount, currency, 2)}` : ''}
                    </p>
                  </TD>
                  <TD className="text-right tabular-nums font-medium whitespace-nowrap">
                    {formatQuantity(it.quantity)}
                  </TD>
                  <TD className="pl-4 text-xs text-ink-subtle uppercase whitespace-nowrap">
                    {it.unitOfMeasure}
                  </TD>
                  <TD className="text-right tabular-nums text-ink-subtle whitespace-nowrap">
                    {formatMoney(it.unitPrice, currency, 2)}
                  </TD>
                  <TD className="text-right tabular-nums font-medium whitespace-nowrap">
                    {formatMoney(it.lineTotal ?? it.lineAmount, currency, 2)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </section>

        {(invoice.hasAttachment || invoice.notes) && (
          <div className="space-y-3 pt-2 border-t border-hairline/60 text-[13px]">
            {invoice.hasAttachment && (
              <div className="space-y-1.5">
                <p className="text-[12px] text-ink-tertiary">Supplier invoice attachment</p>
                <button
                  type="button"
                  onClick={() =>
                    void financeService.downloadAttachment(invoice.id, invoice.attachmentFileName)
                  }
                  className="flex w-full items-center gap-2 rounded-md border border-hairline bg-surface-1 px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2 transition-colors cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                  <span className="truncate">{invoice.attachmentFileName || 'Download attachment'}</span>
                  <Download className="h-3.5 w-3.5 ml-auto text-ink-subtle shrink-0" />
                </button>
              </div>
            )}

            {invoice.notes && (
              <div className="space-y-1">
                <p className="text-[12px] text-ink-tertiary">Notes</p>
                <p className="text-[13px] text-ink whitespace-pre-wrap">{invoice.notes}</p>
              </div>
            )}
          </div>
        )}

        <DocumentAttachmentsPanel
          entityType="PURCHASE_INVOICE"
          entityId={invoice.id}
          title="Stored documents"
        />
      </div>

      <DocumentPreviewModal
        isOpen={isPreviewOpen}
        document={
          isPreviewOpen
            ? toPurchaseInvoicePreview(
                invoice,
                organization?.name || 'Plaan',
                currency,
                orgGstin
              )
            : null
        }
        onClose={() => setIsPreviewOpen(false)}
      />
    </Drawer>
  )
}
