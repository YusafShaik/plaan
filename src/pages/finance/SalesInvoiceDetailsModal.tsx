import { useState } from 'react'
import { CheckCircle2, Download, Edit, QrCode, Trash2, Wallet, XCircle } from 'lucide-react'
import { Drawer, DrawerIconButton } from '../../components/ui/Drawer'
import { RecordFacts, RecordHero, RecordViews } from '../../components/ui/RecordDetails'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { InvoiceRecordActivity, InvoiceRecordItems } from './InvoiceRecordContent'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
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
  const canRecordReceipt = isPosted && invoice.outstandingAmount > 0
  const canIssueCreditNote = isPosted && invoice.outstandingAmount > 0
  const gstBreakdown = resolveGstBreakdown(invoice.taxAmount, orgGstin, invoice.customerTaxId)

  const handleDownloadPdf = async () => {
    await financeService.downloadSalesInvoicePdf(invoice.id, invoice.invoiceNumber)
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
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      width="lg"
      recordKey={invoice.id}
      title={`Sales invoice · ${invoice.invoiceNumber}`}
      headerActions={
        <DrawerIconButton onClick={() => void handleDownloadPdf()} disabled={isProcessing} title="Download PDF" aria-label="Download PDF">
          <Download aria-hidden className="size-4" />
        </DrawerIconButton>
      }
    >
      <div className="space-y-4">
        <RecordHero
          title={invoice.customerName}
          secondary={isMilestone ? 'Project milestone' : undefined}
          amount={{ label: 'Invoice total', value: formatMoney(invoice.totalAmount, currency) }}
          status={
            <div className="flex flex-wrap gap-1">
              <Badge variant={isPosted ? paymentMeta.variant : 'neutral'} size="sm">
                {isPosted ? paymentMeta.label : 'Draft'}
              </Badge>
              {isEinvoiceGenerated && activeInvoice.signedQrCode?.startsWith('SANDBOX-NOT-VALID-FOR-TAX|') && (
                <Badge variant="warning" size="sm">Sandbox IRN</Badge>
              )}
            </div>
          }
        />
        {isPosted && (
          <RecordFacts emphasized items={[
            { label: 'Received', value: formatMoney(invoice.receivedAmount, currency) },
            {
              label: 'Outstanding',
              value: formatMoney(invoice.outstandingAmount, currency),
              className: invoice.outstandingAmount > 0 ? 'text-warning' : undefined,
            },
          ]} />
        )}

        {canRecordReceipt && onRecordReceipt && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => onRecordReceipt(invoice)}
          >
            <Wallet className="h-3.5 w-3.5" />
            Record receipt
          </Button>
        )}

        <RecordViews
          key={invoice.id}
          label="Invoice details"
          views={[
            {
              id: 'overview',
              label: 'Overview',
              content: (
                <div className="space-y-4">
                  <RecordFacts items={[
                    { label: 'Invoice date', value: formatShortDate(invoice.invoiceDate) },
                    { label: 'Payment due', value: invoice.paymentDueDate ? formatShortDate(invoice.paymentDueDate) : 'Not set' },
                    ...(!isMilestone ? [
                      { label: 'Sales order', value: invoice.salesOrderNumber || '—' },
                      { label: 'Dispatch', value: invoice.dispatchNumber || '—' },
                    ] : []),
                  ]} />
                  <p className="border-t border-hairline pt-3 text-xs text-ink-subtle">
                    Subtotal {formatMoney(invoice.subtotal, currency)} · {formatGstBreakdownLine(gstBreakdown, (amount) => formatMoney(amount, currency))}
                  </p>
                  {(invoice.billingAddress || invoice.shippingAddress || invoice.notes) && (
                    <details className="rounded-lg border border-hairline px-3.5 py-2.5">
                      <summary className="cursor-pointer text-sm font-medium text-ink">Addresses and notes</summary>
                      <dl className="mt-3 space-y-3 text-sm">
                        {[
                          { label: 'Billing address', value: invoice.billingAddress },
                          { label: 'Shipping address', value: invoice.shippingAddress },
                          { label: 'Notes', value: invoice.notes },
                        ].filter(({ value }) => value).map(({ label, value }) => (
                          <div key={label}>
                            <dt className="text-xs text-ink-subtle">{label}</dt>
                            <dd className="mt-0.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}
                  <div className="flex flex-wrap gap-2 empty:hidden">
                    {!isPosted && (onEdit || onPost || onDelete) && (
                      <>
                        {!isMilestone && onEdit && <Button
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
                        {onPost && (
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
                        )}
                        {!isMilestone && onDelete && <Button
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
                  </div>
                </div>
              ),
            },
            {
              id: 'items',
              label: 'Line items',
              count: invoice.items.length,
              content: <InvoiceRecordItems items={invoice.items} currency={currency} />,
            },
            ...(isPosted ? [{
              id: 'activity',
              label: 'Receipts',
              count: receiptHistory.length,
              content: <InvoiceRecordActivity
                entries={receiptHistory.map((entry) => ({
                  id: entry.id,
                  reference: entry.receiptNumber,
                  date: entry.receiptDate,
                  method: PAYMENT_METHOD_LABELS[entry.paymentMethod],
                  amount: entry.amount,
                }))}
                currency={currency}
                emptyMessage="No receipts recorded yet."
              />,
            }] : []),
          ]}
        />
      </div>
    </Drawer>
  )
}
