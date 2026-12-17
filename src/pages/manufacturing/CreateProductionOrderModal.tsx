import { useState, useEffect, useMemo, useCallback } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DateField } from '../../components/ui/DateField'
import { Input, Textarea } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { fieldLabel } from '../../components/ui/fieldStyles'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { formatQuantity } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { manufacturingService } from '../../services/manufacturingService'
import { masterDataService } from '../../services/masterDataService'
import type { Item, Warehouse } from '../../types/masterData'
import type { ProductionOrder, ProductionOrderItem } from '../../types/manufacturing'

export interface CreateProductionOrderModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialDraft?: ProductionOrder | null
}

export function CreateProductionOrderModal({
  isOpen,
  onClose,
  onSuccess,
  initialDraft,
}: CreateProductionOrderModalProps) {
  const [orderNumber, setOrderNumber] = useState('MO-...')
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().split('T')[0])
  const [productId, setProductId] = useState<number | null>(null)
  const [productionQuantity, setProductionQuantity] = useState<string | number>(10)
  const [plannedStartDate, setPlannedStartDate] = useState('')
  const [plannedEndDate, setPlannedEndDate] = useState('')
  const [sourceWarehouseId, setSourceWarehouseId] = useState<number | null>(null)
  const [finishedGoodsWarehouseId, setFinishedGoodsWarehouseId] = useState<number | null>(null)
  const [notes, setNotes] = useState('')

  const [activeBomCode, setActiveBomCode] = useState<string | null>(null)
  const [requiredItems, setRequiredItems] = useState<ProductionOrderItem[]>([])
  const [bomError, setBomError] = useState<string | null>(null)

  const [items, setItems] = useState<Item[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const resetForm = useCallback(() => {
    setOrderDate(new Date().toISOString().split('T')[0])
    setProductId(null)
    setProductionQuantity(10)
    setPlannedStartDate('')
    setPlannedEndDate('')
    setNotes('')
    setActiveBomCode(null)
    setRequiredItems([])
    setBomError(null)
    setError(null)
  }, [])

  const handleClose = useCallback(() => {
    if (isSubmitting) return
    resetForm()
    onClose()
  }, [isSubmitting, onClose, resetForm])

  useEffect(() => {
    if (!isOpen) return

    masterDataService
      .getItems({ active: true, size: 200 })
      .then((res) => setItems(res.content))
      .catch(console.error)

    masterDataService
      .getWarehouses({ active: true, size: 100 })
      .then((res) => {
        setWarehouses(res.content)
        if (!initialDraft && res.content.length > 0) {
          Promise.resolve().then(() => {
            setSourceWarehouseId(res.content[0].id)
            setFinishedGoodsWarehouseId(
              res.content.length > 1 ? res.content[1].id : res.content[0].id
            )
          })
        }
      })
      .catch(console.error)

    if (!initialDraft) {
      manufacturingService
        .getNextProductionOrderNumber()
        .then((res) => setOrderNumber(res.nextCode))
        .catch(console.error)

      Promise.resolve().then(resetForm)
    } else {
      Promise.resolve().then(() => {
        setError(null)
        setOrderNumber(initialDraft.orderNumber)
        setOrderDate(initialDraft.orderDate)
        setProductId(initialDraft.productId)
        setProductionQuantity(initialDraft.productionQuantity)
        setPlannedStartDate(initialDraft.plannedStartDate || '')
        setPlannedEndDate(initialDraft.plannedEndDate || '')
        setSourceWarehouseId(initialDraft.sourceWarehouseId)
        setFinishedGoodsWarehouseId(initialDraft.finishedGoodsWarehouseId)
        setNotes(initialDraft.notes || '')
        setActiveBomCode(initialDraft.bomCode)
        setRequiredItems(initialDraft.items)
        setBomError(null)
      })
    }
  }, [isOpen, initialDraft, resetForm])

  useEffect(() => {
    if (!productId || productionQuantity === '' || Number(productionQuantity) <= 0) {
      if (!initialDraft) {
        Promise.resolve().then(() => {
          setActiveBomCode(null)
          setRequiredItems([])
          setBomError(null)
        })
      }
      return
    }

    manufacturingService
      .previewRequirements(productId, Number(productionQuantity))
      .then((res) => {
        setActiveBomCode(res.bomCode)
        setRequiredItems(res.items)
        setBomError(null)
      })
      .catch((err: unknown) => {
        setActiveBomCode(null)
        setRequiredItems([])
        setBomError(
          err instanceof Error
            ? err.message
            : 'No active bill of materials found for this product.'
        )
      })
  }, [productId, productionQuantity, initialDraft])

  const selectedProduct = useMemo(
    () => items.find((i) => i.id === productId) || null,
    [items, productId]
  )

  const validate = (): string | null => {
    if (!productId) return 'Please select a product to manufacture.'
    if (bomError || !activeBomCode) {
      return bomError || 'The selected product does not have an active bill of materials.'
    }
    if (productionQuantity === '' || Number(productionQuantity) <= 0) {
      return 'Production quantity must be greater than zero.'
    }
    if (!sourceWarehouseId) {
      return 'Please select a source warehouse for material issuance.'
    }
    if (!finishedGoodsWarehouseId) {
      return 'Please select a finished goods warehouse.'
    }
    if (plannedStartDate && plannedEndDate && plannedEndDate < plannedStartDate) {
      return 'Planned end date cannot precede planned start date.'
    }
    if (requiredItems.length === 0) {
      return 'The active BOM contains no component materials.'
    }
    return null
  }

  const handleSubmit = async (releaseImmediately: boolean) => {
    const valError = validate()
    if (valError) {
      setError(valError)
      return
    }

    try {
      setIsSubmitting(true)
      setError(null)

      if (initialDraft) {
        await manufacturingService.updateProductionOrder(initialDraft.id, {
          orderDate,
          productId: productId!,
          productionQuantity: Number(productionQuantity),
          plannedStartDate: plannedStartDate || undefined,
          plannedEndDate: plannedEndDate || undefined,
          sourceWarehouseId: sourceWarehouseId!,
          finishedGoodsWarehouseId: finishedGoodsWarehouseId!,
          notes: notes.trim() || undefined,
          releaseImmediately,
        })
      } else {
        await manufacturingService.createProductionOrder({
          orderNumber:
            orderNumber.startsWith('MO-') && !orderNumber.includes('...')
              ? orderNumber
              : undefined,
          orderDate,
          productId: productId!,
          productionQuantity: Number(productionQuantity),
          plannedStartDate: plannedStartDate || undefined,
          plannedEndDate: plannedEndDate || undefined,
          sourceWarehouseId: sourceWarehouseId!,
          finishedGoodsWarehouseId: finishedGoodsWarehouseId!,
          notes: notes.trim() || undefined,
          releaseImmediately,
        })
      }

      toast.success(
        releaseImmediately
          ? 'Production order released for manufacturing.'
          : 'Draft production order saved.'
      )
      onSuccess()
      resetForm()
      onClose()
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'An error occurred while saving production order.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      className="!max-w-[560px] max-h-[90vh] overflow-y-auto"
    >
      <div className="space-y-5">
        <ModalHeader
          title={initialDraft ? 'Edit production order' : 'Create production order'}
          subtitle="Plan manufacturing output, material warehouses, and schedule."
          badge={
            initialDraft ? (
              <Badge variant="warning" size="sm">
                {orderNumber}
              </Badge>
            ) : undefined
          }
          onClose={handleClose}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}
        {bomError && <Alert variant="warning">{bomError}</Alert>}

        <div className="space-y-5">
          <div className="space-y-4">
            <Select
              label="Product"
              searchable
              value={productId ?? ''}
              onChange={(val) => setProductId(val ? Number(val) : null)}
              disabled={isSubmitting}
              placeholder="Select product"
              rightElement={
                activeBomCode ? (
                  <span className="text-[11.5px] font-medium tabular-nums text-primary">
                    BOM: {activeBomCode}
                  </span>
                ) : selectedProduct ? (
                  <span className="text-[11.5px] text-warning">No active BOM</span>
                ) : null
              }
              options={items.map((it) => ({
                value: it.id,
                label: it.name,
                meta: `${it.itemCode} · ${it.unitOfMeasure}`,
              }))}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Production quantity"
                type="number"
                min="0.0001"
                step="any"
                placeholder="10"
                value={productionQuantity}
                onChange={(e) => {
                  const val = e.target.value
                  if (val !== '' && Number(val) < 0) return
                  setProductionQuantity(val)
                }}
                disabled={isSubmitting}
                className="[&_input]:tabular-nums [&_input]:pr-11"
                rightElement={
                  selectedProduct ? (
                    <span className="text-[11px] font-medium uppercase text-ink-tertiary">
                      {selectedProduct.unitOfMeasure}
                    </span>
                  ) : undefined
                }
              />

              <Input
                label="Order number"
                value={orderNumber}
                disabled
                className="[&_input]:tabular-nums [&_input]:text-ink-subtle"
                rightElement={<span className="text-[11.5px] text-ink-tertiary">Auto</span>}
              />
            </div>
          </div>

          <div className="border-t border-hairline/70 pt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Select
                label="Source warehouse"
                value={sourceWarehouseId ?? ''}
                onChange={(val) => setSourceWarehouseId(val ? Number(val) : null)}
                disabled={isSubmitting}
                placeholder="Select source warehouse"
                options={warehouses.map((w) => ({
                  value: w.id,
                  label: w.name,
                  meta: w.warehouseCode,
                }))}
              />

              <Select
                label="Finished goods warehouse"
                value={finishedGoodsWarehouseId ?? ''}
                onChange={(val) => setFinishedGoodsWarehouseId(val ? Number(val) : null)}
                disabled={isSubmitting}
                placeholder="Select destination"
                options={warehouses.map((w) => ({
                  value: w.id,
                  label: w.name,
                  meta: w.warehouseCode,
                }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <DateField
                label="Order date"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                disabled={isSubmitting}
              />
              <DateField
                label="Planned start"
                value={plannedStartDate}
                onChange={(e) => setPlannedStartDate(e.target.value)}
                disabled={isSubmitting}
              />
              <DateField
                label="Planned end"
                value={plannedEndDate}
                onChange={(e) => setPlannedEndDate(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="border-t border-hairline/70 pt-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className={fieldLabel + ' mb-0'}>Required materials</span>
              <span className="text-[11.5px] tabular-nums text-ink-tertiary">
                {requiredItems.length}{' '}
                {requiredItems.length === 1 ? 'component' : 'components'}
              </span>
            </div>

            {requiredItems.length === 0 ? (
              <p className="text-[12.5px] text-ink-tertiary py-1">
                Select a product with an active BOM to preview required materials.
              </p>
            ) : (
              <Table variant="list" bare tableClassName="table-fixed">
                <THead>
                  <tr>
                    <TH className="w-[52%]">Material</TH>
                    <TH className="w-[22%] text-right">BOM qty</TH>
                    <TH className="w-[26%] text-right">Required</TH>
                  </tr>
                </THead>
                <TBody>
                  {requiredItems.map((it) => (
                    <TR key={it.materialId}>
                      <TD>
                        <p className="truncate font-medium text-ink">{it.materialName}</p>
                        <p className="text-xs text-ink-tertiary tabular-nums">
                          {it.materialCode}
                        </p>
                      </TD>
                      <TD className="text-right tabular-nums text-ink-subtle">
                        {formatQuantity(it.bomQuantity)}
                      </TD>
                      <TD className="text-right tabular-nums font-medium text-ink whitespace-nowrap">
                        {formatQuantity(it.requiredQuantity)}{' '}
                        <span className="text-[11px] font-normal text-ink-tertiary uppercase">
                          {it.unitOfMeasure}
                        </span>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </div>

          <Textarea
            label="Notes (optional)"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isSubmitting}
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={handleClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => handleSubmit(false)}
            >
              Save draft
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={isSubmitting}
              onClick={() => handleSubmit(true)}
            >
              {isSubmitting ? 'Releasing...' : 'Release order'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
