import { useEffect, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { DateField } from '../../components/ui/DateField'
import { Input, Textarea } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { masterDataService } from '../../services/masterDataService'
import { salesService } from '../../services/salesService'
import type { Customer, Item, Warehouse } from '../../types/masterData'
import type { Quotation } from '../../types/sales'

interface QuoteLineState {
  rowId: string
  itemId: string
  quantity: string
  unitPrice: string
  discountPercent: string
  gstPercent: string
}

export interface CreateQuotationModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  quoteToEdit?: Quotation | null
}

export function CreateQuotationModal({
  isOpen,
  onClose,
  onSuccess,
  quoteToEdit = null,
}: CreateQuotationModalProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const [customers, setCustomers] = useState<Customer[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])

  const [quoteNumber, setQuoteNumber] = useState('QT-...')
  const [customerId, setCustomerId] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [quoteDate, setQuoteDate] = useState(() => new Date().toISOString().split('T')[0])
  const [validUntil, setValidUntil] = useState('')
  const [customerReference, setCustomerReference] = useState('')
  const [paymentTerms, setPaymentTerms] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<QuoteLineState[]>([
    { rowId: 'q-1', itemId: '', quantity: '1', unitPrice: '', discountPercent: '0', gstPercent: '18' },
  ])

  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let active = true
    Promise.all([
      masterDataService.getCustomers({ active: true, size: 100 }),
      masterDataService.getWarehouses({ active: true, size: 100 }),
      masterDataService.getItems({ active: true, size: 200 }),
      quoteToEdit ? Promise.resolve({ nextCode: quoteToEdit.quoteNumber }) : salesService.getNextQuoteNumber(),
    ])
      .then(([custRes, whRes, itemRes, nextRes]) => {
        if (!active) return
        setCustomers(custRes.content)
        setWarehouses(whRes.content)
        setItems(itemRes.content)
        setQuoteNumber(nextRes.nextCode || 'QT-001')
        if (quoteToEdit) {
          setCustomerId(String(quoteToEdit.customerId))
          setWarehouseId(quoteToEdit.dispatchWarehouseId ? String(quoteToEdit.dispatchWarehouseId) : '')
          setQuoteDate(quoteToEdit.quoteDate)
          setValidUntil(quoteToEdit.validUntil || '')
          setCustomerReference(quoteToEdit.customerReference || '')
          setPaymentTerms(quoteToEdit.paymentTerms || '')
          setNotes(quoteToEdit.notes || '')
          setLines(
            quoteToEdit.items.map((it) => ({
              rowId: `q-${it.id}`,
              itemId: String(it.itemId),
              quantity: String(it.quantity),
              unitPrice: String(it.unitPrice),
              discountPercent: String(it.discountPercent ?? 0),
              gstPercent: String(it.gstPercent ?? 0),
            }))
          )
        } else {
          setCustomerId('')
          setWarehouseId(whRes.content[0] ? String(whRes.content[0].id) : '')
          setQuoteDate(new Date().toISOString().split('T')[0])
          setValidUntil('')
          setCustomerReference('')
          setPaymentTerms('')
          setNotes('')
          setLines([
            { rowId: `q-${Date.now()}`, itemId: '', quantity: '1', unitPrice: '', discountPercent: '0', gstPercent: '18' },
          ])
        }
        setError(null)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load quotation form data.')
      })
    return () => {
      active = false
    }
  }, [isOpen, quoteToEdit])

  const estimateTotals = lines.reduce(
    (acc, r) => {
      const q = Number(r.quantity) || 0
      const p = Number(r.unitPrice) || 0
      const d = Number(r.discountPercent) || 0
      const g = Number(r.gstPercent) || 0
      const gross = q * p
      const taxable = Math.max(0, gross * (1 - d / 100))
      const tax = taxable * (g / 100)
      acc.subtotal += taxable
      acc.tax += tax
      acc.total += taxable + tax
      return acc
    },
    { subtotal: 0, tax: 0, total: 0 }
  )

  const handleRowItemChange = (rowId: string, itemIdVal: string) => {
    const matched = items.find((i) => String(i.id) === itemIdVal)
    setLines((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              itemId: itemIdVal,
              gstPercent:
                matched?.defaultGstPercent != null ? String(matched.defaultGstPercent) : r.gstPercent,
            }
          : r
      )
    )
    if (customerId && itemIdVal) {
      masterDataService
        .lookupItemPrice(Number(customerId), Number(itemIdVal))
        .then((res) => {
          if (res.unitPrice == null) return
          setLines((prev) =>
            prev.map((r) =>
              r.rowId === rowId && r.itemId === itemIdVal ? { ...r, unitPrice: String(res.unitPrice) } : r
            )
          )
        })
        .catch(() => {})
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!customerId) {
      setError('Select a customer.')
      return
    }
    const validLines = lines.filter((r) => r.itemId)
    if (validLines.length === 0) {
      setError('Add at least one item line.')
      return
    }
    for (const r of validLines) {
      if ((Number(r.quantity) || 0) <= 0 || r.unitPrice === '' || Number(r.unitPrice) < 0) {
        setError('Each item needs a valid positive quantity and non-negative unit price.')
        return
      }
    }

    setIsSaving(true)
    try {
      const payloadItems = validLines.map((r) => ({
        itemId: Number(r.itemId),
        quantity: Number(r.quantity),
        unitPrice: Number(r.unitPrice),
        discountPercent: r.discountPercent ? Number(r.discountPercent) : 0,
        gstPercent: r.gstPercent !== '' ? Number(r.gstPercent) : undefined,
      }))

      if (quoteToEdit) {
        await salesService.updateQuotation(quoteToEdit.id, {
          customerId: Number(customerId),
          dispatchWarehouseId: warehouseId ? Number(warehouseId) : null,
          quoteDate,
          validUntil: validUntil || undefined,
          customerReference: customerReference || undefined,
          paymentTerms: paymentTerms || undefined,
          notes: notes || undefined,
          items: payloadItems,
        })
        toast.success(`Updated quotation ${quoteToEdit.quoteNumber} Rev ${quoteToEdit.revisionNumber}`)
      } else {
        await salesService.createQuotation({
          quoteNumber,
          customerId: Number(customerId),
          dispatchWarehouseId: warehouseId ? Number(warehouseId) : null,
          quoteDate,
          validUntil: validUntil || undefined,
          customerReference: customerReference || undefined,
          paymentTerms: paymentTerms || undefined,
          notes: notes || undefined,
          items: payloadItems,
        })
        toast.success(`Created quotation ${quoteNumber}`)
      }
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save quotation.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[780px] p-6 sm:p-7">
      <div className="space-y-4">
        <ModalHeader
          title={
            quoteToEdit
              ? `Edit ${quoteToEdit.quoteNumber} · Rev ${quoteToEdit.revisionNumber}`
              : 'New quotation'
          }
          subtitle="Build an offer with line-level GST & discounts, then convert to a confirmed Sales Order."
          onClose={onClose}
          disabled={isSaving}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Input
              label="Quote number"
              value={quoteNumber}
              onChange={(e) => setQuoteNumber(e.target.value)}
              disabled={Boolean(quoteToEdit) || isSaving}
              className="[&_input]:tabular-nums"
            />
            <Select
              label="Customer"
              value={customerId}
              onChange={setCustomerId}
              options={customers.map((c) => ({
                value: String(c.id),
                label: c.name,
                meta: c.customerCode,
              }))}
              placeholder="Select customer"
              disabled={isSaving}
            />
            <Select
              label="Dispatch warehouse"
              value={warehouseId}
              onChange={setWarehouseId}
              options={warehouses.map((w) => ({ value: String(w.id), label: w.name }))}
              placeholder="Optional warehouse"
              disabled={isSaving}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <DateField label="Quote date" value={quoteDate} onChange={(e) => setQuoteDate(e.target.value)} disabled={isSaving} />
            <DateField label="Valid until" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} disabled={isSaving} />
            <Input
              label="Payment terms"
              placeholder="e.g. 50% advance, Net 30"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              disabled={isSaving}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-subtle">Line items</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      rowId: `q-${Date.now()}-${prev.length}`,
                      itemId: '',
                      quantity: '1',
                      unitPrice: '',
                      discountPercent: '0',
                      gstPercent: '18',
                    },
                  ])
                }
                disabled={isSaving}
              >
                <Plus className="h-3.5 w-3.5" />
                Add line
              </Button>
            </div>

            <div className="space-y-2">
              {lines.map((row) => (
                <div
                  key={row.rowId}
                  className="grid grid-cols-12 gap-2 items-end rounded-lg border border-hairline bg-surface-2/40 p-2.5"
                >
                  <div className="col-span-12 sm:col-span-4">
                    <Select
                      label="Item"
                      value={row.itemId}
                      onChange={(val) => handleRowItemChange(row.rowId, val)}
                      options={items.map((i) => ({
                        value: String(i.id),
                        label: i.name,
                        meta: i.itemCode,
                      }))}
                      placeholder="Select item"
                      disabled={isSaving}
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <Input
                      label="Qty"
                      type="number"
                      min="0.001"
                      step="any"
                      value={row.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((r) => (r.rowId === row.rowId ? { ...r, quantity: e.target.value } : r))
                        )
                      }
                      className="[&_input]:tabular-nums"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <Input
                      label="Rate"
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.unitPrice}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((r) => (r.rowId === row.rowId ? { ...r, unitPrice: e.target.value } : r))
                        )
                      }
                      className="[&_input]:tabular-nums"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <Input
                      label="Disc %"
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={row.discountPercent}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((r) =>
                            r.rowId === row.rowId ? { ...r, discountPercent: e.target.value } : r
                          )
                        )
                      }
                      className="[&_input]:tabular-nums"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-2">
                    <Input
                      label="GST %"
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={row.gstPercent}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((r) => (r.rowId === row.rowId ? { ...r, gstPercent: e.target.value } : r))
                        )
                      }
                      className="[&_input]:tabular-nums"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end pb-1">
                    <button
                      type="button"
                      onClick={() =>
                        lines.length > 1 && setLines((prev) => prev.filter((r) => r.rowId !== row.rowId))
                      }
                      disabled={lines.length === 1 || isSaving}
                      className="p-1.5 rounded-md text-ink-tertiary hover:text-destructive disabled:opacity-40 cursor-pointer"
                      aria-label="Remove line"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
            <Textarea
              label="Notes / commercial terms"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isSaving}
            />
            <div className="rounded-lg border border-hairline bg-surface-2/40 p-3.5 space-y-1.5 text-[13px]">
              <div className="flex justify-between text-ink-subtle">
                <span>Taxable subtotal</span>
                <span className="tabular-nums">{formatMoney(estimateTotals.subtotal, currency)}</span>
              </div>
              <div className="flex justify-between text-ink-subtle">
                <span>Estimated GST</span>
                <span className="tabular-nums">{formatMoney(estimateTotals.tax, currency)}</span>
              </div>
              <div className="flex justify-between font-medium text-ink border-t border-hairline/70 pt-1.5">
                <span>Quote total</span>
                <span className="tabular-nums">{formatMoney(estimateTotals.total, currency)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSaving}>
              {quoteToEdit ? 'Save quotation' : 'Create quotation'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
