import { useState, useEffect, useMemo, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { financeService } from '../../services/financeService'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import { formatMoney, formatQuantity } from '../../lib/format'
import type {
  EligibleCreditInvoice,
  SalesCreditNote,
  SalesCreditNoteStatus,
} from '../../types/finance'

export interface CreateSalesCreditNoteModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  creditNoteToEdit?: SalesCreditNote | null
  preselectedInvoiceId?: number | null
}

interface LineRow {
  salesInvoiceItemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  returnableQuantity: number
  unitPrice: number
  quantity: number | ''
}

export function CreateSalesCreditNoteModal({
  isOpen,
  onClose,
  onSuccess,
  creditNoteToEdit,
  preselectedInvoiceId,
}: CreateSalesCreditNoteModalProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency
  const isEditing = Boolean(creditNoteToEdit)

  const [creditNoteNumber, setCreditNoteNumber] = useState('SCN-...')
  const [creditNoteDate, setCreditNoteDate] = useState(() => new Date().toISOString().split('T')[0])
  const [eligibleInvoices, setEligibleInvoices] = useState<EligibleCreditInvoice[]>([])
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | ''>('')
  const [selectedInvoice, setSelectedInvoice] = useState<EligibleCreditInvoice | null>(null)
  const [lines, setLines] = useState<LineRow[]>([])
  const [receiveStock, setReceiveStock] = useState(false)
  const [notes, setNotes] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let mounted = true

    Promise.resolve().then(() => {
      if (!mounted) return
      setError(null)
      setIsLoading(true)

      if (creditNoteToEdit) {
        setCreditNoteNumber(creditNoteToEdit.creditNoteNumber)
        setCreditNoteDate(creditNoteToEdit.creditNoteDate)
        setSelectedInvoiceId(creditNoteToEdit.salesInvoiceId)
        setReceiveStock(creditNoteToEdit.receiveStock)
        setNotes(creditNoteToEdit.notes || creditNoteToEdit.reason || '')
        setLines(
          creditNoteToEdit.items.map((it) => ({
            salesInvoiceItemId: it.salesInvoiceItemId,
            itemCode: it.itemCode,
            itemName: it.itemName,
            unitOfMeasure: it.unitOfMeasure,
            returnableQuantity: it.quantity,
            unitPrice: it.unitPrice,
            quantity: it.quantity,
          }))
        )
        setSelectedInvoice({
          id: creditNoteToEdit.salesInvoiceId,
          invoiceNumber: creditNoteToEdit.invoiceNumber,
          invoiceDate: creditNoteToEdit.creditNoteDate,
          customerId: creditNoteToEdit.customerId,
          customerCode: creditNoteToEdit.customerCode,
          customerName: creditNoteToEdit.customerName,
          totalAmount: creditNoteToEdit.invoiceTotal,
          receivedAmount: 0,
          outstandingAmount: creditNoteToEdit.outstandingAmount,
          defaultWarehouseId: creditNoteToEdit.warehouseId,
          defaultWarehouseCode: creditNoteToEdit.warehouseCode,
          defaultWarehouseName: creditNoteToEdit.warehouseName,
          items: [],
        })
        setIsLoading(false)
        return
      }

      setCreditNoteDate(new Date().toISOString().split('T')[0])
      setSelectedInvoiceId('')
      setSelectedInvoice(null)
      setLines([])
      setReceiveStock(false)
      setNotes('')

      Promise.all([
        financeService.getNextCreditNoteNumber(),
        financeService.getEligibleInvoicesForCreditNote(),
      ])
        .then(async ([next, eligible]) => {
          if (!mounted) return
          setCreditNoteNumber(next.nextCode)
          setEligibleInvoices(eligible)

          if (preselectedInvoiceId) {
            const match = eligible.find((i) => i.id === preselectedInvoiceId)
            if (match) {
              applyInvoice(match)
            } else {
              try {
                const details = await financeService.getSalesInvoiceForCreditNote(preselectedInvoiceId)
                if (!mounted) return
                setEligibleInvoices((prev) =>
                  prev.some((i) => i.id === details.id) ? prev : [details, ...prev]
                )
                applyInvoice(details)
              } catch {
                // already settled
              }
            }
          }
        })
        .catch((err: unknown) => {
          if (mounted) setError(err instanceof Error ? err.message : 'Failed to initialize form.')
        })
        .finally(() => {
          if (mounted) setIsLoading(false)
        })
    })

    return () => {
      mounted = false
    }
  }, [isOpen, creditNoteToEdit, preselectedInvoiceId])

  const applyInvoice = (inv: EligibleCreditInvoice) => {
    setSelectedInvoiceId(inv.id)
    setSelectedInvoice(inv)
    setLines(
      inv.items.map((it) => ({
        salesInvoiceItemId: it.salesInvoiceItemId,
        itemCode: it.itemCode,
        itemName: it.itemName,
        unitOfMeasure: it.unitOfMeasure,
        returnableQuantity: it.returnableQuantity,
        unitPrice: it.unitPrice,
        quantity: it.returnableQuantity,
      }))
    )
  }

  const creditTotal = useMemo(() => {
    return lines.reduce((sum, row) => {
      const qty = row.quantity === '' ? 0 : Number(row.quantity)
      if (!Number.isFinite(qty) || qty <= 0) return sum
      return sum + Number((qty * row.unitPrice).toFixed(2))
    }, 0)
  }, [lines])

  const handleSelectInvoice = (idStr: string) => {
    const id = Number(idStr)
    const match = eligibleInvoices.find((i) => i.id === id)
    setError(null)
    if (match) applyInvoice(match)
    else {
      setSelectedInvoiceId('')
      setSelectedInvoice(null)
      setLines([])
    }
  }

  const handleQtyChange = (salesInvoiceItemId: number, value: string) => {
    setLines((prev) =>
      prev.map((row) =>
        row.salesInvoiceItemId === salesInvoiceItemId
          ? { ...row, quantity: value === '' ? '' : Number(value) }
          : row
      )
    )
  }

  const handleSubmit = async (targetStatus: SalesCreditNoteStatus, e?: FormEvent) => {
    e?.preventDefault()
    setError(null)

    if (!selectedInvoiceId) {
      setError('Please select a sales invoice.')
      return
    }

    const payloadItems = lines
      .map((row) => ({
        salesInvoiceItemId: row.salesInvoiceItemId,
        quantity: row.quantity === '' ? 0 : Number(row.quantity),
      }))
      .filter((r) => r.quantity > 0)

    if (payloadItems.length === 0) {
      setError('Enter a return quantity for at least one line.')
      return
    }

    for (const row of lines) {
      const qty = row.quantity === '' ? 0 : Number(row.quantity)
      if (qty < 0) {
        setError('Quantities cannot be negative.')
        return
      }
      if (qty > row.returnableQuantity + 1e-9) {
        setError(`Return qty for ${row.itemName} cannot exceed ${row.returnableQuantity}.`)
        return
      }
    }

    if (selectedInvoice && creditTotal > selectedInvoice.outstandingAmount + 1e-6) {
      setError('Credit amount cannot exceed outstanding receivable.')
      return
    }

    setIsSubmitting(true)
    try {
      if (isEditing && creditNoteToEdit) {
        await financeService.updateSalesCreditNote(creditNoteToEdit.id, {
          creditNoteDate,
          items: payloadItems,
          receiveStock,
          warehouseId: receiveStock ? selectedInvoice?.defaultWarehouseId : null,
          notes: notes.trim() || undefined,
          status: targetStatus,
        })
        toast.success(
          targetStatus === 'POSTED'
            ? `${creditNoteToEdit.creditNoteNumber} posted`
            : `${creditNoteToEdit.creditNoteNumber} updated`
        )
      } else {
        const created = await financeService.createSalesCreditNote({
          creditNoteNumber: creditNoteNumber.startsWith('SCN-...') ? undefined : creditNoteNumber,
          creditNoteDate,
          salesInvoiceId: Number(selectedInvoiceId),
          items: payloadItems,
          receiveStock,
          warehouseId: receiveStock ? selectedInvoice?.defaultWarehouseId : null,
          notes: notes.trim() || undefined,
          status: targetStatus,
        })
        toast.success(
          targetStatus === 'POSTED'
            ? `${created.creditNoteNumber} posted`
            : `${created.creditNoteNumber} saved as draft`
        )
      }
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save credit note.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[820px] max-h-[90vh] overflow-y-auto p-5 sm:p-6"
    >
      <form onSubmit={(e) => handleSubmit('DRAFT', e)} className="space-y-4">
        <div className="flex items-start justify-between border-b border-hairline pb-3">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.3px] text-ink">
              {isEditing ? `Edit credit note · ${creditNoteNumber}` : 'Issue credit note'}
            </h2>
            <p className="mt-0.5 text-xs text-ink-subtle">
              Return lines from a posted sales invoice. Optionally restock the warehouse.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-surface-2 text-ink-subtle hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="flex min-h-14 flex-col justify-center rounded-md border border-hairline bg-surface-2 px-3.5 py-2">
            <span className="text-xs font-medium text-ink-subtle leading-none mb-1.5">
              Credit note number
            </span>
            <span className="tabular-nums text-sm font-medium text-ink">{creditNoteNumber}</span>
          </div>
          <DateField
            label="Credit note date *"
            value={creditNoteDate}
            onChange={(e) => setCreditNoteDate(e.target.value)}
            required
            disabled={isLoading || isSubmitting}
          />
          {isEditing ? (
            <div className="flex min-h-14 flex-col justify-center rounded-md border border-hairline bg-surface-2 px-3.5 py-2">
              <span className="text-xs font-medium text-ink-subtle leading-none mb-1.5">
                Sales invoice
              </span>
              <span className="tabular-nums text-sm font-medium text-ink">
                {selectedInvoice?.invoiceNumber || '—'}
              </span>
            </div>
          ) : (
            <Select
              label="Sales invoice *"
              value={selectedInvoiceId ? String(selectedInvoiceId) : ''}
              onChange={handleSelectInvoice}
              disabled={isLoading || isSubmitting}
              placeholder="Select invoice..."
              options={eligibleInvoices.map((inv) => ({
                value: String(inv.id),
                label: `${inv.invoiceNumber} · ${inv.customerName}`,
              }))}
            />
          )}
        </div>

        {selectedInvoice && (
          <div className="rounded-md border border-hairline bg-surface-2 px-3.5 py-2.5 text-xs flex flex-wrap gap-x-5 gap-y-1">
            <span>
              <span className="text-ink-subtle">Customer </span>
              <span className="font-medium text-ink">{selectedInvoice.customerName}</span>
            </span>
            <span>
              <span className="text-ink-subtle">Outstanding </span>
              <span className="font-medium tabular-nums text-ink">
                {formatMoney(selectedInvoice.outstandingAmount, currency, 2)}
              </span>
            </span>
            {selectedInvoice.defaultWarehouseName && (
              <span>
                <span className="text-ink-subtle">Warehouse </span>
                <span className="font-medium text-ink">{selectedInvoice.defaultWarehouseName}</span>
              </span>
            )}
          </div>
        )}

        <div className="rounded-md border border-hairline overflow-hidden">
          <Table tableClassName="table-fixed">
            <THead>
              <tr>
                <TH>Item</TH>
                <TH className="text-right">Returnable</TH>
                <TH className="text-right">Return qty</TH>
                <TH className="text-right">Unit price</TH>
                <TH className="text-right">Line credit</TH>
              </tr>
            </THead>
            <TBody>
              {lines.length === 0 ? (
                <TR>
                  <TD colSpan={5} className="py-8 text-center text-xs text-ink-subtle">
                    Select an invoice to load returnable lines.
                  </TD>
                </TR>
              ) : (
                lines.map((row) => {
                  const qty = row.quantity === '' ? 0 : Number(row.quantity) || 0
                  const lineAmount = Number((qty * row.unitPrice).toFixed(2))
                  return (
                    <TR key={row.salesInvoiceItemId}>
                      <TD>
                        <p className="text-sm font-medium text-ink truncate">{row.itemName}</p>
                        <p className="text-xs text-ref text-ink-subtle">{row.itemCode}</p>
                      </TD>
                      <TD className="text-right tabular-nums text-sm text-ink-subtle">
                        {formatQuantity(row.returnableQuantity)} {row.unitOfMeasure}
                      </TD>
                      <TD className="text-right">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          max={row.returnableQuantity}
                          value={row.quantity}
                          onChange={(e) => handleQtyChange(row.salesInvoiceItemId, e.target.value)}
                          disabled={isLoading || isSubmitting}
                          className="h-9 w-24 rounded-md border border-hairline bg-surface-1 px-2.5 text-right text-sm tabular-nums text-ink focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
                        />
                      </TD>
                      <TD className="text-right tabular-nums text-sm">
                        {formatMoney(row.unitPrice, currency, 2)}
                      </TD>
                      <TD className="text-right tabular-nums text-sm font-medium">
                        {formatMoney(lineAmount, currency, 2)}
                      </TD>
                    </TR>
                  )
                })
              )}
            </TBody>
          </Table>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-surface-2/50 px-4 py-2.5 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={receiveStock}
                onChange={(e) => setReceiveStock(e.target.checked)}
                disabled={isLoading || isSubmitting || !selectedInvoice?.defaultWarehouseId}
                className="rounded-sm border-hairline"
              />
              <span className="text-ink">
                Receive stock back
                {selectedInvoice?.defaultWarehouseName
                  ? ` to ${selectedInvoice.defaultWarehouseName}`
                  : ''}
              </span>
            </label>
            <div className="flex items-center gap-2">
              <span className="text-ink-subtle">Credit total</span>
              <span className="text-sm font-semibold tabular-nums text-ink">
                {formatMoney(creditTotal, currency, 2)}
              </span>
            </div>
          </div>
        </div>

        <Input
          label="Notes"
          placeholder="Return reason / credit note notes..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={isLoading || isSubmitting}
        />

        <div className="flex items-center justify-end gap-2.5 border-t border-hairline pt-4">
          <Button type="button" variant="ghost" disabled={isSubmitting} onClick={onClose}>
            Cancel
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
            Post credit note
          </Button>
        </div>
      </form>
    </Modal>
  )
}
