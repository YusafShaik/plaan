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
  MaterialConsumption,
} from '../../types/manufacturing'

export interface RecordMaterialConsumptionModalProps {
  isOpen: boolean
  order: ProductionOrder | null
  initialDraft?: MaterialConsumption | null
  onClose: () => void
  onSuccess: () => void
}

interface ConsumptionRowState {
  materialId: number
  materialCode: string
  materialName: string
  availableInProduction: number
  consumeQuantity: number | string
  unitOfMeasure: string
}

export function RecordMaterialConsumptionModal({
  isOpen,
  order,
  initialDraft,
  onClose,
  onSuccess,
}: RecordMaterialConsumptionModalProps) {
  const [consumptionNumber, setConsumptionNumber] = useState('MC-...')
  const [consumptionDate, setConsumptionDate] = useState(() => new Date().toISOString().split('T')[0])
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<ConsumptionRowState[]>([])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !order) return

    if (!initialDraft) {
      manufacturingService
        .getNextMaterialConsumptionNumber()
        .then((res) => setConsumptionNumber(res.nextCode))
        .catch(console.error)

      Promise.resolve().then(() => {
        setConsumptionDate(new Date().toISOString().split('T')[0])
        setNotes('')
        setError(null)

        const initialRows: ConsumptionRowState[] = order.items.map((it) => {
          const issued = it.issuedQuantity ?? 0
          const consumed = it.consumedQuantity ?? 0
          const returned = it.returnedQuantity ?? 0
          const available = it.remainingQuantity ?? Math.max(0, issued - consumed - returned)

          return {
            materialId: it.materialId,
            materialCode: it.materialCode,
            materialName: it.materialName,
            availableInProduction: available,
            consumeQuantity: available > 0 ? available : '',
            unitOfMeasure: it.unitOfMeasure,
          }
        })

        setRows(initialRows)
      })
    } else {
      Promise.resolve().then(() => {
        setConsumptionNumber(initialDraft.consumptionNumber)
        setConsumptionDate(initialDraft.consumptionDate)
        setNotes(initialDraft.notes || '')
        setError(null)

        const draftRows: ConsumptionRowState[] = order.items.map((it) => {
          const draftItem = initialDraft.items.find((di) => di.materialId === it.materialId)
          const issued = it.issuedQuantity ?? 0
          const consumed = it.consumedQuantity ?? 0
          const returned = it.returnedQuantity ?? 0
          const available = it.remainingQuantity ?? Math.max(0, issued - consumed - returned)

          return {
            materialId: it.materialId,
            materialCode: it.materialCode,
            materialName: it.materialName,
            availableInProduction: available,
            consumeQuantity: draftItem ? draftItem.consumedQuantity : '',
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
      prev.map((r) => (r.materialId === materialId ? { ...r, consumeQuantity: val } : r))
    )
  }

  // Quick action: Consume all remaining materials
  const handleConsumeAll = () => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        consumeQuantity: r.availableInProduction,
      }))
    )
  }

  const validate = (): string | null => {
    let hasAtLeastOne = false

    for (const r of rows) {
      const qty = r.consumeQuantity === '' ? 0 : Number(r.consumeQuantity)
      if (qty < 0) {
        return `Consumed quantity cannot be negative for ${r.materialName}.`
      }
      if (qty > r.availableInProduction) {
        return `Cannot consume ${qty} ${r.unitOfMeasure} for ${r.materialName}. Available in production is only ${formatQuantity(r.availableInProduction)} ${r.unitOfMeasure}.`
      }
      if (qty > 0) {
        hasAtLeastOne = true
      }
    }

    if (!hasAtLeastOne) {
      return 'Please enter a consumed quantity greater than zero for at least one material.'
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
        consumedQuantity: r.consumeQuantity === '' ? 0 : Number(r.consumeQuantity),
      }))

      if (initialDraft) {
        await manufacturingService.updateMaterialConsumption(initialDraft.id, {
          consumptionDate,
          notes: notes.trim() || undefined,
          postImmediately,
          items: itemsPayload,
        })
      } else {
        await manufacturingService.createMaterialConsumption({
          consumptionNumber: consumptionNumber.startsWith('MC-') && !consumptionNumber.includes('...') ? consumptionNumber : undefined,
          consumptionDate,
          productionOrderId: order.id,
          notes: notes.trim() || undefined,
          postImmediately,
          items: itemsPayload,
        })
      }

      toast.success(
        postImmediately
          ? 'Material consumption posted.'
          : 'Draft material consumption saved.'
      )
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred while saving material consumption.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[740px] max-h-[92vh] overflow-y-auto p-5 sm:p-7"
    >
      <div className="space-y-4">
        <ModalHeader
          title={
            initialDraft
              ? `Edit material consumption (${consumptionNumber})`
              : 'Record material consumption'
          }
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

        {/* Form Body */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <ReadOnlyField
              label="Consumption number"
              value={consumptionNumber}
              valueClassName="tabular-nums"
            />

            <DateField
              label="Consumption date *"
              value={consumptionDate}
              onChange={(e) => setConsumptionDate(e.target.value)}
            />
          </div>

          <ReadOnlyField
            label="Production order"
            value={order.orderNumber}
            valueClassName="tabular-nums"
          />

          <div className="space-y-2.5 pt-1">
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH className="py-2.5">Material</TH>
                    <TH className="py-2.5 text-right">Available in production</TH>
                    <TH className="py-2.5 text-right w-40">Consume Qty</TH>
                    <TH className="py-2.5 text-right">Remaining</TH>
                  </tr>
                </THead>
                <TBody className="divide-y divide-hairline">
                  {rows.map((r) => {
                    const entered = r.consumeQuantity === '' ? 0 : Number(r.consumeQuantity)
                    const remaining = Math.max(0, r.availableInProduction - entered)
                    const isExceeding = entered > r.availableInProduction

                    return (
                      <TR key={r.materialId} className="hover:bg-surface-2 transition-colors">
                        <TD className="py-2.5 px-3.5 font-medium text-ink">
                          {r.materialName}
                        </TD>
                        <TD className="py-2.5 px-3 text-right tabular-nums text-ink-subtle">
                          {formatQuantity(r.availableInProduction)}
                        </TD>
                        <TD className="py-2.5 px-3 text-right">
                          <Input
                            dense
                            type="number"
                            min="0"
                            step="any"
                            placeholder="0"
                            value={r.consumeQuantity}
                            onChange={(e) => handleRowQuantityChange(r.materialId, e.target.value)}
                            className={`w-28 ml-auto [&_input]:text-right [&_input]:tabular-nums ${
                              isExceeding
                                ? '[&_input]:border-destructive [&_input]:bg-destructive-soft [&_input]:text-destructive'
                                : ''
                            }`}
                          />
                        </TD>
                        <TD className="py-2.5 px-3.5 text-right tabular-nums font-medium">
                          <span className={remaining === 0 ? 'text-success font-semibold' : 'text-ink'}>
                            {formatQuantity(remaining)}
                          </span>
                        </TD>
                      </TR>
                    )
                  })}
                </TBody>
            </Table>

            {/* Quick action button: Consume all remaining materials */}
            <div className="pt-1">
              <button
                type="button"
                onClick={handleConsumeAll}
                className="w-full py-2 rounded-md border border-hairline bg-surface-2 hover:bg-surface-2 hover:border-primary text-xs font-medium text-ink transition-colors cursor-pointer text-center"
              >
                Consume all remaining materials
              </button>
            </div>
          </div>

          {/* Notes */}
          <Textarea
            label="Notes"
            rows={2}
            placeholder="Optional consumption notes..."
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
              <span>{isSubmitting ? 'Posting...' : 'Post consumption'}</span>
            </Button>
          </ModalFooter>
        </div>
      </div>
    </Modal>
  )
}
