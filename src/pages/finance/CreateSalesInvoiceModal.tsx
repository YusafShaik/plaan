import { useState, useEffect, useMemo, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input, ReadOnlyField, Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { financeService } from '../../services/financeService'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { computeLineTaxPreview, formatGstBreakdownLine, resolveGstBreakdown, resolveGstMode } from '../../lib/tax'
import type {
  SalesInvoice,
  SalesInvoiceStatus,
  EligibleDispatch,
  CreateSalesInvoicePayload,
  UpdateSalesInvoicePayload,
} from '../../types/finance'

export interface CreateSalesInvoiceModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  invoiceToEdit?: SalesInvoice | null
}

interface ItemFormRow {
  dispatchOrderItemId: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  hsnCode?: string | null
  quantity: number
  unitPrice: number
  discountPercent: number
  gstPercent: number
  lineAmount: number
}

function getInitials(name?: string | null): string {
  if (!name) return 'CS'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function CreateSalesInvoiceModal({
  isOpen,
  onClose,
  onSuccess,
  invoiceToEdit,
}: CreateSalesInvoiceModalProps) {
  const { organization, orgConfig } = useAuth()
  const currency = organization?.baseCurrency
  const isEditing = Boolean(invoiceToEdit)
  const taxEnabled = orgConfig?.workspaceSettings?.taxEnabled ?? false
  const defaultGstPercent = orgConfig?.workspaceSettings?.defaultGstPercent ?? null
  const orgGstin = orgConfig?.workspaceSettings?.gstin ?? null

  const [invoiceNumber, setInvoiceNumber] = useState('SI-...')
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().split('T')[0])
  const [paymentDueDate, setPaymentDueDate] = useState('')
  const [selectedDispatchId, setSelectedDispatchId] = useState<number | ''>('')
  const [eligibleDispatches, setEligibleDispatches] = useState<EligibleDispatch[]>([])
  const [selectedDispatch, setSelectedDispatch] = useState<EligibleDispatch | null>(null)
  const [changingDispatch, setChangingDispatch] = useState(false)
  const [formItems, setFormItems] = useState<ItemFormRow[]>([])
  const [taxAmountInput, setTaxAmountInput] = useState<string>('')
  const [taxManual, setTaxManual] = useState(false)
  const [notes, setNotes] = useState('')

  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [isOpen, isSubmitting, onClose])

  useEffect(() => {
    if (!isOpen) return
    let isMounted = true

    Promise.resolve().then(() => {
      if (!isMounted) return
      setError(null)
      setIsLoading(true)
      setChangingDispatch(false)

      if (invoiceToEdit) {
        const { dispatchOrderId, dispatchNumber, salesOrderId, salesOrderNumber } = invoiceToEdit
        if (dispatchOrderId == null || dispatchNumber == null || salesOrderId == null || salesOrderNumber == null) {
          setError('This invoice is managed by the project billing schedule.')
          setIsLoading(false)
          return
        }
        setInvoiceNumber(invoiceToEdit.invoiceNumber)
        setInvoiceDate(invoiceToEdit.invoiceDate)
        setPaymentDueDate(invoiceToEdit.paymentDueDate || '')
        setSelectedDispatchId(dispatchOrderId)
        setSelectedDispatch({
          id: dispatchOrderId,
          dispatchNumber,
          salesOrderId,
          salesOrderNumber,
          customerId: invoiceToEdit.customerId,
          customerCode: invoiceToEdit.customerCode,
          customerName: invoiceToEdit.customerName,
          customerTaxId: invoiceToEdit.customerTaxId,
          billingAddress: invoiceToEdit.billingAddress,
          shippingAddress: invoiceToEdit.shippingAddress,
          warehouseId: 0,
          warehouseCode: '',
          warehouseName: '',
          dispatchDate: '',
          items: [],
        })
        setFormItems(
          invoiceToEdit.items.flatMap((it) => it.dispatchOrderItemId == null || it.itemId == null ? [] : [{
            dispatchOrderItemId: it.dispatchOrderItemId,
            itemId: it.itemId,
            itemCode: it.itemCode,
            itemName: it.itemName,
            unitOfMeasure: it.unitOfMeasure,
            hsnCode: it.hsnCode,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            discountPercent: it.discountPercent ?? 0,
            gstPercent: it.gstPercent ?? 0,
            lineAmount: it.lineAmount,
          }])
        )
        setTaxAmountInput(invoiceToEdit.taxAmount ? String(invoiceToEdit.taxAmount) : '')
        setTaxManual(true)
        setNotes(invoiceToEdit.notes || '')
        setIsLoading(false)
      } else {
        setInvoiceDate(new Date().toISOString().split('T')[0])
        setPaymentDueDate('')
        setSelectedDispatchId('')
        setSelectedDispatch(null)
        setFormItems([])
        setTaxAmountInput('')
        setTaxManual(false)
        setNotes('')

        Promise.all([
          financeService.getNextSalesInvoiceNumber(),
          financeService.getEligibleDispatches(),
        ])
          .then(([nextNumRes, eligibleRes]) => {
            if (!isMounted) return
            setInvoiceNumber(nextNumRes.nextCode)
            setEligibleDispatches(eligibleRes)
          })
          .catch((err: unknown) => {
            if (!isMounted) return
            setError(err instanceof Error ? err.message : 'Failed to initialize invoice form.')
          })
          .finally(() => {
            if (isMounted) setIsLoading(false)
          })
      }
    })

    return () => {
      isMounted = false
    }
  }, [isOpen, invoiceToEdit])

  const handleSelectDispatch = (dispatchIdStr: string) => {
    const dispatchId = Number(dispatchIdStr)
    setSelectedDispatchId(dispatchId || '')
    setError(null)

    const match = eligibleDispatches.find((d) => d.id === dispatchId)
    if (match) {
      setSelectedDispatch(match)
      setChangingDispatch(false)
      setFormItems(
        match.items.map((item) => ({
          dispatchOrderItemId: item.dispatchOrderItemId,
          itemId: item.itemId,
          itemCode: item.itemCode,
          itemName: item.itemName,
          unitOfMeasure: item.unitOfMeasure,
          hsnCode: item.hsnCode,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discountPercent: item.discountPercent ?? 0,
          gstPercent: item.gstPercent ?? (defaultGstPercent != null ? Number(defaultGstPercent) : 0),
          lineAmount: item.lineAmount,
        }))
      )
    } else {
      setSelectedDispatch(null)
      setFormItems([])
    }
  }

  const gstModePreview = useMemo(
    () => resolveGstMode(orgGstin, selectedDispatch?.customerTaxId),
    [orgGstin, selectedDispatch?.customerTaxId]
  )

  const lineTaxPreviews = useMemo(
    () =>
      formItems.map((item) =>
        computeLineTaxPreview({
          hsnCode: item.hsnCode,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discountPercent: item.discountPercent,
          gstPercent: item.gstPercent,
          mode: gstModePreview,
        })
      ),
    [formItems, gstModePreview]
  )

  const subtotal = useMemo(
    () => Number(lineTaxPreviews.reduce((sum, p) => sum + p.taxableAmount, 0).toFixed(2)),
    [lineTaxPreviews]
  )

  const computedLineTaxTotal = useMemo(
    () => Number(lineTaxPreviews.reduce((sum, p) => sum + p.taxAmount, 0).toFixed(2)),
    [lineTaxPreviews]
  )

  useEffect(() => {
    if (taxManual) return
    const timer = window.setTimeout(() => {
      if (computedLineTaxTotal > 0) {
        setTaxAmountInput(String(computedLineTaxTotal))
      } else if (taxEnabled && defaultGstPercent != null) {
        const fallback = Number(((subtotal * Number(defaultGstPercent)) / 100).toFixed(2))
        setTaxAmountInput(fallback > 0 ? String(fallback) : '')
      } else {
        setTaxAmountInput('')
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [computedLineTaxTotal, subtotal, taxEnabled, taxManual, defaultGstPercent])

  const parsedTax = useMemo(() => {
    if (!taxEnabled) return 0
    const val = Number(taxAmountInput)
    return Number.isFinite(val) && val >= 0 ? val : 0
  }, [taxAmountInput, taxEnabled])

  const invoiceTotal = useMemo(() => {
    return Number((subtotal + parsedTax).toFixed(2))
  }, [subtotal, parsedTax])

  const gstBreakdown = useMemo(
    () => resolveGstBreakdown(parsedTax, orgGstin, selectedDispatch?.customerTaxId),
    [parsedTax, orgGstin, selectedDispatch?.customerTaxId]
  )

  const handleSubmit = async (targetStatus: SalesInvoiceStatus, e?: FormEvent) => {
    e?.preventDefault()
    setError(null)

    if (!selectedDispatchId) {
      setError('Please select a posted dispatch.')
      return
    }
    if (formItems.length === 0) {
      setError('Invoice must contain at least one line item.')
      return
    }
    if (parsedTax < 0) {
      setError('Tax amount cannot be negative.')
      return
    }

    setIsSubmitting(true)
    try {
      if (isEditing && invoiceToEdit) {
        const payload: UpdateSalesInvoicePayload = {
          invoiceDate,
          paymentDueDate: paymentDueDate || undefined,
          taxAmount: parsedTax,
          notes: notes.trim() || undefined,
          status: targetStatus,
        }
        await financeService.updateSalesInvoice(invoiceToEdit.id, payload)
        toast.success(
          targetStatus === 'POSTED'
            ? `Invoice ${invoiceToEdit.invoiceNumber} posted`
            : `Invoice ${invoiceToEdit.invoiceNumber} updated`
        )
      } else {
        const payload: CreateSalesInvoicePayload = {
          invoiceNumber: invoiceNumber.startsWith('SI-...') ? undefined : invoiceNumber,
          invoiceDate,
          paymentDueDate: paymentDueDate || undefined,
          dispatchOrderId: Number(selectedDispatchId),
          taxAmount: parsedTax,
          notes: notes.trim() || undefined,
          status: targetStatus,
        }
        const created = await financeService.createSalesInvoice(payload)
        toast.success(
          targetStatus === 'POSTED'
            ? `Invoice ${created.invoiceNumber} posted`
            : `Invoice ${created.invoiceNumber} saved as draft`
        )
      }

      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save sales invoice.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  const billAddress = selectedDispatch?.billingAddress || selectedDispatch?.shippingAddress

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-6">
      <div
        className="fixed inset-0 bg-ink/[0.16] backdrop-blur-[8px] animate-mercury-overlay"
        onClick={() => !isSubmitting && onClose()}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? `Edit ${invoiceNumber}` : 'Create sales invoice'}
        className="relative z-10 flex flex-col lg:flex-row w-full max-w-[1040px] max-h-[88vh] rounded-2xl border border-hairline bg-surface-1 text-ink shadow-panel overflow-hidden animate-mercury-modal"
      >
        {/* Left pane — form */}
        <div className="flex flex-1 flex-col min-h-0 bg-surface-1 lg:w-[56%]">
          <div className="flex items-center justify-between px-6 pt-5 lg:hidden">
            <span className="text-[13px] text-ink-tertiary tabular-nums">{invoiceNumber}</span>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[1.6]" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 sm:py-8">
            <form onSubmit={(e) => handleSubmit('DRAFT', e)} className="mx-auto w-full max-w-[520px] space-y-5">
              <h2 className="text-[22px] leading-[1.25] font-normal tracking-[-0.02em] text-ink">
                {isEditing ? `Edit ${invoiceNumber}` : 'Create sales invoice'}
              </h2>

              {error && <Alert variant="destructive">{error}</Alert>}

              {/* Customer / Dispatch card (Mercury recipient summary pattern) */}
              <div className="space-y-1.5">
                <p className="text-[12px] font-normal text-ink-subtle">
                  {selectedDispatch ? 'Creating invoice for' : 'Dispatch order *'}
                </p>
                {selectedDispatch && !changingDispatch ? (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-1 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[12px] font-medium text-primary">
                        {getInitials(selectedDispatch.customerName)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-ink">
                          {selectedDispatch.customerName}
                        </p>
                        <p className="truncate text-[12px] text-ink-tertiary tabular-nums">
                          {selectedDispatch.dispatchNumber} · {selectedDispatch.salesOrderNumber}
                        </p>
                      </div>
                    </div>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => setChangingDispatch(true)}
                        disabled={isLoading || isSubmitting}
                        className="text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer shrink-0"
                      >
                        Change
                      </button>
                    )}
                  </div>
                ) : (
                  <Select
                    value={selectedDispatchId ? String(selectedDispatchId) : ''}
                    onChange={handleSelectDispatch}
                    disabled={isLoading || isSubmitting || isEditing}
                    placeholder="Select posted dispatch"
                    options={eligibleDispatches.map((d) => ({
                      value: String(d.id),
                      label: `${d.customerName} · ${d.dispatchNumber}`,
                      meta: d.salesOrderNumber,
                    }))}
                  />
                )}
              </div>

              {/* Invoice details */}
              <div className="space-y-3.5">
                <p className="text-[13.5px] font-medium text-ink">Invoice details</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ReadOnlyField
                    label="Invoice number"
                    value={invoiceNumber}
                    suffix={!isEditing ? 'Auto' : undefined}
                    valueClassName="tabular-nums"
                  />
                  <DateField
                    label="Invoice date *"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    required
                    disabled={isLoading || isSubmitting}
                  />
                  <DateField
                    label="Payment due date"
                    value={paymentDueDate}
                    onChange={(e) => setPaymentDueDate(e.target.value)}
                    disabled={isLoading || isSubmitting}
                  />
                  <ReadOnlyField
                    label="Sales order"
                    value={selectedDispatch?.salesOrderNumber || '—'}
                    muted={!selectedDispatch?.salesOrderNumber}
                    valueClassName="tabular-nums"
                  />
                </div>
              </div>

              {/* Borderless line items */}
              <div className="space-y-3">
                <div className="grid grid-cols-[1fr_56px_88px_92px] gap-2 text-[12px] font-normal text-ink-tertiary border-b border-hairline/70 pb-1.5">
                  <span>Item</span>
                  <span className="text-right">Qty</span>
                  <span className="text-right">Unit price</span>
                  <span className="text-right">Amount</span>
                </div>

                {formItems.length === 0 ? (
                  <p className="py-5 text-center text-[13px] text-ink-tertiary border-b border-hairline/70">
                    Select a dispatch above to load dispatched items.
                  </p>
                ) : (
                  <div className="divide-y divide-hairline/60 border-b border-hairline/70">
                    {formItems.map((item, idx) => {
                      const lp = lineTaxPreviews[idx]
                      return (
                        <div
                          key={item.dispatchOrderItemId}
                          className="grid grid-cols-[1fr_56px_88px_92px] items-center gap-2 py-2.5 text-[13px]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">{item.itemName}</p>
                            <p className="text-[11.5px] text-ink-tertiary">
                              {item.itemCode} · {item.unitOfMeasure}
                              {item.hsnCode ? ` · HSN ${item.hsnCode}` : ''}
                              {item.discountPercent > 0 ? ` · ${item.discountPercent}% disc` : ''}
                              {item.gstPercent > 0 ? ` · ${item.gstPercent}% GST` : ''}
                            </p>
                          </div>
                          <span className="text-right tabular-nums text-ink-subtle">
                            {formatQuantity(item.quantity)}
                          </span>
                          <span className="text-right tabular-nums text-ink-subtle">
                            {formatMoney(item.unitPrice, currency, 2)}
                          </span>
                          <span className="text-right tabular-nums font-medium text-ink">
                            {formatMoney(lp ? lp.lineTotal : item.lineAmount, currency, 2)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}

                <div className="space-y-2 pt-1 text-[13px]">
                  <div className="flex items-center justify-between text-ink-subtle">
                    <span>Subtotal</span>
                    <span className="tabular-nums text-ink">
                      {formatMoney(subtotal, currency, 2)}
                    </span>
                  </div>

                  {taxEnabled && (
                    <div className="flex items-center justify-between gap-4 text-ink-subtle">
                      <span className="truncate">
                        {defaultGstPercent != null ? `Tax (${Number(defaultGstPercent)}%)` : 'Tax'}
                        {gstBreakdown.mode !== 'UNKNOWN'
                          ? ` · ${formatGstBreakdownLine(gstBreakdown, (n) => formatMoney(n, currency, 2))}`
                          : ''}
                      </span>
                      <Input
                        dense
                        type="number"
                        min="0"
                        step="0.01"
                        value={taxAmountInput}
                        onChange={(e) => {
                          setTaxManual(true)
                          setTaxAmountInput(e.target.value)
                        }}
                        className="w-28 [&_input]:text-right [&_input]:tabular-nums"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t border-hairline pt-3">
                    <span className="text-[14px] font-medium text-ink">Total</span>
                    <span className="text-[18px] font-medium tabular-nums text-ink">
                      {formatMoney(invoiceTotal, currency, 2)}
                    </span>
                  </div>
                </div>
              </div>

              <Textarea
                label="Notes (optional)"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={isLoading || isSubmitting}
              />
            </form>
          </div>

          <div className="border-t border-hairline/70 bg-surface-1 px-6 sm:px-8 py-4">
            <div className="mx-auto flex max-w-[520px] items-center justify-between gap-2">
              <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onClose}>
                Cancel
              </Button>
              <div className="flex items-center gap-2">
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
                  Post invoice
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Right pane — Live Mercury Invoice Sheet Preview */}
        <div className="hidden lg:flex lg:w-[44%] flex-col bg-surface-2 p-6 overflow-y-auto border-l border-hairline/60">
          <div className="flex justify-end pb-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-subtle hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[1.6]" />
            </button>
          </div>

          <div className="mx-auto w-full rounded-xl border border-hairline bg-surface-1 p-7 shadow-xs space-y-6">
            <h3 className="text-[24px] leading-tight font-normal tracking-[-0.02em] text-ink">
              Invoice
            </h3>

            <div className="grid grid-cols-3 gap-4 text-[11.5px] leading-relaxed">
              <div>
                <p className="text-ink-tertiary mb-1">From</p>
                <p className="font-medium text-ink">{organization?.name || 'Plaan'}</p>
                {orgGstin && <p className="text-ink-subtle mt-0.5 tabular-nums">{orgGstin}</p>}
              </div>
              <div>
                <p className="text-ink-tertiary mb-1">To</p>
                <p className="font-medium text-ink">
                  {selectedDispatch?.customerName || 'Select customer'}
                </p>
                {billAddress && (
                  <p className="text-ink-subtle mt-0.5 whitespace-pre-line">{billAddress}</p>
                )}
              </div>
              <div className="space-y-1">
                <p className="text-ink-tertiary mb-1">Details</p>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">Invoice no.</span>
                  <span className="tabular-nums text-ink">{invoiceNumber}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">Issued</span>
                  <span className="tabular-nums text-ink">
                    {invoiceDate ? formatShortDate(invoiceDate) : '—'}
                  </span>
                </div>
                {paymentDueDate && (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-tertiary">Due</span>
                    <span className="tabular-nums text-ink">
                      {formatShortDate(paymentDueDate)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-hairline pt-4">
              <div className="grid grid-cols-[1fr_44px_76px_80px] gap-2 pb-2 text-[11px] text-ink-tertiary border-b border-hairline/70">
                <span>Item</span>
                <span className="text-right">Qty</span>
                <span className="text-right">Unit price</span>
                <span className="text-right">Total</span>
              </div>
              <div className="divide-y divide-hairline/60">
                {formItems.length === 0 ? (
                  <p className="py-5 text-center text-[12px] text-ink-tertiary">
                    No line items yet
                  </p>
                ) : (
                  formItems.map((row) => (
                    <div
                      key={row.dispatchOrderItemId}
                      className="grid grid-cols-[1fr_44px_76px_80px] gap-2 py-2.5 text-[12px] text-ink"
                    >
                      <span className="truncate font-medium text-ink">{row.itemName}</span>
                      <span className="text-right tabular-nums text-ink-subtle">
                        {formatQuantity(row.quantity)}
                      </span>
                      <span className="text-right tabular-nums text-ink-subtle">
                        {formatMoney(row.unitPrice, currency, 2)}
                      </span>
                      <span className="text-right tabular-nums font-medium text-ink">
                        {formatMoney(row.lineAmount, currency, 2)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-3 space-y-1.5 border-t border-hairline pt-3 text-[12px]">
                <div className="flex items-center justify-between text-ink-subtle">
                  <span>Subtotal</span>
                  <span className="tabular-nums text-ink">
                    {formatMoney(subtotal, currency, 2)}
                  </span>
                </div>
                {taxEnabled && (
                  <div className="flex items-center justify-between text-ink-subtle">
                    <span>Tax</span>
                    <span className="tabular-nums text-ink">
                      {formatMoney(parsedTax, currency, 2)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-hairline/70 pt-2">
                  <span className="text-[13px] font-medium text-ink">Total</span>
                  <span className="text-[15px] font-medium tabular-nums text-ink">
                    {formatMoney(invoiceTotal, currency, 2)}
                  </span>
                </div>
              </div>
            </div>

            {(notes.trim() || selectedDispatch?.salesOrderNumber) && (
              <div className="grid grid-cols-2 gap-4 border-t border-hairline pt-4 text-[11.5px]">
                <div>
                  <p className="text-ink-tertiary mb-1">Terms</p>
                  <p className="text-ink-subtle">
                    {selectedDispatch?.salesOrderNumber
                      ? `Order ${selectedDispatch.salesOrderNumber}`
                      : 'Standard terms'}
                  </p>
                  {paymentDueDate && (
                    <p className="text-ink-subtle mt-0.5 tabular-nums">
                      Due {formatShortDate(paymentDueDate)}
                    </p>
                  )}
                </div>
                {notes.trim() && (
                  <div>
                    <p className="text-ink-tertiary mb-1">Memo</p>
                    <p className="text-ink-subtle whitespace-pre-wrap">{notes}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
