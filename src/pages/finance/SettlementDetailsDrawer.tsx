import { useEffect, useState } from 'react'
import { CheckCircle2, Download, Edit, Trash2 } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentPreviewModal } from '../../components/ui/DocumentPreviewModal'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { RefCode } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { toSettlementPreview } from '../../lib/documentPreviews'
import { confirmAction, toast } from '../../lib/feedback'
import { formatMoney, formatShortDate } from '../../lib/format'
import { PAYMENT_METHOD_LABELS } from './financeHelpers'
import type { PaymentMethod } from '../../types/finance'

export interface SettlementDetailData {
  id: number
  number: string
  date: string
  invoiceNumber: string
  partyName: string
  paymentMethod?: PaymentMethod
  paymentReference?: string
  invoiceTotal: number
  amount: number
  outstandingAmount: number
  notes?: string
  status: 'DRAFT' | 'POSTED'
}

export interface SettlementDetailsDrawerProps {
  isOpen: boolean
  record: SettlementDetailData | null
  kind: 'receipt' | 'payment' | 'credit-note'
  dateLabel: string
  invoiceLabel: string
  amountLabel: string
  outstandingLabel: string
  postButtonLabel: string
  deleteConfirmTitle: string
  deleteConfirmDescription: string
  onClose: () => void
  onEdit: () => void
  onPost: (id: number) => Promise<void>
  onDelete: (id: number) => Promise<void>
  onDownloadPdf?: (id: number, number: string) => Promise<void>
}

export function SettlementDetailsDrawer({
  isOpen,
  record,
  kind,
  dateLabel,
  invoiceLabel,
  amountLabel,
  outstandingLabel,
  postButtonLabel,
  deleteConfirmTitle,
  deleteConfirmDescription,
  onClose,
  onEdit,
  onPost,
  onDelete,
  onDownloadPdf,
}: SettlementDetailsDrawerProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency
  const [isProcessing, setIsProcessing] = useState(false)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.resolve().then(() => setError(null))
  }, [isOpen, record?.id])

  if (!isOpen || !record) return null

  const isPosted = record.status === 'POSTED'

  const handlePost = async () => {
    setIsProcessing(true)
    setError(null)
    try {
      await onPost(record.id)
      toast.success(`${record.number} posted`)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to post record.')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDelete = async () => {
    const ok = await confirmAction({
      title: deleteConfirmTitle,
      description: deleteConfirmDescription,
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    setIsProcessing(true)
    setError(null)
    try {
      await onDelete(record.id)
      toast.success(`Draft ${record.number} deleted`)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete draft.')
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="md">
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="tabular-nums text-xl font-semibold tracking-[-0.4px] text-ink">
                {record.number}
              </h2>
              <Badge variant={isPosted ? 'success' : 'neutral'}>
                {isPosted ? 'Posted' : 'Draft'}
              </Badge>
            </div>
            <p className="mt-1 text-sm font-medium text-ink">
              {record.partyName} ·{' '}
              <span className="tabular-nums">{formatMoney(record.amount, currency, 2)}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isPosted && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => {
                    onClose()
                    onEdit()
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
                  {postButtonLabel}
                </Button>
              </>
            )}
            {onDownloadPdf && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isProcessing}
                title="Preview Document & Download PDF"
                onClick={() => setIsPreviewOpen(true)}
              >
                <Download className="h-3.5 w-3.5 text-ink-subtle" />
                PDF
              </Button>
            )}
            <DrawerCloseButton onClick={onClose} />
          </div>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-2 gap-3 rounded-md border border-hairline bg-surface-2 p-3.5 text-xs">
          <div>
            <span className="text-ink-subtle">{dateLabel}</span>
            <p className="mt-1 font-medium tabular-nums text-ink">
              {formatShortDate(record.date)}
            </p>
          </div>
          <div>
            <span className="text-ink-subtle">{invoiceLabel}</span>
            <p className="mt-1">
              <RefCode>{record.invoiceNumber}</RefCode>
            </p>
          </div>
          {record.paymentMethod && (
            <div>
              <span className="text-ink-subtle">Method</span>
              <p className="mt-1 font-medium text-ink">
                {PAYMENT_METHOD_LABELS[record.paymentMethod]}
              </p>
            </div>
          )}
          {record.paymentMethod && (
            <div>
              <span className="text-ink-subtle">Reference</span>
              <p className="mt-1 font-medium tabular-nums text-ink">
                {record.paymentReference || '—'}
              </p>
            </div>
          )}
        </div>

        <div className="rounded-md border border-hairline bg-surface-2 p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-ink-subtle">Invoice total</span>
            <span className="font-medium tabular-nums text-ink">
              {formatMoney(record.invoiceTotal, currency, 2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-subtle">{amountLabel}</span>
            <span className="font-semibold tabular-nums text-ink">
              {formatMoney(record.amount, currency, 2)}
            </span>
          </div>
          <div className="border-t border-hairline pt-2 flex justify-between">
            <span className="text-ink-subtle">
              {isPosted ? `${outstandingLabel} (after)` : outstandingLabel}
            </span>
            <span className="font-semibold tabular-nums text-ink">
              {formatMoney(record.outstandingAmount, currency, 2)}
            </span>
          </div>
        </div>

        {record.notes && (
          <div className="rounded-md border border-hairline bg-surface-2 p-3.5">
            <p className="text-xs font-medium text-ink-subtle mb-1">Notes</p>
            <p className="text-sm text-ink whitespace-pre-wrap">{record.notes}</p>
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
          isPreviewOpen && onDownloadPdf && (kind === 'receipt' || kind === 'payment')
            ? toSettlementPreview({
                ...record,
                kind,
                paymentMethodLabel: record.paymentMethod
                  ? PAYMENT_METHOD_LABELS[record.paymentMethod]
                  : '—',
                orgName: organization?.name || 'Plaan',
                currency,
                onDownloadPdf: () => onDownloadPdf(record.id, record.number),
              })
            : null
        }
        onClose={() => setIsPreviewOpen(false)}
      />
    </Drawer>
  )
}
