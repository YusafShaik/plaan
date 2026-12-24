import { useState, useEffect, useMemo, useCallback, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { X, PackageCheck } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import {
  SerialNumbersInput,
  resolveItemLotPolicy,
  useItemTrackingModes,
} from '../../components/ui/SerialNumbersInput'
import { BinSelect, useWarehouseBins } from '../../components/ui/BinSelect'
import { procurementService } from '../../services/procurementService'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import type {
  PoEligibleForGrn,
  CreateGoodsReceiptPayload,
  GoodsReceiptStatus,
} from '../../types/procurement'

export interface CreateGoodsReceiptModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  preselectedPoId?: number
}

interface ReceiptItemRow {
  purchaseOrderItemId: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  orderedQuantity: number
  previouslyReceivedQuantity: number
  remainingQuantity: number
  receivingNow: number | ''
  lotCode: string
  expiryDate: string
  serialNumbers: string[]
  binId: number | null
}

/**
 * Mercury Bill-Pay style split-pane GRN creator — matches CreatePurchaseOrderModal.
 */
export function CreateGoodsReceiptModal({
  isOpen,
  onClose,
  onSuccess,
  preselectedPoId,
}: CreateGoodsReceiptModalProps) {
  const { organization } = useAuth()
  const itemTrackingModes = useItemTrackingModes(isOpen)

  const [grnNumber, setGrnNumber] = useState('GRN-...')
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().split('T')[0])
  const [selectedPoId, setSelectedPoId] = useState<string>('')
  const [editingPo, setEditingPo] = useState(false)
  const [deliveryNoteNumber, setDeliveryNoteNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [showNotes, setShowNotes] = useState(false)

  const [eligiblePos, setEligiblePos] = useState<PoEligibleForGrn[]>([])
  const [receiptItems, setReceiptItems] = useState<ReceiptItemRow[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleClose = useCallback(() => {
    setError(null)
    setEditingPo(false)
    onClose()
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, handleClose])

  const loadPoItems = (po: PoEligibleForGrn) => {
    setReceiptItems(
      po.items.map((item) => ({
        purchaseOrderItemId: item.purchaseOrderItemId,
        itemId: item.itemId,
        itemCode: item.itemCode,
        itemName: item.itemName,
        unitOfMeasure: item.unitOfMeasure,
        orderedQuantity: item.orderedQuantity,
        previouslyReceivedQuantity: item.previouslyReceivedQuantity,
        remainingQuantity: item.remainingQuantity,
        receivingNow: item.remainingQuantity > 0 ? item.remainingQuantity : '',
        lotCode: '',
        expiryDate: '',
        serialNumbers: [],
        binId: null,
      }))
    )
  }

  useEffect(() => {
    let isMounted = true
    if (!isOpen) return

    const timer = window.setTimeout(() => {
      if (!isMounted) return
      setError(null)
      setEditingPo(false)
      setDeliveryNoteNumber('')
      setNotes('')
      setShowNotes(false)
      setSelectedPoId('')
      setReceiptItems([])
    }, 0)

    procurementService
      .getNextGrnNumber()
      .then((res) => {
        if (isMounted && res?.nextCode) setGrnNumber(res.nextCode)
      })
      .catch((err) => console.error('Failed to load next GRN number', err))

    procurementService
      .getEligiblePurchaseOrders()
      .then((pos) => {
        if (!isMounted) return
        setEligiblePos(pos)
        if (preselectedPoId) {
          const match = pos.find((p) => p.id === preselectedPoId)
          if (match) {
            setSelectedPoId(String(match.id))
            loadPoItems(match)
          }
        }
      })
      .catch((err) => console.error('Failed to load eligible purchase orders', err))

    return () => {
      isMounted = false
      window.clearTimeout(timer)
    }
  }, [isOpen, preselectedPoId])

  const currentPo = useMemo(
    () => eligiblePos.find((p) => String(p.id) === selectedPoId) || null,
    [eligiblePos, selectedPoId]
  )
  const warehouseBins = useWarehouseBins(currentPo?.warehouseId, isOpen)

  const handlePoChange = (poId: string) => {
    setSelectedPoId(poId)
    if (poId) setEditingPo(false)
    const po = eligiblePos.find((p) => String(p.id) === poId)
    if (po) {
      loadPoItems(po)
    } else {
      setReceiptItems([])
    }
  }

  const handleReceivingChange = (purchaseOrderItemId: number, val: string) => {
    setReceiptItems((prev) =>
      prev.map((row) => {
        if (row.purchaseOrderItemId !== purchaseOrderItemId) return row
        if (val === '') return { ...row, receivingNow: '' }
        const num = parseFloat(val)
        return {
          ...row,
          receivingNow: isNaN(num) ? '' : Math.max(0, num),
        }
      })
    )
  }

  const { expectedPoStatus, totalReceivingUnits } = useMemo(() => {
    let allFulfilled = true
    let total = 0

    receiptItems.forEach((row) => {
      const rec = typeof row.receivingNow === 'number' ? row.receivingNow : 0
      total += rec
      if (row.remainingQuantity - rec > 0) allFulfilled = false
    })

    return {
      expectedPoStatus: allFulfilled ? 'Completed' : 'Partially Received',
      totalReceivingUnits: total,
    }
  }, [receiptItems])

  const handleSubmit = async (e: FormEvent, targetStatus: GoodsReceiptStatus) => {
    e.preventDefault()
    setError(null)

    if (!selectedPoId) {
      setError('Please select a purchase order to receive against.')
      return
    }

    const itemsToSubmit = receiptItems.map((r) => ({
      purchaseOrderItemId: r.purchaseOrderItemId,
      itemId: r.itemId,
      receivedQuantity: typeof r.receivingNow === 'number' ? r.receivingNow : 0,
      lotCode: r.lotCode.trim() || null,
      expiryDate: r.expiryDate || null,
      serialNumbers: r.serialNumbers.length > 0 ? r.serialNumbers : undefined,
      binId: r.binId ?? undefined,
    }))

    if (targetStatus === 'POSTED' && itemsToSubmit.reduce((a, i) => a + i.receivedQuantity, 0) <= 0) {
      setError('Please enter a receiving quantity greater than 0 for at least one item to post the receipt.')
      return
    }

    for (const row of receiptItems) {
      const rec = typeof row.receivingNow === 'number' ? row.receivingNow : 0
      if (rec > row.remainingQuantity) {
        setError(
          `Cannot receive ${rec} ${row.unitOfMeasure} for "${row.itemName}". Maximum remaining allowed is ${row.remainingQuantity}.`
        )
        return
      }
      const itemPolicy = resolveItemLotPolicy(itemTrackingModes[row.itemId])
      if (itemPolicy.requireLot && rec > 0 && !row.lotCode.trim()) {
        setError(`Lot / batch number is required for "${row.itemName}".`)
        return
      }
      if (itemPolicy.requireExpiry && rec > 0 && !row.expiryDate) {
        setError(`Expiry date is required for "${row.itemName}".`)
        return
      }
    }

    setIsLoading(true)
    try {
      const payload: CreateGoodsReceiptPayload = {
        grnNumber: grnNumber.trim().toUpperCase(),
        purchaseOrderId: Number(selectedPoId),
        receiptDate,
        deliveryNoteNumber: deliveryNoteNumber.trim() || undefined,
        notes: notes.trim() || undefined,
        status: targetStatus,
        items: itemsToSubmit,
      }

      const created = await procurementService.createGoodsReceipt(payload)
      if (created.approvalState === 'PENDING_APPROVAL') {
        toast.info(`${created.grnNumber} submitted for approval — approve it in Tasks to post stock.`)
      }
      onSuccess()
      handleClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save goods receipt.')
    } finally {
      setIsLoading(false)
    }
  }

  if (!isOpen) return null

  const supplierInitials = (currentPo?.supplierName || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-8">
      <div
        className="fixed inset-0 bg-ink/25 backdrop-blur-[3px] animate-mercury-overlay"
        onClick={handleClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create goods receipt"
        className="relative z-10 flex flex-col lg:flex-row w-full max-w-[1040px] max-h-[88vh] rounded-2xl border border-hairline bg-surface-1 text-ink shadow-panel overflow-hidden animate-mercury-modal"
      >
        {/* Left pane — form */}
        <div className="flex flex-1 flex-col min-h-0 bg-surface-1 lg:w-[56%]">
          <div className="flex items-center justify-between px-6 pt-5 lg:hidden">
            <span className="text-[13px] text-ink-tertiary">{grnNumber}</span>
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
            <form onSubmit={(e) => handleSubmit(e, 'DRAFT')} className="mx-auto w-full max-w-[520px] space-y-5">
              <h2 className="text-[22px] leading-[1.25] font-normal tracking-[-0.02em] text-ink">
                Create goods receipt
              </h2>

              {error && <Alert variant="destructive">{error}</Alert>}

              {/* Purchase order selector / card */}
              <div className="space-y-1.5">
                <p className="text-[12.5px] font-normal text-ink-subtle">
                  Receiving from purchase order
                </p>
                {currentPo && !editingPo ? (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-1 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[12px] font-medium text-primary">
                        {supplierInitials}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-ink">
                          {currentPo.poNumber} · {currentPo.supplierName}
                        </p>
                        <p className="truncate text-[12px] text-ink-tertiary">
                          {currentPo.warehouseName} ({currentPo.warehouseCode})
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingPo(true)}
                      className="text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                ) : (
                  <>
                    <Select
                      value={selectedPoId}
                      onChange={handlePoChange}
                      disabled={isLoading}
                      placeholder="Select an issued or partially received PO..."
                      options={eligiblePos.map((po) => ({
                        value: String(po.id),
                        label: `${po.poNumber} · ${po.supplierName}`,
                        meta: `${po.status.replace('_', ' ')} · ${po.warehouseName}`,
                      }))}
                    />
                    {eligiblePos.length === 0 && (
                      <p className="text-[12px] text-ink-tertiary pt-0.5">
                        No pending purchase orders available for receiving. Issue a purchase order first.
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* Receipt details */}
              <div className="space-y-3.5">
                <p className="text-[13.5px] font-medium text-ink">Receipt details</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="GRN number *"
                    value={grnNumber}
                    onChange={(e) => setGrnNumber(e.target.value.toUpperCase())}
                    disabled={isLoading}
                    className="tabular-nums"
                    rightElement={<span className="text-[11.5px] text-ink-tertiary">Auto</span>}
                  />

                  <DateField
                    label="Receipt date *"
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    disabled={isLoading}
                  />
                </div>

                <Input
                  label="Supplier delivery note no."
                  value={deliveryNoteNumber}
                  onChange={(e) => setDeliveryNoteNumber(e.target.value)}
                  disabled={isLoading}
                />
              </div>

              {/* Borderless inline line items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[13.5px] font-medium text-ink">Received items</p>
                  {receiptItems.length > 0 && (
                    <span className="text-[12px] text-ink-tertiary tabular-nums">
                      {receiptItems.length} {receiptItems.length === 1 ? 'line' : 'lines'}
                    </span>
                  )}
                </div>

                {receiptItems.length === 0 ? (
                  <p className="border-y border-hairline/70 py-5 text-center text-[13px] text-ink-tertiary">
                    Select a purchase order above to load pending line items.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-[1fr_64px_92px_64px] gap-2 text-[12px] font-normal text-ink-tertiary">
                      <span>Item</span>
                      <span className="text-right">Rem.</span>
                      <span className="text-right">Receiving</span>
                      <span className="text-right">After</span>
                    </div>

                    <div className="divide-y divide-hairline/60 border-y border-hairline/70">
                      {receiptItems.map((row) => {
                        const receivingVal = typeof row.receivingNow === 'number' ? row.receivingNow : 0
                        const remainingAfter = Math.max(0, row.remainingQuantity - receivingVal)
                        const itemPolicy = resolveItemLotPolicy(itemTrackingModes[row.itemId])
                        const showLotRow = itemPolicy.showLot || itemPolicy.showExpiry

                        return (
                          <div key={row.purchaseOrderItemId} className="py-2.5 space-y-2">
                            <div className="grid grid-cols-[1fr_64px_92px_64px] items-center gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-medium text-ink">
                                  {row.itemName}
                                </p>
                                <p className="text-[11.5px] text-ink-tertiary uppercase">
                                  {row.itemCode} · {row.unitOfMeasure}
                                </p>
                                {itemTrackingModes[row.itemId] === 'SERIAL' &&
                              typeof row.receivingNow === 'number' &&
                              row.receivingNow > 0 && (
                                <div className="pl-0 sm:pl-2">
                                  <SerialNumbersInput
                                    itemId={row.itemId}
                                    warehouseId={currentPo?.warehouseId}
                                    expectedCount={Math.round(row.receivingNow)}
                                    value={row.serialNumbers}
                                    onChange={(serialNumbers) =>
                                      setReceiptItems((prev) =>
                                        prev.map((r) =>
                                          r.purchaseOrderItemId === row.purchaseOrderItemId
                                            ? { ...r, serialNumbers }
                                            : r
                                        )
                                      )
                                    }
                                    mode="CREATE"
                                  />
                                </div>
                              )}
                          </div>

                              <span className="text-right text-[13px] tabular-nums text-ink-subtle">
                                {formatQuantity(row.remainingQuantity)}
                              </span>

                              <Input
                                dense
                                type="number"
                                min="0"
                                max={row.remainingQuantity}
                                step="any"
                                placeholder="0"
                                value={row.receivingNow}
                                onChange={(e) =>
                                  handleReceivingChange(row.purchaseOrderItemId, e.target.value)
                                }
                                disabled={isLoading || row.remainingQuantity <= 0}
                                className="text-right tabular-nums px-2.5"
                              />

                              <span
                                className={`text-right text-[13px] tabular-nums ${
                                  remainingAfter === 0 ? 'text-success' : 'text-ink'
                                }`}
                              >
                                {formatQuantity(remainingAfter)}
                              </span>
                          </div>

                            {showLotRow && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                                {itemPolicy.showLot && (
                                  <Input
                                    label={itemPolicy.requireLot ? 'Lot / batch *' : 'Lot / batch (optional)'}
                                    placeholder="LOT-…"
                                    value={row.lotCode}
                                    onChange={(e) =>
                                      setReceiptItems((prev) =>
                                        prev.map((r) =>
                                          r.purchaseOrderItemId === row.purchaseOrderItemId
                                            ? { ...r, lotCode: e.target.value }
                                            : r
                                        )
                                      )
                                    }
                                    disabled={isLoading || row.remainingQuantity <= 0}
                                  />
                                )}
                                {itemPolicy.showExpiry && (
                                  <DateField
                                    label={itemPolicy.requireExpiry ? 'Expiry *' : 'Expiry (optional)'}
                                    value={row.expiryDate}
                                    onChange={(e) =>
                                      setReceiptItems((prev) =>
                                        prev.map((r) =>
                                          r.purchaseOrderItemId === row.purchaseOrderItemId
                                            ? { ...r, expiryDate: e.target.value }
                                            : r
                                        )
                                      )
                                    }
                                    disabled={isLoading || row.remainingQuantity <= 0}
                                  />
                                )}
                              </div>
                            )}

                            {warehouseBins.length > 0 && (
                              <div className="pl-0 sm:pl-2">
                                <BinSelect
                                  bins={warehouseBins}
                                  label="Put-away bin (optional)"
                                  value={row.binId}
                                  onChange={(binId) =>
                                    setReceiptItems((prev) =>
                                      prev.map((r) =>
                                        r.purchaseOrderItemId === row.purchaseOrderItemId
                                          ? { ...r, binId }
                                          : r
                                      )
                                    )
                                  }
                                  disabled={isLoading || row.remainingQuantity <= 0}
                                />
                              </div>
                            )}

                            {itemTrackingModes[row.itemId] === 'SERIAL' &&
                              typeof row.receivingNow === 'number' &&
                              row.receivingNow > 0 && (
                                <div className="pl-0 sm:pl-2">
                                  <SerialNumbersInput
                                    itemId={row.itemId}
                                    warehouseId={currentPo?.warehouseId}
                                    expectedCount={Math.round(row.receivingNow)}
                                    value={row.serialNumbers}
                                    onChange={(serialNumbers) =>
                                      setReceiptItems((prev) =>
                                        prev.map((r) =>
                                          r.purchaseOrderItemId === row.purchaseOrderItemId
                                            ? { ...r, serialNumbers }
                                            : r
                                        )
                                      )
                                    }
                                    mode="CREATE"
                                  />
                                </div>
                              )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {!showNotes && (
                  <button
                    type="button"
                    onClick={() => setShowNotes(true)}
                    className="inline-flex h-8 items-center rounded-full px-3 text-[13px] font-medium text-ink-subtle hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                  >
                    Add Notes
                  </button>
                )}

                {showNotes && (
                  <Textarea
                    label="Notes & remarks"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={isLoading}
                  />
                )}
              </div>

              <div className="flex items-center justify-between border-t border-hairline pt-4">
                <span className="text-[14px] font-normal text-ink">Total receiving</span>
                <span className="text-[18px] font-medium tabular-nums text-ink">
                  {formatQuantity(totalReceivingUnits)} units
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
                  disabled={isLoading || !selectedPoId}
                  onClick={(e) => handleSubmit(e, 'DRAFT')}
                >
                  Save draft
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={isLoading || !selectedPoId}
                  onClick={(e) => handleSubmit(e, 'POSTED')}
                >
                  Post goods receipt
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Right pane — Live Goods Receipt Preview */}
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
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-[24px] leading-tight font-normal tracking-[-0.02em] text-ink">
                Goods Receipt
              </h3>
              {currentPo && receiptItems.length > 0 && (
                <Badge variant={expectedPoStatus === 'Completed' ? 'success' : 'warning'} size="sm">
                  {expectedPoStatus}
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-3 gap-4 text-[11.5px] leading-relaxed">
              <div>
                <p className="text-ink-tertiary mb-1">Supplier</p>
                <p className="font-medium text-ink">
                  {currentPo?.supplierName || 'Select purchase order'}
                </p>
                {currentPo?.supplierCode && (
                  <p className="text-ink-subtle mt-0.5">{currentPo.supplierCode}</p>
                )}
              </div>
              <div>
                <p className="text-ink-tertiary mb-1">Receive to</p>
                <p className="font-medium text-ink">{organization?.name || 'Plaan'}</p>
                {currentPo?.warehouseName && (
                  <p className="text-ink-subtle mt-0.5">{currentPo.warehouseName}</p>
                )}
              </div>
              <div className="space-y-1">
                <p className="text-ink-tertiary mb-1">Details</p>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">GRN no.</span>
                  <span className="tabular-nums text-ink">{grnNumber}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">Date</span>
                  <span className="tabular-nums text-ink">
                    {receiptDate ? formatShortDate(receiptDate) : '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">PO ref</span>
                  <span className="tabular-nums text-ink">{currentPo?.poNumber || '—'}</span>
                </div>
                {deliveryNoteNumber.trim() && (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-tertiary">Challan</span>
                    <span className="truncate tabular-nums text-ink">{deliveryNoteNumber}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-hairline pt-4">
              <div className="grid grid-cols-[1fr_56px_64px_56px] gap-2 pb-2 text-[11px] text-ink-tertiary border-b border-hairline/70">
                <span>Item</span>
                <span className="text-right">Ord.</span>
                <span className="text-right">Rec.</span>
                <span className="text-right">Rem.</span>
              </div>
              {receiptItems.length === 0 ? (
                <p className="py-5 text-center text-[12px] text-ink-tertiary">
                  Line items appear when a PO is selected.
                </p>
              ) : (
                <div className="divide-y divide-hairline/60">
                  {receiptItems.map((row) => {
                    const rec = typeof row.receivingNow === 'number' ? row.receivingNow : 0
                    const rem = Math.max(0, row.remainingQuantity - rec)
                    return (
                      <div
                        key={row.purchaseOrderItemId}
                        className="grid grid-cols-[1fr_56px_64px_56px] gap-2 py-2.5 text-[12px] text-ink"
                      >
                        <span className="truncate text-ink">{row.itemName}</span>
                        <span className="text-right tabular-nums text-ink-subtle">
                          {formatQuantity(row.orderedQuantity)}
                        </span>
                        <span className="text-right tabular-nums font-medium text-success">
                          +{formatQuantity(rec)}
                        </span>
                        <span className="text-right tabular-nums text-ink-subtle">
                          {formatQuantity(rem)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between border-t border-hairline pt-3">
                <span className="flex items-center gap-1.5 text-[12.5px] text-ink-subtle">
                  <PackageCheck className="h-3.5 w-3.5 text-success" />
                  Inbound stock
                </span>
                <span className="text-[13.5px] font-medium tabular-nums text-ink">
                  +{formatQuantity(totalReceivingUnits)} units
                </span>
              </div>
            </div>

            {notes.trim() && (
              <div className="border-t border-hairline pt-4 text-[11.5px]">
                <p className="text-ink-tertiary mb-1">Memo</p>
                <p className="text-ink-subtle whitespace-pre-wrap">{notes}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
