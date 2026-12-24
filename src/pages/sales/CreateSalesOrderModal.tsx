import { useState, useEffect, useMemo, useRef, type FormEvent, type KeyboardEvent } from 'react'
import { Plus, ScanLine, X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { BarcodeScannerModal } from '../../components/ui/BarcodeScannerModal'
import { findItemByBarcode } from '../../lib/barcodeLookup'
import { CustomFieldsSection } from '../../components/ui/CustomFieldsSection'
import { masterDataService } from '../../services/masterDataService'
import { salesService } from '../../services/salesService'
import { orgConfigService } from '../../services/orgConfigService'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import { formatMoney, formatShortDate, getCurrencySymbol } from '../../lib/format'
import type { Customer, Warehouse, Item } from '../../types/masterData'
import type {
  SalesOrder,
  CreateSalesOrderPayload,
  UpdateSalesOrderPayload,
  SalesOrderStatus,
} from '../../types/sales'

export interface CreateSalesOrderModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  orderToEdit?: SalesOrder | null
  /** Counter / quick-sale: focus barcode, leaner copy */
  quickSale?: boolean
}

interface OrderItemRow {
  rowId: string
  itemId: string
  orderedQuantity: string
  unitPrice: string
}

/**
 * Mercury Create Invoice split-pane builder adapted for Sales Orders.
 * @see https://mobbin.com/screens/1f83d611-d50e-4b6b-9629-173ab78083d9
 */
