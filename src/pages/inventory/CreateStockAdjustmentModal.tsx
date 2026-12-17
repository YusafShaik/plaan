import { useState, useEffect, useMemo, useCallback } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DateField } from '../../components/ui/DateField'
import { Input, Textarea } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { fieldLabel } from '../../components/ui/fieldStyles'
import { cn } from '../../lib/cn'
import { toast } from '../../lib/feedback'
import { formatQuantity } from '../../lib/format'
import { inventoryService } from '../../services/inventoryService'
import { masterDataService } from '../../services/masterDataService'
import type { Warehouse, Item } from '../../types/masterData'
import type {
  StockAdjustment,
  StockAdjustmentItemPayload,
  ItemOnHandStock,
} from '../../types/inventory'

export interface CreateStockAdjustmentModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialDraft?: StockAdjustment | null
  initialPreselect?: { itemId?: number; warehouseId?: number } | null
}

interface AdjustmentItemRowState {
  id: string
  itemId: number | null
  systemQuantity: number | ''
  physicalQuantity: string | number
  difference: number | ''
  unitOfMeasure: string
}

const emptyAdjustmentRow = (id: string): AdjustmentItemRowState => ({
  id,
  itemId: null,
  systemQuantity: '',
  physicalQuantity: '',
  difference: '',
  unitOfMeasure: '',
})

const COMMON_REASONS = [
  'Physical count',
  'Material damage',
  'Stock correction',
  'Material loss',
  'Theft',
  'Other',
]

