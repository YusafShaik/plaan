import { useEffect, useState } from 'react'
import { CheckCircle2, Download, Edit, FileText, Trash2 } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentAttachmentsPanel } from '../../components/ui/DocumentAttachmentsPanel'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { financeService } from '../../services/financeService'
import { useAuth } from '../../hooks/useAuth'
import { confirmAction, toast } from '../../lib/feedback'
import { formatMoney, formatShortDate } from '../../lib/format'
import { PAYMENT_METHOD_LABELS } from './financeHelpers'
import type { Expense } from '../../types/finance'

export interface ExpenseDetailsModalProps {
  isOpen: boolean
  expense: Expense | null
  onClose: () => void
  onEdit?: (expense: Expense) => void
  onDeleted?: () => void
  onPosted?: (expense: Expense) => void
}

export function ExpenseDetailsModal({
  isOpen,
  expense,
  onClose,
  onEdit,
  onDeleted,
  onPosted,
}: ExpenseDetailsModalProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.resolve().then(() => setError(null))
  }, [isOpen, expense?.id])

  if (!isOpen || !expense) return null

  const isPosted = expense.status === 'POSTED'

  const handlePost = async () => {
    setIsProcessing(true)
    setError(null)
    try {
      const updated = await financeService.postExpense(expense.id)
      toast.success(`Expense ${updated.expenseNumber} posted`)
      onPosted?.(updated)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to post expense.')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDelete = async () => {
    const ok = await confirmAction({
      title: `Delete draft expense ${expense.expenseNumber}?`,
      description: 'This draft expense will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    setIsProcessing(true)
    setError(null)
    try {
      await financeService.deleteExpense(expense.id)
      toast.success(`Draft expense ${expense.expenseNumber} deleted`)
      onDeleted?.()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete expense.')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDownload = async () => {
    if (!expense.hasAttachment || !expense.attachmentFileName) return
    try {
      await financeService.downloadExpenseAttachment(expense.id, expense.attachmentFileName)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to download attachment.')
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="md">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary">Expense</span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="tabular-nums text-[22px] font-normal tracking-tight text-ink">
              {formatMoney(expense.amount, currency, 2)}
            </h2>
            <Badge variant={isPosted ? 'success' : 'neutral'} size="sm">
              {isPosted ? 'Posted' : 'Draft'}
            </Badge>
          </div>
          <p className="text-sm text-ink-subtle">
            <span className="font-medium text-ink">{expense.categoryName}</span>
            {' · '}
            <span className="tabular-nums">{expense.expenseNumber}</span>
          </p>

          {!isPosted && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isProcessing}
                onClick={() => {
                  onEdit?.(expense)
                  onClose()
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
                Post expense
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
            </div>
          )}
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px]">
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Expense date</span>
            <span className="tabular-nums text-ink">{formatShortDate(expense.expenseDate)}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Category</span>
            <span className="font-medium text-ink">{expense.categoryName}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Payment method</span>
            <span className="text-ink">{PAYMENT_METHOD_LABELS[expense.paymentMethod]}</span>
          </div>
          <div className="flex items-start justify-between py-2.5 gap-4">
            <span className="text-ink-subtle shrink-0">Description</span>
            <span className="font-medium text-ink text-right">{expense.description}</span>
          </div>
          {expense.paidTo && (
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Paid to</span>
              <span className="text-ink">{expense.paidTo}</span>
            </div>
          )}
          {expense.paymentReference && (
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Payment reference</span>
              <span className="tabular-nums text-ink">{expense.paymentReference}</span>
            </div>
          )}
        </div>

        {expense.hasAttachment && (
          <div className="space-y-2">
            <p className="text-[12px] text-ink-tertiary">Bill / receipt attachment</p>
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="flex w-full items-center gap-2 rounded-md border border-hairline bg-surface-1 px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2 transition-colors cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
              <span className="truncate">{expense.attachmentFileName || 'Download attachment'}</span>
              <Download className="h-3.5 w-3.5 ml-auto text-ink-subtle shrink-0" />
            </button>
          </div>
        )}

        {expense.notes && (
          <div className="space-y-1 pt-2 border-t border-hairline/60">
            <p className="text-[12px] text-ink-tertiary">Notes</p>
            <p className="text-[13px] text-ink whitespace-pre-wrap">{expense.notes}</p>
          </div>
        )}

        <DocumentAttachmentsPanel
          entityType="EXPENSE"
          entityId={expense.id}
          title="Supporting receipts"
        />
      </div>
    </Drawer>
  )
}
