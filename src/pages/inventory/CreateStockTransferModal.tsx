import { useState, useEffect, useMemo, useCallback } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DateField } from '../../components/ui/DateField'
import { Input, Textarea } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { BinSelect, useWarehouseBins } from '../../components/ui/BinSelect'
import { fieldLabel } from '../../components/ui/fieldStyles'
import { cn } from '../../lib/cn'
import { toast } from '../../lib/feedback'
import { formatQuantity } from '../../lib/format'
import { inventoryService } from '../../services/inventoryService'
import { masterDataService } from '../../services/masterDataService'
import type { Warehouse, Item } from '../../types/masterData'
import type {
  StockTransfer,
  StockTransferItemPayload,
  ItemOnHandStock,
} from '../../types/inventory'

export interface CreateStockTransferModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialDraft?: StockTransfer | null
  initialPreselect?: { itemId?: number; warehouseId?: number } | null
}

interface TransferItemRowState {
  id: string
  itemId: number | null
  onHand: number | ''
  transferQuantity: number | ''
  unitOfMeasure: string
  fromBinId: number | null
  toBinId: number | null
}

const emptyTransferRow = (id: string): TransferItemRowState => ({
  id,
  itemId: null,
  onHand: '',
  transferQuantity: '',
  unitOfMeasure: '',
  fromBinId: null,
  toBinId: null,
})

