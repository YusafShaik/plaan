import { useState, useEffect, useMemo, type FormEvent } from 'react'
import {
  Sparkles,
  Plus,
  Trash2,
} from 'lucide-react'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { CustomFieldsSection } from '../../components/ui/CustomFieldsSection'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { CreateItemModal } from '../master-data/CreateItemModal'
import { masterDataService } from '../../services/masterDataService'
import { procurementService } from '../../services/procurementService'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, getCurrencySymbol } from '../../lib/format'
import type { Supplier, Warehouse, Item, ItemType, CreateItemPayload } from '../../types/masterData'
import type { CreatePurchaseOrderPayload, PurchaseOrder, PurchaseOrderStatus } from '../../types/procurement'

export interface CreatePurchaseOrderModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  orderToEdit?: PurchaseOrder | null
  duplicateFrom?: PurchaseOrder | null
}

interface OrderItemRow {
  rowId: string
  itemId: string
  quantity: number | ''
  unitPrice: number | ''
}

export function CreatePurchaseOrderModal({
  isOpen,
  onClose,
  onSuccess,
  orderToEdit = null,
  duplicateFrom = null,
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
  const [warehouseId, setWarehouseId] = useState('')
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().split('T')[0])
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('')
  const [notes, setNotes] = useState('')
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
    setWarehouseId('')
    setOrderDate(new Date().toISOString().split('T')[0])
    setExpectedDeliveryDate('')
    setNotes('')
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
    let isMounted = true
    if (!isOpen) return

    const seed = orderToEdit || duplicateFrom
    if (seed) {
      Promise.resolve().then(() => {
        if (!isMounted) return
        setSupplierId(String(seed.supplierId))
        setWarehouseId(String(seed.receivingWarehouseId))
        setOrderDate(
          orderToEdit ? seed.orderDate : new Date().toISOString().split('T')[0]
        )
        setExpectedDeliveryDate(seed.expectedDeliveryDate || '')
        setNotes(seed.notes || '')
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

  const selectedRowsCount = orderItems.filter((r) => r.itemId !== '').length

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      className="!max-w-[780px] max-h-[90vh] overflow-y-auto p-5 sm:p-6"
    >
      {/* Prevent implicit Enter-key submission while typing/searching */}
      <form onSubmit={(e) => e.preventDefault()} className="space-y-5">
        <ModalHeader
          title={
            isEditing
              ? `Edit ${orderToEdit?.poNumber}`
              : duplicateFrom
                ? `Duplicate ${duplicateFrom.poNumber}`
                : 'Create purchase order'
          }
          subtitle="Generate a purchase order for suppliers and inventory intake."
          badge={
            <span className="rounded-full border border-hairline bg-surface-3 px-2 py-0.5 font-mono text-[11px] text-ink-subtle">
              {currency} ({currencySymbol})
            </span>
          }
          onClose={handleClose}
          disabled={isLoading}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        {/* Section 1: Order details (3-col dates/ref + 2-col partner/warehouse) */}
        <div className="space-y-3">
          <span className="text-eyebrow block">Order details</span>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="PO number *"
              placeholder="e.g. PO-001"
              value={poNumber}
              onChange={(e) => setPoNumber(e.target.value.toUpperCase())}
              disabled={isLoading || isEditing}
              rightElement={
                !isEditing ? (
                  <span className="text-xs font-medium text-primary-hover flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Auto
                  </span>
                ) : undefined
              }
            />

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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Supplier *"
              value={supplierId}
              onChange={setSupplierId}
              disabled={isLoading}
              placeholder="Select supplier..."
              options={suppliers.map((s) => ({
                value: s.id,
                label: s.name,
                meta: s.supplierCode,
              }))}
            />

            <Select
              label="Receiving warehouse *"
              value={warehouseId}
              onChange={setWarehouseId}
              disabled={isLoading}
              placeholder="Select receiving warehouse..."
              options={warehouses.map((w) => ({
                value: w.id,
                label: w.name,
                meta: w.warehouseCode,
              }))}
            />
          </div>
        </div>

        {/* Section 2: Order items (searchable portal combobox) */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-eyebrow">Order items</span>
            <button
              type="button"
              onClick={() => setIsItemModalOpen(true)}
              className="text-xs font-medium text-primary-hover hover:text-ink cursor-pointer flex items-center gap-1 py-1 px-2 rounded-md hover:bg-surface-3 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New item</span>
            </button>
          </div>

          <div className="rounded-lg border border-hairline overflow-hidden bg-surface-1">
            <Table className="border-0 rounded-none" tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="py-2.5 px-3 w-[44%] first:rounded-tl-none">Item</TH>
                  <TH className="py-2.5 px-2.5 w-[17%] text-right">Qty</TH>
                  <TH className="py-2.5 px-2.5 w-[17%] text-right">Rate ({currencySymbol})</TH>
                  <TH className="py-2.5 px-3 w-[16%] text-right">Amount</TH>
                  <TH className="py-2.5 px-1.5 w-[6%] text-center last:rounded-tr-none"></TH>
                </tr>
              </THead>
              <TBody className="divide-y divide-hairline text-sm">
                {orderItems.map((row) => {
                  const selectedItem = row.itemId ? itemsMap.get(Number(row.itemId)) : null
                  const qty = typeof row.quantity === 'number' ? row.quantity : 0
                  const price = typeof row.unitPrice === 'number' ? row.unitPrice : 0
                  const amount = qty * price

                  return (
                    <TR key={row.rowId} className="group hover:bg-surface-2/60">
                      <TD className="py-2 px-3">
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 min-w-0">
                            <Select
                              dense
                              searchable
                              value={row.itemId}
                              onChange={(val) => handleRowChange(row.rowId, 'itemId', val)}
                              disabled={isLoading}
                              placeholder="Search item..."
                              options={items.map((i) => {
                                const used =
                                  selectedItemIds.has(String(i.id)) &&
                                  String(i.id) !== row.itemId
                                return {
                                  value: i.id,
                                  label: i.name,
                                  meta: `${i.itemCode} · ${i.unitOfMeasure}`,
                                  disabled: used,
                                }
                              })}
                            />
                          </div>
                          {selectedItem && (
                            <span
                              className="shrink-0 px-2 py-1 rounded-sm border border-hairline bg-surface-2 font-mono text-[11px] font-medium text-ink-subtle uppercase"
                              title={`Unit of Measure: ${selectedItem.unitOfMeasure}`}
                            >
                              {selectedItem.unitOfMeasure}
                            </span>
                          )}
                        </div>
                      </TD>

                      <TD className="py-2 px-2.5">
                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          placeholder="0"
                          value={row.quantity}
                          onChange={(e) => handleRowChange(row.rowId, 'quantity', e.target.value)}
                          disabled={isLoading}
                          className="h-8 w-full rounded-md border border-hairline bg-surface-1 px-2.5 py-1 text-right text-xs tabular-nums font-medium text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
                        />
                      </TD>

                      <TD className="py-2 px-2.5">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="0.00"
                          value={row.unitPrice}
                          onChange={(e) => handleRowChange(row.rowId, 'unitPrice', e.target.value)}
                          disabled={isLoading}
                          className="h-8 w-full rounded-md border border-hairline bg-surface-1 px-2.5 py-1 text-right text-xs tabular-nums font-medium text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
                        />
                      </TD>

                      <TD className="py-2 px-3 text-right">
                        <div className="h-8 flex items-center justify-end tabular-nums text-xs font-medium text-ink">
                          {amount.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                      </TD>

                      <TD className="py-2 px-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(row.rowId)}
                          disabled={orderItems.length <= 1}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-md text-ink-subtle hover:text-destructive hover:bg-destructive-soft disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors"
                          title="Remove row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </TD>
                    </TR>
                  )
                })}
              </TBody>
            </Table>

            <div className="p-2.5 border-t border-hairline bg-surface-2 flex items-center justify-between">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleAddItemRow}
                disabled={!canAddMoreItems}
                title={
                  !canAddMoreItems
                    ? 'All available items are already added to this order'
                    : 'Add item row'
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add item
              </Button>
              <span className="text-xs tabular-nums text-ink-subtle">
                {selectedRowsCount} {selectedRowsCount === 1 ? 'item' : 'items'} selected
              </span>
            </div>
          </div>
        </div>

        {/* Section 3: Notes & Total */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
          <div className="sm:col-span-7 group relative flex min-h-14 w-full flex-col rounded-md border border-hairline bg-surface-1 px-3.5 py-2 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
            <span className="text-xs font-medium text-ink-subtle leading-none">
              Notes &amp; instructions
            </span>
            <textarea
              rows={2}
              placeholder="Additional delivery or supplier instructions..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isLoading}
              className="mt-1.5 w-full resize-none border-0 bg-transparent p-0 text-sm text-ink placeholder:text-ink-tertiary focus:outline-none focus:ring-0"
            />
          </div>

          <div className="sm:col-span-5 rounded-lg border border-hairline bg-surface-1 p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-ink-subtle font-medium">
              <span>Order total</span>
              <span className="font-mono">{currency}</span>
            </div>
            <div className="text-right mt-1">
              <span className="text-card-title tabular-nums text-ink">
                {formatMoney(orderTotal, currency)}
              </span>
            </div>
          </div>
        </div>

        <CustomFieldsSection
          entityType="PURCHASE_ORDER"
          values={customFields}
          onChange={setCustomFields}
        />

        <ModalFooter>
          <Button type="button" variant="ghost" onClick={handleClose} disabled={isLoading}>
            Cancel
          </Button>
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
        </ModalFooter>
      </form>

      <CreateItemModal
        isOpen={isItemModalOpen}
        onClose={() => setIsItemModalOpen(false)}
        itemTypes={itemTypes}
        onSubmit={handleCreateItemSuccess}
      />
    </Modal>
  )
}
