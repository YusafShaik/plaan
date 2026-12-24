import { useState, useEffect, useMemo } from 'react'
import { AlertCircle } from 'lucide-react'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input, ReadOnlyField, Textarea } from '../../components/ui/Input'
import { DateField } from '../../components/ui/DateField'
import {
  SerialNumbersInput,
  resolveItemLotPolicy,
  useItemTrackingModes,
} from '../../components/ui/SerialNumbersInput'
import { manufacturingService } from '../../services/manufacturingService'
import { confirmAction, toast } from '../../lib/feedback'
import type {
  ProductionOrder,
  ProductionReceipt,
} from '../../types/manufacturing'

export interface ReceiveFinishedGoodsModalProps {
  isOpen: boolean
  order: ProductionOrder | null
  initialDraft?: ProductionReceipt | null
  hasPostedConsumption?: boolean
  onClose: () => void
  onSuccess: () => void
}

export function ReceiveFinishedGoodsModal({
  isOpen,
  order,
  initialDraft,
  hasPostedConsumption = true,
  onClose,
  onSuccess,
}: ReceiveFinishedGoodsModalProps) {
  const itemTrackingModes = useItemTrackingModes(isOpen)
  const productMode = order ? itemTrackingModes[order.productId] : undefined
  const productPolicy = resolveItemLotPolicy(productMode)
  const isProductSerial = productMode === 'SERIAL'

  const [receiptNumber, setReceiptNumber] = useState('PR-...')
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().split('T')[0])
  const [receiptQuantity, setReceiptQuantity] = useState<number | string>('')
  const [lotCode, setLotCode] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [serialNumbers, setSerialNumbers] = useState<string[]>([])
  const [notes, setNotes] = useState('')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const orderedQuantity = order?.productionQuantity ?? 0
  const previouslyReceived = order?.receivedQuantity ?? 0
  const pendingQuantity = order?.pendingProductionQuantity ?? Math.max(0, orderedQuantity - previouslyReceived)
  const uom = order?.unitOfMeasure ?? 'Nos'

  useEffect(() => {
    if (!isOpen || !order) return

    if (!initialDraft) {
      manufacturingService
        .getNextProductionReceiptNumber()
        .then((res) => setReceiptNumber(res.nextCode))
        .catch(console.error)

      Promise.resolve().then(() => {
        setReceiptDate(new Date().toISOString().split('T')[0])
        setReceiptQuantity(pendingQuantity > 0 ? pendingQuantity : '')
        setLotCode('')
        setExpiryDate('')
        setSerialNumbers([])
        setNotes('')
        setError(null)
      })
    } else {
      Promise.resolve().then(() => {
        setReceiptNumber(initialDraft.receiptNumber)
        setReceiptDate(initialDraft.receiptDate)
        setReceiptQuantity(initialDraft.receiptQuantity)
        setLotCode(initialDraft.lotCode || '')
        setExpiryDate(initialDraft.expiryDate || '')
        setSerialNumbers(initialDraft.serialNumbers || [])
        setNotes(initialDraft.notes || '')
        setError(null)
      })
    }
  }, [isOpen, order, initialDraft, pendingQuantity])

  const formatQuantity = (qty?: number | null) => {
    if (qty === undefined || qty === null || isNaN(qty)) return '0'
    if (qty % 1 === 0) {
      return qty.toLocaleString('en-IN', { maximumFractionDigits: 0 })
    }
    return qty.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 4 })
  }

  const numericQty =
    receiptQuantity === '' ? 0 : Number(receiptQuantity) || 0

  const totalAfterPosting = useMemo(() => {
    return previouslyReceived + numericQty
  }, [previouslyReceived, numericQty])

  const remainingQuantity = useMemo(() => {
    return Math.max(0, orderedQuantity - totalAfterPosting)
  }, [orderedQuantity, totalAfterPosting])

  const handleSubmit = async (postImmediately: boolean) => {
    if (!order) return
    setError(null)

    if (!hasPostedConsumption) {
      setError('Cannot record production receipt before raw materials have been consumed. Please record material consumption first.')
      return
    }

    const parsedQty = Number(receiptQuantity)
    if (receiptQuantity === '' || Number.isNaN(parsedQty) || parsedQty <= 0) {
      setError('Receipt quantity must be greater than zero.')
      return
    }

    if (parsedQty > pendingQuantity) {
      setError(`Receipt quantity (${formatQuantity(parsedQty)} ${uom}) cannot exceed pending quantity (${formatQuantity(pendingQuantity)} ${uom}).`)
      return
    }

    if (productPolicy.requireLot && !lotCode.trim()) {
      setError('Lot / batch is required for finished goods receipt.')
      return
    }
    if (productPolicy.requireExpiry && !expiryDate) {
      setError('Expiry date is required for finished goods receipt.')
      return
    }

    const lotPayload = {
      lotCode: lotCode.trim() || null,
      expiryDate: expiryDate || null,
      serialNumbers: serialNumbers.length > 0 ? serialNumbers : undefined,
    }

    setIsSubmitting(true)
    try {
      if (initialDraft) {
        await manufacturingService.updateProductionReceipt(initialDraft.id, {
          receiptDate,
          receiptQuantity: parsedQty,
          notes: notes.trim() || undefined,
          ...lotPayload,
          postImmediately,
        })
      } else {
        await manufacturingService.createProductionReceipt({
          receiptNumber: receiptNumber.startsWith('PR-...') ? undefined : receiptNumber,
          receiptDate,
          productionOrderId: order.id,
          receiptQuantity: parsedQty,
          notes: notes.trim() || undefined,
          ...lotPayload,
          postImmediately,
        })
      }

      toast.success(
        postImmediately
          ? 'Production receipt posted.'
          : 'Draft production receipt saved.'
      )
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred while saving the production receipt.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteDraft = async () => {
    if (!initialDraft) return
      const ok = await confirmAction({
      title: `Delete draft receipt ${initialDraft.receiptNumber}?`,
      description: 'This draft finished goods receipt will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return

    setIsSubmitting(true)
    try {
      await manufacturingService.deleteDraftProductionReceipt(initialDraft.id)
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete draft production receipt.')
      setIsSubmitting(false)
    }
  }

  if (!isOpen || !order) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[700px] max-h-[92vh] overflow-y-auto p-5 sm:p-7"
    >
      <div className="space-y-4">
        <ModalHeader
          title={
            initialDraft
              ? `Edit production receipt (${receiptNumber})`
              : 'Receive finished goods'
          }
          onClose={onClose}
          disabled={isSubmitting}
        />

        {/* Feedback banners */}
        {error && (
          <div className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive-soft p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <p className="flex-1 font-medium">{error}</p>
          </div>
        )}

        {!hasPostedConsumption && (
          <div className="flex items-start gap-2.5 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <p className="flex-1 font-medium">
              Cannot record production receipt before raw materials have been consumed. Please record material consumption first.
            </p>
          </div>
        )}

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <ReadOnlyField
              label="Receipt number"
              value={receiptNumber}
              valueClassName="tabular-nums"
            />

            <DateField
              label="Receipt date *"
              value={receiptDate}
              onChange={(e) => setReceiptDate(e.target.value)}
            />

            <ReadOnlyField
              label="Production order"
              value={order.orderNumber}
              valueClassName="tabular-nums"
            />

            <ReadOnlyField label="Product" value={order.productName} />
          </div>

          <ReadOnlyField
            label="Receiving warehouse"
            value={order.finishedGoodsWarehouseName}
          />

          <div className="border-t border-hairline/70 pt-3" />

          <div className="space-y-1.5 text-xs">
            <div>
              <span className="text-ink-subtle">Ordered quantity</span>{' '}
              <span className="font-medium text-ink tabular-nums ml-2">
                {formatQuantity(orderedQuantity)} {uom}
              </span>
            </div>
            <div>
              <span className="text-ink-subtle">Previously received</span>{' '}
              <span className="font-medium text-ink tabular-nums ml-2">
                {formatQuantity(previouslyReceived)} {uom}
              </span>
            </div>
            <div>
              <span className="text-ink-subtle">Pending quantity</span>{' '}
              <span className="font-medium text-ink tabular-nums ml-2">
                {formatQuantity(pendingQuantity)} {uom}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            <Input
              label="Receipt quantity *"
              type="number"
              min="0.0001"
              max={pendingQuantity}
              step="any"
              value={receiptQuantity}
              onChange={(e) => {
                const val = e.target.value
                if (val !== '' && Number(val) < 0) return
                setReceiptQuantity(val)
              }}
              placeholder={`Max ${formatQuantity(pendingQuantity)}`}
            />

            <ReadOnlyField label="UOM" value={uom} valueClassName="uppercase" />
          </div>

          {(productPolicy.showLot || productPolicy.showExpiry) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              {productPolicy.showLot && (
                <Input
                  label={productPolicy.requireLot ? 'Lot / batch *' : 'Lot / batch (optional)'}
                  placeholder="LOT-…"
                  value={lotCode}
                  onChange={(e) => setLotCode(e.target.value)}
                />
              )}
              {productPolicy.showExpiry && (
                <DateField
                  label={productPolicy.requireExpiry ? 'Expiry date *' : 'Expiry date (optional)'}
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
              )}
            </div>
          )}

          {isProductSerial && order && Number(receiptQuantity) > 0 && (
            <SerialNumbersInput
              itemId={order.productId}
              warehouseId={order.finishedGoodsWarehouseId}
              expectedCount={Math.round(Number(receiptQuantity))}
              value={serialNumbers}
              onChange={setSerialNumbers}
              mode="CREATE"
              label="Finished goods serial numbers"
            />
          )}

          <div className="border-y border-hairline/70 py-3 space-y-1.5 text-xs">
            <div>
              <span className="text-ink-subtle">Total received after posting</span>{' '}
              <span className="font-medium text-ink tabular-nums ml-2">
                {formatQuantity(totalAfterPosting)} {uom}
              </span>
            </div>
            <div>
              <span className="text-ink-subtle">Remaining production quantity</span>{' '}
              <span className="font-medium text-ink tabular-nums ml-2">
                {formatQuantity(remainingQuantity)} {uom}
              </span>
            </div>
          </div>

          {/* Notes */}
          <Textarea
            label="Notes"
            rows={2}
            placeholder="Optional production receipt notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-3">
          <div>
            {initialDraft && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleDeleteDraft}
                disabled={isSubmitting}
                className="text-destructive border-destructive/25 hover:bg-destructive-soft"
              >
                Delete draft
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleSubmit(false)}
              disabled={isSubmitting || !hasPostedConsumption}
            >
              Save draft
            </Button>

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => handleSubmit(true)}
              disabled={isSubmitting || !hasPostedConsumption}
            >
              Post receipt
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
