import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { CheckCircle2, Plus, ScanLine, Trash2, UserPlus, Zap } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { BarcodeScannerModal } from '../../components/ui/BarcodeScannerModal'
import { findItemByBarcode } from '../../lib/barcodeLookup'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal, ModalFooter, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import { formatMoney } from '../../lib/format'
import { masterDataService } from '../../services/masterDataService'
import { salesService } from '../../services/salesService'
import type { Customer, Item, Warehouse } from '../../types/masterData'

export interface RetailCheckoutModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
}

interface CartRow {
  rowId: string
  itemId: string
  quantity: string
  unitPrice: string
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, '')
}

export function RetailCheckoutModal({
  isOpen,
  onClose,
  onSuccess,
}: RetailCheckoutModalProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const [phone, setPhone] = useState('')
  const [matchedCustomer, setMatchedCustomer] = useState<Customer | null>(null)
  const [isSearchingCustomer, setIsSearchingCustomer] = useState(false)
  const [hasSearchedPhone, setHasSearchedPhone] = useState(false)

  const [customerName, setCustomerName] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [customerAddress, setCustomerAddress] = useState('')
  const [showExtraCustomer, setShowExtraCustomer] = useState(false)

  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [warehouseId, setWarehouseId] = useState('')
  const [cart, setCart] = useState<CartRow[]>([
    { rowId: 'row-1', itemId: '', quantity: '1', unitPrice: '' },
  ])
  const [paymentNote, setPaymentNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [barcodeScan, setBarcodeScan] = useState('')
  const [scanBusy, setScanBusy] = useState(false)
  const [isScannerOpen, setIsScannerOpen] = useState(false)
  const barcodeRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isOpen) return
    Promise.all([
      masterDataService.getWarehouses({ active: true, size: 100 }),
      masterDataService.getItems({ active: true, size: 300 }),
    ])
      .then(([whRes, itemRes]) => {
        setWarehouses(whRes.content)
        if (whRes.content.length > 0) {
          setWarehouseId((prev) => prev || String(whRes.content[0].id))
        }
        setItems(itemRes.content)
      })
      .catch(() => {})
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) {
      setPhone('')
      setMatchedCustomer(null)
      setHasSearchedPhone(false)
      setCustomerName('')
      setCustomerEmail('')
      setCustomerAddress('')
      setShowExtraCustomer(false)
      setCart([{ rowId: 'row-1', itemId: '', quantity: '1', unitPrice: '' }])
      setPaymentNote('')
      setError(null)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const trimmed = phone.trim()
    const digits = normalizePhoneDigits(trimmed)
    if (digits.length < 6) {
      setMatchedCustomer(null)
      setHasSearchedPhone(false)
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      setIsSearchingCustomer(true)
      masterDataService
        .getCustomers({ search: trimmed, size: 15 })
        .then((res) => {
          if (cancelled) return
          const exact = res.content.find(
            (c) =>
              c.phone &&
              (normalizePhoneDigits(c.phone) === digits ||
                normalizePhoneDigits(c.phone).endsWith(digits) ||
                digits.endsWith(normalizePhoneDigits(c.phone)))
          )
          setMatchedCustomer(exact ?? null)
          setHasSearchedPhone(true)
        })
        .catch(() => {
          if (!cancelled) {
            setMatchedCustomer(null)
            setHasSearchedPhone(true)
          }
        })
        .finally(() => {
          if (!cancelled) setIsSearchingCustomer(false)
        })
    }, 250)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [phone, isOpen])

  const totalAmount = useMemo(() => {
    return cart.reduce((sum, row) => {
      const q = Number(row.quantity)
      const p = Number(row.unitPrice)
      if (!Number.isFinite(q) || !Number.isFinite(p) || q <= 0 || p < 0) return sum
      return sum + q * p
    }, 0)
  }, [cart])

  const handleItemSelect = (rowId: string, newItemId: string) => {
    const selected = items.find((it) => String(it.id) === newItemId)
    const defaultPrice =
      selected?.sellingPrice != null ? String(selected.sellingPrice) : ''
    setCart((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              itemId: newItemId,
              unitPrice: defaultPrice || r.unitPrice || '',
            }
          : r
      )
    )
    if (matchedCustomer && newItemId) {
      masterDataService
        .lookupItemPrice(matchedCustomer.id, Number(newItemId))
        .then((res) => {
          if (res.unitPrice == null) return
          setCart((prev) =>
            prev.map((r) =>
              r.rowId === rowId && r.itemId === newItemId
                ? { ...r, unitPrice: String(res.unitPrice) }
                : r
            )
          )
        })
        .catch(() => {})
    }
  }

  const handleAddRow = () => {
    setCart((prev) => [
      ...prev,
      { rowId: `row-${Date.now()}`, itemId: '', quantity: '1', unitPrice: '' },
    ])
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

      setItems((prev) => (prev.some((i) => i.id === match.id) ? prev : [...prev, match]))
      const idStr = String(match.id)
      const defaultPrice = match.sellingPrice != null ? String(match.sellingPrice) : ''
      let addedRowId: string | null = null

      setCart((prev) => {
        const existing = prev.find((r) => r.itemId === idStr)
        if (existing) {
          return prev.map((r) =>
            r.rowId === existing.rowId
              ? { ...r, quantity: String((Number(r.quantity) || 0) + 1) }
              : r
          )
        }
        const emptyRow = prev.find((r) => !r.itemId)
        if (emptyRow) {
          addedRowId = emptyRow.rowId
          return prev.map((r) =>
            r.rowId === emptyRow.rowId
              ? {
                  ...r,
                  itemId: idStr,
                  quantity: r.quantity || '1',
                  unitPrice: r.unitPrice || defaultPrice,
                }
              : r
          )
        }
        const newRowId = `row-${Date.now()}`
        addedRowId = newRowId
        return [
          ...prev,
          { rowId: newRowId, itemId: idStr, quantity: '1', unitPrice: defaultPrice },
        ]
      })

      if (addedRowId && matchedCustomer) {
        const targetRowId = addedRowId
        masterDataService
          .lookupItemPrice(matchedCustomer.id, match.id)
          .then((res) => {
            if (res.unitPrice == null) return
            setCart((prev) =>
              prev.map((r) =>
                r.rowId === targetRowId && r.itemId === idStr
                  ? { ...r, unitPrice: String(res.unitPrice) }
                  : r
              )
            )
          })
          .catch(() => {})
      }

      setBarcodeScan('')
      return { ok: true, message: `Added ${match.name} (${match.itemCode})` }
    } catch (err) {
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

  const handleRemoveRow = (rowId: string) => {
    if (cart.length === 1) {
      setCart([{ rowId: 'row-1', itemId: '', quantity: '1', unitPrice: '' }])
      return
    }
    setCart((prev) => prev.filter((r) => r.rowId !== rowId))
  }

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const cleanPhone = phone.trim()
    if (normalizePhoneDigits(cleanPhone).length < 6) {
      setError('Enter a valid customer mobile number (at least 6 digits).')
      return
    }
    if (!matchedCustomer && !customerName.trim()) {
      setError('Customer name is required for new retail customers.')
      return
    }
    if (!warehouseId) {
      setError('Select a dispatch warehouse.')
      return
    }

    const validLines = cart.filter((r) => r.itemId && Number(r.quantity) > 0)
    if (validLines.length === 0) {
      setError('Add at least one item with quantity greater than zero.')
      return
    }
    for (const line of validLines) {
      if (line.unitPrice.trim() === '') {
        setError('Enter unit price for all items (or set a sales price on each item).')
        return
      }
      const price = Number(line.unitPrice)
      if (!Number.isFinite(price) || price < 0) {
        setError('Unit price cannot be negative.')
        return
      }
    }

    setIsSubmitting(true)
    try {
      let targetCustomerId = matchedCustomer?.id
      let targetCustomerName = matchedCustomer?.name ?? customerName.trim()

      if (!targetCustomerId) {
        const createdCustomer = await masterDataService.createCustomer({
          name: customerName.trim(),
          phone: cleanPhone,
          email: customerEmail.trim() || undefined,
          billingAddress: customerAddress.trim() || undefined,
          shippingAddress: customerAddress.trim() || undefined,
          active: true,
        })
        targetCustomerId = createdCustomer.id
        targetCustomerName = createdCustomer.name
      }

      const today = new Date().toISOString().split('T')[0]
      const so = await salesService.createSalesOrder({
        customerId: targetCustomerId,
        dispatchWarehouseId: Number(warehouseId),
        orderDate: today,
        status: 'CONFIRMED',
        notes: paymentNote.trim()
          ? `Retail sale · ${paymentNote.trim()}`
          : 'Retail fast checkout',
        items: validLines.map((line) => ({
          itemId: Number(line.itemId),
          orderedQuantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice === '' ? 0 : line.unitPrice),
        })),
      })

      toast.success(
        `Retail sale ${so.orderNumber} completed for ${targetCustomerName}`
      )
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to complete retail sale.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[560px]">
      <form onSubmit={handleCheckout} className="space-y-4">
        <ModalHeader
          title="Retail sale"
          subtitle="Fast checkout — look up customer by mobile number or auto-register on checkout."
          onClose={onClose}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        {/* Customer mobile lookup */}
        <div className="space-y-3 rounded-lg border border-hairline bg-surface-2/40 p-3.5">
          <Input
            label="Mobile number *"
            type="tel"
            autoFocus
            placeholder="e.g. 9876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={isSubmitting}
          />

          {isSearchingCustomer && (
            <p className="text-[12px] text-ink-tertiary">Looking up customer…</p>
          )}

          {!isSearchingCustomer && matchedCustomer && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-success/30 bg-success-soft/40 px-3 py-2 text-[12.5px]">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                <span className="font-medium text-ink truncate">
                  {matchedCustomer.name}
                </span>
                <span className="text-ink-tertiary tabular-nums shrink-0">
                  · {matchedCustomer.customerCode}
                </span>
              </div>
              <span className="text-[11.5px] text-success font-medium shrink-0">
                Existing customer
              </span>
            </div>
          )}

          {!isSearchingCustomer &&
            hasSearchedPhone &&
            !matchedCustomer && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[12px] text-ink-subtle">
                  <UserPlus className="h-3.5 w-3.5 text-primary" />
                  <span>New customer — will be saved to Customers automatically</span>
                </div>
                <Input
                  label="Customer name *"
                  placeholder="Full name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  disabled={isSubmitting}
                />
                {!showExtraCustomer ? (
                  <button
                    type="button"
                    onClick={() => setShowExtraCustomer(true)}
                    className="text-[12px] text-primary hover:underline cursor-pointer"
                  >
                    + Add email or address (optional)
                  </button>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      dense
                      label="Email (optional)"
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      disabled={isSubmitting}
                    />
                    <Input
                      dense
                      label="Address (optional)"
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      disabled={isSubmitting}
                    />
                  </div>
                )}
              </div>
            )}
        </div>

        {/* Warehouse & Items */}
        {warehouses.length > 1 && (
          <Select
            label="Warehouse"
            value={warehouseId}
            onChange={setWarehouseId}
            searchable={false}
            disabled={isSubmitting}
            options={warehouses.map((w) => ({
              value: String(w.id),
              label: `${w.name} (${w.warehouseCode})`,
            }))}
          />
        )}

        <div className="space-y-2">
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
          <div className="grid grid-cols-[minmax(0,1fr)_72px_96px_32px] gap-2 text-[11.5px] text-ink-tertiary px-0.5">
            <span>Item</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Price</span>
            <span />
          </div>
          {cart.map((row) => (
            <div
              key={row.rowId}
              className="grid grid-cols-[minmax(0,1fr)_72px_96px_32px] items-center gap-2"
            >
              <Select
                searchable
                value={row.itemId}
                onChange={(val) => handleItemSelect(row.rowId, val)}
                placeholder="Select item"
                disabled={isSubmitting}
                options={items
                  .filter((it) => it.sellable !== false)
                  .map((it) => ({
                    value: String(it.id),
                    label: it.name,
                    meta: it.itemCode,
                  }))}
              />
              <Input
                dense
                type="number"
                min="0.001"
                step="any"
                value={row.quantity}
                onChange={(e) =>
                  setCart((prev) =>
                    prev.map((r) =>
                      r.rowId === row.rowId ? { ...r, quantity: e.target.value } : r
                    )
                  )
                }
                className="text-right tabular-nums"
                disabled={isSubmitting}
              />
              <Input
                dense
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={row.unitPrice}
                onChange={(e) =>
                  setCart((prev) =>
                    prev.map((r) =>
                      r.rowId === row.rowId ? { ...r, unitPrice: e.target.value } : r
                    )
                  )
                }
                className="text-right tabular-nums"
                disabled={isSubmitting}
              />
              <button
                type="button"
                onClick={() => handleRemoveRow(row.rowId)}
                disabled={isSubmitting}
                aria-label="Remove item"
                className="flex h-9 w-8 items-center justify-center rounded-md text-ink-tertiary hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={handleAddRow}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-primary hover:underline cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add item
          </button>
        </div>

        <Input
          label="Payment / remarks (optional)"
          placeholder="e.g. Cash, UPI, Card…"
          value={paymentNote}
          onChange={(e) => setPaymentNote(e.target.value)}
          disabled={isSubmitting}
        />

        <div className="flex items-center justify-between border-t border-hairline pt-3">
          <div>
            <span className="text-[12px] text-ink-tertiary">Total</span>
            <p className="text-[18px] font-medium tabular-nums text-ink">
              {formatMoney(totalAmount, currency)}
            </p>
          </div>
          <ModalFooter className="border-t-0 pt-0 mt-0">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              <Zap className="h-3.5 w-3.5" />
              Complete retail sale
            </Button>
          </ModalFooter>
        </div>
      </form>

      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={(code) => lookupAndAddBarcode(code)}
        title="Scan item barcode"
        subtitle="Scan items to add them to this retail bill."
        continuous
      />
    </Modal>
  )
}
