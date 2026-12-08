import { useState } from 'react'
import { CheckCircle2, Download, Edit, Trash2, Wallet } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentPreviewModal } from '../../components/ui/DocumentPreviewModal'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD, RefCode } from '../../components/ui/Table'
import { toSalesInvoicePreview } from '../../lib/documentPreviews'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { confirmAction } from '../../lib/feedback'
import { formatGstBreakdownLine, resolveGstBreakdown } from '../../lib/tax'
import { getPaymentStatusMeta, PAYMENT_METHOD_LABELS } from './financeHelpers'
import type { SalesInvoice } from '../../types/finance'

export interface SalesInvoiceDetailsModalProps {
  isOpen: boolean
  invoice: SalesInvoice | null
  onClose: () => void
  onEdit?: (invoice: SalesInvoice) => void
  onPost?: (invoiceId: number) => Promise<void>
  onDelete?: (invoiceId: number) => Promise<void>
  onRecordReceipt?: (invoice: SalesInvoice) => void
  onIssueCreditNote?: (invoice: SalesInvoice) => void
}

export function SalesInvoiceDetailsModal({
  isOpen,
  invoice,
  onClose,
  onEdit,
  onPost,
  onDelete,
  onRecordReceipt,
  onIssueCreditNote,
}: SalesInvoiceDetailsModalProps) {
  const { organization, orgConfig } = useAuth()
  const currency = organization?.baseCurrency
  const orgGstin = orgConfig?.workspaceSettings?.gstin ?? null
  const [isProcessing, setIsProcessing] = useState(false)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)

  if (!isOpen || !invoice) return null

  const isPosted = invoice.status === 'POSTED'
  const paymentMeta = getPaymentStatusMeta(invoice.paymentStatus)
  const receiptHistory = invoice.receiptHistory || []
  const percentReceived =
    invoice.totalAmount > 0
      ? Math.round((invoice.receivedAmount / invoice.totalAmount) * 1000) / 10
      : 0
  const canRecordReceipt = isPosted && invoice.outstandingAmount > 0
  const canIssueCreditNote = isPosted && invoice.outstandingAmount > 0
  const gstBreakdown = resolveGstBreakdown(invoice.taxAmount, orgGstin, invoice.customerTaxId)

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
      description: 'This draft sales invoice will be permanently deleted.',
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
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="tabular-nums text-xl font-semibold tracking-[-0.4px] text-ink">
                {invoice.invoiceNumber}
              </h2>
              <Badge variant={isPosted ? 'success' : 'neutral'}>
                {isPosted ? 'Posted' : 'Draft'}
              </Badge>
              {isPosted && <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>}
            </div>
            <p className="mt-1 text-sm font-medium text-ink">
              {invoice.customerName} ·{' '}
              <span className="tabular-nums">{formatMoney(invoice.totalAmount, currency, 2)}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isProcessing}
              onClick={() => void handleDownloadPdf()}
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </Button>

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
              </>
            )}

            {canRecordReceipt && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => onRecordReceipt?.(invoice)}
              >
                <Wallet className="h-3.5 w-3.5" />
                Record receipt
              </Button>
            )}

            {canIssueCreditNote && onIssueCreditNote && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onIssueCreditNote(invoice)}
              >
                Issue credit note
              </Button>
            )}

            <DrawerCloseButton onClick={onClose} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-md border border-hairline bg-surface-2 p-4">
            <span className="text-xs font-medium text-ink-subtle">Invoice total</span>
            <div className="mt-1 text-xl font-semibold tabular-nums text-ink">
              {formatMoney(invoice.totalAmount, currency, 2)}
            </div>
            <p className="mt-1 text-xs text-ink-subtle tabular-nums whitespace-nowrap truncate">
              Sub {formatMoney(invoice.subtotal, currency, 2)} ·{' '}
              {formatGstBreakdownLine(gstBreakdown, (n) => formatMoney(n, currency, 2))}
            </p>
          </div>

          <div className="rounded-md border border-hairline bg-surface-2 p-4">
            <span className="text-xs font-medium text-ink-subtle">Received</span>
            <div className="mt-1 text-xl font-semibold tabular-nums text-success">
              {formatMoney(invoice.receivedAmount, currency, 2)}
            </div>
            <p className="mt-1 text-xs text-ink-subtle tabular-nums">
              {percentReceived}% settled
            </p>
          </div>

          <div className="rounded-md border border-hairline bg-surface-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-subtle">Outstanding</span>
              {isPosted && <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>}
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-ink">
              {formatMoney(invoice.outstandingAmount, currency, 2)}
            </div>
            <div className="mt-2 h-1.5 w-full bg-surface-2 rounded-md overflow-hidden">
              <div
                className="h-full bg-success rounded-md transition-[width] duration-300"
                style={{ width: `${Math.min(100, percentReceived)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-md border border-hairline bg-surface-2 p-3.5 text-xs">
          <div>
            <span className="text-ink-subtle">Invoice date</span>
            <p className="mt-1 font-medium tabular-nums text-ink">
              {formatShortDate(invoice.invoiceDate)}
            </p>
          </div>
          <div>
            <span className="text-ink-subtle">Payment due</span>
            <p className="mt-1 font-medium tabular-nums text-ink">
              {invoice.paymentDueDate ? formatShortDate(invoice.paymentDueDate) : 'Not set'}
            </p>
          </div>
          <div>
            <span className="text-ink-subtle">Dispatch</span>
            <p className="mt-1">
              <RefCode>{invoice.dispatchNumber}</RefCode>
            </p>
          </div>
          <div>
            <span className="text-ink-subtle">Sales order</span>
            <p className="mt-1">
              <RefCode>{invoice.salesOrderNumber}</RefCode>
            </p>
          </div>
        </div>

        {(invoice.billingAddress || invoice.shippingAddress) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-md border border-hairline bg-surface-2 p-3.5 space-y-1">
              <p className="font-medium text-ink-subtle">Billing address</p>
              <p className="text-ink whitespace-pre-wrap">
                {invoice.billingAddress || '—'}
              </p>
            </div>
            <div className="rounded-md border border-hairline bg-surface-2 p-3.5 space-y-1">
              <p className="font-medium text-ink-subtle">Shipping address</p>
              <p className="text-ink whitespace-pre-wrap">
                {invoice.shippingAddress || '—'}
              </p>
            </div>
          </div>
        )}

        {isPosted && (
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-ink">Receipt history</h3>
            {receiptHistory.length === 0 ? (
              <p className="text-xs text-ink-subtle rounded-md border border-dashed border-hairline py-4 text-center">
                No receipts recorded yet.
              </p>
            ) : (
              <Table tableClassName="table-fixed">
                <THead>
                  <tr>
                    <TH className="w-[34%]">Reference</TH>
                    <TH className="w-[22%]">Date</TH>
                    <TH className="w-[24%]">Method</TH>
                    <TH className="w-[20%] text-right">Amount</TH>
                  </tr>
                </THead>
                <TBody>
                  {receiptHistory.map((r) => (
                    <TR key={r.id}>
                      <TD>
                        <RefCode>{r.receiptNumber}</RefCode>
                      </TD>
                      <TD className="text-ink-subtle tabular-nums">
                        {formatShortDate(r.receiptDate)}
                      </TD>
                      <TD className="text-ink-subtle">
                        {PAYMENT_METHOD_LABELS[r.paymentMethod]}
                      </TD>
                      <TD className="text-right tabular-nums font-medium">
                        {formatMoney(r.amount, currency, 2)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </section>
        )}

        <section className="space-y-2.5">
          <h3 className="text-sm font-semibold text-ink">Line items</h3>
          <Table tableClassName="table-fixed">
            <THead>
              <tr>
                <TH className="w-[40%]">Item</TH>
                <TH className="w-[12%] text-right">Qty</TH>
                <TH className="w-[10%] pl-4">UOM</TH>
                <TH className="w-[18%] text-right">Unit price</TH>
                <TH className="w-[20%] text-right">Amount</TH>
              </tr>
            </THead>
            <TBody>
              {invoice.items.map((it) => (
                <TR key={it.id}>
                  <TD>
                    <p className="text-sm font-medium text-ink truncate">{it.itemName}</p>
                    <p className="text-xs text-ref text-ink-subtle">
                      {it.itemCode}
                      {it.hsnCode ? ` · HSN ${it.hsnCode}` : ''}
                    </p>
                  </TD>
                  <TD className="text-right tabular-nums text-sm font-medium">
                    {formatQuantity(it.quantity)}
                  </TD>
                  <TD className="pl-4 text-sm text-ink-subtle uppercase">
                    {it.unitOfMeasure}
                  </TD>
                  <TD className="text-right tabular-nums text-ink-subtle">
                    {formatMoney(it.unitPrice, currency, 2)}
                  </TD>
                  <TD className="text-right tabular-nums font-medium">
                    {formatMoney(it.lineAmount, currency, 2)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </section>

        {invoice.notes && (
          <div className="rounded-md border border-hairline bg-surface-2 p-3.5">
            <p className="text-xs font-medium text-ink-subtle mb-1">Notes</p>
            <p className="text-sm text-ink whitespace-pre-wrap">{invoice.notes}</p>
          </div>
        )}

        {!isPosted && (
          <div className="flex items-center justify-start border-t border-hairline pt-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isProcessing}
              onClick={() => void handleDelete()}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete draft
            </Button>
          </div>
        )}
      </div>

      <DocumentPreviewModal
        isOpen={isPreviewOpen}
        document={
          isPreviewOpen
            ? toSalesInvoicePreview(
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
