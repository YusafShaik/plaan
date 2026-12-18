import { Fragment, useState, useEffect } from 'react'
import { AlertCircle, PackageCheck, Sparkles } from 'lucide-react'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input, ReadOnlyField, Textarea } from '../../components/ui/Input'
import { DateField } from '../../components/ui/DateField'
import { SerialNumbersInput, useItemTrackingModes } from '../../components/ui/SerialNumbersInput'
import { BinSelect, useWarehouseBins } from '../../components/ui/BinSelect'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { toast } from '../../lib/feedback'
import { manufacturingService } from '../../services/manufacturingService'
import type {
  ProductionOrder,
  ProductionOrderAvailability,
  MaterialIssue,
} from '../../types/manufacturing'

export interface CreateMaterialIssueModalProps {
  isOpen: boolean
  order: ProductionOrder | null
  availability?: ProductionOrderAvailability | null
  initialDraft?: MaterialIssue | null
  onClose: () => void
  onSuccess: () => void
}

interface IssueRowState {
  materialId: number
  materialCode: string
  materialName: string
  pendingQuantity: number
  onHandQuantity: number
  issueQuantity: number | string
  lotCode: string
  serialNumbers: string[]
  binId: number | null
  unitOfMeasure: string
}

export function CreateMaterialIssueModal({
  isOpen,
  order,
  availability,
  initialDraft,
  onClose,
  onSuccess,
}: CreateMaterialIssueModalProps) {
  const itemTrackingModes = useItemTrackingModes(isOpen)
  const warehouseBins = useWarehouseBins(order?.sourceWarehouseId, isOpen)
  const [issueNumber, setIssueNumber] = useState('MI-...')
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().split('T')[0])
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<IssueRowState[]>([])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Initialize form state
  useEffect(() => {
    if (!isOpen || !order) return

    if (!initialDraft) {
      manufacturingService
        .getNextMaterialIssueNumber()
        .then((res) => setIssueNumber(res.nextCode))
        .catch(console.error)

      Promise.resolve().then(() => {
        setIssueDate(new Date().toISOString().split('T')[0])
        setNotes('')
        setError(null)

        // Initialize rows from order requirements & availability
        const initialRows: IssueRowState[] = order.items.map((it) => {
          const avail = availability?.items.find((a) => a.materialId === it.materialId)
          const onHand = avail?.onHandQuantity ?? it.onHandQuantity ?? 0
          const required = it.requiredQuantity
          const issued = it.issuedQuantity ?? 0
          const pending = Math.max(0, required - issued)

          // Default initial issue quantity: fill available by default or pending
          const defaultIssueQty = pending > 0 && onHand > 0 ? Math.min(pending, onHand) : ''

          return {
            materialId: it.materialId,
            materialCode: it.materialCode,
            materialName: it.materialName,
            pendingQuantity: pending,
            onHandQuantity: onHand,
            issueQuantity: defaultIssueQty,
            lotCode: '',
            serialNumbers: [],
            binId: null,
            unitOfMeasure: it.unitOfMeasure,
          }
        })

        setRows(initialRows)
      })
    } else {
      Promise.resolve().then(() => {
        setIssueNumber(initialDraft.issueNumber)
        setIssueDate(initialDraft.issueDate)
        setNotes(initialDraft.notes || '')
        setError(null)

        const draftRows: IssueRowState[] = order.items.map((it) => {
          const draftItem = initialDraft.items.find((di) => di.materialId === it.materialId)
          const avail = availability?.items.find((a) => a.materialId === it.materialId)
          const onHand = avail?.onHandQuantity ?? it.onHandQuantity ?? 0
          const required = it.requiredQuantity
          const issued = it.issuedQuantity ?? 0
          const pending = Math.max(0, required - issued)

          return {
            materialId: it.materialId,
            materialCode: it.materialCode,
            materialName: it.materialName,
            pendingQuantity: pending,
            onHandQuantity: onHand,
            issueQuantity: draftItem ? draftItem.issueQuantity : '',
            lotCode: draftItem?.lotCode || '',
            serialNumbers: draftItem?.serialNumbers || [],
            binId: null,
            unitOfMeasure: it.unitOfMeasure,
          }
        })

        setRows(draftRows)
      })
    }
  }, [isOpen, order, availability, initialDraft])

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
      prev.map((r) => (r.materialId === materialId ? { ...r, issueQuantity: val } : r))
    )
  }

  // Quick action: Fill available quantities
  const handleFillAvailable = () => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        issueQuantity: Math.min(r.pendingQuantity, r.onHandQuantity),
      }))
    )
  }

  const validate = (): string | null => {
    let hasAtLeastOne = false

    for (const r of rows) {
      const qty = r.issueQuantity === '' ? 0 : Number(r.issueQuantity)
      if (qty < 0) {
        return `Issue quantity cannot be negative for ${r.materialName}.`
      }
      if (qty > r.pendingQuantity) {
        return `Cannot issue ${qty} ${r.unitOfMeasure} for ${r.materialName}. Pending required quantity is only ${formatQuantity(r.pendingQuantity)} ${r.unitOfMeasure}.`
      }
      if (qty > r.onHandQuantity) {
        return `Insufficient warehouse stock for ${r.materialName}. On hand: ${formatQuantity(r.onHandQuantity)} ${r.unitOfMeasure}, requested: ${qty} ${r.unitOfMeasure}.`
      }
      if (qty > 0) {
        hasAtLeastOne = true
      }
    }

    if (!hasAtLeastOne) {
      return 'Please enter an issue quantity greater than zero for at least one material.'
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
        issueQuantity: r.issueQuantity === '' ? 0 : Number(r.issueQuantity),
        lotCode: r.lotCode.trim() || null,
        serialNumbers: r.serialNumbers.length > 0 ? r.serialNumbers : undefined,
        binId: r.binId ?? undefined,
      }))

      if (initialDraft) {
        await manufacturingService.updateMaterialIssue(initialDraft.id, {
          issueDate,
          notes: notes.trim() || undefined,
          postImmediately,
          items: itemsPayload,
        })
      } else {
        await manufacturingService.createMaterialIssue({
          issueNumber: issueNumber.startsWith('MI-') && !issueNumber.includes('...') ? issueNumber : undefined,
          issueDate,
          productionOrderId: order.id,
          notes: notes.trim() || undefined,
          postImmediately,
          items: itemsPayload,
        })
      }

      toast.success(
        postImmediately
          ? 'Material issue posted and handed over to production.'
          : 'Draft material issue saved.'
      )
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred while saving material issue.')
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
          title={initialDraft ? `Edit material issue (${issueNumber})` : 'Issue materials'}
          subtitle={`Production order · ${order.orderNumber}`}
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
              label="Material issue number"
              value={issueNumber}
              suffix="Auto"
              valueClassName="tabular-nums"
            />

            <DateField
              label="Issue date *"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
            />

            <ReadOnlyField
              label="Production order"
              value={`${order.orderNumber} (${order.productName})`}
              valueClassName="tabular-nums"
            />

            <ReadOnlyField
              label="Source warehouse"
              value={`${order.sourceWarehouseName} (${order.sourceWarehouseCode})`}
            />
          </div>

          {/* Section: Materials to issue */}
          <div className="space-y-2.5 pt-2 border-t border-hairline/70">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Materials to issue
                </h3>
                <p className="text-xs text-ink-subtle">
                  Specify issue quantities against remaining order requirements.
                </p>
              </div>
              <span className="text-xs text-ink-subtle">
                {rows.length} components
              </span>
            </div>

            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH className="py-2.5">Material</TH>
                    <TH className="py-2.5 text-right">Pending</TH>
                    <TH className="py-2.5 text-right">On Hand</TH>
                    <TH className="py-2.5 text-right w-36">Issue Qty</TH>
                    <TH className="py-2.5">UOM</TH>
                  </tr>
                </THead>
                <TBody className="divide-y divide-hairline">
                  {rows.map((r) => {
                    const isExceedingPending = r.issueQuantity !== '' && Number(r.issueQuantity) > r.pendingQuantity
                    const isExceedingOnHand = r.issueQuantity !== '' && Number(r.issueQuantity) > r.onHandQuantity
                    const mode = itemTrackingModes[r.materialId] || 'NONE'
                    const numQty = r.issueQuantity === '' ? 0 : Number(r.issueQuantity)

                    return (
                      <Fragment key={r.materialId}>
                        <TR className="hover:bg-surface-2 transition-colors">
                          <TD className="py-2.5 px-3.5">
                            <p className="font-medium text-ink">{r.materialName}</p>
                            <p className="text-xs text-ink-subtle tabular-nums">
                              {r.materialCode}
                            </p>
                          </TD>
                          <TD className="py-2.5 px-3 text-right tabular-nums text-ink-subtle">
                            {formatQuantity(r.pendingQuantity)}
                          </TD>
                          <TD className="py-2.5 px-3 text-right tabular-nums font-medium text-ink">
                            {formatQuantity(r.onHandQuantity)}
                          </TD>
                          <TD className="py-2.5 px-3 text-right">
                            <Input
                              dense
                              type="number"
                              min="0"
                              step="any"
                              placeholder="0"
                              value={r.issueQuantity}
                              onChange={(e) => handleRowQuantityChange(r.materialId, e.target.value)}
                              className={`w-28 ml-auto [&_input]:text-right [&_input]:tabular-nums ${
                                isExceedingPending || isExceedingOnHand
                                  ? '[&_input]:border-destructive [&_input]:bg-destructive-soft [&_input]:text-destructive'
                                  : ''
                              }`}
                            />
                          </TD>
                          <TD className="py-2.5 px-3.5 text-ink-subtle">
                            {r.unitOfMeasure}
                          </TD>
                        </TR>
                        {(mode === 'LOT' || mode === 'SERIAL' || warehouseBins.length > 0) && numQty > 0 && (
                          <TR>
                            <TD colSpan={5} className="bg-surface-1/50 px-3.5 py-2 space-y-2">
                              {warehouseBins.length > 0 && (
                                <BinSelect
                                  bins={warehouseBins}
                                  label="Pick from bin (optional)"
                                  value={r.binId}
                                  onChange={(binId) =>
                                    setRows((prev) =>
                                      prev.map((row) =>
                                        row.materialId === r.materialId ? { ...row, binId } : row
                                      )
                                    )
                                  }
                                />
                              )}
                              {mode === 'SERIAL' ? (
                                <SerialNumbersInput
                                  itemId={r.materialId}
                                  warehouseId={order?.sourceWarehouseId}
                                  expectedCount={Math.round(numQty)}
                                  value={r.serialNumbers}
                                  onChange={(serialNumbers) =>
                                    setRows((prev) =>
                                      prev.map((row) =>
                                        row.materialId === r.materialId
                                          ? { ...row, serialNumbers }
                                          : row
                                      )
                                    )
                                  }
                                  mode="PICK_AVAILABLE"
                                />
                              ) : mode === 'LOT' ? (
                                <Input
                                  dense
                                  label="Lot / batch (optional override for traceability)"
                                  placeholder="Leave blank to auto-FIFO"
                                  value={r.lotCode}
                                  onChange={(e) =>
                                    setRows((prev) =>
                                      prev.map((row) =>
                                        row.materialId === r.materialId
                                          ? { ...row, lotCode: e.target.value }
                                          : row
                                      )
                                    )
                                  }
                                />
                              ) : null}
                            </TD>
                          </TR>
                        )}
                      </Fragment>
                    )
                  })}
                </TBody>
            </Table>

            {/* Quick action button: Fill available quantities */}
            <div className="pt-0.5">
              <button
                type="button"
                onClick={handleFillAvailable}
                className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 hover:border-primary transition-colors cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-warning" />
                <span>Fill available quantities</span>
              </button>
            </div>
          </div>

          {/* Notes */}
          <Textarea
            label="Notes"
            rows={2}
            placeholder="Additional material issue information..."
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
              <PackageCheck className="h-3.5 w-3.5" />
              <span>{isSubmitting ? 'Posting...' : 'Post issue'}</span>
            </Button>
          </ModalFooter>
        </div>
      </div>
    </Modal>
  )
}