export function CreateSalesOrderModal({
  isOpen,
  onClose,
  onSuccess,
  orderToEdit,
  quickSale = false,
}: CreateSalesOrderModalProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'
  const currencySymbol = getCurrencySymbol(currency)

  const [customers, setCustomers] = useState<Customer[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])

  const [orderNumber, setOrderNumber] = useState('SO-...')
  const [customerId, setCustomerId] = useState('')
  const [editingCustomer, setEditingCustomer] = useState(true)
  const [dispatchWarehouseId, setDispatchWarehouseId] = useState('')
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().split('T')[0])
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('')
  const [customerPoReference, setCustomerPoReference] = useState('')
  const [billingAddress, setBillingAddress] = useState('')
  const [shippingAddress, setShippingAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [showOptionalDetails, setShowOptionalDetails] = useState(false)
  const [showBarcodeInput, setShowBarcodeInput] = useState(false)
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({})
  const [creditInfo, setCreditInfo] = useState<{ limit?: number; used: number; available?: number } | null>(null)

  const [orderItems, setOrderItems] = useState<OrderItemRow[]>([
    { rowId: 'row-1', itemId: '', orderedQuantity: '1', unitPrice: '' },
  ])
  const [barcodeScan, setBarcodeScan] = useState('')
  const [scanBusy, setScanBusy] = useState(false)
  const [isScannerOpen, setIsScannerOpen] = useState(false)
  const barcodeRef = useRef<HTMLInputElement>(null)

  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isEditing = Boolean(orderToEdit)

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose()
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown as unknown as EventListener)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKeyDown as unknown as EventListener)
    }
  }, [isOpen, isSubmitting, onClose])

  useEffect(() => {
    if (!isOpen) return
    let isMounted = true

    Promise.resolve().then(() => {
      if (!isMounted) return
      setIsLoading(true)
      setBarcodeScan('')
      Promise.all([
        masterDataService.getCustomers({ active: true, size: 200 }),
        masterDataService.getWarehouses({ active: true, size: 100 }),
        masterDataService.getItems({ active: true, size: 300 }),
      ])
        .then(([custRes, whRes, itemRes]) => {
          if (!isMounted) return
          setCustomers(custRes.content)
          setWarehouses(whRes.content)
          setItems(itemRes.content)
        })
        .catch(() => {
          if (isMounted) setError('Failed to load customer, warehouse, or item options.')
        })
        .finally(() => {
          if (isMounted) setIsLoading(false)
        })
    })

    return () => {
      isMounted = false
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || isEditing || isLoading) return
    if (!quickSale) return
    const t = window.setTimeout(() => barcodeRef.current?.focus(), 80)
    return () => window.clearTimeout(t)
  }, [isOpen, isEditing, isLoading, quickSale])

  useEffect(() => {
    if (!isOpen) return
    let isMounted = true

    Promise.resolve().then(() => {
      if (!isMounted) return
      setError(null)
      setShowBarcodeInput(quickSale)

      if (orderToEdit) {
        setOrderNumber(orderToEdit.orderNumber)
        setCustomerId(String(orderToEdit.customerId))
        setEditingCustomer(false)
        setDispatchWarehouseId(String(orderToEdit.dispatchWarehouseId))
        setOrderDate(orderToEdit.orderDate)
        setExpectedDeliveryDate(orderToEdit.expectedDeliveryDate || '')
        setCustomerPoReference(orderToEdit.customerPoReference || '')
        setBillingAddress(orderToEdit.billingAddress || '')
        setShippingAddress(orderToEdit.shippingAddress || '')
        setNotes(orderToEdit.notes || '')
        setShowOptionalDetails(Boolean(orderToEdit.shippingAddress || orderToEdit.notes))
        setCustomFields(orderToEdit.customFields || {})

        if (orderToEdit.items && orderToEdit.items.length > 0) {
          setOrderItems(
            orderToEdit.items.map((it, idx) => ({
              rowId: `row-${it.id || idx}`,
              itemId: String(it.itemId),
              orderedQuantity: String(it.orderedQuantity),
              unitPrice: String(it.unitPrice),
            }))
          )
        } else {
          setOrderItems([{ rowId: 'row-1', itemId: '', orderedQuantity: '1', unitPrice: '' }])
        }
      } else {
        setCustomerId('')
        setEditingCustomer(true)
        setDispatchWarehouseId('')
        setOrderDate(new Date().toISOString().split('T')[0])
        setExpectedDeliveryDate('')
        setCustomerPoReference('')
        setBillingAddress('')
        setShippingAddress('')
        setNotes('')
        setShowOptionalDetails(false)
        setCustomFields({})
        setCreditInfo(null)
        setOrderItems([{ rowId: 'row-1', itemId: '', orderedQuantity: '1', unitPrice: '' }])

        salesService
          .getNextSalesOrderNumber()
          .then((res) => {
            if (isMounted && res?.nextCode) setOrderNumber(res.nextCode)
          })
          .catch(() => {
            if (isMounted) setOrderNumber('SO-001')
          })
      }
    })

    return () => {
      isMounted = false
    }
  }, [isOpen, orderToEdit, quickSale])

  const itemMap = useMemo(() => {
    const map = new Map<number, Item>()
    items.forEach((it) => map.set(it.id, it))
    return map
  }, [items])

  const selectedCustomer = useMemo(
    () => customers.find((c) => String(c.id) === customerId) ?? null,
    [customers, customerId]
  )

  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => String(w.id) === dispatchWarehouseId) ?? null,
    [warehouses, dispatchWarehouseId]
  )

  const handleCustomerChange = (newCustId: string) => {
    setCustomerId(newCustId)
    if (!newCustId) {
      setBillingAddress('')
      setShippingAddress('')
      setEditingCustomer(true)
      return
    }

    setEditingCustomer(false)
    const cust = customers.find((c) => String(c.id) === newCustId)
    if (cust) {
      setBillingAddress(cust.billingAddress || '')
      setShippingAddress(cust.shippingAddress || cust.billingAddress || '')
      orgConfigService
        .getCustomerCreditSummary(cust.id)
        .then((res) =>
          setCreditInfo({
            limit: res.creditLimit,
            used: res.creditUsed,
            available: res.availableCredit,
          })
        )
        .catch(() => setCreditInfo(null))
    } else {
      setCreditInfo(null)
    }
  }

  const handleAddItemRow = () => {
    setOrderItems((prev) => [
      ...prev,
      { rowId: `row-${Date.now()}`, itemId: '', orderedQuantity: '1', unitPrice: '' },
    ])
  }

  const handleRemoveItemRow = (rowId: string) => {
    if (orderItems.length === 1) {
      setOrderItems([{ rowId: 'row-1', itemId: '', orderedQuantity: '1', unitPrice: '' }])
      return
    }
    setOrderItems((prev) => prev.filter((r) => r.rowId !== rowId))
  }

  const applyPriceLookup = (rowId: string, itemIdVal: string) => {
    if (!itemIdVal || !customerId) return
    const itemIdNum = Number(itemIdVal)
    const custIdNum = Number(customerId)
    if (!Number.isFinite(itemIdNum) || !Number.isFinite(custIdNum)) return
    masterDataService
      .lookupItemPrice(custIdNum, itemIdNum)
      .then((res) => {
        if (res.unitPrice == null) return
        setOrderItems((prev) =>
          prev.map((r) =>
            r.rowId === rowId && r.itemId === itemIdVal
              ? { ...r, unitPrice: String(res.unitPrice) }
              : r
          )
        )
      })
      .catch(() => {
        /* keep manual price */
      })
  }

  const handleRowChange = (
    rowId: string,
    field: 'itemId' | 'orderedQuantity' | 'unitPrice',
    val: string
  ) => {
    const selectedItem =
      field === 'itemId' ? items.find((it) => String(it.id) === val) : undefined
    setOrderItems((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r
        if (field === 'itemId' && selectedItem?.sellingPrice != null) {
          return { ...r, itemId: val, unitPrice: String(selectedItem.sellingPrice) }
        }
        return { ...r, [field]: val }
      })
    )

    if (field === 'itemId' && val) {
      applyPriceLookup(rowId, val)
    }
  }

  const upsertScannedItem = (item: Item) => {
    setItems((prev) => (prev.some((i) => i.id === item.id) ? prev : [...prev, item]))
    const idStr = String(item.id)
    setOrderItems((prev) => {
      const existing = prev.find((r) => r.itemId === idStr)
      if (existing) {
        const nextQty = String((Number(existing.orderedQuantity) || 0) + 1)
        return prev.map((r) =>
          r.rowId === existing.rowId ? { ...r, orderedQuantity: nextQty } : r
        )
      }
      const defaultPrice = item.sellingPrice != null ? String(item.sellingPrice) : ''
      const empty = prev.find((r) => !r.itemId)
      if (empty) {
        applyPriceLookup(empty.rowId, idStr)
        return prev.map((r) =>
          r.rowId === empty.rowId
            ? {
                ...r,
                itemId: idStr,
                orderedQuantity: r.orderedQuantity || '1',
                unitPrice: r.unitPrice || defaultPrice,
              }
            : r
        )
      }
      const rowId = `row-${Date.now()}`
      applyPriceLookup(rowId, idStr)
      return [...prev, { rowId, itemId: idStr, orderedQuantity: '1', unitPrice: defaultPrice }]
    })
  }

  const lookupAndAddBarcode = async (
    rawCode: string
  ): Promise<{ ok: boolean; message: string } | undefined> => {
    const code = rawCode.trim()
    if (!code || scanBusy) return undefined

    setScanBusy(true)
    setError(null)
    try {
      const match = await findItemByBarcode(code, items, { activeOnly: true })
      if (!match) {
        const msg = `No active item found for barcode / code “${code}”.`
        setError(msg)
        return { ok: false, message: msg }
      }
      if (match.sellable === false) {
        const msg = `“${match.name}” (${match.itemCode}) is marked as not sellable.`
        setError(msg)
        return { ok: false, message: msg }
      }
      upsertScannedItem(match)
      setBarcodeScan('')
      return { ok: true, message: `Added ${match.name} (${match.itemCode})` }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Barcode lookup failed.'
      setError(msg)
      return { ok: false, message: msg }
    } finally {
      setScanBusy(false)
      barcodeRef.current?.focus()
    }
  }

  const handleBarcodeKeyDown = async (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    await lookupAndAddBarcode(barcodeScan)
  }

  const parsedNum = (raw: string) => {
    const n = Number(raw)
    return Number.isFinite(n) && n > 0 ? n : 0
  }

  const calculatedTotal = useMemo(() => {
    return orderItems.reduce((acc, row) => {
      const q = parsedNum(row.orderedQuantity)
      const p = Number.isFinite(Number(row.unitPrice)) && Number(row.unitPrice) >= 0 ? Number(row.unitPrice) : 0
      return acc + q * p
    }, 0)
  }, [orderItems])

  const handleSave = async (targetStatus: SalesOrderStatus, e?: FormEvent) => {
    e?.preventDefault()
    setError(null)

    if (!customerId) {
      setError('Customer is required.')
      return
    }
    if (!dispatchWarehouseId) {
      setError('Dispatch warehouse is required.')
      return
    }
    if (!orderDate) {
      setError('Order date is required.')
      return
    }

    const validRows = orderItems.filter((r) => {
      const q = Number(r.orderedQuantity)
      return r.itemId && Number.isFinite(q) && q > 0
    })

    if (validRows.length === 0) {
      setError('Add at least one item with a valid quantity.')
      return
    }

    const itemIds = validRows.map((r) => Number(r.itemId))
    if (new Set(itemIds).size < itemIds.length) {
      setError('Duplicate items found. Each item can only be added once per order.')
      return
    }

    setIsSubmitting(true)
    try {
      const payloadItems = validRows.map((r) => {
        const p = Number(r.unitPrice)
        return {
          itemId: Number(r.itemId),
          orderedQuantity: Number(r.orderedQuantity),
          unitPrice: Number.isFinite(p) && p >= 0 ? p : 0,
        }
      })

      if (isEditing && orderToEdit) {
        const updatePayload: UpdateSalesOrderPayload = {
          customerId: Number(customerId),
          dispatchWarehouseId: Number(dispatchWarehouseId),
          orderDate,
          expectedDeliveryDate: expectedDeliveryDate || undefined,
          customerPoReference: customerPoReference.trim() || undefined,
          billingAddress: billingAddress.trim() || undefined,
          shippingAddress: shippingAddress.trim() || undefined,
          notes: notes.trim() || undefined,
          items: payloadItems,
          customFields,
        }
        await salesService.updateSalesOrder(orderToEdit.id, updatePayload)

        let msg = `Sales order ${orderToEdit.orderNumber} updated`
        if (targetStatus === 'CONFIRMED') {
          const confirmed = await salesService.confirmSalesOrder(orderToEdit.id)
          msg =
            confirmed.approvalState === 'PENDING_APPROVAL'
              ? `Sales order ${orderToEdit.orderNumber} submitted for approval`
              : `Sales order ${orderToEdit.orderNumber} updated and confirmed`
        }
        toast.success(msg)
      } else {
        const createPayload: CreateSalesOrderPayload = {
          orderNumber: orderNumber.trim() || undefined,
          customerId: Number(customerId),
          dispatchWarehouseId: Number(dispatchWarehouseId),
          orderDate,
          expectedDeliveryDate: expectedDeliveryDate || undefined,
          customerPoReference: customerPoReference.trim() || undefined,
          billingAddress: billingAddress.trim() || undefined,
          shippingAddress: shippingAddress.trim() || undefined,
          notes: notes.trim() || undefined,
          status: targetStatus,
          items: payloadItems,
          customFields,
        }
        const created = await salesService.createSalesOrder(createPayload)
        toast.success(
          created.approvalState === 'PENDING_APPROVAL'
            ? `Sales order ${created.orderNumber} submitted for approval`
            : targetStatus === 'CONFIRMED'
              ? `Sales order ${created.orderNumber} confirmed`
              : `Sales order ${created.orderNumber} saved as draft`
        )
      }

      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save sales order.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  const customerInitials = (selectedCustomer?.name || orderToEdit?.customerName || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-8">
      {/* Blurred backdrop keeping the Sales screen visible underneath (Mercury e53a7631) */}
      <div
        className="fixed inset-0 bg-ink/25 backdrop-blur-[3px] animate-mercury-overlay"
        onClick={() => !isSubmitting && onClose()}
        aria-hidden="true"
      />

      {/* Centered floating popup with split-pane builder + live preview */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? 'Edit sales order' : 'Create sales order'}
        className="relative z-10 flex flex-col lg:flex-row w-full max-w-[1040px] max-h-[88vh] rounded-2xl border border-hairline bg-surface-1 text-ink shadow-panel overflow-hidden animate-mercury-modal"
      >
        {/* Left pane — Mercury form builder (Mobbin 1f83d611) */}
        <div className="flex flex-1 flex-col min-h-0 bg-surface-1 lg:w-[56%]">
          <div className="flex items-center justify-between px-6 pt-5 lg:hidden">
            <span className="text-[13px] text-ink-tertiary">{orderNumber}</span>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[1.6]" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 sm:py-8">
            <form
              onSubmit={(e) => e.preventDefault()}
              className="mx-auto w-full max-w-[520px] space-y-5"
            >
              <h2 className="text-[22px] leading-[1.25] font-normal tracking-[-0.02em] text-ink">
                {isEditing
                  ? 'Edit sales order'
                  : quickSale
                    ? 'Quick sale'
                    : 'Create sales order'}
              </h2>

            {error && <Alert variant="destructive">{error}</Alert>}

            {/* Customer summary card or selector */}
            <div className="space-y-1.5">
              <p className="text-[12.5px] font-normal text-ink-subtle">
                Creating order for
              </p>
              {selectedCustomer && !editingCustomer ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-1 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[12px] font-medium text-primary">
                      {customerInitials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium text-ink">
                        {selectedCustomer.name}
                      </p>
                      <p className="truncate text-[12px] text-ink-tertiary">
                        {selectedCustomer.customerCode}
                        {selectedCustomer.email ? ` · ${selectedCustomer.email}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingCustomer(true)}
                    className="text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer shrink-0"
                  >
                    Edit
                  </button>
                </div>
              ) : (
                <Select
                  value={customerId}
                  onChange={handleCustomerChange}
                  placeholder="Select customer..."
                  options={customers.map((c) => ({
                    value: c.id,
                    label: `${c.name} (${c.customerCode})`,
                  }))}
                />
              )}
            </div>

            {/* Order details */}
            <div className="space-y-3.5">
              <p className="text-[13.5px] font-medium text-ink">Order details</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="mb-1.5 block text-[12.5px] font-normal leading-none text-ink-subtle">
                    Order number
                  </span>
                  <div className="flex h-10 items-center justify-between rounded-md border border-hairline bg-surface-1 px-3">
                    <span className="tabular-nums text-[13.5px] text-ink">
                      {orderNumber}
                    </span>
                    {!isEditing && (
                      <span className="text-[11.5px] text-ink-tertiary">Auto</span>
                    )}
                  </div>
                </div>

                <Input
                  label="PO reference (Optional)"
                  value={customerPoReference}
                  onChange={(e) => setCustomerPoReference(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Dispatch warehouse *"
                  value={dispatchWarehouseId}
                  onChange={setDispatchWarehouseId}
                  placeholder="Select warehouse..."
                  options={warehouses.map((w) => ({
                    value: w.id,
                    label: `${w.name} (${w.warehouseCode})`,
                  }))}
                />

                <DateField
                  label="Order date *"
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DateField
                  label="Expected delivery date"
                  value={expectedDeliveryDate}
                  onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                />
              </div>
            </div>

            {/* Borderless inline line items — Mercury 1f83d611 */}
            <div className="space-y-3">
              <div className="grid grid-cols-[1fr_76px_116px_24px] gap-2 text-[12px] font-normal text-ink-tertiary">
                <span>Item</span>
                <span>Quantity</span>
                <span>Unit price</span>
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
                      placeholder="Select item..."
                      options={items.map((it) => ({
                        value: it.id,
                        label: it.name,
                        meta: [it.itemCode, it.barcode].filter(Boolean).join(' · '),
                      }))}
                    />

                    <Input
                      dense
                      type="number"
                      min="0.001"
                      step="any"
                      value={row.orderedQuantity}
                      onChange={(e) =>
                        handleRowChange(row.rowId, 'orderedQuantity', e.target.value)
                      }
                      placeholder="1"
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
                        value={row.unitPrice}
                        onChange={(e) =>
                          handleRowChange(row.rowId, 'unitPrice', e.target.value)
                        }
                        placeholder="0.00"
                        className="pl-6 pr-2.5 text-right tabular-nums"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveItemRow(row.rowId)}
                      aria-label="Remove item"
                      className="flex h-6 w-6 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-destructive transition-colors cursor-pointer"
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
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Line Item
                </Button>

                {!showBarcodeInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowBarcodeInput(true)
                      window.setTimeout(() => barcodeRef.current?.focus(), 40)
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-ink-subtle hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                  >
                    <ScanLine className="h-3.5 w-3.5" />
                    Scan barcode
                  </button>
                )}

                {!showOptionalDetails && (
                  <button
                    type="button"
                    onClick={() => setShowOptionalDetails(true)}
                    className="inline-flex h-8 items-center rounded-full px-3 text-[13px] font-medium text-ink-subtle hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                  >
                    Add Address &amp; Notes
                  </button>
                )}
              </div>

              {showBarcodeInput && (
                <div className="pt-1">
                  <Input
                    ref={barcodeRef}
                    dense
                    label="Scan QR / barcode or enter item #"
                    value={barcodeScan}
                    onChange={(e) => setBarcodeScan(e.target.value)}
                    onKeyDown={(e) => void handleBarcodeKeyDown(e)}
                    placeholder="Scan or type item # (e.g. 4), ITM-004, or barcode"
                    disabled={isSubmitting || scanBusy}
                    className="tabular-nums"
                    rightElement={
                      <button
                        type="button"
                        onClick={() => setIsScannerOpen(true)}
                        disabled={isSubmitting || scanBusy}
                        title="Scan barcode with camera"
                        aria-label="Scan barcode with camera"
                        className="text-ink-subtle hover:text-ink transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <ScanLine className="h-4 w-4" />
                      </button>
                    }
                  />
                </div>
              )}

              {showOptionalDetails && (
                <div className="grid grid-cols-1 gap-3 pt-2">
                  <Input
                    label="Shipping address"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                  />
                  <Textarea
                    label="Notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              )}
            </div>

            <CustomFieldsSection
              entityType="SALES_ORDER"
              values={customFields}
              onChange={setCustomFields}
            />

            {creditInfo && creditInfo.limit != null && creditInfo.limit > 0 && (
              <Alert
                variant={
                  creditInfo.used + calculatedTotal > creditInfo.limit ? 'warning' : 'info'
                }
              >
                Customer credit: {formatMoney(creditInfo.used, currency)} used of{' '}
                {formatMoney(creditInfo.limit, currency)} limit (Available:{' '}
                {formatMoney(creditInfo.available ?? 0, currency)})
              </Alert>
            )}

            {/* Total row */}
            <div className="flex items-center justify-between border-t border-hairline pt-4">
              <span className="text-[14px] font-normal text-ink">Total</span>
              <span className="text-[18px] font-medium tabular-nums text-ink">
                {formatMoney(calculatedTotal, currency)}
              </span>
            </div>
          </form>
        </div>

        {/* Bottom action bar */}
        <div className="border-t border-hairline/70 bg-surface-1 px-6 sm:px-8 py-4">
          <div className="mx-auto flex max-w-[520px] items-center justify-between gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={(e) => handleSave('DRAFT', e)}
                disabled={isSubmitting || isLoading}
              >
                Save draft
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={(e) => handleSave('CONFIRMED', e)}
                disabled={isSubmitting || isLoading}
              >
                {isSubmitting ? 'Confirming...' : 'Confirm order'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Right pane — Live Sales Order preview sheet (Mercury 1f83d611) */}
      <div className="hidden lg:flex lg:w-[44%] flex-col bg-surface-2 p-6 overflow-y-auto border-l border-hairline/60">
        <div className="flex justify-end pb-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-subtle hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-4 w-4 stroke-[1.6]" />
          </button>
        </div>

        <div className="mx-auto w-full rounded-xl border border-hairline bg-surface-1 p-6 shadow-xs space-y-6">
          <h3 className="text-[24px] leading-tight font-normal tracking-[-0.02em] text-ink">
            Sales Order
          </h3>

          <div className="grid grid-cols-3 gap-4 text-[11.5px] leading-relaxed">
            <div>
              <p className="text-ink-tertiary mb-1">From</p>
              <p className="font-medium text-ink">{organization?.name || 'Plaan'}</p>
              {selectedWarehouse && (
                <p className="text-ink-subtle mt-0.5">{selectedWarehouse.name}</p>
              )}
            </div>
            <div>
              <p className="text-ink-tertiary mb-1">To</p>
              <p className="font-medium text-ink">
                {selectedCustomer?.name || 'Select customer'}
              </p>
              {shippingAddress && (
                <p className="text-ink-subtle mt-0.5 whitespace-pre-line">
                  {shippingAddress}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <p className="text-ink-tertiary mb-1">Details</p>
              <div className="flex justify-between gap-2">
                <span className="text-ink-tertiary">Order no.</span>
                <span className="tabular-nums text-ink">{orderNumber}</span>
              </div>
              {customerPoReference && (
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">PO no.</span>
                  <span className="tabular-nums text-ink">{customerPoReference}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-ink-tertiary">Date</span>
                <span className="tabular-nums text-ink">
                  {orderDate ? formatShortDate(orderDate) : '—'}
                </span>
              </div>
              {expectedDeliveryDate && (
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">Delivery</span>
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
              <span className="text-right">Unit price</span>
              <span className="text-right">Total</span>
            </div>
            <div className="divide-y divide-hairline/60">
              {orderItems.map((row) => {
                const it = row.itemId ? itemMap.get(Number(row.itemId)) : null
                const q = parsedNum(row.orderedQuantity)
                const p = Number.isFinite(Number(row.unitPrice)) && Number(row.unitPrice) >= 0 ? Number(row.unitPrice) : 0
                return (
                  <div
                    key={row.rowId}
                    className="grid grid-cols-[1fr_52px_84px_88px] gap-2 py-2.5 text-[12px] text-ink"
                  >
                    <span className={it ? 'truncate text-ink' : 'truncate text-ink-tertiary'}>
                      {it ? it.name : 'Line item'}
                    </span>
                    <span className="text-right tabular-nums text-ink-subtle">
                      {q || 0}
                    </span>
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
                {formatMoney(calculatedTotal, currency)}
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

      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={(code) => lookupAndAddBarcode(code)}
        title="Scan item barcode"
        subtitle="Scan items to add them to this sales order."
        continuous
      />
    </div>
  )
}
