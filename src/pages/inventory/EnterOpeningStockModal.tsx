import { useState, useEffect, useMemo, useCallback } from 'react'
import { ArrowLeft, Eye, History, Plus, Trash2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DateField } from '../../components/ui/DateField'
import { Input, Textarea } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { resolveItemLotPolicy } from '../../components/ui/SerialNumbersInput'
import { fieldLabel } from '../../components/ui/fieldStyles'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { confirmAction, toast } from '../../lib/feedback'
import { formatShortDate } from '../../lib/format'
import { inventoryService } from '../../services/inventoryService'
import { masterDataService } from '../../services/masterDataService'
import { OpeningStockDetailsModal } from './OpeningStockDetailsModal'
import type { Warehouse, Item } from '../../types/masterData'
import type { OpeningStock, OpeningStockItemPayload } from '../../types/inventory'

export interface EnterOpeningStockModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
}

interface ItemRowState {
  id: string
  itemId: number | null
  quantity: number | ''
  unitCost: number | ''
  unitOfMeasure: string
  lotCode: string
  expiryDate: string
}

const emptyRow = (id: string): ItemRowState => ({
  id,
  itemId: null,
  quantity: '',
  unitCost: '',
  unitOfMeasure: '',
  lotCode: '',
  expiryDate: '',
})

