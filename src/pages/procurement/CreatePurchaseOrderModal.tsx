import { useState, useEffect, useMemo, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { CustomFieldsSection } from '../../components/ui/CustomFieldsSection'
import { CreateItemModal } from '../master-data/CreateItemModal'
import { masterDataService } from '../../services/masterDataService'
import { procurementService } from '../../services/procurementService'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate, getCurrencySymbol } from '../../lib/format'
import type { Supplier, Warehouse, Item, ItemType, CreateItemPayload } from '../../types/masterData'
import type { CreatePurchaseOrderPayload, PurchaseOrder, PurchaseOrderStatus } from '../../types/procurement'

export interface CreatePurchaseOrderModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  orderToEdit?: PurchaseOrder | null
  duplicateFrom?: PurchaseOrder | null
  preselectItem?: { itemId: number; quantity?: number } | null
}

interface OrderItemRow {
  rowId: string
  itemId: string
  quantity: number | ''
  unitPrice: number | ''
}

/**
 * Mercury floating split-pane builder adapted for Purchase Orders.
 * @see https://mobbin.com/screens/1f83d611-d50e-4b6b-9629-173ab78083d9
 */
export function CreatePurchaseOrderModal({
  isOpen,
  onClose,
  onSuccess,
  orderToEdit = null,
  duplicateFrom = null,
  preselectItem = null,
}: CreatePurchaseOrderModalProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'
  const currencySymbol = getCurrencySymbol(currency)

  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [itemTypes, setItemTypes] = useState<ItemType[]>([])

  const [poNumber, setPoNumber] = useState('PO-...')
  const [supplierId, setSupplierId] = useState('')
  const [editingSupplier, setEditingSupplier] = useState(true)
  const [warehouseId, setWarehouseId] = useState('')
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().split('T')[0])
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('')
  const [notes, setNotes] = useState('')
  const [showNotes, setShowNotes] = useState(false)
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({})

  const [orderItems, setOrderItems] = useState<OrderItemRow[]>([
    { rowId: 'row-1', itemId: '', quantity: '', unitPrice: '' },
  ])

  const [isItemModalOpen, setIsItemModalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isEditing = Boolean(orderToEdit)

  const resetForm = () => {
    setSupplierId('')
    setEditingSupplier(true)
    setWarehouseId('')
    setOrderDate(new Date().toISOString().split('T')[0])
    setExpectedDeliveryDate('')
    setNotes('')
    setShowNotes(false)
    setCustomFields({})
    setOrderItems([{ rowId: `row-${Date.now()}`, itemId: '', quantity: '', unitPrice: '' }])
    setError(null)
  }

  const handleClose = () => {
    if (isLoading) return
    resetForm()
    onClose()
  }

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading && !isItemModalOpen) {
        onClose()
      }
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, isLoading, isItemModalOpen, onClose])

  useEffect(() => {
    let isMounted = true
    if (!isOpen) return

    const seed = orderToEdit || duplicateFrom
    if (seed) {
      Promise.resolve().then(() => {
        if (!isMounted) return
        setSupplierId(String(seed.supplierId))
        setEditingSupplier(false)
        setWarehouseId(String(seed.receivingWarehouseId))
        setOrderDate(
          orderToEdit ? seed.orderDate : new Date().toISOString().split('T')[0]
        )
        setExpectedDeliveryDate(seed.expectedDeliveryDate || '')
        setNotes(seed.notes || '')
        setShowNotes(Boolean(seed.notes))
        setCustomFields(seed.customFields || {})
        setOrderItems(
          seed.items && seed.items.length > 0
            ? seed.items.map((it, idx) => ({
                rowId: `seed-${idx}-${Date.now()}`,
                itemId: String(it.itemId),
                quantity: it.quantity,
                unitPrice: it.unitPrice,
              }))
            : [{ rowId: `row-${Date.now()}`, itemId: '', quantity: '', unitPrice: '' }]
        )
        if (orderToEdit) {
          setPoNumber(orderToEdit.poNumber)
        }
      })
    } else {
      Promise.resolve().then(() => {
        if (!isMounted) return
        setEditingSupplier(true)
        setShowNotes(false)
        if (preselectItem?.itemId) {
          setOrderItems([
            {
              rowId: `pre-${Date.now()}`,
              itemId: String(preselectItem.itemId),
              quantity: preselectItem.quantity ?? 1,
              unitPrice: '',
            },
          ])
        }
      })
    }

    if (!orderToEdit) {
      procurementService
        .getNextPoNumber()
        .then((res) => {
          if (isMounted && res?.nextCode) setPoNumber(res.nextCode)
        })
        .catch((err) => console.error('Failed to get next PO number', err))
    }

    masterDataService
      .getSuppliers({ active: true, size: 100 })
      .then((res) => {
        if (isMounted) setSuppliers(res.content)
      })
      .catch((err) => console.error('Failed to load suppliers', err))

    masterDataService
      .getWarehouses({ active: true, size: 100 })
      .then((res) => {
        if (isMounted) setWarehouses(res.content)
      })
      .catch((err) => console.error('Failed to load warehouses', err))

    masterDataService
      .getItems({ active: true, size: 200 })
      .then((res) => {
        if (isMounted) setItems(res.content)
      })
      .catch((err) => console.error('Failed to load items', err))

    masterDataService
      .getItemTypes()
      .then((res) => {
        if (isMounted) setItemTypes(res)
      })
      .catch((err) => console.error('Failed to load item types', err))

    return () => {
      isMounted = false
    }
  }, [isOpen, orderToEdit, duplicateFrom])

  const itemsMap = useMemo(() => {
    const map = new Map<number, Item>()
    items.forEach((i) => map.set(i.id, i))
    return map
  }, [items])

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => String(s.id) === supplierId) ?? null,
    [suppliers, supplierId]
  )

  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => String(w.id) === warehouseId) ?? null,
    [warehouses, warehouseId]
  )

  const selectedItemIds = useMemo(() => {
    const ids = new Set<string>()
    orderItems.forEach((r) => {
      if (r.itemId) ids.add(r.itemId)
    })
    return ids
  }, [orderItems])

  const canAddMoreItems = items.length === 0 || selectedItemIds.size < items.length

  const handleAddItemRow = () => {
    if (!canAddMoreItems) {
      setError('All available items are already added to this order. Adjust quantity to increase volume.')
      return
    }
    setOrderItems((prev) => [
      ...prev,
      {
        rowId: `row-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        itemId: '',
        quantity: '',
        unitPrice: '',
      },
    ])
  }

  const handleRemoveItemRow = (rowId: string) => {
    if (orderItems.length <= 1) return
    setOrderItems((prev) => prev.filter((r) => r.rowId !== rowId))
  }

  const handleRowChange = (
    rowId: string,
    field: 'itemId' | 'quantity' | 'unitPrice',
    val: string | number
  ) => {
    setOrderItems((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row
        if (field === 'itemId') {
          return { ...row, itemId: String(val) }
        }
        if (field === 'quantity') {
          const num = typeof val === 'string' ? (val === '' ? '' : parseFloat(val)) : val
          return { ...row, quantity: isNaN(num as number) ? '' : (num as number) }
        }
        if (field === 'unitPrice') {
          const num = typeof val === 'string' ? (val === '' ? '' : parseFloat(val)) : val
          return { ...row, unitPrice: isNaN(num as number) ? '' : (num as number) }
        }
        return row
      })
    )
  }

  const orderTotal = useMemo(() => {
    return orderItems.reduce((acc, row) => {
      const q = typeof row.quantity === 'number' ? row.quantity : 0
      const p = typeof row.unitPrice === 'number' ? row.unitPrice : 0
      return acc + q * p
    }, 0)
  }, [orderItems])

  const handleCreateItemSuccess = async (payload: CreateItemPayload) => {
    const created = await masterDataService.createItem(payload)
    setItems((prev) => [created, ...prev])
    setOrderItems((prev) => {
      const emptyIdx = prev.findIndex((r) => !r.itemId)
      if (emptyIdx >= 0) {
        const copy = [...prev]
        copy[emptyIdx] = { ...copy[emptyIdx], itemId: String(created.id) }
        return copy
      }
      return [
        ...prev,
        { rowId: `row-${Date.now()}`, itemId: String(created.id), quantity: '', unitPrice: '' },
      ]
    })
  }

  const handleSubmit = async (e: FormEvent, targetStatus: PurchaseOrderStatus) => {
    e.preventDefault()
    setError(null)

    if (!supplierId) {
      setError('Please select a supplier.')
      return
    }
    if (!warehouseId) {
      setError('Please select a receiving warehouse.')
      return
    }
    if (!orderDate) {
      setError('Order date is required.')
      return
    }

    const validItems = orderItems.filter((r) => r.itemId && Number(r.quantity) > 0)
    if (validItems.length === 0) {
      setError('Please add at least one line item with valid item and quantity.')
      return
    }

    const itemIds = validItems.map((r) => r.itemId)
    if (new Set(itemIds).size !== itemIds.length) {
      setError('Duplicate items detected. Please adjust the quantity instead of adding the same item multiple times.')
      return
    }

    setIsLoading(true)
    try {
      const lineItems = validItems.map((r) => ({
        itemId: Number(r.itemId),
        quantity: Number(r.quantity),
        unitPrice: Number(r.unitPrice) || 0,
      }))

      if (orderToEdit) {
        await procurementService.updatePurchaseOrder(orderToEdit.id, {
          supplierId: Number(supplierId),
          receivingWarehouseId: Number(warehouseId),
          orderDate,
          expectedDeliveryDate: expectedDeliveryDate || undefined,
          notes: notes.trim() || undefined,
          status: targetStatus,
          items: lineItems,
          customFields,
        })
      } else {
        const payload: CreatePurchaseOrderPayload = {
          poNumber: poNumber.trim().toUpperCase(),
          supplierId: Number(supplierId),
          receivingWarehouseId: Number(warehouseId),
          orderDate,
          expectedDeliveryDate: expectedDeliveryDate || undefined,
          notes: notes.trim() || undefined,
          status: targetStatus,
          items: lineItems,
          customFields,
        }
        await procurementService.createPurchaseOrder(payload)
      }

      resetForm()
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save purchase order.')
    } finally {
      setIsLoading(false)
    }
  }

  if (!isOpen) return null

  const supplierInitials = (selectedSupplier?.name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-8">
      <div
        className="fixed inset-0 bg-ink/25 backdrop-blur-[3px] animate-mercury-overlay"
        onClick={handleClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? `Edit ${orderToEdit?.poNumber}` : 'Create purchase order'}
        className="relative z-10 flex flex-col lg:flex-row w-full max-w-[1040px] max-h-[88vh] rounded-2xl border border-hairline bg-surface-1 text-ink shadow-panel overflow-hidden animate-mercury-modal"
      >
        {/* Left pane — form */}
        <div className="flex flex-1 flex-col min-h-0 bg-surface-1 lg:w-[56%]">
          <div className="flex items-center justify-between px-6 pt-5 lg:hidden">
            <span className="text-[13px] text-ink-tertiary">{poNumber}</span>
            <button
              type="button"
              onClick={handleClose}
              disabled={isLoading}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[1.6]" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 sm:py-8">
            <form onSubmit={(e) => e.preventDefault()} className="mx-auto w-full max-w-[520px] space-y-5">
              <h2 className="text-[22px] leading-[1.25] font-normal tracking-[-0.02em] text-ink">
                {isEditing
                  ? `Edit ${orderToEdit?.poNumber}`
                  : duplicateFrom
                    ? `Duplicate ${duplicateFrom.poNumber}`
                    : 'Create purchase order'}
              </h2>

              {error && <Alert variant="destructive">{error}</Alert>}

              {/* Supplier */}
              <div className="space-y-1.5">
                <p className="text-[12.5px] font-normal text-ink-subtle">
                  Ordering from
                </p>
                {selectedSupplier && !editingSupplier ? (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-1 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[12px] font-medium text-primary">
                        {supplierInitials}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-ink">
                          {selectedSupplier.name}
                        </p>
                        <p className="truncate text-[12px] text-ink-tertiary">
                          {selectedSupplier.supplierCode}
                          {selectedSupplier.email ? ` · ${selectedSupplier.email}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingSupplier(true)}
                      className="text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                ) : (
                  <Select
                    value={supplierId}
                    onChange={(val) => {
                      setSupplierId(val)
                      if (val) setEditingSupplier(false)
                    }}
                    disabled={isLoading}
                    placeholder="Select supplier..."
                    options={suppliers.map((s) => ({
                      value: s.id,
                      label: s.name,
                      meta: s.supplierCode,
                    }))}
                  />
                )}
              </div>

              {/* Order details */}
              <div className="space-y-3.5">
                <p className="text-[13.5px] font-medium text-ink">Order details</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="PO number *"
                    value={poNumber}
                    onChange={(e) => setPoNumber(e.target.value.toUpperCase())}
                    disabled={isLoading || isEditing}
                    rightElement={
                      !isEditing ? (
                        <span className="text-[11.5px] text-ink-tertiary">Auto</span>
                      ) : undefined
                    }
                  />

                  <Select
                    label="Receiving warehouse *"
                    value={warehouseId}
                    onChange={setWarehouseId}
                    disabled={isLoading}
                    placeholder="Select warehouse..."
                    options={warehouses.map((w) => ({
                      value: w.id,
                      label: w.name,
                      meta: w.warehouseCode,
                    }))}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <DateField
                    label="Order date *"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    disabled={isLoading}
                  />

                  <DateField
                    label="Expected delivery"
                    value={expectedDeliveryDate}
                    onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                    disabled={isLoading}
                  />
                </div>
              </div>

              {/* Borderless inline line items */}
              <div className="space-y-3">
                <div className="grid grid-cols-[1fr_76px_116px_24px] gap-2 text-[12px] font-normal text-ink-tertiary">
                  <span>Item</span>
                  <span>Quantity</span>
                  <span>Rate</span>
                  <span />
                </div>

                <div className="space-y-2">
                  {orderItems.map((row) => (
                    <div
                      key={row.rowId}
                      className="grid grid-cols-[1fr_76px_116px_24px] items-center gap-2"
                    >
                      <Select
                        dense
                        searchable
                        value={row.itemId}
                        onChange={(val) => handleRowChange(row.rowId, 'itemId', val)}
                        disabled={isLoading}
                        placeholder="Select item..."
                        options={items.map((i) => {
                          const used =
                            selectedItemIds.has(String(i.id)) && String(i.id) !== row.itemId
                          return {
                            value: i.id,
                            label: i.name,
                            meta: `${i.itemCode} · ${i.unitOfMeasure}`,
                            disabled: used,
                          }
                        })}
                      />

                      <Input
                        dense
                        type="number"
                        min="0.001"
                        step="any"
                        placeholder="0"
                        value={row.quantity}
                        onChange={(e) => handleRowChange(row.rowId, 'quantity', e.target.value)}
                        disabled={isLoading}
                        className="text-right tabular-nums px-2.5"
                      />

                      <div className="relative">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] text-ink-tertiary">
                          {currencySymbol}
                        </span>
                        <Input
                          dense
                          type="number"
                          min="0"
                          step="any"
                          placeholder="0.00"
                          value={row.unitPrice}
                          onChange={(e) => handleRowChange(row.rowId, 'unitPrice', e.target.value)}
                          disabled={isLoading}
                          className="pl-6 pr-2.5 text-right tabular-nums"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveItemRow(row.rowId)}
                        disabled={orderItems.length <= 1}
                        aria-label="Remove item"
                        className="flex h-6 w-6 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-destructive disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleAddItemRow}
                    disabled={!canAddMoreItems}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Line Item
                  </Button>

                  <button
                    type="button"
                    onClick={() => setIsItemModalOpen(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-primary hover:bg-primary-soft transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New item
                  </button>

                  {!showNotes && (
                    <button
                      type="button"
                      onClick={() => setShowNotes(true)}
                      className="inline-flex h-8 items-center rounded-full px-3 text-[13px] font-medium text-ink-subtle hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                    >
                      Add Notes
                    </button>
                  )}
                </div>

                {showNotes && (
                  <div className="pt-2">
                    <Textarea
                      label="Notes & instructions"
                      placeholder="Additional delivery or supplier instructions..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      disabled={isLoading}
                    />
                  </div>
                )}
              </div>

              <CustomFieldsSection
                entityType="PURCHASE_ORDER"
                values={customFields}
                onChange={setCustomFields}
              />

              <div className="flex items-center justify-between border-t border-hairline pt-4">
                <span className="text-[14px] font-normal text-ink">Total</span>
                <span className="text-[18px] font-medium tabular-nums text-ink">
                  {formatMoney(orderTotal, currency)}
                </span>
              </div>
            </form>
          </div>

          <div className="border-t border-hairline/70 bg-surface-1 px-6 sm:px-8 py-4">
            <div className="mx-auto flex max-w-[520px] items-center justify-between gap-2">
              <Button type="button" variant="secondary" onClick={handleClose} disabled={isLoading}>
                Cancel
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isLoading}
                  onClick={(e) => handleSubmit(e, 'DRAFT')}
                >
                  Save draft
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={isLoading}
                  onClick={(e) => handleSubmit(e, 'ISSUED')}
                >
                  Issue purchase order
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Right pane — Live PO Preview */}
        <div className="hidden lg:flex lg:w-[44%] flex-col bg-surface-2 p-6 overflow-y-auto border-l border-hairline/60">
          <div className="flex justify-end pb-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={isLoading}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-subtle hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[1.6]" />
            </button>
          </div>

          <div className="mx-auto w-full rounded-xl border border-hairline bg-surface-1 p-6 shadow-xs space-y-6">
            <h3 className="text-[24px] leading-tight font-normal tracking-[-0.02em] text-ink">
              Purchase Order
            </h3>

            <div className="grid grid-cols-3 gap-4 text-[11.5px] leading-relaxed">
              <div>
                <p className="text-ink-tertiary mb-1">Supplier</p>
                <p className="font-medium text-ink">
                  {selectedSupplier?.name || 'Select supplier'}
                </p>
                {selectedSupplier?.supplierCode && (
                  <p className="text-ink-subtle mt-0.5">{selectedSupplier.supplierCode}</p>
                )}
              </div>
              <div>
                <p className="text-ink-tertiary mb-1">Deliver to</p>
                <p className="font-medium text-ink">{organization?.name || 'Plaan'}</p>
                {selectedWarehouse && (
                  <p className="text-ink-subtle mt-0.5">{selectedWarehouse.name}</p>
                )}
              </div>
              <div className="space-y-1">
                <p className="text-ink-tertiary mb-1">Details</p>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">PO no.</span>
                  <span className="tabular-nums text-ink">{poNumber}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">Date</span>
                  <span className="tabular-nums text-ink">
                    {orderDate ? formatShortDate(orderDate) : '—'}
                  </span>
                </div>
                {expectedDeliveryDate && (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-tertiary">Expected</span>
                    <span className="tabular-nums text-ink">
                      {formatShortDate(expectedDeliveryDate)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-hairline pt-4">
              <div className="grid grid-cols-[1fr_52px_84px_88px] gap-2 pb-2 text-[11px] text-ink-tertiary border-b border-hairline/70">
                <span>Item</span>
                <span className="text-right">Qty</span>
                <span className="text-right">Rate</span>
                <span className="text-right">Total</span>
              </div>
              <div className="divide-y divide-hairline/60">
                {orderItems.map((row) => {
                  const it = row.itemId ? itemsMap.get(Number(row.itemId)) : null
                  const q = typeof row.quantity === 'number' ? row.quantity : 0
                  const p = typeof row.unitPrice === 'number' ? row.unitPrice : 0
                  return (
                    <div
                      key={row.rowId}
                      className="grid grid-cols-[1fr_52px_84px_88px] gap-2 py-2.5 text-[12px] text-ink"
                    >
                      <span className={it ? 'truncate text-ink' : 'truncate text-ink-tertiary'}>
                        {it ? it.name : 'Line item'}
                      </span>
                      <span className="text-right tabular-nums text-ink-subtle">{q}</span>
                      <span className="text-right tabular-nums text-ink-subtle">
                        {formatMoney(p, currency)}
                      </span>
                      <span className="text-right tabular-nums font-medium text-ink">
                        {formatMoney(q * p, currency)}
                      </span>
                    </div>
                  )
                })}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-hairline pt-3">
                <span className="text-[13px] font-medium text-ink">Total</span>
                <span className="text-[14px] font-medium tabular-nums text-ink">
                  {formatMoney(orderTotal, currency)}
                </span>
              </div>
            </div>

            {notes && (
              <div className="border-t border-hairline pt-4 text-[11.5px]">
                <p className="text-ink-tertiary mb-1">Memo</p>
                <p className="text-ink-subtle whitespace-pre-wrap">{notes}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <CreateItemModal
        isOpen={isItemModalOpen}
        onClose={() => setIsItemModalOpen(false)}
        itemTypes={itemTypes}
        onSubmit={handleCreateItemSuccess}
      />
    </div>
  )
}
