import { useState, useEffect, useMemo, useRef, type ChangeEvent, type FormEvent } from 'react'
import { FileText, UploadCloud, X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input, ReadOnlyField } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { fieldLabel } from '../../components/ui/fieldStyles'
import { financeService } from '../../services/financeService'
import { documentService } from '../../services/documentService'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { computeLineTaxPreview, formatGstBreakdownLine, resolveGstBreakdown, resolveGstMode } from '../../lib/tax'
import type {
  PurchaseInvoice,
  PurchaseInvoiceStatus,
  EligibleGrn,
  CreatePurchaseInvoicePayload,
  UpdatePurchaseInvoicePayload,
} from '../../types/finance'

export interface CreatePurchaseInvoiceModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  invoiceToEdit?: PurchaseInvoice | null
}

interface ItemFormRow {
  goodsReceiptItemId: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  hsnCode?: string | null
  quantity: number
  unitPrice: string
  discountPercent: number
  gstPercent: number
  lineAmount: number
}

function getInitials(name?: string | null): string {
  if (!name) return 'SP'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function CreatePurchaseInvoiceModal({
  isOpen,
  onClose,
  onSuccess,
  invoiceToEdit,
}: CreatePurchaseInvoiceModalProps) {
  const { organization, orgConfig } = useAuth()
  const currency = organization?.baseCurrency
  const isEditing = Boolean(invoiceToEdit)
  const taxEnabled = orgConfig?.workspaceSettings?.taxEnabled ?? false
  const defaultGstPercent = orgConfig?.workspaceSettings?.defaultGstPercent ?? null
  const orgGstin = orgConfig?.workspaceSettings?.gstin ?? null

  const [invoiceNumber, setInvoiceNumber] = useState('PI-...')
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().split('T')[0])
  const [paymentDueDate, setPaymentDueDate] = useState('')
  const [selectedGrnId, setSelectedGrnId] = useState<number | ''>('')
  const [eligibleGrns, setEligibleGrns] = useState<EligibleGrn[]>([])
  const [selectedGrn, setSelectedGrn] = useState<EligibleGrn | null>(null)
  const [changingGrn, setChangingGrn] = useState(false)
  const [formItems, setFormItems] = useState<ItemFormRow[]>([])
  const [taxAmountInput, setTaxAmountInput] = useState<string>('')
  const [taxManual, setTaxManual] = useState(false)
  const [notes, setNotes] = useState('')
  const [attachmentFileName, setAttachmentFileName] = useState<string | undefined>()
  const [attachmentContentType, setAttachmentContentType] = useState<string | undefined>()
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null)
  const [attachmentSize, setAttachmentSize] = useState<number | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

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
      setChangingGrn(false)

      if (invoiceToEdit) {
        setInvoiceNumber(invoiceToEdit.invoiceNumber)
        setSupplierInvoiceNumber(invoiceToEdit.supplierInvoiceNumber)
        setInvoiceDate(invoiceToEdit.invoiceDate)
        setPaymentDueDate(invoiceToEdit.paymentDueDate || '')
        setSelectedGrnId(invoiceToEdit.goodsReceiptId)
        setSelectedGrn({
          id: invoiceToEdit.goodsReceiptId,
          grnNumber: invoiceToEdit.grnNumber,
          purchaseOrderId: invoiceToEdit.purchaseOrderId,
          poNumber: invoiceToEdit.poNumber,
          supplierId: invoiceToEdit.supplierId,
          supplierCode: invoiceToEdit.supplierCode,
          supplierName: invoiceToEdit.supplierName,
          supplierTaxId: invoiceToEdit.supplierTaxId,
          warehouseId: 0,
          warehouseCode: '',
          warehouseName: '',
          receiptDate: '',
          items: [],
        })
        setFormItems(
          invoiceToEdit.items.map((it) => ({
            goodsReceiptItemId: it.goodsReceiptItemId,
            itemId: it.itemId,
            itemCode: it.itemCode,
            itemName: it.itemName,
            unitOfMeasure: it.unitOfMeasure,
            hsnCode: it.hsnCode,
            quantity: it.quantity,
            unitPrice: String(it.unitPrice),
            discountPercent: it.discountPercent ?? 0,
            gstPercent: it.gstPercent ?? 0,
            lineAmount: it.lineAmount,
          }))
        )
        setTaxAmountInput(invoiceToEdit.taxAmount ? String(invoiceToEdit.taxAmount) : '')
        setTaxManual(true)
        setNotes(invoiceToEdit.notes || '')
        setAttachmentFileName(invoiceToEdit.attachmentFileName)
        setAttachmentContentType(invoiceToEdit.attachmentContentType)
        setAttachmentFile(null)
        setAttachmentSize(null)
        setIsLoading(false)
      } else {
        setSupplierInvoiceNumber('')
        setInvoiceDate(new Date().toISOString().split('T')[0])
        setPaymentDueDate('')
        setSelectedGrnId('')
        setSelectedGrn(null)
        setFormItems([])
        setTaxAmountInput('')
        setTaxManual(false)
        setNotes('')
        setAttachmentFileName(undefined)
        setAttachmentContentType(undefined)
        setAttachmentFile(null)
        setAttachmentSize(null)
        if (fileInputRef.current) fileInputRef.current.value = ''

        Promise.all([
          financeService.getNextInvoiceNumber(),
          financeService.getEligibleGoodsReceipts(),
        ])
          .then(([nextNumRes, eligibleRes]) => {
            if (!isMounted) return
            setInvoiceNumber(nextNumRes.nextCode)
            setEligibleGrns(eligibleRes)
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

  const handleSelectGrn = (grnIdStr: string) => {
    const grnId = Number(grnIdStr)
    setSelectedGrnId(grnId || '')
    setError(null)

    const match = eligibleGrns.find((g) => g.id === grnId)
    if (match) {
      setSelectedGrn(match)
      setChangingGrn(false)
      setFormItems(
        match.items.map((item) => ({
          goodsReceiptItemId: item.goodsReceiptItemId,
          itemId: item.itemId,
          itemCode: item.itemCode,
          itemName: item.itemName,
          unitOfMeasure: item.unitOfMeasure,
          hsnCode: item.hsnCode,
          quantity: item.quantity,
          unitPrice: String(item.defaultUnitPrice),
          discountPercent: item.discountPercent ?? 0,
          gstPercent: item.gstPercent ?? (defaultGstPercent != null ? Number(defaultGstPercent) : 0),
          lineAmount: item.lineAmount,
        }))
      )
    } else {
      setSelectedGrn(null)
      setFormItems([])
    }
  }

  const handleUnitPriceChange = (index: number, newPriceStr: string) => {
    setFormItems((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row
        const num = Number(newPriceStr)
        return {
          ...row,
          unitPrice: newPriceStr,
          lineAmount: Number.isFinite(num) && num >= 0 ? Number((row.quantity * num).toFixed(2)) : 0,
        }
      })
    )
  }

  const gstModePreview = useMemo(
    () => resolveGstMode(orgGstin, selectedGrn?.supplierTaxId),
    [orgGstin, selectedGrn?.supplierTaxId]
  )

  const lineTaxPreviews = useMemo(
    () =>
      formItems.map((item) => {
        const priceNum = Number(item.unitPrice)
        return computeLineTaxPreview({
          hsnCode: item.hsnCode,
          quantity: item.quantity,
          unitPrice: Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0,
          discountPercent: item.discountPercent,
          gstPercent: item.gstPercent,
          mode: gstModePreview,
        })
      }),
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
    () => resolveGstBreakdown(parsedTax, orgGstin, selectedGrn?.supplierTaxId),
    [parsedTax, orgGstin, selectedGrn?.supplierTaxId]
  )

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

  const handleSubmit = async (targetStatus: PurchaseInvoiceStatus, e?: FormEvent) => {
    e?.preventDefault()
    setError(null)

    if (!supplierInvoiceNumber.trim()) {
      setError('Supplier invoice number is required.')
      return
    }
    if (!selectedGrnId) {
      setError('Please select a posted goods receipt.')
      return
    }
    if (formItems.length === 0) {
      setError('Invoice must contain at least one line item.')
      return
    }

    for (const item of formItems) {
      const price = Number(item.unitPrice)
      if (!Number.isFinite(price) || price < 0) {
        setError(`Unit price for ${item.itemName} cannot be negative or invalid.`)
        return
      }
    }

    const payloadItems = formItems.map((item) => ({
      goodsReceiptItemId: item.goodsReceiptItemId,
      itemId: item.itemId,
      unitPrice: Number(item.unitPrice),
      discountPercent: item.discountPercent,
      gstPercent: item.gstPercent,
      hsnCode: item.hsnCode || undefined,
    }))

    setIsSubmitting(true)
    try {
      if (isEditing && invoiceToEdit) {
        const payload: UpdatePurchaseInvoicePayload = {
          supplierInvoiceNumber: supplierInvoiceNumber.trim(),
          invoiceDate,
          paymentDueDate: paymentDueDate || undefined,
          taxAmount: parsedTax,
          attachmentFileName,
          attachmentContentType,
          notes: notes.trim() || undefined,
          status: targetStatus,
          items: payloadItems,
        }
        await financeService.updatePurchaseInvoice(invoiceToEdit.id, payload)
        if (attachmentFile) {
          await documentService.upload('PURCHASE_INVOICE', invoiceToEdit.id, attachmentFile, {
            drawingNumber: 'INVOICE-ATT',
          })
        }
        toast.success(
          targetStatus === 'POSTED'
            ? `Invoice ${invoiceToEdit.invoiceNumber} posted`
            : `Invoice ${invoiceToEdit.invoiceNumber} updated`
        )
      } else {
        const payload: CreatePurchaseInvoicePayload = {
          invoiceNumber: invoiceNumber.startsWith('PI-...') ? undefined : invoiceNumber,
          supplierInvoiceNumber: supplierInvoiceNumber.trim(),
          invoiceDate,
          paymentDueDate: paymentDueDate || undefined,
          goodsReceiptId: Number(selectedGrnId),
          taxAmount: parsedTax,
          attachmentFileName,
          attachmentContentType,
          notes: notes.trim() || undefined,
          status: targetStatus,
          items: payloadItems,
        }
        const created = await financeService.createPurchaseInvoice(payload)
        if (attachmentFile) {
          await documentService.upload('PURCHASE_INVOICE', created.id, attachmentFile, {
            drawingNumber: 'INVOICE-ATT',
          })
        }
        toast.success(
          targetStatus === 'POSTED'
            ? `Invoice ${created.invoiceNumber} posted`
            : `Invoice ${created.invoiceNumber} saved as draft`
        )
      }

      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save purchase invoice.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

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
        aria-label={isEditing ? `Edit ${invoiceNumber}` : 'Create purchase invoice'}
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
                {isEditing ? `Edit ${invoiceNumber}` : 'Create purchase invoice'}
              </h2>

              {error && <Alert variant="destructive">{error}</Alert>}

              {/* Supplier / GRN card */}
              <div className="space-y-1.5">
                <p className="text-[12px] font-normal text-ink-subtle">
                  {selectedGrn ? 'Recording bill from' : 'Goods receipt *'}
                </p>
                {selectedGrn && !changingGrn ? (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-1 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[12px] font-medium text-primary">
                        {getInitials(selectedGrn.supplierName)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-ink">
                          {selectedGrn.supplierName}
                        </p>
                        <p className="truncate text-[12px] text-ink-tertiary tabular-nums">
                          {selectedGrn.grnNumber} · {selectedGrn.poNumber}
                        </p>
                      </div>
                    </div>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => setChangingGrn(true)}
                        disabled={isLoading || isSubmitting}
                        className="text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer shrink-0"
                      >
                        Change
                      </button>
                    )}
                  </div>
                ) : (
                  <Select
                    value={selectedGrnId ? String(selectedGrnId) : ''}
                    onChange={handleSelectGrn}
                    disabled={isLoading || isSubmitting || isEditing}
                    placeholder="Select goods receipt"
                    options={eligibleGrns.map((grn) => ({
                      value: String(grn.id),
                      label: `${grn.supplierName} · ${grn.grnNumber}`,
                      meta: grn.poNumber,
                    }))}
                  />
                )}
              </div>

              {/* Invoice details */}
              <div className="space-y-3.5">
                <p className="text-[13.5px] font-medium text-ink">Bill details</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ReadOnlyField
                    label="Purchase invoice no."
                    value={invoiceNumber}
                    suffix={!isEditing ? 'Auto' : undefined}
                    valueClassName="tabular-nums"
                  />
                  <Input
                    label="Supplier invoice number *"
                    value={supplierInvoiceNumber}
                    onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                    required
                    disabled={isLoading || isSubmitting}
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
                </div>
              </div>

              {/* Borderless line items */}
              <div className="space-y-3">
                <div className="grid grid-cols-[1fr_56px_96px_88px] gap-2 text-[12px] font-normal text-ink-tertiary border-b border-hairline/70 pb-1.5">
                  <span>Item</span>
                  <span className="text-right">Qty</span>
                  <span className="text-right">Unit price</span>
                  <span className="text-right">Amount</span>
                </div>

                {formItems.length === 0 ? (
                  <p className="py-5 text-center text-[13px] text-ink-tertiary border-b border-hairline/70">
                    Select a goods receipt above to populate received items.
                  </p>
                ) : (
                  <div className="divide-y divide-hairline/60 border-b border-hairline/70">
                    {formItems.map((item, idx) => {
                      const lp = lineTaxPreviews[idx]
                      return (
                        <div
                          key={item.goodsReceiptItemId}
                          className="grid grid-cols-[1fr_56px_96px_88px] items-center gap-2 py-2 text-[13px]"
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
                          <Input
                            dense
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(e) => handleUnitPriceChange(idx, e.target.value)}
                            className="[&_input]:text-right [&_input]:tabular-nums"
                          />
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <span className={fieldLabel}>Bill attachment (optional)</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={handleFileSelect}
                  />
                  {attachmentFileName ? (
                    <div className="flex h-10 items-center justify-between gap-2 rounded-md border border-hairline bg-surface-1 px-3">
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
                      className="flex h-10 w-full items-center justify-between rounded-md border border-dashed border-hairline bg-surface-2/60 px-3 text-left transition-colors hover:border-hairline-strong hover:bg-surface-1 cursor-pointer"
                    >
                      <span className="text-[13px] text-ink-tertiary truncate">
                        Upload PDF or image
                      </span>
                      <UploadCloud className="h-4 w-4 text-ink-subtle shrink-0" />
                    </button>
                  )}
                </div>

                <Input
                  label="Notes (optional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={isLoading || isSubmitting}
                />
              </div>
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

        {/* Right pane — Live Mercury Bill Preview */}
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
              Purchase Invoice
            </h3>

            <div className="grid grid-cols-3 gap-4 text-[11.5px] leading-relaxed">
              <div>
                <p className="text-ink-tertiary mb-1">Supplier</p>
                <p className="font-medium text-ink">
                  {selectedGrn?.supplierName || 'Select supplier'}
                </p>
                {selectedGrn?.supplierCode && (
                  <p className="text-ink-subtle mt-0.5">{selectedGrn.supplierCode}</p>
                )}
              </div>
              <div>
                <p className="text-ink-tertiary mb-1">Billed to</p>
                <p className="font-medium text-ink">{organization?.name || 'Plaan'}</p>
                {selectedGrn?.poNumber && (
                  <p className="text-ink-subtle mt-0.5 tabular-nums">PO {selectedGrn.poNumber}</p>
                )}
              </div>
              <div className="space-y-1">
                <p className="text-ink-tertiary mb-1">Details</p>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">Invoice no.</span>
                  <span className="tabular-nums text-ink">{invoiceNumber}</span>
                </div>
                {supplierInvoiceNumber && (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-tertiary">Bill #</span>
                    <span className="tabular-nums text-ink truncate">{supplierInvoiceNumber}</span>
                  </div>
                )}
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
                  formItems.map((row) => {
                    const price = Number(row.unitPrice) || 0
                    return (
                      <div
                        key={row.goodsReceiptItemId}
                        className="grid grid-cols-[1fr_44px_76px_80px] gap-2 py-2.5 text-[12px] text-ink"
                      >
                        <span className="truncate font-medium text-ink">{row.itemName}</span>
                        <span className="text-right tabular-nums text-ink-subtle">
                          {formatQuantity(row.quantity)}
                        </span>
                        <span className="text-right tabular-nums text-ink-subtle">
                          {formatMoney(price, currency, 2)}
                        </span>
                        <span className="text-right tabular-nums font-medium text-ink">
                          {formatMoney(row.lineAmount, currency, 2)}
                        </span>
                      </div>
                    )
                  })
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

            {notes.trim() && (
              <div className="border-t border-hairline pt-4 text-[11.5px]">
                <p className="text-ink-tertiary mb-1">Memo</p>
                <p className="text-ink-subtle whitespace-pre-wrap">{notes}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