export function CreateStockTransferModal({
  isOpen,
  onClose,
  onSuccess,
  initialDraft,
  initialPreselect = null,
}: CreateStockTransferModalProps) {
  const [transferNumber, setTransferNumber] = useState('ST-...')
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().split('T')[0])
  const [fromWarehouseId, setFromWarehouseId] = useState<number | null>(null)
  const [toWarehouseId, setToWarehouseId] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<TransferItemRowState[]>([emptyTransferRow('row-1')])

  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [warehouseStockMap, setWarehouseStockMap] = useState<Map<number, number>>(new Map())
  const fromBins = useWarehouseBins(fromWarehouseId, isOpen)
  const toBins = useWarehouseBins(toWarehouseId, isOpen)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const resetForm = useCallback(() => {
    setTransferDate(new Date().toISOString().split('T')[0])
    setFromWarehouseId(null)
    setToWarehouseId(null)
    setNotes('')
    setError(null)
    setRows([emptyTransferRow(`row-${Date.now()}`)])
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
          setFromWarehouseId(initialPreselect.warehouseId)
        }
        if (initialPreselect?.itemId) {
          setRows([
            {
              id: `pre-${Date.now()}`,
              itemId: initialPreselect.itemId,
              onHand: '',
              transferQuantity: '',
              unitOfMeasure: '',
              fromBinId: null,
              toBinId: null,
            },
          ])
        }
      })
      inventoryService
        .getNextTransferNumber()
        .then((res) => setTransferNumber(res.nextCode))
        .catch(console.error)
    } else {
      Promise.resolve().then(() => {
        setTransferNumber(initialDraft.transferNumber)
        setTransferDate(initialDraft.transferDate)
        setFromWarehouseId(initialDraft.fromWarehouseId)
        setToWarehouseId(initialDraft.toWarehouseId)
        setNotes(initialDraft.notes || '')
        setRows(
          initialDraft.items.map((it) => ({
            id: `item-${it.id}`,
            itemId: it.itemId,
            onHand: it.onHandInSource ?? '',
            transferQuantity: it.transferQuantity,
            unitOfMeasure: it.unitOfMeasure,
            fromBinId: null,
            toBinId: null,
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
                r.itemId === matched.id
                  ? { ...r, unitOfMeasure: matched.unitOfMeasure }
                  : r
              )
            )
          }
        }
      })
      .catch(console.error)
  }, [isOpen, initialDraft, initialPreselect, resetForm])

  useEffect(() => {
    if (!fromWarehouseId) {
      Promise.resolve().then(() => setWarehouseStockMap(new Map()))
      return
    }

    inventoryService
      .getWarehouseStock(fromWarehouseId)
      .then((stockList: ItemOnHandStock[]) => {
        const map = new Map<number, number>()
        stockList.forEach((s) => map.set(s.itemId, s.onHandQuantity))
        setWarehouseStockMap(map)

        setRows((prev) =>
          prev.map((r) =>
            r.itemId !== null ? { ...r, onHand: map.get(r.itemId) ?? 0 } : r
          )
        )
      })
      .catch((err) => console.error('Failed to load warehouse stock', err))
  }, [fromWarehouseId])

  const selectedFromWarehouse = useMemo(
    () => warehouses.find((w) => w.id === fromWarehouseId) || null,
    [warehouses, fromWarehouseId]
  )

  const selectedItemIds = useMemo(
    () => new Set(rows.map((r) => r.itemId).filter((id): id is number => id !== null)),
    [rows]
  )

  const handleAddRow = () => {
    setRows((prev) => [...prev, emptyTransferRow(`row-${Date.now()}-${Math.random()}`)])
  }

  const handleRemoveRow = (rowId: string) => {
    if (rows.length <= 1) {
      setRows([emptyTransferRow(`row-${Date.now()}`)])
      return
    }
    setRows((prev) => prev.filter((r) => r.id !== rowId))
  }

  const handleSelectItemId = (rowId: string, itemIdStr: string) => {
    const idNum = itemIdStr ? Number(itemIdStr) : null
    const found = items.find((i) => i.id === idNum)
    const onHand = idNum && fromWarehouseId ? warehouseStockMap.get(idNum) ?? 0 : ''
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? {
              ...r,
              itemId: idNum,
              onHand,
              unitOfMeasure: found?.unitOfMeasure || '',
            }
          : r
      )
    )
  }

  const handleQuantityChange = (rowId: string, val: string) => {
    const num = val === '' ? '' : parseFloat(val)
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? { ...r, transferQuantity: Number.isNaN(num as number) ? '' : num }
          : r
      )
    )
  }

  const validate = (): string | null => {
    if (!fromWarehouseId) return 'Please select a source warehouse.'
    if (!toWarehouseId) return 'Please select a destination warehouse.'
    if (fromWarehouseId === toWarehouseId) {
      const validRows = rows.filter((r) => r.itemId !== null)
      const allDistinctBins =
        validRows.length > 0 &&
        validRows.every((r) => r.fromBinId && r.toBinId && r.fromBinId !== r.toBinId)
      if (!allDistinctBins) {
        return 'Select different warehouses or specify distinct source and destination bins for bin-to-bin transfer.'
      }
    }
    if (!transferDate) return 'Please specify the transfer date.'

    const validRows = rows.filter((r) => r.itemId !== null)
    if (validRows.length === 0) return 'Please select at least one item to transfer.'

    for (const r of validRows) {
      const itemObj = items.find((i) => i.id === r.itemId)
      if (r.transferQuantity === '' || Number(r.transferQuantity) <= 0) {
        return `Transfer quantity for ${itemObj?.name || 'item'} must be greater than zero.`
      }

      const available = typeof r.onHand === 'number' ? r.onHand : 0
      if (Number(r.transferQuantity) > available) {
        return `Transfer quantity (${r.transferQuantity}) for ${itemObj?.name || 'item'} exceeds on-hand stock (${available} ${r.unitOfMeasure}) in ${selectedFromWarehouse?.name}.`
      }
    }

    return null
  }

  const handleSubmit = async (postImmediately: boolean) => {
    setError(null)
    const valError = validate()
    if (valError) {
      setError(valError)
      return
    }

    const payloadItems: StockTransferItemPayload[] = rows
      .filter((r) => r.itemId !== null && Number(r.transferQuantity) > 0)
      .map((r) => ({
        itemId: r.itemId as number,
        transferQuantity: Number(r.transferQuantity),
        fromBinId: r.fromBinId ?? undefined,
        toBinId: r.toBinId ?? undefined,
      }))

    setIsSubmitting(true)
    try {
      if (initialDraft) {
        await inventoryService.updateStockTransfer(initialDraft.id, {
          fromWarehouseId: fromWarehouseId!,
          toWarehouseId: toWarehouseId!,
          transferDate,
          notes: notes.trim() || undefined,
          items: payloadItems,
        })
        if (postImmediately) {
          await inventoryService.postStockTransfer(initialDraft.id)
        }
      } else {
        await inventoryService.createStockTransfer({
          fromWarehouseId: fromWarehouseId!,
          toWarehouseId: toWarehouseId!,
          transferDate,
          notes: notes.trim() || undefined,
          postImmediately,
          items: payloadItems,
        })
      }

      toast.success(
        postImmediately
          ? 'Stock transfer posted and inventory updated.'
          : 'Draft stock transfer saved.'
      )
      onSuccess()
      resetForm()
      onClose()
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'An error occurred while saving stock transfer.'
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
          title={initialDraft ? 'Edit stock transfer' : 'Create stock transfer'}
          subtitle="Move available inventory between warehouses."
          badge={
            initialDraft ? (
              <Badge variant="warning" size="sm">
                {transferNumber}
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
              label="From warehouse"
              value={fromWarehouseId ?? ''}
              onChange={(v) => {
                const nextId = v ? Number(v) : null
                setFromWarehouseId(nextId)
                setRows((prev) => prev.map((r) => ({ ...r, fromBinId: null })))
              }}
              disabled={isSubmitting}
              placeholder="Select source"
              options={warehouses.map((w) => ({
                value: String(w.id),
                label: w.name,
                meta: w.warehouseCode,
              }))}
            />

            <Select
              label="To warehouse"
              value={toWarehouseId ?? ''}
              onChange={(v) => setToWarehouseId(v ? Number(v) : null)}
              disabled={isSubmitting}
              placeholder="Select destination"
              options={warehouses.map((w) => ({
                value: String(w.id),
                label: w.name,
                meta: fromWarehouseId === w.id ? 'Source' : w.warehouseCode,
                disabled: fromWarehouseId === w.id,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Reference number"
              value={transferNumber}
              disabled
              className="[&_input]:tabular-nums [&_input]:text-ink-subtle"
              rightElement={<span className="text-[11.5px] text-ink-tertiary">Auto</span>}
            />
            <DateField
              label="Transfer date"
              value={transferDate}
              onChange={(e) => setTransferDate(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="border-t border-hairline/70 pt-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className={fieldLabel + ' mb-0'}>Items</span>
              <span className="text-[11.5px] text-ink-tertiary">
                {fromWarehouseId
                  ? 'Item & transfer quantity'
                  : 'Select a source warehouse to view stock'}
              </span>
            </div>

            <div className="space-y-2.5">
              {rows.map((row) => {
                const availableItems = items.filter(
                  (it) => row.itemId === it.id || !selectedItemIds.has(it.id)
                )
                const onHandVal = typeof row.onHand === 'number' ? row.onHand : 0
                const isOverStock =
                  row.transferQuantity !== '' &&
                  typeof row.onHand === 'number' &&
                  Number(row.transferQuantity) > onHandVal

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
                            const itemStock = fromWarehouseId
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
                          min="0.001"
                          step="any"
                          placeholder="Qty"
                          value={row.transferQuantity}
                          onChange={(e) => handleQuantityChange(row.id, e.target.value)}
                          disabled={isSubmitting}
                          className={cn(
                            '[&_input]:tabular-nums [&_input]:pr-11',
                            isOverStock &&
                              '[&_input]:border-destructive [&_input]:bg-destructive-soft [&_input]:text-destructive [&_input]:focus:ring-destructive'
                          )}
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

                    {fromWarehouseId && row.itemId && (
                      <p
                        className={cn(
                          'text-[11.5px] tabular-nums pl-0.5',
                          isOverStock ? 'text-destructive font-medium' : 'text-ink-tertiary'
                        )}
                      >
                        On hand at {selectedFromWarehouse?.name}: {formatQuantity(onHandVal)}{' '}
                        {row.unitOfMeasure}
                        {isOverStock ? ' — exceeds available stock' : ''}
                      </p>
                    )}

                    {(fromBins.length > 0 || toBins.length > 0) && row.itemId && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <BinSelect
                          bins={fromBins}
                          label="From bin"
                          placeholder="Any / warehouse"
                          value={row.fromBinId}
                          onChange={(fromBinId) =>
                            setRows((prev) =>
                              prev.map((r) => (r.id === row.id ? { ...r, fromBinId } : r))
                            )
                          }
                          disabled={isSubmitting}
                        />
                        <BinSelect
                          bins={toBins}
                          label="To bin"
                          placeholder="Any / warehouse"
                          value={row.toBinId}
                          onChange={(toBinId) =>
                            setRows((prev) =>
                              prev.map((r) => (r.id === row.id ? { ...r, toBinId } : r))
                            )
                          }
                          disabled={isSubmitting}
                        />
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
            label="Notes (optional)"
            rows={2}
            placeholder="Reason for transferring materials..."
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
              {isSubmitting ? 'Posting...' : 'Post transfer'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
