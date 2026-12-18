import { useState } from 'react'
import { CheckCircle2, Download, Edit, QrCode, Trash2, Wallet, XCircle } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentPreviewModal } from '../../components/ui/DocumentPreviewModal'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD, RefCode } from '../../components/ui/Table'
import { toSalesInvoicePreview } from '../../lib/documentPreviews'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { confirmAction, toast } from '../../lib/feedback'
import { formatGstBreakdownLine, resolveGstBreakdown } from '../../lib/tax'
import { financeService } from '../../services/financeService'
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
  const [einvoiceOverride, setEinvoiceOverride] = useState<SalesInvoice | null>(null)

  if (!isOpen || !invoice) return null

  const activeInvoice = einvoiceOverride && einvoiceOverride.id === invoice.id ? einvoiceOverride : invoice
  const isPosted = activeInvoice.status === 'POSTED'
  const isEinvoiceGenerated = activeInvoice.einvoiceStatus === 'GENERATED' && Boolean(activeInvoice.irn)

  const handleGenerateEinvoice = async () => {
    setIsProcessing(true)
    try {
      const updated = await financeService.generateEinvoice(activeInvoice.id)
      setEinvoiceOverride(updated)
      toast.success(`IRN generated for ${activeInvoice.invoiceNumber}`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate e-Invoice IRN')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleCancelEinvoice = async () => {
    const ok = await confirmAction({
      title: `Cancel e-Invoice IRN for ${activeInvoice.invoiceNumber}?`,
      description: 'NIC allows cancellation only within 24 hours of IRN generation.',
      confirmLabel: 'Cancel IRN',
      variant: 'destructive',
    })
    if (!ok) return
    setIsProcessing(true)
    try {
      const updated = await financeService.cancelEinvoice(activeInvoice.id, 'Data entry correction')
      setEinvoiceOverride(updated)
      toast.success(`IRN cancelled for ${activeInvoice.invoiceNumber}`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel e-Invoice IRN')
    } finally {
      setIsProcessing(false)
    }
  }
  const isMilestone = invoice.dispatchOrderId == null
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
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary tabular-nums">
            Sales invoice · {invoice.invoiceNumber}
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
            {isEinvoiceGenerated && activeInvoice.signedQrCode?.startsWith('SANDBOX-NOT-VALID-FOR-TAX|') && (
              <Badge variant="warning" size="sm">Sandbox IRN</Badge>
            )}
          </div>
          <p className="text-sm text-ink-subtle">
            <span className="font-medium text-ink">{invoice.customerName}</span>
            {isMilestone ? ' · Project milestone' : <> · Order <span className="tabular-nums">{invoice.salesOrderNumber}</span></>}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {!isPosted && (
              <>
                {!isMilestone && <Button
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
                </Button>}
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
                {!isMilestone && <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => void handleDelete()}
                  className="text-destructive hover:bg-destructive-soft"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>}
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

            {isPosted && !isEinvoiceGenerated && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isProcessing}
                onClick={() => void handleGenerateEinvoice()}
              >
                <QrCode className="h-3.5 w-3.5" />
                Generate IRN
              </Button>
            )}

            {isPosted && isEinvoiceGenerated && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isProcessing}
                onClick={() => void handleCancelEinvoice()}
                className="text-destructive hover:bg-destructive-soft"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel IRN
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
              label: 'Received',
              value: formatMoney(invoice.receivedAmount, currency, 2),
              tone: invoice.receivedAmount > 0 ? 'success' : 'default',
              hint: `${percentReceived}% settled`,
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
            <span className="text-ink-subtle">Invoice date</span>
            <span className="tabular-nums text-ink">{formatShortDate(invoice.invoiceDate)}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Payment due</span>
            <span className="tabular-nums text-ink">
              {invoice.paymentDueDate ? formatShortDate(invoice.paymentDueDate) : 'Not set'}
            </span>
          </div>
          {!isMilestone && <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Dispatch</span>
            <RefCode>{invoice.dispatchNumber}</RefCode>
          </div>}
          {!isMilestone && <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Sales order</span>
            <RefCode>{invoice.salesOrderNumber}</RefCode>
          </div>}
          {invoice.billingAddress && (
            <div className="flex items-start justify-between py-2.5 gap-4">
              <span className="text-ink-subtle shrink-0">Billing address</span>
              <span className="text-ink text-right whitespace-pre-wrap">{invoice.billingAddress}</span>
            </div>
          )}
          {invoice.shippingAddress && (
            <div className="flex items-start justify-between py-2.5 gap-4">
              <span className="text-ink-subtle shrink-0">Shipping address</span>
              <span className="text-ink text-right whitespace-pre-wrap">{invoice.shippingAddress}</span>
            </div>
          )}
        </div>

        {isPosted && (
          <section className="space-y-2.5">
            <h3 className="text-[12.5px] font-medium text-ink-subtle">Receipt history</h3>
            {receiptHistory.length === 0 ? (
              <p className="text-xs text-ink-subtle py-3">
                No receipts recorded yet.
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
                  {receiptHistory.map((r) => (
                    <TR key={r.id}>
                      <TD>
                        <RefCode>{r.receiptNumber}</RefCode>
                      </TD>
                      <TD className="text-ink-subtle tabular-nums whitespace-nowrap">
                        {formatShortDate(r.receiptDate)}
                      </TD>
                      <TD className="text-ink-subtle">
                        {PAYMENT_METHOD_LABELS[r.paymentMethod]}
                      </TD>
                      <TD className="text-right tabular-nums font-medium whitespace-nowrap">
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
                    <p className="text-sm font-medium text-ink truncate">{it.itemName}</p>
                    <p className="text-xs text-ref text-ink-tertiary">
                      {it.itemCode}
                      {it.hsnCode ? ` · HSN ${it.hsnCode}` : ''}
                      {it.gstPercent ? ` · ${it.gstPercent}% GST` : ''}
                      {it.discountAmount ? ` · Disc ${formatMoney(it.discountAmount, currency, 2)}` : ''}
                    </p>
                  </TD>
                  <TD className="text-right tabular-nums text-sm font-medium whitespace-nowrap">
                    {formatQuantity(it.quantity)}
                  </TD>
                  <TD className="pl-4 text-sm text-ink-subtle uppercase whitespace-nowrap">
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

        {invoice.notes && (
          <div className="space-y-1 pt-2 border-t border-hairline/60">
            <p className="text-[12px] text-ink-tertiary">Notes</p>
            <p className="text-[13px] text-ink whitespace-pre-wrap">{invoice.notes}</p>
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
