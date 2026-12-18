import { Fragment, useState, useEffect, useCallback } from 'react'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input, ReadOnlyField } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { SerialNumbersInput, useItemTrackingModes } from '../../components/ui/SerialNumbersInput'
import { BinSelect, useWarehouseBins } from '../../components/ui/BinSelect'
import { dispatchService } from '../../services/dispatchService'
import { salesService } from '../../services/salesService'
import { toast } from '../../lib/feedback'
import { formatQuantity } from '../../lib/format'
import type { SalesOrder } from '../../types/sales'
import type {
  DispatchOrder,
  CreateDispatchOrderPayload,
  DispatchPrepareResponse,
} from '../../types/dispatch'

export interface CreateDispatchModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  preselectedSalesOrder?: SalesOrder | null
  editingDispatch?: DispatchOrder | null
}

interface DispatchLineForm {
  salesOrderItemId: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  orderedQuantity: number
  previouslyDispatchedQuantity: number
  pendingQuantity: number
  onHandQuantity: number
  dispatchQuantity: string
  serialNumbers: string[]
  binId: number | null
}

export function CreateDispatchModal({
  isOpen,
  onClose,
  onSuccess,
  preselectedSalesOrder,
  editingDispatch,
}: CreateDispatchModalProps) {
  const itemTrackingModes = useItemTrackingModes(isOpen)
  const [dispatchNumber, setDispatchNumber] = useState('DSP-...')
  const [dispatchDate, setDispatchDate] = useState(() => new Date().toISOString().split('T')[0])
  const [salesOrders, setSalesOrders] = useState<SalesOrder[]>([])
  const [selectedSalesOrderId, setSelectedSalesOrderId] = useState<number | ''>('')
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null)
  const [preparedData, setPreparedData] = useState<DispatchPrepareResponse | null>(null)
  const warehouseBins = useWarehouseBins(preparedData?.dispatchWarehouseId, isOpen)

  const [shippingAddress, setShippingAddress] = useState('')
  const [transporterName, setTransporterName] = useState('')
  const [vehicleNumber, setVehicleNumber] = useState('')
  const [transportReference, setTransportReference] = useState('')
  const [freightAmount, setFreightAmount] = useState('')
  const [notes, setNotes] = useState('')

  const [items, setItems] = useState<DispatchLineForm[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadEligibleSalesOrders = useCallback(async () => {
    try {
      const [confirmedRes, partialRes] = await Promise.all([
        salesService.getSalesOrders({ status: 'CONFIRMED', size: 100 }),
        salesService.getSalesOrders({ status: 'PARTIALLY_DISPATCHED', size: 100 }),
      ])
      const map = new Map<number, SalesOrder>()
      ;[...confirmedRes.content, ...partialRes.content].forEach((so) => map.set(so.id, so))
      setSalesOrders(Array.from(map.values()))
    } catch {
      // Handled smoothly if dropdown list fails
    }
  }, [])

  const handleSelectSalesOrder = useCallback(
    async (orderId: number, currentEditingDispatch?: DispatchOrder | null) => {
      setIsLoading(true)
      setError(null)
      try {
        const [prep, fullOrder] = await Promise.all([
          dispatchService.prepareDispatch(orderId),
          salesService.getSalesOrderById(orderId),
        ])
        setPreparedData(prep)
        setSelectedOrder(fullOrder)

        if (!currentEditingDispatch) {
          setShippingAddress(prep.shippingAddress || fullOrder.shippingAddress || '')
        }

        const lineForms: DispatchLineForm[] = prep.items.map((it) => {
          let initialQty = ''
          let initialSerials: string[] = []
          if (currentEditingDispatch) {
            const found = currentEditingDispatch.items.find(
              (i) => i.salesOrderItemId === it.salesOrderItemId
            )
            if (found) {
              initialQty = String(found.dispatchQuantity)
              initialSerials = found.serialNumbers || []
            }
          }

          return {
            salesOrderItemId: it.salesOrderItemId,
            itemId: it.itemId,
            itemCode: it.itemCode,
            itemName: it.itemName,
            unitOfMeasure: it.unitOfMeasure,
            orderedQuantity: it.orderedQuantity,
            previouslyDispatchedQuantity: it.dispatchedQuantity,
            pendingQuantity: it.pendingQuantity,
            onHandQuantity: it.onHandQuantity,
            dispatchQuantity: initialQty,
            serialNumbers: initialSerials,
            binId: null,
          }
        })

        setItems(lineForms)
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : 'Failed to prepare dispatch for selected order.'
        )
      } finally {
        setIsLoading(false)
      }
    },
    []
  )

  useEffect(() => {
    if (!isOpen) return
    let mounted = true

    Promise.resolve().then(() => {
      if (!mounted) return
      loadEligibleSalesOrders()
      setError(null)

      if (editingDispatch) {
        setDispatchNumber(editingDispatch.dispatchNumber)
        setDispatchDate(editingDispatch.dispatchDate)
        setSelectedSalesOrderId(editingDispatch.salesOrderId)
        setShippingAddress(editingDispatch.shippingAddress || '')
        setTransporterName(editingDispatch.transporterName || '')
        setVehicleNumber(editingDispatch.vehicleNumber || '')
        setTransportReference(editingDispatch.transportReference || '')
        setFreightAmount(
          editingDispatch.freightAmount != null ? String(editingDispatch.freightAmount) : ''
        )
        setNotes(editingDispatch.notes || '')
        handleSelectSalesOrder(editingDispatch.salesOrderId, editingDispatch)
      } else {
        dispatchService
          .getNextDispatchNumber()
          .then((res) => {
            if (mounted && res?.nextCode) setDispatchNumber(res.nextCode)
          })
          .catch(() => {
            if (mounted) setDispatchNumber('DSP-001')
          })

        setDispatchDate(new Date().toISOString().split('T')[0])
        setTransporterName('')
        setVehicleNumber('')
        setTransportReference('')
        setFreightAmount('')
        setNotes('')

        if (preselectedSalesOrder) {
          setSelectedSalesOrderId(preselectedSalesOrder.id)
          setShippingAddress(preselectedSalesOrder.shippingAddress || '')
          handleSelectSalesOrder(preselectedSalesOrder.id, null)
        } else {
          setSelectedSalesOrderId('')
          setSelectedOrder(null)
          setPreparedData(null)
          setShippingAddress('')
          setItems([])
        }
      }
    })

    return () => {
      mounted = false
    }
  }, [isOpen, editingDispatch, preselectedSalesOrder, loadEligibleSalesOrders, handleSelectSalesOrder])

  const handleSalesOrderChange = (soIdStr: string) => {
    const id = Number(soIdStr)
    setSelectedSalesOrderId(id || '')
    if (id) {
      handleSelectSalesOrder(id, null)
    } else {
      setSelectedOrder(null)
      setPreparedData(null)
      setItems([])
      setShippingAddress('')
    }
  }

  const handleLineQtyChange = (salesOrderItemId: number, valStr: string) => {
    setItems((prev) =>
      prev.map((it) =>
        it.salesOrderItemId === salesOrderItemId ? { ...it, dispatchQuantity: valStr } : it
      )
    )
  }

  const handleFillAvailable = () => {
    setItems((prev) =>
      prev.map((it) => {
        const availableToFill = Math.min(it.pendingQuantity, Math.max(0, it.onHandQuantity))
        return {
          ...it,
          dispatchQuantity: availableToFill > 0 ? String(availableToFill) : '0',
        }
      })
    )
  }

  const handleSubmit = async (postDirectly: boolean) => {
    if (!selectedSalesOrderId) {
      setError('Sales order is required.')
      return
    }
    if (!dispatchDate) {
      setError('Dispatch date is required.')
      return
    }

    const parsedQty = (raw: string) => {
      const n = Number(raw)
      return Number.isFinite(n) ? n : 0
    }

    const validLines = items.filter((it) => parsedQty(it.dispatchQuantity) > 0)
    if (validLines.length === 0) {
      setError('Enter a positive dispatch quantity for at least one item.')
      return
    }

    for (const line of items) {
      const q = parsedQty(line.dispatchQuantity)
      if (q < 0) {
        setError(`Dispatch quantity cannot be negative for ${line.itemName}.`)
        return
      }
      if (q > line.pendingQuantity) {
        setError(
          `Dispatch quantity (${q}) cannot exceed pending quantity (${line.pendingQuantity}) for ${line.itemName}.`
        )
        return
      }
      if (postDirectly && q > line.onHandQuantity) {
        setError(
          `Dispatch quantity (${q}) exceeds available stock (${line.onHandQuantity}) for ${line.itemName}.`
        )
        return
      }
    }

    setIsSubmitting(true)
    setError(null)
    try {
      const payload: CreateDispatchOrderPayload = {
        dispatchNumber: dispatchNumber.trim() || undefined,
        salesOrderId: Number(selectedSalesOrderId),
        dispatchDate,
        shippingAddress: shippingAddress.trim() || undefined,
        transporterName: transporterName.trim() || undefined,
        vehicleNumber: vehicleNumber.trim() || undefined,
        transportReference: transportReference.trim() || undefined,
        freightAmount: freightAmount.trim() !== '' && Number.isFinite(Number(freightAmount))
          ? Number(freightAmount)
          : null,
        notes: notes.trim() || undefined,
        status: postDirectly ? 'POSTED' : 'DRAFT',
        items: items.map((it) => ({
          salesOrderItemId: it.salesOrderItemId,
          itemId: it.itemId,
          dispatchQuantity: parsedQty(it.dispatchQuantity),
          serialNumbers: it.serialNumbers.length > 0 ? it.serialNumbers : undefined,
          binId: it.binId ?? undefined,
        })),
      }

      if (editingDispatch) {
        await dispatchService.updateDispatchOrder(editingDispatch.id, {
          dispatchDate: payload.dispatchDate,
          shippingAddress: payload.shippingAddress,
          transporterName: payload.transporterName,
          vehicleNumber: payload.vehicleNumber,
          transportReference: payload.transportReference,
          freightAmount: payload.freightAmount,
          notes: payload.notes,
          items: payload.items,
        })
        if (postDirectly) {
          await dispatchService.postDispatchOrder(editingDispatch.id)
        }
        toast.success(
          postDirectly
            ? `Dispatch ${editingDispatch.dispatchNumber} updated and posted`
            : `Dispatch ${editingDispatch.dispatchNumber} updated`
        )
      } else {
        const created = await dispatchService.createDispatchOrder(payload)
        toast.success(
          postDirectly
            ? `Dispatch ${created.dispatchNumber} posted`
            : `Dispatch ${created.dispatchNumber} saved as draft`
        )
      }

      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save dispatch order.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const customerDisplay = preparedData?.customerName || selectedOrder?.customerName || '—'
  const warehouseDisplay =
    preparedData?.dispatchWarehouseName || selectedOrder?.warehouseName || '—'

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[820px] max-h-[90vh] overflow-y-auto"
    >
      <div className="space-y-4">
        <ModalHeader
          title={
            editingDispatch
              ? `Edit dispatch · ${editingDispatch.dispatchNumber}`
              : 'Create dispatch'
          }
          subtitle="Prepare outbound shipment quantities, destination address, and transport details."
          onClose={onClose}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <ReadOnlyField
              label="Dispatch number"
              value={dispatchNumber}
              suffix={!editingDispatch ? 'Auto' : undefined}
              valueClassName="tabular-nums"
            />

            <DateField
              label="Dispatch date *"
              value={dispatchDate}
              onChange={(e) => setDispatchDate(e.target.value)}
              disabled={isSubmitting}
            />

            <ReadOnlyField
              label="Dispatch warehouse"
              value={warehouseDisplay}
              muted={warehouseDisplay === '—'}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <Select
                label="Sales order *"
                value={selectedSalesOrderId}
                onChange={handleSalesOrderChange}
                disabled={
                  isSubmitting ||
                  !!editingDispatch ||
                  (!!preselectedSalesOrder && salesOrders.length <= 1)
                }
                placeholder="Select confirmed sales order..."
                options={salesOrders.map((so) => ({
                  value: so.id,
                  label: `${so.orderNumber} — ${so.customerName} (${
                    so.status === 'PARTIALLY_DISPATCHED' ? 'Partially dispatched' : 'Confirmed'
                  })`,
                }))}
              />
            </div>

            <ReadOnlyField
              label="Customer"
              value={customerDisplay}
              muted={customerDisplay === '—' || customerDisplay.startsWith('Select')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Shipping address"
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              disabled={isSubmitting}
            />

            <Input
              label="Notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-ink">Items to dispatch</h3>
            {items.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleFillAvailable}
                disabled={isSubmitting}
              >
                Fill available quantities
              </Button>
            )}
          </div>

          <Table variant="list" bare>
            <THead>
              <tr>
                <TH className="w-[42%]">Item</TH>
                <TH className="w-[14%] text-right">Pending</TH>
                <TH className="w-[14%] text-right">On hand</TH>
                <TH className="w-[20%] text-right">Dispatch qty</TH>
                <TH className="w-[10%] pl-4">UOM</TH>
              </tr>
            </THead>
            <TBody>
              {isLoading ? (
                <TR>
                  <TD colSpan={5} className="py-8 text-center text-ink-subtle">
                    Loading order items and warehouse stock...
                  </TD>
                </TR>
              ) : items.length > 0 ? (
                items.map((line) => {
                  const numQty = Number(line.dispatchQuantity)
                  const isExceeded =
                    line.dispatchQuantity !== '' &&
                    Number.isFinite(numQty) &&
                    (numQty > line.pendingQuantity || numQty > line.onHandQuantity)

                  return (
                    <Fragment key={line.salesOrderItemId}>
                      <TR>
                        <TD>
                          <p className="font-medium text-ink truncate">{line.itemName}</p>
                          <p className="text-ref text-ink-subtle">{line.itemCode}</p>
                        </TD>
                        <TD className="text-right tabular-nums font-medium">
                          {formatQuantity(line.pendingQuantity)}
                        </TD>
                        <TD className="text-right tabular-nums text-ink-subtle">
                          {formatQuantity(line.onHandQuantity)}
                        </TD>
                        <TD className="text-right">
                          <Input
                            dense
                            type="number"
                            min="0"
                            max={line.pendingQuantity}
                            step="any"
                            value={line.dispatchQuantity}
                            onChange={(e) =>
                              handleLineQtyChange(line.salesOrderItemId, e.target.value)
                            }
                            disabled={isSubmitting}
                            placeholder="0"
                            className={`[&_input]:text-right [&_input]:tabular-nums ${
                              isExceeded
                                ? '[&_input]:border-destructive [&_input]:bg-destructive-soft [&_input]:text-destructive'
                                : ''
                            }`}
                          />
                        </TD>
                        <TD className="pl-4 text-xs text-ink-subtle uppercase">
                          {line.unitOfMeasure}
                        </TD>
                      </TR>
                      {(itemTrackingModes[line.itemId] === 'SERIAL' || warehouseBins.length > 0) &&
                        Number.isFinite(numQty) &&
                        numQty > 0 && (
                          <TR>
                            <TD colSpan={5} className="bg-surface-1/50 px-3 py-2 space-y-2">
                              {warehouseBins.length > 0 && (
                                <BinSelect
                                  bins={warehouseBins}
                                  label="Pick from bin (optional)"
                                  value={line.binId}
                                  onChange={(binId) =>
                                    setItems((prev) =>
                                      prev.map((row) =>
                                        row.salesOrderItemId === line.salesOrderItemId
                                          ? { ...row, binId }
                                          : row
                                      )
                                    )
                                  }
                                />
                              )}
                              {itemTrackingModes[line.itemId] === 'SERIAL' && (
                                <SerialNumbersInput
                                  itemId={line.itemId}
                                  warehouseId={preparedData?.dispatchWarehouseId}
                                  expectedCount={Math.round(numQty)}
                                  value={line.serialNumbers}
                                  onChange={(serialNumbers) =>
                                    setItems((prev) =>
                                      prev.map((row) =>
                                        row.salesOrderItemId === line.salesOrderItemId
                                          ? { ...row, serialNumbers }
                                          : row
                                      )
                                    )
                                  }
                                  mode="PICK_AVAILABLE"
                                />
                              )}
                            </TD>
                          </TR>
                        )}
                    </Fragment>
                  )
                })
              ) : (
                <TR>
                  <TD colSpan={5} className="py-6 text-center text-ink-subtle">
                    {selectedSalesOrderId
                      ? 'No pending items found for this order.'
                      : 'Select a sales order above to load pending items.'}
                  </TD>
                </TR>
              )}
            </TBody>
          </Table>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-ink">Transportation details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Transporter name"
              value={transporterName}
              onChange={(e) => setTransporterName(e.target.value)}
              disabled={isSubmitting}
            />
            <Input
              label="Vehicle number"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              disabled={isSubmitting}
            />
            <Input
              label="LR / transport ref"
              value={transportReference}
              onChange={(e) => setTransportReference(e.target.value)}
              disabled={isSubmitting}
            />
            <Input
              label="Freight amount"
              type="number"
              inputMode="decimal"
              value={freightAmount}
              onChange={(e) => setFreightAmount(e.target.value)}
              disabled={isSubmitting}
              placeholder="0.00"
            />
          </div>
        </div>

        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handleSubmit(false)}
            disabled={isSubmitting || items.length === 0}
          >
            {isSubmitting ? 'Saving...' : 'Save draft'}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => void handleSubmit(true)}
            disabled={isSubmitting || items.length === 0}
          >
            {isSubmitting ? 'Posting...' : 'Post dispatch'}
          </Button>
        </ModalFooter>
      </div>
    </Modal>
  )
}
