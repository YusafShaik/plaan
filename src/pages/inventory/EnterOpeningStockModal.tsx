import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  X,
  Plus,
  Trash2,
  Search,
  Check,
  ChevronDown,
  History,
  PackageCheck,
  AlertCircle,
  Eye,
} from 'lucide-react'
import { cn } from '../../lib/cn'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { DateField } from '../../components/ui/DateField'
import {
  fieldChrome,
  fieldChromeFocus,
  fieldChromeIdle,
} from '../../components/ui/fieldStyles'
import { Badge } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { inventoryService } from '../../services/inventoryService'
import { masterDataService } from '../../services/masterDataService'
import { useAuth } from '../../hooks/useAuth'
import { confirmAction, toast } from '../../lib/feedback'
import { formatShortDate } from '../../lib/format'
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
  unitOfMeasure: string
  lotCode: string
  expiryDate: string
  isDropdownOpen: boolean
  searchQuery: string
}

const emptyRow = (id: string): ItemRowState => ({
  id,
  itemId: null,
  quantity: '',
  unitOfMeasure: '',
  lotCode: '',
  expiryDate: '',
  isDropdownOpen: false,
  searchQuery: '',
})

export function EnterOpeningStockModal({
  isOpen,
  onClose,
  onSuccess,
}: EnterOpeningStockModalProps) {
  const { orgConfig } = useAuth()
  const lotMode = orgConfig?.flowPolicies?.lotTracking ?? 'NONE'
  const lotEnabled = lotMode !== 'NONE'
  const lotRequired = lotMode === 'REQUIRED'
  const [activeTab, setActiveTab] = useState<'form' | 'history'>('form')

  // Form states
  const [openingStockNumber, setOpeningStockNumber] = useState('OS-...')
  const [openingDate, setOpeningDate] = useState(() => new Date().toISOString().split('T')[0])
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<ItemRowState[]>([emptyRow('row-1')])

  // Editing state
  const [editingDraftId, setEditingDraftId] = useState<number | null>(null)

  // Master data
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])

  // Warehouse dropdown
  const [isWarehouseDropdownOpen, setIsWarehouseDropdownOpen] = useState(false)
  const [warehouseSearch, setWarehouseSearch] = useState('')
  const warehouseRef = useRef<HTMLDivElement>(null)

  // Items container ref for outside click
  const itemsContainerRef = useRef<HTMLDivElement>(null)

  // History list
  const [historyList, setHistoryList] = useState<OpeningStock[]>([])
  const [isHistoryLoading, setIsHistoryLoading] = useState(false)

  // Details Modal
  const [detailsStock, setDetailsStock] = useState<OpeningStock | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  // Status and error
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (warehouseRef.current && !warehouseRef.current.contains(event.target as Node)) {
        setIsWarehouseDropdownOpen(false)
      }
      if (itemsContainerRef.current && !itemsContainerRef.current.contains(event.target as Node)) {
        setRows((prev) => prev.map((r) => (r.isDropdownOpen ? { ...r, isDropdownOpen: false } : r)))
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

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

  // Load next number, warehouses and items when modal opens
  useEffect(() => {
    if (!isOpen) return

    // Load next opening stock number
    inventoryService
      .getNextOpeningStockNumber()
      .then((res) => {
        if (!editingDraftId) {
          setOpeningStockNumber(res.nextCode)
        }
      })
      .catch((err) => console.error('Failed to get next opening stock number', err))

    // Load active warehouses
    masterDataService
      .getWarehouses({ active: true, size: 100 })
      .then((res) => setWarehouses(res.content))
      .catch((err) => console.error('Failed to load warehouses', err))

    // Load active items
    masterDataService
      .getItems({ active: true, size: 200 })
      .then((res) => setItems(res.content))
      .catch((err) => console.error('Failed to load items', err))

    loadHistory()
  }, [isOpen, editingDraftId, loadHistory])

  // Filtered warehouses
  const filteredWarehouses = useMemo(() => {
    if (!warehouseSearch.trim()) return warehouses
    const q = warehouseSearch.trim().toLowerCase()
    return warehouses.filter(
      (w) => w.name.toLowerCase().includes(q) || w.warehouseCode.toLowerCase().includes(q)
    )
  }, [warehouses, warehouseSearch])

  // Selected warehouse object
  const selectedWarehouse = useMemo(() => {
    return warehouses.find((w) => w.id === selectedWarehouseId) || null
  }, [warehouses, selectedWarehouseId])

  // Selected item IDs across all rows to prevent duplicate selection
  const selectedItemIds = useMemo(() => {
    return new Set(rows.map((r) => r.itemId).filter((id): id is number => id !== null))
  }, [rows])

  // Add Item Row
  const handleAddRow = () => {
    setRows((prev) => [...prev, emptyRow(`row-${Date.now()}-${Math.random()}`)])
  }

  // Remove Item Row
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

  // Update Item in Row
  const handleSelectItem = (rowId: string, item: Item) => {
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? {
              ...r,
              itemId: item.id,
              unitOfMeasure: item.unitOfMeasure,
              isDropdownOpen: false,
              searchQuery: '',
            }
          : r
      )
    )
  }

  // Update Quantity in Row
  const handleQuantityChange = (rowId: string, val: string) => {
    const num = val === '' ? '' : parseFloat(val)
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, quantity: isNaN(num as number) ? '' : num } : r))
    )
  }

  // Toggle Row Dropdown
  const handleToggleRowDropdown = (rowId: string, open: boolean) => {
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, isDropdownOpen: open } : { ...r, isDropdownOpen: false }))
    )
  }

  // Row Search Query Change
  const handleRowSearchChange = (rowId: string, query: string) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, searchQuery: query } : r)))
  }

  // Validate form
  const validate = (): string | null => {
    if (!selectedWarehouseId) {
      return 'Please select a warehouse.'
    }
    if (!openingDate) {
      return 'Please specify the opening date.'
    }
    const validRows = rows.filter((r) => r.itemId !== null)
    if (validRows.length === 0) {
      return 'Please select at least one item.'
    }
    for (const r of validRows) {
      if (r.quantity === '' || Number(r.quantity) <= 0) {
        const itemObj = items.find((i) => i.id === r.itemId)
        return `Quantity for ${itemObj?.name || 'item'} must be greater than zero.`
      }
      if (lotRequired && (!r.lotCode.trim() || !r.expiryDate)) {
        const itemObj = items.find((i) => i.id === r.itemId)
        return `Lot / batch and expiry are required for ${itemObj?.name || 'item'}.`
      }
    }
    return null
  }

  // Submit form (Save Draft or Post)
  const handleSubmit = async (postImmediately: boolean) => {
    setError(null)
    setSuccessMessage(null)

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
      }))

    setIsSubmitting(true)
    try {
      if (editingDraftId) {
        // Updating existing draft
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
        // Creating new opening stock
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
        setActiveTab('history')
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred while saving opening stock.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Resume editing a draft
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
        isDropdownOpen: false,
        searchQuery: '',
      }))
    )
    setError(null)
    setSuccessMessage(null)
    setActiveTab('form')
  }

  // Cancel a draft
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

  // Reset form to blank
  const resetForm = () => {
    setEditingDraftId(null)
    setOpeningDate(new Date().toISOString().split('T')[0])
    setSelectedWarehouseId(null)
    setNotes('')
    setError(null)
    setSuccessMessage(null)
    setRows([emptyRow('row-1')])
    inventoryService
      .getNextOpeningStockNumber()
      .then((res) => setOpeningStockNumber(res.nextCode))
      .catch(console.error)
  }

  const handleClose = () => {
    if (isSubmitting) return
    resetForm()
    onClose()
  }

  if (!isOpen) return null

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        className="!max-w-[720px] max-h-[92vh] overflow-y-auto p-5 sm:p-7"
      >
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-hairline">
            <div>
              <p className="text-xs font-medium text-ink-subtle">
                Inventory / Opening stock / {editingDraftId ? 'Edit draft' : 'New'}
              </p>
              <h2 className="text-xl font-semibold tracking-[-0.4px] text-ink mt-0.5">
                {editingDraftId ? `Edit opening stock (${openingStockNumber})` : 'Enter opening stock'}
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="rounded-md p-1.5 text-ink-subtle hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Feedback banners */}
          {error && (
            <div className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive-soft p-3 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <p className="flex-1 font-medium">{error}</p>
            </div>
          )}

          {successMessage && (
            <div className="flex items-start gap-2.5 rounded-md border border-success/30 bg-success-soft p-3 text-xs text-success">
              <PackageCheck className="h-4 w-4 shrink-0 mt-0.5" />
              <p className="flex-1 font-medium">{successMessage}</p>
            </div>
          )}

          {/* Form Mode */}
          {activeTab === 'form' ? (
            <div className="space-y-4">
              {/* Top row: Reference Number (left 50%) and Opening Date (right 50%) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Reference Number"
                  value={openingStockNumber}
                  disabled
                  hint="Auto-generated"
                  className="[&_input]:tabular-nums [&_input]:text-ink-subtle"
                />

                <DateField
                  label="Opening Date *"
                  value={openingDate}
                  onChange={(e) => setOpeningDate(e.target.value)}
                />
              </div>

              {/* Warehouse * (Full width row) */}
              <div className="relative" ref={warehouseRef}>
                <button
                  type="button"
                  onClick={() => setIsWarehouseDropdownOpen(!isWarehouseDropdownOpen)}
                  className={cn(
                    'flex min-h-14 w-full flex-col justify-center px-3.5 py-2 text-left cursor-pointer transition-all duration-150',
                    fieldChrome,
                    isWarehouseDropdownOpen ? fieldChromeFocus : fieldChromeIdle
                  )}
                >
                  <span className="text-xs font-medium text-ink-subtle select-none leading-none">
                    Warehouse <span className="text-destructive">*</span>
                  </span>
                  <span className="mt-1 flex w-full items-center justify-between gap-2 text-sm font-medium min-w-0">
                    <span
                      className={cn(
                        'truncate',
                        selectedWarehouse ? 'text-ink' : 'text-ink-tertiary'
                      )}
                    >
                      {selectedWarehouse
                        ? `${selectedWarehouse.name} (${selectedWarehouse.warehouseCode})`
                        : 'Select warehouse...'}
                    </span>
                    <ChevronDown className="h-4 w-4 text-ink-subtle shrink-0" />
                  </span>
                </button>

                {isWarehouseDropdownOpen && (
                  <div className="absolute left-0 top-[calc(100%+4px)] z-50 w-full rounded-lg border border-hairline-strong bg-surface-4 p-2 shadow-panel animate-in fade-in-50 zoom-in-95 duration-100">
                    <div className="relative mb-1.5">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-subtle" />
                      <input
                        type="text"
                        placeholder="Search warehouse..."
                        value={warehouseSearch}
                        onChange={(e) => setWarehouseSearch(e.target.value)}
                        className="flex h-8 w-full rounded-md border border-hairline bg-surface-2 pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:border-primary"
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-0.5">
                      {filteredWarehouses.length === 0 ? (
                        <p className="p-2.5 text-center text-xs text-ink-subtle">
                          No warehouses found
                        </p>
                      ) : (
                        filteredWarehouses.map((w) => {
                          const isSelected = selectedWarehouseId === w.id
                          return (
                            <div
                              key={w.id}
                              onMouseDown={(e) => {
                                e.preventDefault()
                                e.stopPropagation()
                                setSelectedWarehouseId(w.id)
                                setIsWarehouseDropdownOpen(false)
                                setWarehouseSearch('')
                              }}
                              className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-xs cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-surface-2 text-ink font-semibold'
                                  : 'text-ink-subtle hover:bg-surface-2 hover:text-ink'
                              }`}
                            >
                              <div className="text-left">
                                <p className="font-medium text-ink">{w.name}</p>
                                <p className="text-xs text-ink-subtle tabular-nums">
                                  {w.warehouseCode}
                                </p>
                              </div>
                              {isSelected && (
                                <Check className="h-4 w-4 text-ink stroke-[2.5]" />
                              )}
                            </div>
                          )
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Items Section */}
              <div className="space-y-2 pt-2 border-t border-hairline" ref={itemsContainerRef}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-ink">
                    Opening stock items
                  </h3>
                </div>

                {/* Column Headers */}
                <div className="flex items-center gap-3 px-1 text-xs font-medium text-ink-subtle">
                  <div className="flex-1">Item</div>
                  <div className="w-28 sm:w-36">Quantity</div>
                  {lotEnabled && (
                    <div className="w-28 sm:w-32">Lot / batch{lotRequired ? ' *' : ''}</div>
                  )}
                  {lotEnabled && (
                    <div className="w-32 sm:w-36">Expiry{lotRequired ? ' *' : ''}</div>
                  )}
                  <div className="w-14 sm:w-16">UOM</div>
                  <div className="w-9 text-center"></div>
                </div>

                {/* Rows (Clean flex layout with NO table clipping!) */}
                <div className="space-y-2.5">
                  {rows.map((row, index) => {
                    const itemObj = items.find((i) => i.id === row.itemId)
                    const filteredRowItems = items.filter((it) => {
                      if (row.itemId !== it.id && selectedItemIds.has(it.id)) return false
                      if (!row.searchQuery.trim()) return true
                      const q = row.searchQuery.trim().toLowerCase()
                      return (
                        it.name.toLowerCase().includes(q) || it.itemCode.toLowerCase().includes(q)
                      )
                    })

                    return (
                      <div
                        key={row.id}
                        className="flex items-center gap-3 relative"
                        style={{ zIndex: 40 - index }}
                      >
                        {/* Item Selector Dropdown */}
                        <div className="flex-1 min-w-0 relative">
                          <button
                            type="button"
                            onClick={() => handleToggleRowDropdown(row.id, !row.isDropdownOpen)}
                            className="flex h-10 w-full items-center justify-between rounded-md border border-hairline bg-surface-2 px-3 text-xs text-ink hover:border-primary transition-colors cursor-pointer"
                          >
                            <span className={itemObj ? 'font-medium truncate' : 'text-ink-subtle'}>
                              {itemObj ? `${itemObj.name} (${itemObj.itemCode})` : 'Select item...'}
                            </span>
                            <ChevronDown className="h-4 w-4 text-ink-subtle shrink-0 ml-1" />
                          </button>

                          {row.isDropdownOpen && (
                            <div className="absolute left-0 top-[calc(100%+4px)] z-50 w-full min-w-[300px] rounded-lg border border-hairline-strong bg-surface-4 p-2 shadow-panel animate-in fade-in-50 zoom-in-95 duration-100">
                              <div className="relative mb-1.5">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-subtle" />
                                <input
                                  type="text"
                                  placeholder="Search item code or name..."
                                  value={row.searchQuery}
                                  onChange={(e) => handleRowSearchChange(row.id, e.target.value)}
                                  className="flex h-8 w-full rounded-md border border-hairline bg-surface-2 pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:border-primary"
                                  autoFocus
                                  onClick={(e) => e.stopPropagation()}
                                />
                              </div>
                              <div className="max-h-48 overflow-y-auto space-y-0.5">
                                {filteredRowItems.length === 0 ? (
                                  <p className="p-3 text-center text-xs text-ink-subtle">
                                    No items available
                                  </p>
                                ) : (
                                  filteredRowItems.map((it) => {
                                    const isSelected = row.itemId === it.id
                                    return (
                                      <div
                                        key={it.id}
                                        onMouseDown={(e) => {
                                          e.preventDefault()
                                          e.stopPropagation()
                                          handleSelectItem(row.id, it)
                                        }}
                                        className={`flex w-full items-center justify-between rounded-md p-2 text-xs cursor-pointer transition-colors ${
                                          isSelected
                                            ? 'bg-surface-2 text-ink font-semibold'
                                            : 'text-ink-subtle hover:bg-surface-2 hover:text-ink'
                                        }`}
                                      >
                                        <div className="text-left">
                                          <p className="font-medium text-ink">{it.name}</p>
                                          <p className="text-xs text-ink-subtle tabular-nums">
                                            {it.itemCode} · UOM: {it.unitOfMeasure}
                                          </p>
                                        </div>
                                        {isSelected && (
                                          <Check className="h-4 w-4 text-ink stroke-[2.5]" />
                                        )}
                                      </div>
                                    )
                                  })
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Quantity Input */}
                        <div className="w-28 sm:w-36 shrink-0">
                          <Input
                            dense
                            type="number"
                            min="0.001"
                            step="any"
                            placeholder="e.g. 500"
                            value={row.quantity}
                            onChange={(e) => handleQuantityChange(row.id, e.target.value)}
                            className="[&_input]:tabular-nums"
                          />
                        </div>

                        {lotEnabled && (
                          <div className="w-28 sm:w-32 shrink-0">
                            <Input
                              dense
                              type="text"
                              placeholder="LOT-…"
                              value={row.lotCode}
                              onChange={(e) => handleLotChange(row.id, 'lotCode', e.target.value)}
                            />
                          </div>
                        )}

                        {lotEnabled && (
                          <div className="w-32 sm:w-36 shrink-0">
                            <Input
                              dense
                              type="date"
                              value={row.expiryDate}
                              onChange={(e) => handleLotChange(row.id, 'expiryDate', e.target.value)}
                            />
                          </div>
                        )}

                        {/* UOM */}
                        <div className="w-14 sm:w-16 shrink-0">
                          <span className="text-xs font-medium text-ink-subtle truncate block">
                            {row.unitOfMeasure || '—'}
                          </span>
                        </div>

                        {/* Delete Row Button */}
                        <div className="w-9 shrink-0 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.id)}
                            className="rounded-md p-2 text-ink-subtle hover:text-destructive hover:bg-destructive-soft transition-colors cursor-pointer"
                            title="Remove line item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* + Add Item Button */}
                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-surface-2 px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-2 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add item</span>
                  </button>
                </div>
              </div>

              {/* Notes */}
              <div
                className={cn(
                  'group relative flex min-h-14 w-full flex-col rounded-md px-3.5 py-2',
                  fieldChrome,
                  fieldChromeIdle
                )}
              >
                <span className="text-xs font-medium text-ink-subtle leading-none">
                  Notes <span className="font-normal">(Optional)</span>
                </span>
                <textarea
                  rows={2}
                  placeholder="Initial inventory migration..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full resize-none border-0 bg-transparent p-0 text-sm font-medium text-ink placeholder:text-ink-tertiary focus:outline-none focus:ring-0"
                />
              </div>

              {/* Bottom Actions */}
              <div className="flex items-center justify-between pt-3 border-t border-hairline">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('history')
                      setIsHistoryLoading(true)
                      loadHistory()
                    }}
                    className="text-xs text-ink-subtle hover:text-ink inline-flex items-center gap-1.5 cursor-pointer underline underline-offset-4"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>View History & Drafts ({historyList.length})</span>
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => handleSubmit(false)}
                  >
                    Save draft
                  </Button>

                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => handleSubmit(true)}
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    <span>{isSubmitting ? 'Posting...' : 'Post opening stock'}</span>
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            /* History & Drafts Mode */
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2">
                <p className="text-xs text-ink-subtle">
                  Previous opening stock initialization documents and drafts.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveTab('form')}
                  className="text-xs cursor-pointer"
                >
                  ← Back to Enter Stock
                </Button>
              </div>

              {isHistoryLoading ? (
                <div className="py-12 text-center">
                  <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  <p className="mt-2 text-xs text-ink-subtle">Loading history...</p>
                </div>
              ) : historyList.length === 0 ? (
                <div className="py-12 text-center rounded-md border border-hairline bg-surface-2">
                  <p className="text-xs font-medium text-ink">No opening stock records found</p>
                  <p className="mt-1 text-xs text-ink-subtle">
                    Use the 'Enter Stock' tab to initialize materials.
                  </p>
                </div>
              ) : (
                <Table className="border-0 rounded-none shadow-none">
              <THead>
                <tr>
                  <TH className="py-2.5">Reference</TH>
                        <TH className="py-2.5">Date</TH>
                        <TH className="py-2.5">Warehouse</TH>
                        <TH className="py-2.5 text-center">Items</TH>
                        <TH className="py-2.5">Status</TH>
                        <TH className="py-2.5 text-right">Actions</TH>
                      </tr>
                    </THead>
                    <TBody className="divide-y divide-hairline">
                      {historyList.map((stock) => (
                        <TR key={stock.id} className="hover:bg-surface-2/20 transition-colors">
                          <TD className="py-2.5 px-3.5 tabular-nums font-medium text-ink">
                            {stock.openingStockNumber}
                          </TD>
                          <TD className="py-2.5 px-3.5 tabular-nums text-ink-subtle">
                            {formatShortDate(stock.openingDate)}
                          </TD>
                          <TD className="py-2.5 px-3.5 text-ink">
                            {stock.warehouseName}
                          </TD>
                          <TD className="py-2.5 px-3.5 text-center tabular-nums">
                            {stock.totalItems}
                          </TD>
                          <TD className="py-2.5 px-3.5">
                            {stock.status === 'POSTED' && (
                              <Badge variant="success">Posted</Badge>
                            )}
                            {stock.status === 'DRAFT' && (
                              <Badge variant="warning">Draft</Badge>
                            )}
                            {stock.status === 'CANCELLED' && (
                              <Badge variant="destructive">Cancelled</Badge>
                            )}
                          </TD>
                          <TD className="py-2.5 px-3.5 text-right space-x-1.5 whitespace-nowrap">
                            {stock.status === 'DRAFT' ? (
                              <>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handleEditDraft(stock)}
                                  className="h-7 px-2.5 text-xs cursor-pointer"
                                >
                                  Edit / Post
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
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setDetailsStock(stock)
                                  setIsDetailsOpen(true)
                                }}
                                className="h-7 px-2.5 text-xs cursor-pointer inline-flex items-center gap-1"
                              >
                                <Eye className="h-3 w-3" />
                                <span>View</span>
                              </Button>
                            )}
                          </TD>
                        </TR>
                      ))}
                    </TBody>
            </Table>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Details View Modal */}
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
