import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Hash,
  Keyboard,
  LogOut,
  Minus,
  Monitor,
  Plus,
  ScanLine,
  ShoppingCart,
  Trash2,
  UserPlus,
  Zap,
} from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { MandrenMark } from '../../components/ui/MandrenLogo'
import { Select } from '../../components/ui/Select'
import { useAuth } from '../../hooks/useAuth'
import { findItemByBarcode } from '../../lib/barcodeLookup'
import { toast } from '../../lib/feedback'
import { formatMoney } from '../../lib/format'
import { navigatePlaanPath } from '../../lib/navigate'
import { masterDataService } from '../../services/masterDataService'
import { salesService } from '../../services/salesService'
import type { Customer, Item, Warehouse } from '../../types/masterData'
import type { SalesOrder } from '../../types/sales'

interface CartItem {
  item: Item
  quantity: number
  unitPrice: string
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, '')
}

const PAYMENT_MODES = ['Cash', 'UPI', 'Card'] as const

export function MobilePosPage() {
  const { user, organization, logout } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const [step, setStep] = useState<'scan' | 'cart' | 'done'>('scan')
  const [cameraEnabled, setCameraEnabled] = useState(true)
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [numericKeypad, setNumericKeypad] = useState(true)

  const [items, setItems] = useState<Item[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [warehouseId, setWarehouseId] = useState('')

  const [codeInput, setCodeInput] = useState('')
  const [scanBusy, setScanBusy] = useState(false)
  const [scanBanner, setScanBanner] = useState<{ ok: boolean; text: string } | null>(null)

  const [cart, setCart] = useState<CartItem[]>([])

  const [phone, setPhone] = useState('')
  const [matchedCustomer, setMatchedCustomer] = useState<Customer | null>(null)
  const [isSearchingCustomer, setIsSearchingCustomer] = useState(false)
  const [hasSearchedPhone, setHasSearchedPhone] = useState(false)
  const [customerName, setCustomerName] = useState('')
  const [paymentMode, setPaymentMode] = useState<string>('Cash')
  const [paymentNote, setPaymentNote] = useState('')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  const [completedOrder, setCompletedOrder] = useState<{
    order: SalesOrder
    customerName: string
    total: number
  } | null>(null)

  const videoRef = useRef<HTMLVideoElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const lastCodeRef = useRef<{ code: string; at: number } | null>(null)
  const itemsRef = useRef<Item[]>([])
  const cartRef = useRef<CartItem[]>([])
  const matchedCustomerRef = useRef<Customer | null>(null)

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  useEffect(() => {
    cartRef.current = cart
  }, [cart])

  useEffect(() => {
    matchedCustomerRef.current = matchedCustomer
  }, [matchedCustomer])

  useEffect(() => {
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
  }, [])

  const addCodeToCart = useCallback(async (rawCode: string) => {
    const code = rawCode.trim()
    if (!code) return
    setScanBusy(true)
    try {
      const match = await findItemByBarcode(code, itemsRef.current, { activeOnly: true })
      if (!match) {
        setScanBanner({ ok: false, text: `No active item found for “${code}”.` })
        return
      }
      if (match.sellable === false) {
        setScanBanner({ ok: false, text: `“${match.name}” (${match.itemCode}) is not sellable.` })
        return
      }
      setItems((prev) => (prev.some((i) => i.id === match.id) ? prev : [...prev, match]))

      const defaultPrice = match.sellingPrice != null ? String(match.sellingPrice) : ''
      let nextQty = 1
      setCart((prev) => {
        const existing = prev.find((c) => c.item.id === match.id)
        if (existing) {
          nextQty = existing.quantity + 1
          return prev.map((c) =>
            c.item.id === match.id ? { ...c, quantity: nextQty } : c
          )
        }
        return [...prev, { item: match, quantity: 1, unitPrice: defaultPrice }]
      })

      const cust = matchedCustomerRef.current
      if (cust) {
        masterDataService
          .lookupItemPrice(cust.id, match.id)
          .then((res) => {
            if (res.unitPrice == null) return
            setCart((prev) =>
              prev.map((c) =>
                c.item.id === match.id
                  ? { ...c, unitPrice: String(res.unitPrice) }
                  : c
              )
            )
          })
          .catch(() => {})
      }

      setScanBanner({
        ok: true,
        text: `Added ${match.name} (${match.itemCode}) × ${nextQty}`,
      })
      setCodeInput('')
    } catch (err: unknown) {
      setScanBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Item lookup failed.',
      })
    } finally {
      setScanBusy(false)
    }
  }, [])

  useEffect(() => {
    if (step !== 'scan' || !cameraEnabled) {
      return
    }

    let active = true
    let controls: IScannerControls | null = null

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraReady(false)
        setCameraError(
          window.isSecureContext
            ? 'Camera unavailable in this browser. Enter item # or barcode below.'
            : 'Camera requires HTTPS on mobile. Enter item # or barcode below.'
        )
        return
      }

      const video = videoRef.current
      if (!video) return

      setCameraError(null)
      setCameraReady(false)

      try {
        const hints = new Map<DecodeHintType, unknown>()
        hints.set(DecodeHintType.TRY_HARDER, true)
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.QR_CODE,
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.ITF,
          BarcodeFormat.DATA_MATRIX,
        ])
        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 120,
          delayBetweenScanSuccess: 1500,
        })
        controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          },
          video,
          (result) => {
            if (!active || !result) return
            const raw = result.getText()?.trim()
            if (!raw) return
            const now = Date.now()
            const prev = lastCodeRef.current
            if (!prev || prev.code !== raw || now - prev.at > 1500) {
              lastCodeRef.current = { code: raw, at: now }
              try {
                navigator.vibrate?.(45)
              } catch {
                // Ignore vibration errors
              }
              void addCodeToCart(raw)
            }
          }
        )
        if (!active) {
          controls.stop()
          return
        }
        setCameraReady(true)
      } catch (err: unknown) {
        if (!active) return
        const msg = err instanceof Error ? err.message : ''
        setCameraError(
          msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')
            ? 'Camera permission denied. Allow camera access or enter item # below.'
            : 'Could not start camera. Enter item # or barcode below.'
        )
      }
    }

    void startCamera()

    return () => {
      active = false
      controls?.stop()
    }
  }, [step, cameraEnabled, addCodeToCart])

  useEffect(() => {
    const trimmed = phone.trim()
    const digits = normalizePhoneDigits(trimmed)
    if (digits.length < 6) {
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
  }, [phone])

  useEffect(() => {
    const currentCart = cartRef.current
    if (!matchedCustomer || currentCart.length === 0) return
    let active = true
    for (const line of currentCart) {
      masterDataService
        .lookupItemPrice(matchedCustomer.id, line.item.id)
        .then((res) => {
          if (!active || res.unitPrice == null) return
          setCart((prev) =>
            prev.map((c) =>
              c.item.id === line.item.id && c.unitPrice === ''
                ? { ...c, unitPrice: String(res.unitPrice) }
                : c
            )
          )
        })
        .catch(() => {})
    }
    return () => {
      active = false
    }
  }, [matchedCustomer])

  const totalCount = useMemo(
    () => cart.reduce((sum, c) => sum + c.quantity, 0),
    [cart]
  )

  const totalAmount = useMemo(
    () =>
      cart.reduce((sum, c) => {
        const p = Number(c.unitPrice)
        if (!Number.isFinite(p) || p < 0) return sum
        return sum + c.quantity * p
      }, 0),
    [cart]
  )

  const handleManualAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (!codeInput.trim() || scanBusy) return
    await addCodeToCart(codeInput)
    inputRef.current?.focus()
  }

  const updateCartQty = (itemId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.item.id === itemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    )
  }

  const updateCartPrice = (itemId: number, unitPrice: string) => {
    setCart((prev) =>
      prev.map((c) => (c.item.id === itemId ? { ...c, unitPrice } : c))
    )
  }

  const handleCompleteSale = async (e: FormEvent) => {
    e.preventDefault()
    setCheckoutError(null)

    if (cart.length === 0) {
      setCheckoutError('Cart is empty. Scan or add at least one item.')
      return
    }
    const cleanPhone = phone.trim()
    if (normalizePhoneDigits(cleanPhone).length < 6) {
      setCheckoutError('Enter customer mobile number (at least 6 digits).')
      return
    }
    if (!matchedCustomer && !customerName.trim()) {
      setCheckoutError('Customer name is required for new customers.')
      return
    }
    if (!warehouseId) {
      setCheckoutError('Select a dispatch warehouse.')
      return
    }
    for (const line of cart) {
      if (line.unitPrice.trim() === '') {
        setCheckoutError(
          `Enter a unit price for ${line.item.name} (or set a sales price on the item).`
        )
        return
      }
      const price = Number(line.unitPrice)
      if (!Number.isFinite(price) || price < 0) {
        setCheckoutError(`Unit price cannot be negative for ${line.item.name}.`)
        return
      }
    }

    setIsSubmitting(true)
    try {
      let targetCustomerId = matchedCustomer?.id
      let targetCustomerName = matchedCustomer?.name ?? customerName.trim()

      if (!targetCustomerId) {
        const created = await masterDataService.createCustomer({
          name: customerName.trim(),
          phone: cleanPhone,
          active: true,
        })
        targetCustomerId = created.id
        targetCustomerName = created.name
      }

      const today = new Date().toISOString().split('T')[0]
      const noteParts = [paymentMode, paymentNote.trim()].filter(Boolean).join(' · ')
      const order = await salesService.createSalesOrder({
        customerId: targetCustomerId,
        dispatchWarehouseId: Number(warehouseId),
        orderDate: today,
        status: 'CONFIRMED',
        notes: noteParts ? `Mobile POS · ${noteParts}` : 'Mobile POS checkout',
        items: cart.map((line) => ({
          itemId: line.item.id,
          orderedQuantity: line.quantity,
          unitPrice: Number(line.unitPrice === '' ? 0 : line.unitPrice),
        })),
      })

      toast.success(`Sale ${order.orderNumber} completed`)
      setCompletedOrder({ order, customerName: targetCustomerName, total: totalAmount })
      setStep('done')
    } catch (err: unknown) {
      setCheckoutError(err instanceof Error ? err.message : 'Failed to complete sale.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const startNewSale = () => {
    setCart([])
    setPhone('')
    setMatchedCustomer(null)
    setHasSearchedPhone(false)
    setCustomerName('')
    setPaymentMode('Cash')
    setPaymentNote('')
    setCheckoutError(null)
    setCompletedOrder(null)
    setScanBanner(null)
    setStep('scan')
  }

  const exitToDesktop = () => {
    navigatePlaanPath('/#/sales')
  }

  return (
    <div className="min-h-dvh flex flex-col bg-canvas text-ink animate-workspace-enter">
      {/* Compact mobile top bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-hairline bg-surface-1 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <MandrenMark className="h-4" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[15px] font-semibold tracking-tight text-ink">
                Mobile POS
              </span>
              <span className="max-w-[140px] truncate rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-ink-subtle">
                {organization?.name || 'Store'}
              </span>
            </div>
            <p className="truncate text-[11px] text-ink-tertiary">{user?.fullName || user?.email}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={exitToDesktop}
            title="Switch to full desktop app"
          >
            <Monitor className="h-4 w-4" />
            <span className="hidden sm:inline">Desktop</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void logout()}
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      {/* Main content */}
      {step === 'scan' && (
        <main className="flex-1 flex flex-col gap-3 p-4 pb-28 max-w-lg w-full mx-auto">
          {/* Camera preview */}
          <div className="rounded-xl border border-hairline bg-surface-1 overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-hairline">
              <span className="text-xs font-medium text-ink-subtle">
                Scan item QR or barcode
              </span>
              <button
                type="button"
                onClick={() => setCameraEnabled((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary cursor-pointer"
              >
                {cameraEnabled ? (
                  <>
                    <CameraOff className="h-3.5 w-3.5" />
                    Pause camera
                  </>
                ) : (
                  <>
                    <Camera className="h-3.5 w-3.5" />
                    Start camera
                  </>
                )}
              </button>
            </div>

            {cameraEnabled ? (
              cameraError ? (
                <div className="p-3">
                  <Alert variant="warning">{cameraError}</Alert>
                </div>
              ) : (
                <div className="relative aspect-[4/3] bg-surface-2 flex items-center justify-center overflow-hidden">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                  {!cameraReady && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-ink-subtle bg-surface-2">
                      <Camera className="h-5 w-5" />
                      <span>Starting camera…</span>
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-6 rounded-lg border-2 border-white/70" />
                </div>
              )
            ) : (
              <div className="py-6 text-center text-xs text-ink-tertiary">
                Camera paused — use quick number entry below or tap Start camera.
              </div>
            )}
          </div>

          {scanBanner && (
            <Alert variant={scanBanner.ok ? 'success' : 'destructive'}>
              {scanBanner.text}
            </Alert>
          )}

          {/* Fast numeric / code entry */}
          <form
            onSubmit={handleManualAdd}
            className="rounded-xl border border-hairline bg-surface-1 p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-ink">
                Quick add by item # or barcode
              </label>
              <button
                type="button"
                onClick={() => {
                  setNumericKeypad((v) => !v)
                  inputRef.current?.focus()
                }}
                className="inline-flex items-center gap-1 rounded-md border border-hairline bg-surface-2 px-2 py-1 text-[11px] font-medium text-ink-subtle hover:text-ink cursor-pointer"
              >
                {numericKeypad ? (
                  <>
                    <Hash className="h-3 w-3" />
                    123 pad
                  </>
                ) : (
                  <>
                    <Keyboard className="h-3 w-3" />
                    ABC pad
                  </>
                )}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <Input
                ref={inputRef}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                inputMode={numericKeypad ? 'numeric' : 'text'}
                placeholder={numericKeypad ? 'Enter item # (e.g. 4)' : 'ITM-004 or barcode'}
                disabled={scanBusy}
                className="tabular-nums text-base"
              />
              <Button
                type="submit"
                variant="primary"
                disabled={!codeInput.trim() || scanBusy}
                isLoading={scanBusy}
                className="shrink-0 h-10 px-4"
              >
                <ScanLine className="h-4 w-4" />
                Add
              </Button>
            </div>
            <p className="text-[11px] text-ink-tertiary">
              Tip: Type just the number (e.g. <span className="font-mono text-ink">4</span> for ITM-004) if the scanner doesn&apos;t read the label.
            </p>
          </form>

          {/* Compact preview of items in cart */}
          {cart.length > 0 && (
            <div className="rounded-xl border border-hairline bg-surface-1 divide-y divide-hairline">
              {cart.map((c) => (
                <div
                  key={c.item.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink truncate">{c.item.name}</p>
                    <p className="text-xs text-ink-tertiary font-mono">{c.item.itemCode}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateCartQty(c.item.id, -1)}
                      aria-label="Decrease quantity"
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-surface-2 text-ink active:scale-95 cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-7 text-center font-medium tabular-nums">
                      {c.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(c.item.id, 1)}
                      aria-label="Increase quantity"
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-surface-2 text-ink active:scale-95 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      )}

      {step === 'cart' && (
        <main className="flex-1 flex flex-col gap-4 p-4 pb-28 max-w-lg w-full mx-auto">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep('scan')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to scan
            </button>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-medium text-destructive hover:underline cursor-pointer"
              >
                Clear cart
              </button>
            )}
          </div>

          {checkoutError && <Alert variant="destructive">{checkoutError}</Alert>}

          {/* Cart items */}
          <div className="rounded-xl border border-hairline bg-surface-1 divide-y divide-hairline">
            {cart.length === 0 ? (
              <div className="p-6 text-center text-sm text-ink-tertiary">
                Your cart is empty. Go back to scan or enter an item number.
              </div>
            ) : (
              cart.map((c) => (
                <div key={c.item.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-ink truncate">{c.item.name}</p>
                      <p className="text-xs text-ink-tertiary font-mono">
                        {c.item.itemCode} · {c.item.unitOfMeasure}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateCartQty(c.item.id, -c.quantity)}
                      aria-label="Remove item"
                      className="p-1.5 text-ink-tertiary hover:text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.item.id, -1)}
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface-2 text-ink cursor-pointer"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-8 text-center font-medium tabular-nums">
                        {c.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.item.id, 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface-2 text-ink cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="w-32">
                      <Input
                        dense
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Unit price"
                        value={c.unitPrice}
                        onChange={(e) => updateCartPrice(c.item.id, e.target.value)}
                        className="text-right tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Customer details */}
          <form id="mobile-checkout-form" onSubmit={handleCompleteSale} className="space-y-3">
            <div className="rounded-xl border border-hairline bg-surface-1 p-3.5 space-y-3">
              <Input
                label="Customer mobile number *"
                type="tel"
                inputMode="tel"
                placeholder="e.g. 9876543210"
                value={phone}
                onChange={(e) => {
                  const next = e.target.value
                  setPhone(next)
                  if (normalizePhoneDigits(next).length < 6) {
                    setMatchedCustomer(null)
                    setHasSearchedPhone(false)
                  }
                }}
                disabled={isSubmitting}
              />

              {isSearchingCustomer && (
                <p className="text-xs text-ink-tertiary">Looking up customer…</p>
              )}

              {!isSearchingCustomer && matchedCustomer && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-success/30 bg-success-soft/40 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                    <span className="font-medium text-ink truncate">
                      {matchedCustomer.name}
                    </span>
                  </div>
                  <span className="text-success font-medium shrink-0">Existing</span>
                </div>
              )}

              {!isSearchingCustomer && hasSearchedPhone && !matchedCustomer && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs text-ink-subtle">
                    <UserPlus className="h-3.5 w-3.5 text-primary" />
                    <span>New customer — will be saved automatically</span>
                  </div>
                  <Input
                    label="Customer name *"
                    placeholder="Full name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    disabled={isSubmitting}
                  />
                </div>
              )}
            </div>

            {warehouses.length > 1 && (
              <div className="rounded-xl border border-hairline bg-surface-1 p-3.5">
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
              </div>
            )}

            <div className="rounded-xl border border-hairline bg-surface-1 p-3.5 space-y-2.5">
              <span className="block text-xs font-medium text-ink-subtle">Payment</span>
              <div className="flex items-center gap-2">
                {PAYMENT_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMode(mode)}
                    className={`flex-1 rounded-lg border py-2 text-xs font-medium transition-colors cursor-pointer ${
                      paymentMode === mode
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-hairline bg-surface-2 text-ink-subtle'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <Input
                dense
                placeholder="Remarks (optional)"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
          </form>
        </main>
      )}

      {step === 'done' && completedOrder && (
        <main className="flex-1 flex flex-col items-center justify-center p-6 max-w-md w-full mx-auto text-center space-y-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-ink">Sale completed</h1>
            <p className="mt-1 text-sm text-ink-subtle">
              Order <span className="font-mono font-medium text-ink">{completedOrder.order.orderNumber}</span> for{' '}
              <span className="font-medium text-ink">{completedOrder.customerName}</span>
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">
              {formatMoney(completedOrder.total, currency)}
            </p>
          </div>
          <Button type="button" variant="primary" onClick={startNewSale} className="w-full h-11">
            <ScanLine className="h-4 w-4" />
            New sale
          </Button>
        </main>
      )}

      {/* Sticky bottom action bar */}
      {step === 'scan' && (
        <footer className="fixed bottom-0 inset-x-0 z-20 border-t border-hairline bg-surface-1 px-4 py-3">
          <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-ink-tertiary">
                {totalCount} {totalCount === 1 ? 'item' : 'items'}
              </p>
              <p className="text-base font-semibold tabular-nums text-ink">
                {formatMoney(totalAmount, currency)}
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              disabled={cart.length === 0}
              onClick={() => setStep('cart')}
              className="h-11 px-5"
            >
              <ShoppingCart className="h-4 w-4" />
              Cart ({totalCount})
            </Button>
          </div>
        </footer>
      )}

      {step === 'cart' && (
        <footer className="fixed bottom-0 inset-x-0 z-20 border-t border-hairline bg-surface-1 px-4 py-3">
          <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-ink-tertiary">Grand total</p>
              <p className="text-lg font-semibold tabular-nums text-ink">
                {formatMoney(totalAmount, currency)}
              </p>
            </div>
            <Button
              type="submit"
              form="mobile-checkout-form"
              variant="primary"
              disabled={cart.length === 0 || isSubmitting}
              isLoading={isSubmitting}
              className="h-11 px-5"
            >
              <Zap className="h-4 w-4" />
              Complete sale
            </Button>
          </div>
        </footer>
      )}
    </div>
  )
}