export function CreateStockAdjustmentModal({
  isOpen,
  onClose,
  onSuccess,
  initialDraft,
  initialPreselect = null,
}: CreateStockAdjustmentModalProps) {
  const [adjustmentNumber, setAdjustmentNumber] = useState('SA-...')
  const [adjustmentDate, setAdjustmentDate] = useState(() => new Date().toISOString().split('T')[0])
  const [warehouseId, setWarehouseId] = useState<number | null>(null)
  const [reason, setReason] = useState('Physical count')
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<AdjustmentItemRowState[]>([emptyAdjustmentRow('row-1')])

  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [warehouseStockMap, setWarehouseStockMap] = useState<Map<number, number>>(new Map())

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const resetForm = useCallback(() => {
    setAdjustmentDate(new Date().toISOString().split('T')[0])
    setWarehouseId(null)
    setReason('Physical count')
    setNotes('')
    setError(null)
    setRows([emptyAdjustmentRow(`row-${Date.now()}`)])
  }, [])

  const handleClose = useCallback(() => {
    if (isSubmitting) return
    resetForm()
    onClose()
  }, [isSubmitting, onClose, resetForm])

  useEffect(() => {
    if (!isOpen) return

    if (!initialDraft) {
      Promise.resolve().then(() => {
        resetForm()
        if (initialPreselect?.warehouseId) {
          setWarehouseId(initialPreselect.warehouseId)
        }
        if (initialPreselect?.itemId) {
          setRows([
            {
              id: `pre-${Date.now()}`,
              itemId: initialPreselect.itemId,
              systemQuantity: '',
              physicalQuantity: '',
              difference: '',
              unitOfMeasure: '',
            },
          ])
        }
      })
      inventoryService
        .getNextAdjustmentNumber()
        .then((res) => setAdjustmentNumber(res.nextCode))
        .catch(console.error)
    } else {
      Promise.resolve().then(() => {
        setAdjustmentNumber(initialDraft.adjustmentNumber)
        setAdjustmentDate(initialDraft.adjustmentDate)
        setWarehouseId(initialDraft.warehouseId)
        setReason(initialDraft.reason)
        setNotes(initialDraft.notes || '')
        setRows(
          initialDraft.items.map((it) => ({
            id: `item-${it.id}`,
            itemId: it.itemId,
            systemQuantity: it.systemQuantity,
            physicalQuantity: it.physicalQuantity,
            difference: it.adjustmentQuantity,
            unitOfMeasure: it.unitOfMeasure,
          }))
        )
      })
    }

    masterDataService
      .getWarehouses({ active: true, size: 100 })
      .then((res) => setWarehouses(res.content))
      .catch(console.error)

    masterDataService
      .getItems({ active: true, size: 200 })
      .then((res) => {
        setItems(res.content)
        if (!initialDraft && initialPreselect?.itemId) {
          const matched = res.content.find((i) => i.id === initialPreselect.itemId)
          if (matched) {
            setRows((prev) =>
              prev.map((r) =>
                r.itemId === matched.id ? { ...r, unitOfMeasure: matched.unitOfMeasure } : r
              )
            )
          }
        }
      })
      .catch(console.error)
  }, [isOpen, initialDraft, initialPreselect, resetForm])

  useEffect(() => {
    if (!warehouseId) {
      Promise.resolve().then(() => setWarehouseStockMap(new Map()))
      return
    }

    inventoryService
      .getWarehouseStock(warehouseId)
      .then((stockList: ItemOnHandStock[]) => {
        const map = new Map<number, number>()
        stockList.forEach((s) => map.set(s.itemId, s.onHandQuantity))
        setWarehouseStockMap(map)

        setRows((prev) =>
          prev.map((r) => {
            if (r.itemId !== null) {
              const currentStock = map.get(r.itemId) ?? 0
              const phyNum =
                r.physicalQuantity !== '' && !Number.isNaN(Number(r.physicalQuantity))
                  ? Number(r.physicalQuantity)
                  : null
              return {
                ...r,
                systemQuantity: currentStock,
                difference: phyNum !== null ? phyNum - currentStock : '',
              }
            }
            return r
          })
        )
      })
      .catch(console.error)
  }, [warehouseId])

  const selectedItemIds = useMemo(
    () => new Set(rows.map((r) => r.itemId).filter((id): id is number => id !== null)),
    [rows]
  )

  const handleSelectItemId = (rowId: string, itemIdStr: string) => {
    const idNum = itemIdStr ? Number(itemIdStr) : null
    const item = items.find((i) => i.id === idNum)
    const currentOnHand = idNum && warehouseId ? warehouseStockMap.get(idNum) ?? 0 : ''
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r
        const phyNum =
          r.physicalQuantity !== '' && !Number.isNaN(Number(r.physicalQuantity))
            ? Number(r.physicalQuantity)
            : null
        const diff =
          phyNum !== null && typeof currentOnHand === 'number'
            ? phyNum - currentOnHand
            : ''
        return {
          ...r,
          itemId: idNum,
          systemQuantity: currentOnHand,
          difference: diff,
          unitOfMeasure: item?.unitOfMeasure || '',
        }
      })
    )
  }

  const handlePhysicalQtyChange = (rowId: string, value: string) => {
    if (value !== '' && Number(value) < 0) return
    const parsed = parseFloat(value)
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r
        const sys = typeof r.systemQuantity === 'number' ? r.systemQuantity : 0
        const diff = value === '' || Number.isNaN(parsed) ? '' : parsed - sys
        return { ...r, physicalQuantity: value, difference: diff }
      })
    )
  }

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      emptyAdjustmentRow(`row-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`),
    ])
  }

  const handleRemoveRow = (id: string) => {
    if (rows.length === 1) {
      setRows([emptyAdjustmentRow(`row-${Date.now()}`)])
      return
    }
    setRows((prev) => prev.filter((r) => r.id !== id))
  }

  const validate = (): string | null => {
    if (!warehouseId) return 'Please select a warehouse.'
    if (!reason.trim()) return 'Adjustment reason is required.'
    if (reason === 'Other' && !notes.trim()) {
      return 'Notes are required when Reason is "Other".'
    }

    const validRows = rows.filter((r) => r.itemId !== null)
    if (validRows.length === 0) return 'Please select at least one item to adjust.'

    const seen = new Set<number>()
    for (const r of validRows) {
      if (seen.has(r.itemId!)) {
        const itemObj = items.find((i) => i.id === r.itemId)
        return `Duplicate item: ${itemObj?.name || 'Item'}. Each item can only be adjusted once per document.`
      }
      seen.add(r.itemId!)
    }

    for (const r of validRows) {
      if (r.physicalQuantity === '' || Number.isNaN(Number(r.physicalQuantity))) {
        const itemObj = items.find((i) => i.id === r.itemId)
        return `Please enter a physical quantity for ${itemObj?.name || 'all items'}.`
      }
      if (Number(r.physicalQuantity) < 0) {
        const itemObj = items.find((i) => i.id === r.itemId)
        return `Physical quantity cannot be negative for ${itemObj?.name || 'item'}.`
      }
    }

    return null
  }

  const handleSubmit = async (postImmediately: boolean) => {
    const valError = validate()
    if (valError) {
      setError(valError)
      return
    }

    const validRows = rows.filter((r) => r.itemId !== null)

    if (postImmediately) {
      const hasNonZeroDiff = validRows.some((r) => {
        const sys = typeof r.systemQuantity === 'number' ? r.systemQuantity : 0
        const phy = Number(r.physicalQuantity)
        return phy - sys !== 0
      })
      if (!hasNonZeroDiff) {
        setError('At least one item must have a non-zero adjustment difference before posting.')
        return
      }
    }

    try {
      setIsSubmitting(true)
      setError(null)

      const payloadItems: StockAdjustmentItemPayload[] = validRows.map((r) => ({
        itemId: r.itemId!,
        physicalQuantity: Number(r.physicalQuantity),
        systemQuantity: typeof r.systemQuantity === 'number' ? r.systemQuantity : 0,
      }))

      if (initialDraft) {
        await inventoryService.updateStockAdjustment(initialDraft.id, {
          warehouseId: warehouseId!,
          adjustmentDate,
          reason,
          notes: notes.trim() || undefined,
          items: payloadItems,
        })
        if (postImmediately) {
          await inventoryService.postStockAdjustment(initialDraft.id)
        }
      } else {
        await inventoryService.createStockAdjustment({
          adjustmentNumber: adjustmentNumber.startsWith('SA-') ? adjustmentNumber : undefined,
          warehouseId: warehouseId!,
          adjustmentDate,
          reason,
          notes: notes.trim() || undefined,
          postImmediately,
          items: payloadItems,
        })
      }

      toast.success(
        postImmediately
          ? 'Stock adjustment posted and inventory updated.'
          : 'Draft stock adjustment saved.'
      )
      onSuccess()
      resetForm()
      onClose()
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'An error occurred while saving stock adjustment.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      className="!max-w-[540px] max-h-[90vh] overflow-y-auto"
    >
      <div className="space-y-5">
        <ModalHeader
          title={initialDraft ? 'Edit stock adjustment' : 'Create stock adjustment'}
          subtitle="Reconcile physical counts against system stock."
          badge={
            initialDraft ? (
              <Badge variant="warning" size="sm">
                {adjustmentNumber}
              </Badge>
            ) : undefined
          }
          onClose={handleClose}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Warehouse"
              value={warehouseId ?? ''}
              onChange={(v) => setWarehouseId(v ? Number(v) : null)}
              disabled={isSubmitting}
              placeholder="Select warehouse"
              options={warehouses.map((w) => ({
                value: String(w.id),
                label: w.name,
                meta: w.warehouseCode,
              }))}
            />

            <Select
              label="Reason"
              value={reason}
              onChange={setReason}
              disabled={isSubmitting}
              placeholder="Select reason"
              options={COMMON_REASONS.map((r) => ({ value: r, label: r }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Reference number"
              value={adjustmentNumber}
              disabled
              className="[&_input]:tabular-nums [&_input]:text-ink-subtle"
              rightElement={<span className="text-[11.5px] text-ink-tertiary">Auto</span>}
            />
            <DateField
              label="Adjustment date"
              value={adjustmentDate}
              onChange={(e) => setAdjustmentDate(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="border-t border-hairline/70 pt-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className={fieldLabel + ' mb-0'}>Items</span>
              <span className="text-[11.5px] text-ink-tertiary">
                {warehouseId
                  ? 'Item & physical count'
                  : 'Select a warehouse to view system stock'}
              </span>
            </div>

            <div className="space-y-2.5">
              {rows.map((row) => {
                const availableItems = items.filter(
                  (it) => row.itemId === it.id || !selectedItemIds.has(it.id)
                )
                const sysQty = typeof row.systemQuantity === 'number' ? row.systemQuantity : null
                const diff = typeof row.difference === 'number' ? row.difference : null

                return (
                  <div key={row.id} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <Select
                          searchable
                          value={row.itemId ?? ''}
                          onChange={(val) => handleSelectItemId(row.id, val)}
                          disabled={isSubmitting}
                          placeholder="Select item"
                          options={availableItems.map((it) => {
                            const itemStock = warehouseId
                              ? warehouseStockMap.get(it.id) ?? 0
                              : null
                            return {
                              value: String(it.id),
                              label: it.name,
                              meta:
                                itemStock !== null
                                  ? `${it.itemCode} · ${formatQuantity(itemStock)} ${it.unitOfMeasure}`
                                  : `${it.itemCode} · ${it.unitOfMeasure}`,
                            }
                          })}
                        />
                      </div>

                      <div className="w-32 shrink-0">
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Count"
                          value={row.physicalQuantity}
                          onChange={(e) => handlePhysicalQtyChange(row.id, e.target.value)}
                          disabled={isSubmitting}
                          className="[&_input]:tabular-nums [&_input]:pr-11"
                          rightElement={
                            row.unitOfMeasure ? (
                              <span className="text-[11px] font-medium text-ink-tertiary uppercase">
                                {row.unitOfMeasure}
                              </span>
                            ) : undefined
                          }
                        />
                      </div>

                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.id)}
                          disabled={isSubmitting}
                          className="flex h-9 w-8 shrink-0 items-center justify-center rounded-md text-ink-tertiary hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
                          aria-label="Remove item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {warehouseId && row.itemId && (
                      <div className="flex items-center justify-between text-[11.5px] tabular-nums pl-0.5 pr-1">
                        <span className="text-ink-tertiary">
                          System stock: {sysQty !== null ? formatQuantity(sysQty) : '0'}{' '}
                          {row.unitOfMeasure}
                        </span>
                        {diff !== null && (
                          <span
                            className={cn(
                              'font-medium',
                              diff > 0
                                ? 'text-success'
                                : diff < 0
                                  ? 'text-destructive'
                                  : 'text-ink-tertiary'
                            )}
                          >
                            {diff > 0
                              ? `+${formatQuantity(diff)} ${row.unitOfMeasure}`
                              : diff < 0
                                ? `${formatQuantity(diff)} ${row.unitOfMeasure}`
                                : 'No variance'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            <button
              type="button"
              onClick={handleAddRow}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add another item
            </button>
          </div>

          <Textarea
            label={reason === 'Other' ? 'Notes *' : 'Notes (optional)'}
            rows={2}
            placeholder="Explain the reason for the stock difference..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isSubmitting}
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={handleClose}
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
              {isSubmitting ? 'Posting...' : 'Post adjustment'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
