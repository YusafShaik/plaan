import { useEffect, useState, type FormEvent } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { formatQuantity } from '../../lib/format'
import { manufacturingService } from '../../services/manufacturingService'
import type { ProductionOrder } from '../../types/manufacturing'

export interface ShortCloseModalProps {
  isOpen: boolean
  order: ProductionOrder | null
  onClose: () => void
  onSuccess: (updated: ProductionOrder) => void
}

export function ShortCloseModal({ isOpen, order, onClose, onSuccess }: ShortCloseModalProps) {
  const [scrapQty, setScrapQty] = useState('')
  const [scrapReason, setScrapReason] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const orderedQty = order?.productionQuantity ?? 0
  const receivedQty = order?.receivedQuantity ?? 0
  const defaultScrap = Math.max(0, orderedQty - receivedQty)

  useEffect(() => {
    if (!isOpen || !order) return
    setScrapQty(defaultScrap > 0 ? String(defaultScrap) : '')
    setScrapReason('')
    setError(null)
  }, [isOpen, order, defaultScrap])

  if (!order) return null

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const parsedScrap = Number(scrapQty)
    if (!scrapQty || !Number.isFinite(parsedScrap) || parsedScrap <= 0) {
      setError('Enter a scrap quantity greater than 0.')
      return
    }
    if (receivedQty + parsedScrap > orderedQty + 1e-6) {
      setError('Received plus scrap quantity cannot exceed planned production quantity.')
      return
    }
    if (!scrapReason.trim()) {
      setError('Provide a reason for the short-close scrap variance.')
      return
    }
    setIsSaving(true)
    try {
      const updated = await manufacturingService.completeProductionOrder(order.id, {
        shortClose: true,
        scrapQuantity: parsedScrap,
        scrapReason: scrapReason.trim(),
        overrideIncompleteOperations: true,
      })
      onSuccess(updated)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to short-close production order.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[480px] p-6">
      <div className="space-y-4">
        <ModalHeader
          title={`Short-close ${order.orderNumber}`}
          subtitle="Record yield loss / scrap so completed finished goods valuation absorbs full job cost."
          onClose={onClose}
          disabled={isSaving}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-3 gap-3 rounded-lg border border-hairline bg-surface-2/40 p-3 text-xs">
          <div>
            <p className="text-ink-tertiary">Planned</p>
            <p className="mt-0.5 font-medium tabular-nums text-ink">
              {formatQuantity(orderedQty)} {order.unitOfMeasure}
            </p>
          </div>
          <div>
            <p className="text-ink-tertiary">Good received</p>
            <p className="mt-0.5 font-medium tabular-nums text-success">
              {formatQuantity(receivedQty)} {order.unitOfMeasure}
            </p>
          </div>
          <div>
            <p className="text-ink-tertiary">Unreceived</p>
            <p className="mt-0.5 font-medium tabular-nums text-warning">
              {formatQuantity(defaultScrap)} {order.unitOfMeasure}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label={`Scrap quantity (${order.unitOfMeasure})`}
            type="number"
            min="0.0001"
            step="any"
            value={scrapQty}
            onChange={(e) => setScrapQty(e.target.value)}
            disabled={isSaving}
            className="[&_input]:tabular-nums"
          />

          <Textarea
            label="Scrap / short-close reason"
            rows={3}
            placeholder="e.g. Tool breakage during final machining pass — 5 units scrapped"
            value={scrapReason}
            onChange={(e) => setScrapReason(e.target.value)}
            disabled={isSaving}
          />

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSaving}>
              Confirm short-close
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
