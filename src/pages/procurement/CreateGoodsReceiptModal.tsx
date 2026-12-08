import { useState, useEffect, useMemo, type FormEvent } from 'react'
import {
  Sparkles,
  Building2,
  Warehouse as WarehouseIcon,
  PackageCheck,
} from 'lucide-react'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { procurementService } from '../../services/procurementService'
import { useAuth } from '../../hooks/useAuth'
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
}

export function CreateGoodsReceiptModal({
  isOpen,
  onClose,
  onSuccess,
  preselectedPoId,
}: CreateGoodsReceiptModalProps) {
  const { orgConfig } = useAuth()
  const lotMode = orgConfig?.flowPolicies?.lotTracking ?? 'NONE'
  const lotEnabled = lotMode !== 'NONE'
  const lotRequired = lotMode === 'REQUIRED'

  // Form states
  const [grnNumber, setGrnNumber] = useState('GRN-...')
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().split('T')[0])
  const [selectedPoId, setSelectedPoId] = useState<string>('')
  const [deliveryNoteNumber, setDeliveryNoteNumber] = useState('')
  const [notes, setNotes] = useState('')

  // Collections
  const [eligiblePos, setEligiblePos] = useState<PoEligibleForGrn[]>([])
  const [receiptItems, setReceiptItems] = useState<ReceiptItemRow[]>([])

  // Loading and errors
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Populate line items when PO is selected
  const loadPoItems = (po: PoEligibleForGrn) => {
    const rows: ReceiptItemRow[] = po.items.map((item) => ({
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
    }))
    setReceiptItems(rows)
  }

  // Fetch initial eligible POs and Next GRN Number
  useEffect(() => {
    let isMounted = true
    if (!isOpen) return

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
    }
  }, [isOpen, preselectedPoId])

  // Currently selected PO object
  const currentPo = useMemo(() => {
    return eligiblePos.find((p) => String(p.id) === selectedPoId) || null
  }, [eligiblePos, selectedPoId])

  const handlePoChange = (poId: string) => {
    setSelectedPoId(poId)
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
        if (val === '') {
          return { ...row, receivingNow: '' }
        }
        const num = parseFloat(val)
        return {
          ...row,
          receivingNow: isNaN(num) ? '' : Math.max(0, num),
        }
      })
    )
  }

  // Dynamic calculations: resulting PO status & inventory movements
  const { expectedPoStatus, activeMovements } = useMemo(() => {
    let allFulfilled = true
    const movements: { itemName: string; qty: number; uom: string }[] = []

    receiptItems.forEach((row) => {
      const rec = typeof row.receivingNow === 'number' ? row.receivingNow : 0
      if (rec > 0) {
        movements.push({
          itemName: row.itemName,
          qty: rec,
          uom: row.unitOfMeasure,
        })
      }
      const remAfter = row.remainingQuantity - rec
      if (remAfter > 0) {
        allFulfilled = false
      }
    })

    const status = allFulfilled ? 'Completed' : 'Partially Received'
    return { expectedPoStatus: status, activeMovements: movements }
  }, [receiptItems])

  const handleSubmit = async (e: FormEvent, targetStatus: GoodsReceiptStatus) => {
    e.preventDefault()
    setError(null)

    if (!selectedPoId) {
      setError('Please select a purchase order to receive against.')
      return
    }

    const itemsToSubmit = receiptItems.map((r) => {
      const qty = typeof r.receivingNow === 'number' ? r.receivingNow : 0
      return {
        purchaseOrderItemId: r.purchaseOrderItemId,
        itemId: r.itemId,
        receivedQuantity: qty,
        lotCode: r.lotCode.trim() || null,
        expiryDate: r.expiryDate || null,
      }
    })

    const totalReceiving = itemsToSubmit.reduce((acc, i) => acc + i.receivedQuantity, 0)
    if (targetStatus === 'POSTED' && totalReceiving <= 0) {
      setError('Please enter a receiving quantity greater than 0 for at least one item to post the receipt.')
      return
    }

    // Validate that no item exceeds remaining quantity
    for (const row of receiptItems) {
      const rec = typeof row.receivingNow === 'number' ? row.receivingNow : 0
      if (rec > row.remainingQuantity) {
        setError(
          `Cannot receive ${rec} ${row.unitOfMeasure} for "${row.itemName}". Maximum remaining allowed is ${row.remainingQuantity}.`
        )
        return
      }
      if (lotRequired && rec > 0 && (!row.lotCode.trim() || !row.expiryDate)) {
        setError(`Lot code and expiry date are required for "${row.itemName}".`)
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

      await procurementService.createGoodsReceipt(payload)
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save goods receipt.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[780px] max-h-[90vh] overflow-y-auto p-5 sm:p-6"
    >
      <form onSubmit={(e) => handleSubmit(e, 'DRAFT')} className="space-y-5">
        <ModalHeader
          title="Create goods receipt"
          subtitle="Record incoming physical inventory shipments against issued purchase orders."
          onClose={onClose}
          disabled={isLoading}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        {/* Section 1: Order Details */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="GRN number *"
              placeholder="e.g. GRN-001"
              value={grnNumber}
              onChange={(e) => setGrnNumber(e.target.value.toUpperCase())}
              disabled={isLoading}
              className="font-mono"
              rightElement={
                <span className="text-xs font-medium text-primary-hover flex items-center gap-1">
                  <Sparkles className="h-3 w-3" /> Auto
                </span>
              }
              hint="Unique receipt document reference. Auto-generated."
            />

            <DateField
              label="Receipt date *"
              value={receiptDate}
              onChange={(e) => setReceiptDate(e.target.value)}
              disabled={isLoading}
            />

            <div className="sm:col-span-2">
              <Select
                label="Purchase order *"
                value={selectedPoId}
                onChange={handlePoChange}
                disabled={isLoading}
                placeholder="Select an issued or partially received PO..."
                options={eligiblePos.map((po) => ({
                  value: po.id,
                  label: `${po.poNumber} — ${po.supplierName} (${po.status.replace('_', ' ')}) • Ordered on ${po.orderDate}`,
                }))}
              />
              {eligiblePos.length === 0 && (
                <p className="mt-1 text-xs text-ink-subtle">
                  No pending purchase orders available for receiving. Issue a new purchase order first.
                </p>
              )}
            </div>

            <div className="group relative flex min-h-14 w-full flex-col justify-center rounded-md border border-hairline bg-surface-1 px-3.5 py-2 select-none">
              <span className="text-xs font-medium text-ink-subtle leading-none">
                Supplier
              </span>
              <div className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-ink truncate">
                <Building2 className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                <span className="truncate">
                  {currentPo ? `${currentPo.supplierName} (${currentPo.supplierCode})` : '—'}
                </span>
              </div>
            </div>

            <div className="group relative flex min-h-14 w-full flex-col justify-center rounded-md border border-hairline bg-surface-1 px-3.5 py-2 select-none">
              <span className="text-xs font-medium text-ink-subtle leading-none">
                Receiving warehouse
              </span>
              <div className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-ink truncate">
                <WarehouseIcon className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                <span className="truncate">
                  {currentPo ? `${currentPo.warehouseName} (${currentPo.warehouseCode})` : '—'}
                </span>
              </div>
            </div>

            <div className="sm:col-span-2">
              <Input
                label="Supplier delivery note no."
                placeholder="Optional vendor reference number or challan ID"
                value={deliveryNoteNumber}
                onChange={(e) => setDeliveryNoteNumber(e.target.value)}
                disabled={isLoading}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Received items Table */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-eyebrow">
              Received items
            </span>
            <span className="text-xs text-ink-subtle tabular-nums">
              {receiptItems.length} {receiptItems.length === 1 ? 'item line' : 'item lines'}
            </span>
          </div>

          <Table tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="py-2.5">Item</TH>
                  <TH className="py-2.5 text-right">Ordered</TH>
                  <TH className="py-2.5 text-right">Prev. received</TH>
                  <TH className="py-2.5 text-center">Receiving now</TH>
                  {lotEnabled && <TH className="py-2.5">Lot / batch{lotRequired ? ' *' : ''}</TH>}
                  {lotEnabled && <TH className="py-2.5">Expiry{lotRequired ? ' *' : ''}</TH>}
                  <TH className="py-2.5 text-right">Remaining</TH>
                </tr>
              </THead>
              <TBody className="divide-y divide-hairline text-sm">
                {receiptItems.length === 0 ? (
                  <TR className="hover:bg-transparent">
                    <TD colSpan={lotEnabled ? 7 : 5} className="py-8 text-center text-xs text-ink-subtle">
                      Select a purchase order above to view line items available for receipt.
                    </TD>
                  </TR>
                ) : (
                  receiptItems.map((row) => {
                    const receivingVal = typeof row.receivingNow === 'number' ? row.receivingNow : 0
                    const remainingAfter = Math.max(0, row.remainingQuantity - receivingVal)

                    return (
                      <TR key={row.purchaseOrderItemId}>
                        <TD className="py-2.5 px-3">
                          <p className="text-xs font-medium text-ink truncate">{row.itemName}</p>
                          <span className="inline-block px-1.5 py-0.5 rounded-sm border border-hairline bg-surface-2 text-xs font-medium text-ink-subtle uppercase mt-1 tabular-nums">
                            {row.unitOfMeasure}
                          </span>
                        </TD>

                        <TD className="py-2.5 px-2 text-right text-xs font-medium tabular-nums text-ink-subtle">
                          {row.orderedQuantity}
                        </TD>

                        <TD className="py-2.5 px-2 text-right text-xs font-medium tabular-nums text-ink-subtle">
                          {row.previouslyReceivedQuantity}
                        </TD>

                        <TD className="py-2.5 px-2.5">
                          <input
                            type="number"
                            min="0"
                            max={row.remainingQuantity}
                            step="any"
                            placeholder="0"
                            value={row.receivingNow}
                            onChange={(e) => handleReceivingChange(row.purchaseOrderItemId, e.target.value)}
                            disabled={isLoading || row.remainingQuantity <= 0}
                            className="h-9 w-full rounded-md border border-hairline bg-surface-1 px-2.5 py-1 text-xs font-medium tabular-nums text-ink text-center focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:opacity-50"
                          />
                        </TD>

                        {lotEnabled && (
                          <TD className="py-2.5 px-2">
                            <input
                              type="text"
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
                              className="h-9 w-full rounded-md border border-hairline bg-surface-1 px-2.5 py-1 text-xs text-ink focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:opacity-50"
                            />
                          </TD>
                        )}

                        {lotEnabled && (
                          <TD className="py-2.5 px-2">
                            <input
                              type="date"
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
                              className="h-9 w-full rounded-md border border-hairline bg-surface-1 px-2 py-1 text-xs text-ink focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:opacity-50"
                            />
                          </TD>
                        )}

                        <TD className="py-2.5 px-3 text-right text-xs font-medium tabular-nums">
                          <span
                            className={
                              remainingAfter === 0
                                ? 'text-success font-semibold'
                                : 'text-ink'
                            }
                          >
                            {remainingAfter}
                          </span>
                        </TD>
                      </TR>
                    )
                  })
                )}
              </TBody>
          </Table>
        </div>

        {/* Section 3: Live Post-Status & Inventory Movements Preview Card */}
        {currentPo && receiptItems.length > 0 && (
          <div className="rounded-lg border border-hairline bg-surface-1 p-4 space-y-3">
            <div>
              <span className="text-xs font-medium text-ink-subtle select-none block">
                Purchase order status after posting
              </span>
              <div className="mt-1.5 flex items-center gap-2">
                {expectedPoStatus === 'Completed' ? (
                  <Badge variant="success">Completed (All items fulfilled)</Badge>
                ) : (
                  <Badge variant="warning">Partially received (Items remaining)</Badge>
                )}
              </div>
            </div>

            {activeMovements.length > 0 && (
              <div className="pt-2.5 border-t border-hairline">
                <span className="text-eyebrow block mb-2">
                  Expected inventory inbound movements
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {activeMovements.map((m, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-xs font-medium text-success border border-success/25"
                    >
                      <PackageCheck className="h-3.5 w-3.5 text-success" />
                      <span>{m.itemName}:</span>
                      <strong className="font-medium tabular-nums">+{m.qty} {m.uom}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Section 4: Notes */}
        <div className="group relative flex min-h-14 w-full flex-col rounded-md border border-hairline bg-surface-1 px-3.5 py-2 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
          <span className="text-xs font-medium text-ink-subtle leading-none">
            Notes &amp; remarks
          </span>
          <textarea
            rows={2}
            placeholder="Optional receipt notes, condition of goods, or packaging details..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isLoading}
            className="mt-1.5 w-full resize-none border-0 bg-transparent p-0 text-sm text-ink placeholder:text-ink-tertiary focus:outline-none focus:ring-0"
          />
        </div>

        <ModalFooter>
          <Button type="button" variant="ghost" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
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
        </ModalFooter>
      </form>
    </Modal>
  )
}
