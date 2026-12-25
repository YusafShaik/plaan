import { useState } from 'react'
import {
  CheckCircle2,
  Download,
  Edit,
  FileText,
  Trash2,
  Wallet,
} from 'lucide-react'
import { Drawer, DrawerIconButton } from '../../components/ui/Drawer'
import { DocumentAttachmentsPanel } from '../../components/ui/DocumentAttachmentsPanel'
import { RecordFacts, RecordHero, RecordViews } from '../../components/ui/RecordDetails'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { InvoiceRecordActivity, InvoiceRecordItems } from './InvoiceRecordContent'
import { financeService } from '../../services/financeService'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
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

  if (!isOpen || !invoice) return null

  const isPosted = invoice.status === 'POSTED'
  const paymentMeta = getPaymentStatusMeta(invoice.paymentStatus)
  const paymentHistory = invoice.paymentHistory || []
  const canRecordPayment = isPosted && invoice.outstandingAmount > 0
  const gstBreakdown = resolveGstBreakdown(invoice.taxAmount, orgGstin, invoice.supplierTaxId)

  const handleDownloadPdf = async () => {
    await financeService.downloadPdf(invoice.id, invoice.invoiceNumber)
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
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      width="lg"
      recordKey={invoice.id}
      title={`Purchase invoice · ${invoice.invoiceNumber}`}
      headerActions={
        <DrawerIconButton onClick={() => void handleDownloadPdf()} disabled={isProcessing} title="Download PDF" aria-label="Download PDF">
          <Download aria-hidden className="size-4" />
        </DrawerIconButton>
      }
    >
      <div className="space-y-4">
        <RecordHero
          title={invoice.supplierName}
          amount={{ label: 'Invoice total', value: formatMoney(invoice.totalAmount, currency) }}
          status={
            <div className="flex flex-wrap gap-1">
              <Badge variant={isPosted ? paymentMeta.variant : 'neutral'} size="sm">
                {isPosted ? paymentMeta.label : 'Draft'}
              </Badge>
            </div>
          }
        />
        {isPosted && (
          <RecordFacts emphasized items={[
            { label: 'Paid', value: formatMoney(invoice.paidAmount, currency) },
            {
              label: 'Outstanding',
              value: formatMoney(invoice.outstandingAmount, currency),
              className: invoice.outstandingAmount > 0 ? 'text-warning' : undefined,
            },
          ]} />
        )}

        {canRecordPayment && onRecordPayment && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => onRecordPayment(invoice)}
          >
            <Wallet className="h-3.5 w-3.5" />
            Record payment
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
                    { label: 'Supplier bill no.', value: invoice.supplierInvoiceNumber || '—' },
                    { label: 'Goods receipt', value: invoice.grnNumber || '—' },
                    { label: 'Purchase order', value: invoice.poNumber || '—' },
                  ]} />
                  <p className="border-t border-hairline pt-3 text-xs text-ink-subtle">
                    Subtotal {formatMoney(invoice.subtotal, currency)} · {formatGstBreakdownLine(gstBreakdown, (amount) => formatMoney(amount, currency))}
                  </p>
                  {invoice.notes && (
                    <details className="rounded-lg border border-hairline px-3.5 py-2.5">
                      <summary className="cursor-pointer text-sm font-medium text-ink">Notes</summary>
                      <p className="mt-2 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{invoice.notes}</p>
                    </details>
                  )}
                  <div className="flex flex-wrap gap-2 empty:hidden">
                    {!isPosted && (onEdit || onPost || onDelete) && (
                      <>
                        {onEdit && (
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
                        )}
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
                        {onDelete && (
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
                        )}
                      </>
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
              label: 'Payments',
              count: paymentHistory.length,
              content: <InvoiceRecordActivity
                entries={paymentHistory.map((entry) => ({
                  id: entry.id,
                  reference: entry.paymentNumber,
                  date: entry.paymentDate,
                  method: PAYMENT_METHOD_LABELS[entry.paymentMethod],
                  amount: entry.amount,
                }))}
                currency={currency}
                emptyMessage="No payments recorded yet."
              />,
            }] : []),
            {
              id: 'documents',
              label: 'Documents',
              content: (
                <div className="space-y-4">
                  {invoice.hasAttachment && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void financeService.downloadAttachment(invoice.id, invoice.attachmentFileName)}
                      title={invoice.attachmentFileName}
                      className="max-w-full justify-start"
                    >
                      <FileText className="size-3.5 shrink-0" />
                      <span className="min-w-0 truncate">{invoice.attachmentFileName || 'Download supplier invoice'}</span>
                      <Download className="size-3.5 shrink-0" />
                    </Button>
                  )}
                  <DocumentAttachmentsPanel
                    entityType="PURCHASE_INVOICE"
                    entityId={invoice.id}
                    title="Stored documents"
                  />
                </div>
              ),
            },
          ]}
        />
      </div>
    </Drawer>
  )
}
