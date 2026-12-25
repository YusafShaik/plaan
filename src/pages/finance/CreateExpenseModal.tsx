import { useState, useEffect, useRef, type FormEvent, type ChangeEvent } from 'react'
import { FileText, UploadCloud } from 'lucide-react'
import { FormDisclosure, Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input, ReadOnlyField } from '../../components/ui/Input'
import { fieldLabel } from '../../components/ui/fieldStyles'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { financeService } from '../../services/financeService'
import { documentService } from '../../services/documentService'
import { toast } from '../../lib/feedback'
import { getCurrencySymbol } from '../../lib/format'
import { useAuth } from '../../hooks/useAuth'
import { PAYMENT_METHOD_OPTIONS } from './financeHelpers'
import type {
  Expense,
  ExpenseCategory,
  ExpenseStatus,
  PaymentMethod,
  CreateExpensePayload,
  UpdateExpensePayload,
} from '../../types/finance'

export interface CreateExpenseModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  expenseToEdit?: Expense | null
}

export function CreateExpenseModal({
  isOpen,
  onClose,
  onSuccess,
  expenseToEdit,
}: CreateExpenseModalProps) {
  const isEditing = Boolean(expenseToEdit)
  const { organization } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [showPaymentDetails, setShowPaymentDetails] = useState(false)
  const [expenseNumber, setExpenseNumber] = useState('EXP-...')
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().split('T')[0])
  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const [categoryId, setCategoryId] = useState<number | ''>('')
  const [description, setDescription] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('BANK_TRANSFER')
  const [paidTo, setPaidTo] = useState('')
  const [paymentReference, setPaymentReference] = useState('')
  const [notes, setNotes] = useState('')
  const [attachmentFileName, setAttachmentFileName] = useState<string | undefined>()
  const [attachmentContentType, setAttachmentContentType] = useState<string | undefined>()
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null)
  const [attachmentSize, setAttachmentSize] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let mounted = true

    Promise.resolve().then(() => {
      if (!mounted) return
      setError(null)
      setShowPaymentDetails(false)
      setIsLoading(true)

      if (expenseToEdit) {
        setExpenseNumber(expenseToEdit.expenseNumber)
        setExpenseDate(expenseToEdit.expenseDate)
        setCategoryId(expenseToEdit.categoryId)
        setDescription(expenseToEdit.description)
        setAmountInput(String(expenseToEdit.amount))
        setPaymentMethod(expenseToEdit.paymentMethod)
        setPaidTo(expenseToEdit.paidTo || '')
        setPaymentReference(expenseToEdit.paymentReference || '')
        setNotes(expenseToEdit.notes || '')
        setAttachmentFileName(expenseToEdit.attachmentFileName)
        setAttachmentContentType(expenseToEdit.attachmentContentType)
        setAttachmentFile(null)
        setAttachmentSize(null)
        financeService
          .getExpenseCategories()
          .then((cats) => {
            if (mounted) setCategories(cats)
          })
          .catch((err: unknown) => {
            if (mounted) setError(err instanceof Error ? err.message : 'Failed to load categories.')
          })
          .finally(() => {
            if (mounted) setIsLoading(false)
          })
        return
      }

      setExpenseDate(new Date().toISOString().split('T')[0])
      setCategoryId('')
      setDescription('')
      setAmountInput('')
      setPaymentMethod('BANK_TRANSFER')
      setPaidTo('')
      setPaymentReference('')
      setNotes('')
      setAttachmentFileName(undefined)
      setAttachmentContentType(undefined)
      setAttachmentFile(null)
      setAttachmentSize(null)
      if (fileInputRef.current) fileInputRef.current.value = ''

      Promise.all([financeService.getNextExpenseNumber(), financeService.getExpenseCategories()])
        .then(([next, cats]) => {
          if (!mounted) return
          setExpenseNumber(next.nextCode)
          setCategories(cats)
          if (cats.length > 0) setCategoryId(cats[0].id)
        })
        .catch((err: unknown) => {
          if (!mounted) return
          setError(err instanceof Error ? err.message : 'Failed to initialize expense form.')
        })
        .finally(() => {
          if (mounted) setIsLoading(false)
        })
    })

    return () => {
      mounted = false
    }
  }, [isOpen, expenseToEdit])

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setAttachmentFileName(file.name)
    setAttachmentContentType(file.type)
    setAttachmentSize(file.size)
    setAttachmentFile(file)
  }

  const handleRemoveAttachment = () => {
    setAttachmentFileName(undefined)
    setAttachmentContentType(undefined)
    setAttachmentFile(null)
    setAttachmentSize(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSubmit = async (targetStatus: ExpenseStatus, e?: FormEvent) => {
    e?.preventDefault()
    setError(null)

    if (!categoryId) {
      setError('Expense category is required.')
      return
    }
    if (!description.trim()) {
      setError('Description is required.')
      return
    }
    const amount = Number(amountInput)
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Amount must be greater than zero.')
      return
    }

    setIsSubmitting(true)
    try {
      if (isEditing && expenseToEdit) {
        const payload: UpdateExpensePayload = {
          expenseDate,
          categoryId: Number(categoryId),
          description: description.trim(),
          amount,
          paymentMethod,
          paidTo: paidTo.trim() || undefined,
          paymentReference: paymentReference.trim() || undefined,
          attachmentFileName,
          attachmentContentType,
          notes: notes.trim() || undefined,
          status: targetStatus,
        }
        await financeService.updateExpense(expenseToEdit.id, payload)
        if (attachmentFile) {
          await documentService.upload('EXPENSE', expenseToEdit.id, attachmentFile, {
            drawingNumber: 'EXPENSE-ATT',
          })
        }
        toast.success(
          targetStatus === 'POSTED'
            ? `Expense ${expenseToEdit.expenseNumber} posted`
            : `Expense ${expenseToEdit.expenseNumber} updated`
        )
      } else {
        const payload: CreateExpensePayload = {
          expenseNumber: expenseNumber.startsWith('EXP-...') ? undefined : expenseNumber,
          expenseDate,
          categoryId: Number(categoryId),
          description: description.trim(),
          amount,
          paymentMethod,
          paidTo: paidTo.trim() || undefined,
          paymentReference: paymentReference.trim() || undefined,
          attachmentFileName,
          attachmentContentType,
          notes: notes.trim() || undefined,
          status: targetStatus,
        }
        const created = await financeService.createExpense(payload)
        if (attachmentFile) {
          await documentService.upload('EXPENSE', created.id, attachmentFile, {
            drawingNumber: 'EXPENSE-ATT',
          })
        }
        toast.success(
          targetStatus === 'POSTED'
            ? `Expense ${created.expenseNumber} posted`
            : `Expense ${created.expenseNumber} saved as draft`
        )
      }
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} focused busy={isSubmitting}>
      <form onSubmit={(e) => handleSubmit('DRAFT', e)} className="space-y-5 sm:space-y-6">
        <ModalHeader title={isEditing ? 'Edit expense' : 'Record expense'} />
        {error && <Alert variant="destructive">{error}</Alert>}

        <Input
          label="Description *"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          disabled={isLoading || isSubmitting}
        />

        <Input
          label="Amount *"
          type="number"
          min="0.01"
          step="0.01"
          placeholder="0.00"
          leftElement={getCurrencySymbol(organization?.baseCurrency)}
          className="tabular-nums"
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
          required
          disabled={isLoading || isSubmitting}
        />

        <Select
          label="Expense category *"
          value={categoryId ? String(categoryId) : ''}
          onChange={(v) => setCategoryId(v ? Number(v) : '')}
          disabled={isLoading || isSubmitting}
          placeholder="Select category..."
          options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
        />

        <div className="grid gap-3.5 sm:grid-cols-2">
          <DateField
            label="Expense date *"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
            disabled={isLoading || isSubmitting}
          />
          <Select
            label="Payment method *"
            value={paymentMethod}
            onChange={(v) => setPaymentMethod(v as PaymentMethod)}
            disabled={isLoading || isSubmitting}
            options={PAYMENT_METHOD_OPTIONS}
          />
        </div>

        <FormDisclosure
          label="Payment details and receipt"
          summary={attachmentFileName || expenseNumber}
          open={showPaymentDetails}
          onToggle={() => setShowPaymentDetails((open) => !open)}
        >
          <div className="grid gap-3.5 sm:grid-cols-2">
            <ReadOnlyField
              label="Expense number"
              value={expenseNumber}
              suffix={!isEditing ? 'Auto' : undefined}
              valueClassName="tabular-nums"
            />
            <Input
              label="Paid to"
              value={paidTo}
              onChange={(e) => setPaidTo(e.target.value)}
              disabled={isLoading || isSubmitting}
            />
            <Input
              label="Payment reference"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              disabled={isLoading || isSubmitting}
            />
            <Input
              label="Notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isLoading || isSubmitting}
            />
          </div>
          <div>
            <span className={fieldLabel}>Bill / receipt attachment</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/*"
              className="hidden"
              onChange={handleFileSelect}
            />
            {attachmentFileName ? (
              <div className="flex h-10 items-center justify-between gap-2 rounded-md border border-hairline bg-surface-2/60 px-3">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                  <span className="text-[13px] font-medium text-ink truncate">
                    {attachmentFileName}
                  </span>
                  {attachmentSize ? (
                    <span className="text-xs text-ink-tertiary shrink-0">
                      ({(attachmentSize / 1024).toFixed(0)} KB)
                    </span>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRemoveAttachment}
                  className="text-destructive hover:text-destructive shrink-0 h-7 px-2"
                >
                  Remove
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-10 w-full items-center justify-between rounded-md border border-dashed border-hairline bg-surface-1 px-3 text-left transition-colors hover:border-hairline-strong hover:bg-surface-2/40 cursor-pointer"
              >
                <span className="text-[13px] text-ink-tertiary truncate">
                  Upload PDF or image (optional)
                </span>
                <UploadCloud className="h-4 w-4 text-ink-subtle shrink-0" />
              </button>
            )}
          </div>
        </FormDisclosure>

        <ModalFooter>
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onClose}>
            Go back
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => void handleSubmit('DRAFT')}
          >
            Save draft
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={isSubmitting}
            onClick={() => void handleSubmit('POSTED')}
          >
            Post expense
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
