import { useState, useEffect } from 'react'
import { AlertCircle } from 'lucide-react'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input, ReadOnlyField, Textarea } from '../../components/ui/Input'
import { DateField } from '../../components/ui/DateField'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { toast } from '../../lib/feedback'
import { manufacturingService } from '../../services/manufacturingService'
import type {
  ProductionOrder,
  MaterialReturn,
} from '../../types/manufacturing'

export interface ReturnMaterialsModalProps {
  isOpen: boolean
  order: ProductionOrder | null
  initialDraft?: MaterialReturn | null
  onClose: () => void
  onSuccess: () => void
}

interface ReturnRowState {
  materialId: number
  materialCode: string
  materialName: string
  returnableQuantity: number
  returnQuantity: number | string
  unitOfMeasure: string
}

export function ReturnMaterialsModal({
  isOpen,
  order,
  initialDraft,
  onClose,
  onSuccess,
}: ReturnMaterialsModalProps) {
  const [returnNumber, setReturnNumber] = useState('MR-...')
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().split('T')[0])
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<ReturnRowState[]>([])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !order) return

    if (!initialDraft) {
      manufacturingService
        .getNextMaterialReturnNumber()
        .then((res) => setReturnNumber(res.nextCode))
        .catch(console.error)

      Promise.resolve().then(() => {
        setReturnDate(new Date().toISOString().split('T')[0])
        setNotes('')
        setError(null)

        const initialRows: ReturnRowState[] = order.items.map((it) => {
          const issued = it.issuedQuantity ?? 0
          const consumed = it.consumedQuantity ?? 0
          const returned = it.returnedQuantity ?? 0
          const available = it.remainingQuantity ?? Math.max(0, issued - consumed - returned)

          return {
            materialId: it.materialId,
            materialCode: it.materialCode,
            materialName: it.materialName,
            returnableQuantity: available,
            returnQuantity: available > 0 ? available : '',
            unitOfMeasure: it.unitOfMeasure,
          }
        })

        setRows(initialRows)
      })
    } else {
      Promise.resolve().then(() => {
        setReturnNumber(initialDraft.returnNumber)
        setReturnDate(initialDraft.returnDate)
        setNotes(initialDraft.notes || '')
        setError(null)

        const draftRows: ReturnRowState[] = order.items.map((it) => {
          const draftItem = initialDraft.items.find((di) => di.materialId === it.materialId)
          const issued = it.issuedQuantity ?? 0
          const consumed = it.consumedQuantity ?? 0
          const returned = it.returnedQuantity ?? 0
          const available = it.remainingQuantity ?? Math.max(0, issued - consumed - returned)

          return {
            materialId: it.materialId,
            materialCode: it.materialCode,
            materialName: it.materialName,
            returnableQuantity: available,
            returnQuantity: draftItem ? draftItem.returnQuantity : '',
            unitOfMeasure: it.unitOfMeasure,
          }
        })

        setRows(draftRows)
      })
    }
  }, [isOpen, order, initialDraft])

  if (!isOpen || !order) return null

  const formatQuantity = (qty: number) => {
    if (qty % 1 === 0) {
      return qty.toLocaleString('en-IN', { maximumFractionDigits: 0 })
    }
    return qty.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 4 })
  }

  const handleRowQuantityChange = (materialId: number, val: string) => {
    if (val !== '' && Number(val) < 0) return
    setRows((prev) =>
      prev.map((r) => (r.materialId === materialId ? { ...r, returnQuantity: val } : r))
    )
  }

  const validate = (): string | null => {
    let hasAtLeastOne = false

    for (const r of rows) {
      const qty = r.returnQuantity === '' ? 0 : Number(r.returnQuantity)
      if (qty < 0) {
        return `Return quantity cannot be negative for ${r.materialName}.`
      }
      if (qty > r.returnableQuantity) {
        return `Cannot return ${qty} ${r.unitOfMeasure} for ${r.materialName}. Returnable quantity in production is only ${formatQuantity(r.returnableQuantity)} ${r.unitOfMeasure}.`
      }
      if (qty > 0) {
        hasAtLeastOne = true
      }
    }

    if (!hasAtLeastOne) {
      return 'Please enter a return quantity greater than zero for at least one material.'
    }

    return null
  }

  const handleSubmit = async (postImmediately: boolean) => {
    const valError = validate()
    if (valError) {
      setError(valError)
      return
    }

    try {
      setIsSubmitting(true)
      setError(null)

      const itemsPayload = rows.map((r) => ({
        materialId: r.materialId,
        returnQuantity: r.returnQuantity === '' ? 0 : Number(r.returnQuantity),
      }))

      if (initialDraft) {
        await manufacturingService.updateMaterialReturn(initialDraft.id, {
          returnDate,
          returnWarehouseId: order.sourceWarehouseId,
          notes: notes.trim() || undefined,
          postImmediately,
          items: itemsPayload,
        })
      } else {
        await manufacturingService.createMaterialReturn({
          returnNumber: returnNumber.startsWith('MR-') && !returnNumber.includes('...') ? returnNumber : undefined,
          returnDate,
          productionOrderId: order.id,
          returnWarehouseId: order.sourceWarehouseId,
          notes: notes.trim() || undefined,
          postImmediately,
          items: itemsPayload,
        })
      }

      toast.success(
        postImmediately
          ? 'Material return posted and warehouse stock updated.'
          : 'Draft material return saved.'
      )
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred while saving material return.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Display only rows with returnable quantity or user-entered quantity
  const visibleRows = rows.filter((r) => r.returnableQuantity > 0 || (r.returnQuantity !== '' && Number(r.returnQuantity) > 0))

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[740px] max-h-[92vh] overflow-y-auto p-5 sm:p-7"
    >
      <div className="space-y-4">
        <ModalHeader
          title={initialDraft ? `Edit material return (${returnNumber})` : 'Return materials'}
          onClose={onClose}
          disabled={isSubmitting}
        />

        {/* Feedback banners */}
        {error && (
          <div className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive-soft p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <p className="flex-1 font-medium">{error}</p>
          </div>
        )}

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <ReadOnlyField
              label="Return number"
              value={returnNumber}
              valueClassName="tabular-nums"
            />

            <DateField
              label="Return date *"
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
            />

            <ReadOnlyField
              label="Production order"
              value={order.orderNumber}
              valueClassName="tabular-nums"
            />

            <ReadOnlyField label="Return warehouse" value={order.sourceWarehouseName} />
          </div>

          <div className="space-y-2.5 pt-1">
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH className="py-2.5">Material</TH>
                    <TH className="py-2.5 text-right">Returnable Qty</TH>
                    <TH className="py-2.5 text-right w-40">Return Qty</TH>
                    <TH className="py-2.5">UOM</TH>
                  </tr>
                </THead>
                <TBody className="divide-y divide-hairline">
                  {visibleRows.length === 0 ? (
                    <TR>
                      <TD colSpan={4} className="py-6 text-center text-ink-subtle">
                        No materials currently available to return from production
                      </TD>
                    </TR>
                  ) : (
                    visibleRows.map((r) => {
                      const isExceeding = r.returnQuantity !== '' && Number(r.returnQuantity) > r.returnableQuantity

                      return (
                        <TR key={r.materialId} className="hover:bg-surface-2 transition-colors">
                          <TD className="py-2.5 px-3.5 font-medium text-ink">
                            {r.materialName}
                          </TD>
                          <TD className="py-2.5 px-3 text-right tabular-nums text-ink-subtle">
                            {formatQuantity(r.returnableQuantity)}
                          </TD>
                          <TD className="py-2.5 px-3 text-right">
                            <Input
                              dense
                              type="number"
                              min="0"
                              step="any"
                              placeholder="0"
                              value={r.returnQuantity}
                              onChange={(e) => handleRowQuantityChange(r.materialId, e.target.value)}
                              className={`w-28 ml-auto [&_input]:text-right [&_input]:tabular-nums ${
                                isExceeding
                                  ? '[&_input]:border-destructive [&_input]:bg-destructive-soft [&_input]:text-destructive'
                                  : ''
                              }`}
                            />
                          </TD>
                          <TD className="py-2.5 px-3.5 text-ink-subtle tabular-nums">
                            {r.unitOfMeasure}
                          </TD>
                        </TR>
                      )
                    })
                  )}
                </TBody>
            </Table>
          </div>

          {/* Notes */}
          <Textarea
            label="Notes"
            rows={2}
            placeholder="Reason for returning unused materials..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <ModalFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => handleSubmit(false)}
            >
              Save draft
            </Button>

            <Button
              type="button"
              variant="primary"
              disabled={isSubmitting}
              onClick={() => handleSubmit(true)}
            >
              <span>{isSubmitting ? 'Posting...' : 'Post return'}</span>
            </Button>
          </ModalFooter>
        </div>
      </div>
    </Modal>
  )
}
