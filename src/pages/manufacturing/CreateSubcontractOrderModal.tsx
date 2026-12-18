import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DateField } from '../../components/ui/DateField'
import { Input, Textarea } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { fieldLabel } from '../../components/ui/fieldStyles'
import { toast } from '../../lib/feedback'
import { manufacturingService } from '../../services/manufacturingService'
import { masterDataService } from '../../services/masterDataService'
import type { Item, Supplier, Warehouse } from '../../types/masterData'
import type { CreateSubcontractOrderPayload, SubcontractOrder } from '../../types/manufacturing'

interface LineRow {
  rowId: string
  itemId: string
  quantity: string
}

export interface CreateSubcontractOrderModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  editing?: SubcontractOrder | null
}

export function CreateSubcontractOrderModal({
  isOpen,
  onClose,
  onSuccess,
  editing = null,
}: CreateSubcontractOrderModalProps) {
  const [jobNumber, setJobNumber] = useState('SC-...')
  const [jobDate, setJobDate] = useState(() => new Date().toISOString().split('T')[0])
  const [expectedReturnDate, setExpectedReturnDate] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [issueWarehouseId, setIssueWarehouseId] = useState('')
  const [receiveWarehouseId, setReceiveWarehouseId] = useState('')
  const [serviceChargePerUnit, setServiceChargePerUnit] = useState('')
  const [issuedLotNumber, setIssuedLotNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [materials, setMaterials] = useState<LineRow[]>([
    { rowId: 'm1', itemId: '', quantity: '' },
  ])
  const [outputs, setOutputs] = useState<LineRow[]>([
    { rowId: 'o1', itemId: '', quantity: '' },
  ])

  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let mounted = true
    Promise.all([
      masterDataService.getSuppliers({ active: true, size: 200 }),
      masterDataService.getWarehouses({ active: true, size: 100 }),
      masterDataService.getItems({ active: true, size: 200 }),
    ])
      .then(([s, w, i]) => {
        if (!mounted) return
        setSuppliers(s.content || [])
        setWarehouses(w.content || [])
        setItems(i.content || [])
      })
      .catch(() => {})

    const timer = setTimeout(() => {
      if (editing) {
        setJobNumber(editing.jobNumber)
        setJobDate(editing.jobDate)
        setExpectedReturnDate(editing.expectedReturnDate || '')
        setSupplierId(String(editing.supplierId))
        setIssueWarehouseId(String(editing.issueWarehouseId))
        setReceiveWarehouseId(String(editing.receiveWarehouseId))
        setServiceChargePerUnit(
          editing.serviceChargePerUnit ? String(editing.serviceChargePerUnit) : ''
        )
        setIssuedLotNumber(editing.issuedLotNumber || '')
        setNotes(editing.notes || '')
        setMaterials(
          editing.materials.map((m, idx) => ({
            rowId: `m-${idx}`,
            itemId: String(m.itemId),
            quantity: String(m.quantity),
          }))
        )
        setOutputs(
          editing.outputs.map((o, idx) => ({
            rowId: `o-${idx}`,
            itemId: String(o.itemId),
            quantity: String(o.expectedQuantity),
          }))
        )
        setError(null)
      } else {
        setJobDate(new Date().toISOString().split('T')[0])
        setExpectedReturnDate('')
        setSupplierId('')
        setIssueWarehouseId('')
        setReceiveWarehouseId('')
        setNotes('')
        setMaterials([{ rowId: 'm1', itemId: '', quantity: '' }])
        setOutputs([{ rowId: 'o1', itemId: '', quantity: '' }])
        setError(null)
        manufacturingService
          .getNextSubcontractJobNumber()
          .then((res) => {
            if (mounted && res?.nextCode) setJobNumber(res.nextCode)
          })
          .catch(() => {
            if (mounted) setJobNumber('SC-001')
          })
      }
    }, 0)
    return () => {
      mounted = false
      clearTimeout(timer)
    }
  }, [isOpen, editing])

  const itemsMap = useMemo(() => new Map(items.map((it) => [String(it.id), it])), [items])

  const itemOptions = useMemo(
    () =>
      items.map((it) => ({
        value: String(it.id),
        label: it.name,
        meta: `${it.itemCode} · ${it.unitOfMeasure}`,
      })),
    [items]
  )

  const parseLines = (rows: LineRow[]) =>
    rows
      .filter((r) => r.itemId && Number(r.quantity) > 0)
      .map((r) => ({ itemId: Number(r.itemId), quantity: Number(r.quantity) }))

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!supplierId) {
      setError('Supplier is required.')
      return
    }
    if (!issueWarehouseId || !receiveWarehouseId) {
      setError('Issue and receive warehouses are required.')
      return
    }
    const mat = parseLines(materials)
    const out = parseLines(outputs)
    if (mat.length === 0 || out.length === 0) {
      setError('Add at least one material and one output line.')
      return
    }

    const payload: CreateSubcontractOrderPayload = {
      jobNumber: editing ? undefined : jobNumber.trim() || undefined,
      supplierId: Number(supplierId),
      issueWarehouseId: Number(issueWarehouseId),
      receiveWarehouseId: Number(receiveWarehouseId),
      jobDate,
      expectedReturnDate: expectedReturnDate || undefined,
      notes: notes.trim() || undefined,
      serviceChargePerUnit: serviceChargePerUnit !== '' ? Number(serviceChargePerUnit) : undefined,
      issuedLotNumber: issuedLotNumber.trim() || undefined,
      materials: mat,
      outputs: out,
    }

    setIsSubmitting(true)
    try {
      if (editing) {
        await manufacturingService.updateSubcontractOrder(editing.id, {
          supplierId: payload.supplierId,
          issueWarehouseId: payload.issueWarehouseId,
          receiveWarehouseId: payload.receiveWarehouseId,
          jobDate: payload.jobDate,
          expectedReturnDate: payload.expectedReturnDate,
          notes: payload.notes,
          serviceChargePerUnit: payload.serviceChargePerUnit,
          issuedLotNumber: payload.issuedLotNumber,
          materials: payload.materials,
          outputs: payload.outputs,
        })
        toast.success(`Job ${editing.jobNumber} updated`)
      } else {
        const created = await manufacturingService.createSubcontractOrder(payload)
        toast.success(`Job ${created.jobNumber} created`)
      }
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save subcontract job.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const renderLineGroup = (
    label: string,
    addLabel: string,
    rows: LineRow[],
    setRows: (rows: LineRow[]) => void,
    prefix: string
  ) => {
    const selectedCount = rows.filter((r) => Boolean(r.itemId)).length
    return (
      <div className="border-t border-hairline/70 pt-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className={fieldLabel + ' mb-0'}>{label}</span>
          <span className="text-[11.5px] tabular-nums text-ink-tertiary">
            {selectedCount} {selectedCount === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="space-y-2.5">
          {rows.map((row) => {
            const uom = row.itemId ? itemsMap.get(row.itemId)?.unitOfMeasure : undefined
            return (
              <div key={row.rowId} className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <Select
                    searchable
                    value={row.itemId}
                    onChange={(v) =>
                      setRows(rows.map((r) => (r.rowId === row.rowId ? { ...r, itemId: v } : r)))
                    }
                    options={itemOptions}
                    placeholder="Select item"
                    disabled={isSubmitting}
                  />
                </div>

                <div className="w-32 shrink-0">
                  <Input
                    type="number"
                    min="0.001"
                    step="any"
                    inputMode="decimal"
                    placeholder="Qty"
                    value={row.quantity}
                    onChange={(e) =>
                      setRows(
                        rows.map((r) =>
                          r.rowId === row.rowId ? { ...r, quantity: e.target.value } : r
                        )
                      )
                    }
                    disabled={isSubmitting}
                    className="[&_input]:tabular-nums [&_input]:pr-11"
                    rightElement={
                      uom ? (
                        <span className="text-[11px] font-medium uppercase text-ink-tertiary">
                          {uom}
                        </span>
                      ) : undefined
                    }
                  />
                </div>

                {rows.length > 1 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setRows(rows.filter((r) => r.rowId !== row.rowId))}
                    aria-label="Remove line"
                    className="flex h-9 w-8 shrink-0 items-center justify-center rounded-md text-ink-tertiary hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )
          })}
        </div>

        <button
          type="button"
          disabled={isSubmitting}
          onClick={() =>
            setRows([...rows, { rowId: `${prefix}-${Date.now()}`, itemId: '', quantity: '' }])
          }
          className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          {addLabel}
        </button>
      </div>
    )
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
      className="!max-w-[560px] max-h-[90vh] overflow-y-auto"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <ModalHeader
          title={editing ? 'Edit subcontract job' : 'New subcontract job'}
          subtitle="Send materials to a jobber and receive finished outputs."
          badge={
            editing ? (
              <Badge variant="warning" size="sm">
                {jobNumber}
              </Badge>
            ) : undefined
          }
          onClose={() => {
            if (!isSubmitting) onClose()
          }}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="space-y-4">
          <Select
            label="Supplier / jobber"
            searchable
            value={supplierId}
            onChange={setSupplierId}
            placeholder="Select supplier"
            disabled={isSubmitting}
            options={suppliers.map((s) => ({
              value: String(s.id),
              label: s.name,
              meta: s.supplierCode,
            }))}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Job number"
              value={jobNumber}
              disabled
              readOnly
              className="[&_input]:tabular-nums [&_input]:text-ink-subtle"
              rightElement={<span className="text-[11.5px] text-ink-tertiary">Auto</span>}
            />
            <DateField
              label="Job date"
              value={jobDate}
              onChange={(e) => setJobDate(e.target.value)}
              disabled={isSubmitting}
            />
            <DateField
              label="Expected return"
              value={expectedReturnDate}
              onChange={(e) => setExpectedReturnDate(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Select
              label="Issue warehouse"
              value={issueWarehouseId}
              onChange={setIssueWarehouseId}
              placeholder="Select source"
              disabled={isSubmitting}
              options={warehouses.map((w) => ({
                value: String(w.id),
                label: w.name,
                meta: w.warehouseCode,
              }))}
            />
            <Select
              label="Receive warehouse"
              value={receiveWarehouseId}
              onChange={setReceiveWarehouseId}
              placeholder="Select destination"
              disabled={isSubmitting}
              options={warehouses.map((w) => ({
                value: String(w.id),
                label: w.name,
                meta: w.warehouseCode,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Input
              label="Processing charge / unit"
              type="number"
              min="0"
              step="0.01"
              value={serviceChargePerUnit}
              onChange={(e) => setServiceChargePerUnit(e.target.value)}
              placeholder="0.00"
              disabled={isSubmitting}
            />
            <Input
              label="Issued batch / lot #"
              value={issuedLotNumber}
              onChange={(e) => setIssuedLotNumber(e.target.value)}
              placeholder="Optional lot number"
              disabled={isSubmitting}
            />
          </div>
        </div>

        {renderLineGroup('Materials to send', 'Add material', materials, setMaterials, 'm')}
        {renderLineGroup('Outputs to receive', 'Add output', outputs, setOutputs, 'o')}

        <Textarea
          label="Notes (optional)"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={isSubmitting}
          placeholder="Optional job instructions..."
        />

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              if (!isSubmitting) onClose()
            }}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSubmitting} isLoading={isSubmitting}>
            {editing ? 'Save changes' : 'Save job'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