export function EnterOpeningStockModal({
  isOpen,
  onClose,
  onSuccess,
}: EnterOpeningStockModalProps) {
  const [viewMode, setViewMode] = useState<'form' | 'history'>('form')

  const [openingStockNumber, setOpeningStockNumber] = useState('OS-...')
  const [openingDate, setOpeningDate] = useState(() => new Date().toISOString().split('T')[0])
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<ItemRowState[]>([emptyRow('row-1')])
  const [editingDraftId, setEditingDraftId] = useState<number | null>(null)

  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [historyList, setHistoryList] = useState<OpeningStock[]>([])
  const [isHistoryLoading, setIsHistoryLoading] = useState(false)

  const [detailsStock, setDetailsStock] = useState<OpeningStock | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadHistory = useCallback(() => {
    inventoryService
      .getOpeningStocks({ size: 50, sortBy: 'createdAt', direction: 'desc' })
      .then((res) => {
        setHistoryList(res.content)
        setIsHistoryLoading(false)
      })
      .catch((err) => {
        console.error('Failed to load opening stock history', err)
        setIsHistoryLoading(false)
      })
  }, [])

  useEffect(() => {
    if (!isOpen) return

    inventoryService
      .getNextOpeningStockNumber()
      .then((res) => {
        if (!editingDraftId) setOpeningStockNumber(res.nextCode)
      })
      .catch((err) => console.error('Failed to get next opening stock number', err))

    masterDataService
      .getWarehouses({ active: true, size: 100 })
      .then((res) => setWarehouses(res.content))
      .catch((err) => console.error('Failed to load warehouses', err))

    masterDataService
      .getItems({ active: true, size: 200 })
      .then((res) => setItems(res.content))
      .catch((err) => console.error('Failed to load items', err))

    loadHistory()
  }, [isOpen, editingDraftId, loadHistory])

  const selectedItemIds = useMemo(
    () => new Set(rows.map((r) => r.itemId).filter((id): id is number => id !== null)),
    [rows]
  )

  const handleAddRow = () => {
    setRows((prev) => [...prev, emptyRow(`row-${Date.now()}-${Math.random()}`)])
  }

  const handleRemoveRow = (rowId: string) => {
    if (rows.length <= 1) {
      setRows([emptyRow(`row-${Date.now()}`)])
      return
    }
    setRows((prev) => prev.filter((r) => r.id !== rowId))
  }

  const handleLotChange = (rowId: string, field: 'lotCode' | 'expiryDate', value: string) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, [field]: value } : r)))
  }

  const handleSelectItemId = (rowId: string, itemIdStr: string) => {
    const idNum = itemIdStr ? Number(itemIdStr) : null
    const found = items.find((it) => it.id === idNum)
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? { ...r, itemId: idNum, unitOfMeasure: found?.unitOfMeasure || '' }
          : r
      )
    )
  }

  const handleQuantityChange = (rowId: string, val: string) => {
    const num = val === '' ? '' : parseFloat(val)
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId ? { ...r, quantity: Number.isNaN(num as number) ? '' : num } : r
      )
    )
  }

  const resetForm = useCallback(() => {
    setEditingDraftId(null)
    setOpeningDate(new Date().toISOString().split('T')[0])
    setSelectedWarehouseId(null)
    setNotes('')
    setError(null)
    setRows([emptyRow('row-1')])
    setViewMode('form')
    inventoryService
      .getNextOpeningStockNumber()
      .then((res) => setOpeningStockNumber(res.nextCode))
      .catch(console.error)
  }, [])

  const handleClose = useCallback(() => {
    if (isSubmitting || isDetailsOpen) return
    resetForm()
    onClose()
  }, [isSubmitting, isDetailsOpen, onClose, resetForm])

  const validate = (): string | null => {
    if (!selectedWarehouseId) return 'Please select a warehouse.'
    if (!openingDate) return 'Please specify the opening date.'
    const validRows = rows.filter((r) => r.itemId !== null)
    if (validRows.length === 0) return 'Please select at least one item.'
    for (const r of validRows) {
      if (r.quantity === '' || Number(r.quantity) <= 0) {
        const itemObj = items.find((i) => i.id === r.itemId)
        return `Quantity for ${itemObj?.name || 'item'} must be greater than zero.`
      }
      const itemObj = items.find((i) => i.id === r.itemId)
      const itemPolicy = resolveItemLotPolicy(itemObj?.trackingMode)
      if (itemPolicy.requireLot && !r.lotCode.trim()) {
        return `Lot / batch is required for ${itemObj?.name || 'item'}.`
      }
      if (itemPolicy.requireExpiry && !r.expiryDate) {
        return `Expiry date is required for ${itemObj?.name || 'item'}.`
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

    const payloadItems: OpeningStockItemPayload[] = rows
      .filter((r) => r.itemId !== null && Number(r.quantity) > 0)
      .map((r) => ({
        itemId: r.itemId as number,
        quantity: Number(r.quantity),
        lotCode: r.lotCode.trim() || null,
        expiryDate: r.expiryDate || null,
        unitCost: r.unitCost !== '' && Number(r.unitCost) >= 0 ? Number(r.unitCost) : null,
      }))

    setIsSubmitting(true)
    try {
      if (editingDraftId) {
        await inventoryService.updateOpeningStock(editingDraftId, {
          warehouseId: selectedWarehouseId!,
          openingDate,
          notes: notes.trim() || undefined,
          items: payloadItems,
        })
        if (postImmediately) {
          await inventoryService.postOpeningStock(editingDraftId)
        }
      } else {
        await inventoryService.createOpeningStock({
          warehouseId: selectedWarehouseId!,
          openingDate,
          notes: notes.trim() || undefined,
          postImmediately,
          items: payloadItems,
        })
      }

      toast.success(
        postImmediately
          ? 'Opening stock posted and inventory updated.'
          : 'Draft opening stock saved.'
      )
      loadHistory()
      onSuccess()
      resetForm()
      if (postImmediately) {
        onClose()
      } else {
        setViewMode('history')
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'An error occurred while saving opening stock.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEditDraft = (stock: OpeningStock) => {
    setEditingDraftId(stock.id)
    setOpeningStockNumber(stock.openingStockNumber)
    setSelectedWarehouseId(stock.warehouseId)
    setOpeningDate(stock.openingDate)
    setNotes(stock.notes || '')
    setRows(
      stock.items.map((it) => ({
        id: `item-${it.id}`,
        itemId: it.itemId,
        quantity: it.quantity,
        unitOfMeasure: it.unitOfMeasure,
        lotCode: it.lotCode || '',
        expiryDate: it.expiryDate || '',
        unitCost: it.unitCost ?? '',
      }))
    )
    setError(null)
    setViewMode('form')
  }

  const handleCancelDraft = async (id: number) => {
    const ok = await confirmAction({
      title: 'Cancel draft opening stock?',
      description: 'This draft opening stock entry will be cancelled.',
      confirmLabel: 'Cancel draft',
    })
    if (!ok) return
    try {
      await inventoryService.cancelOpeningStock(id)
      loadHistory()
      onSuccess()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel draft')
    }
  }

  if (!isOpen) return null

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        className="!max-w-[540px] max-h-[90vh] overflow-y-auto"
      >
        <div className="space-y-5">
          <ModalHeader
            title={
              viewMode === 'history'
                ? 'Opening stock history'
                : editingDraftId
                  ? `Edit opening stock`
                  : 'Enter opening stock'
            }
            subtitle={
              viewMode === 'form'
                ? 'Initialize inventory balances for a warehouse.'
                : 'Saved drafts and posted opening balance documents.'
            }
            badge={
              viewMode === 'form' && editingDraftId ? (
                <Badge variant="warning" size="sm">
                  {openingStockNumber}
                </Badge>
              ) : undefined
            }
            onClose={handleClose}
            disabled={isSubmitting}
          />

          {error && <Alert variant="destructive">{error}</Alert>}

          {viewMode === 'form' ? (
            <div className="space-y-5">
              <Select
                label="Warehouse"
                value={selectedWarehouseId ?? ''}
                onChange={(v) => setSelectedWarehouseId(v ? Number(v) : null)}
                disabled={isSubmitting}
                placeholder="Select warehouse"
                options={warehouses.map((w) => ({
                  value: String(w.id),
                  label: w.name,
                  meta: w.warehouseCode,
                }))}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Reference number"
                  value={openingStockNumber}
                  disabled
                  className="[&_input]:tabular-nums [&_input]:text-ink-subtle"
                  rightElement={
                    <span className="text-[11.5px] text-ink-tertiary">Auto</span>
                  }
                />
                <DateField
                  label="Opening date"
                  value={openingDate}
                  onChange={(e) => setOpeningDate(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>

              <div className="border-t border-hairline/70 pt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className={fieldLabel + ' mb-0'}>Items</span>
                  <span className="text-[11.5px] text-ink-tertiary">
                    Item &amp; initial quantity
                  </span>
                </div>

                <div className="space-y-2.5">
                  {rows.map((row) => {
                    const availableItems = items.filter(
                      (it) => row.itemId === it.id || !selectedItemIds.has(it.id)
                    )
                    return (
                      <div key={row.id} className="space-y-2">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 min-w-0">
                            <Select
                              searchable
                              value={row.itemId ?? ''}
                              onChange={(val) => handleSelectItemId(row.id, val)}
                              disabled={isSubmitting}
                              placeholder="Select item"
                              options={availableItems.map((it) => ({
                                value: String(it.id),
                                label: it.name,
                                meta: `${it.itemCode} · ${it.unitOfMeasure}`,
                              }))}
                            />
                          </div>
                          <div className="w-28 shrink-0">
                            <Input
                              type="number"
                              min="0.001"
                              step="any"
                              placeholder="Qty"
                              value={row.quantity}
                              onChange={(e) => handleQuantityChange(row.id, e.target.value)}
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
                          <div className="w-24 shrink-0">
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="Unit cost"
                              value={row.unitCost}
                              onChange={(e) => {
                                const val = e.target.value
                                const num = val === '' ? '' : parseFloat(val)
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, unitCost: val === '' || Number.isNaN(num) ? '' : num }
                                      : r
                                  )
                                )
                              }}
                              disabled={isSubmitting}
                              className="[&_input]:tabular-nums"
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

                        {(() => {
                          const rowItem = items.find((i) => i.id === row.itemId)
                          const itemPolicy = resolveItemLotPolicy(rowItem?.trackingMode)
                          if (!itemPolicy.showLot && !itemPolicy.showExpiry) return null
                          return (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                              {itemPolicy.showLot && (
                                <Input
                                  dense
                                  type="text"
                                  label={itemPolicy.requireLot ? 'Lot / batch *' : 'Lot / batch (optional)'}
                                  placeholder="LOT-…"
                                  value={row.lotCode}
                                  onChange={(e) =>
                                    handleLotChange(row.id, 'lotCode', e.target.value)
                                  }
                                  disabled={isSubmitting}
                                />
                              )}
                              {itemPolicy.showExpiry && (
                                <DateField
                                  dense
                                  label={itemPolicy.requireExpiry ? 'Expiry *' : 'Expiry (optional)'}
                                  value={row.expiryDate}
                                  onChange={(e) =>
                                    handleLotChange(row.id, 'expiryDate', e.target.value)
                                  }
                                  disabled={isSubmitting}
                                />
                              )}
                            </div>
                          )
                        })()}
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
                placeholder="Initial inventory migration..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={isSubmitting}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('history')
                    setIsHistoryLoading(true)
                    loadHistory()
                  }}
                  className="inline-flex items-center gap-1.5 text-[13px] text-ink-tertiary hover:text-ink transition-colors cursor-pointer"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>History ({historyList.length})</span>
                </button>

                <div className="flex items-center gap-2">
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
                    {isSubmitting ? 'Posting...' : 'Post stock'}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {isHistoryLoading ? (
                <div className="py-12 text-center">
                  <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  <p className="mt-2 text-xs text-ink-subtle">Loading history...</p>
                </div>
              ) : historyList.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-[13.5px] font-medium text-ink">
                    No opening stock records yet
                  </p>
                  <p className="mt-1 text-[12.5px] text-ink-tertiary">
                    Entries you save as draft or post will appear here.
                  </p>
                </div>
              ) : (
                <Table variant="list" bare>
                  <THead>
                    <tr>
                      <TH>Reference</TH>
                      <TH>Date</TH>
                      <TH>Warehouse</TH>
                      <TH>Status</TH>
                      <TH className="text-right" aria-label="Actions" />
                    </tr>
                  </THead>
                  <TBody>
                    {historyList.map((stock) => (
                      <TR key={stock.id}>
                        <TD className="tabular-nums font-medium text-ink whitespace-nowrap">
                          {stock.openingStockNumber}
                        </TD>
                        <TD className="tabular-nums text-ink-subtle whitespace-nowrap">
                          {formatShortDate(stock.openingDate)}
                        </TD>
                        <TD className="text-ink truncate max-w-[130px]">
                          {stock.warehouseName}
                        </TD>
                        <TD>
                          {stock.status === 'POSTED' && (
                            <Badge variant="success" size="sm">Posted</Badge>
                          )}
                          {stock.status === 'DRAFT' && (
                            <Badge variant="warning" size="sm">Draft</Badge>
                          )}
                          {stock.status === 'CANCELLED' && (
                            <Badge variant="destructive" size="sm">Cancelled</Badge>
                          )}
                        </TD>
                        <TD className="text-right space-x-1.5 whitespace-nowrap">
                          {stock.status === 'DRAFT' ? (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleEditDraft(stock)}
                              >
                                Edit
                              </Button>
                              <button
                                type="button"
                                onClick={() => handleCancelDraft(stock.id)}
                                className="text-xs text-destructive hover:underline cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setDetailsStock(stock)
                                setIsDetailsOpen(true)
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View
                            </Button>
                          )}
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}

              <div className="flex items-center justify-between pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setViewMode('form')}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {editingDraftId ? 'Continue draft' : 'Enter opening stock'}
                </Button>
                <Button type="button" variant="secondary" onClick={handleClose}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {isDetailsOpen && detailsStock && (
        <OpeningStockDetailsModal
          isOpen={isDetailsOpen}
          openingStock={detailsStock}
          onClose={() => {
            setIsDetailsOpen(false)
            setDetailsStock(null)
          }}
        />
      )}
    </>
  )
}
