import { useEffect, useState } from 'react'
import { CheckCircle2, Download, Edit, Trash2 } from 'lucide-react'
import { Drawer, DrawerIconButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { RecordFacts, RecordHero } from '../../components/ui/RecordDetails'
import { useAuth } from '../../hooks/useAuth'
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

  const title = { receipt: 'Customer receipt', payment: 'Supplier payment', 'credit-note': 'Credit note' }[kind]

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      width="md"
      recordKey={record.id}
      title={`${title} · ${record.number}`}
      headerActions={onDownloadPdf && (
        <DrawerIconButton
          disabled={isProcessing}
          onClick={() => void onDownloadPdf(record.id, record.number)}
          title="Download PDF"
          aria-label="Download PDF"
        >
          <Download aria-hidden className="size-4" />
        </DrawerIconButton>
      )}
    >
      <div className="space-y-4">
        <RecordHero
          title={record.partyName}
          amount={{ label: amountLabel, value: formatMoney(record.amount, currency) }}
          status={<Badge variant={isPosted ? 'success' : 'neutral'} size="sm">{isPosted ? 'Posted' : 'Draft'}</Badge>}
        />
        <RecordFacts emphasized items={[
          { label: 'Invoice total', value: formatMoney(record.invoiceTotal, currency) },
          { label: isPosted ? `${outstandingLabel} (after)` : outstandingLabel, value: formatMoney(record.outstandingAmount, currency) },
        ]} />
        {error && <Alert variant="destructive">{error}</Alert>}
        <RecordFacts items={[
          { label: dateLabel, value: formatShortDate(record.date) },
          { label: invoiceLabel, value: record.invoiceNumber },
          ...(record.paymentMethod ? [
            { label: 'Method', value: PAYMENT_METHOD_LABELS[record.paymentMethod] },
            { label: 'Reference', value: record.paymentReference || '—' },
          ] : []),
        ]} />

        <div className="flex flex-wrap items-center gap-2 empty:hidden">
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
        </div>

        {record.notes && (
          <div className="space-y-1 pt-2 border-t border-hairline/60">
            <p className="text-[12px] text-ink-tertiary">Notes</p>
            <p className="text-[13px] text-ink whitespace-pre-wrap">{record.notes}</p>
          </div>
        )}
      </div>
    </Drawer>
  )
}
