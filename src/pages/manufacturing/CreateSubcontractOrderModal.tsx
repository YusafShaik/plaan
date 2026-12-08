import { useEffect, useState, type FormEvent } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { manufacturingService } from '../../services/manufacturingService'
import { masterDataService } from '../../services/masterDataService'
import { toast } from '../../lib/feedback'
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

    if (editing) {
      setJobNumber(editing.jobNumber)
      setJobDate(editing.jobDate)
      setExpectedReturnDate(editing.expectedReturnDate || '')
      setSupplierId(String(editing.supplierId))
      setIssueWarehouseId(String(editing.issueWarehouseId))
      setReceiveWarehouseId(String(editing.receiveWarehouseId))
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
    return () => {
      mounted = false
    }
  }, [isOpen, editing])

  const itemOptions = items.map((it) => ({
    value: String(it.id),
    label: `${it.itemCode} — ${it.name}`,
  }))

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

  const renderLineTable = (
    label: string,
    rows: LineRow[],
    setRows: (rows: LineRow[]) => void,
    prefix: string
  ) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-ink">{label}</h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() =>
            setRows([...rows, { rowId: `${prefix}-${Date.now()}`, itemId: '', quantity: '' }])
          }
          disabled={isSubmitting}
        >
          <Plus className="h-3.5 w-3.5" />
          Add line
        </Button>
      </div>
      <Table tableClassName="table-fixed">
        <THead>
          <TR>
            <TH className="w-[58%]">Item</TH>
            <TH className="w-[28%] text-right">Qty</TH>
            <TH className="w-[14%]" />
          </TR>
        </THead>
        <TBody>
          {rows.map((row) => (
            <TR key={row.rowId}>
              <TD>
                <Select
                  value={row.itemId}
                  onChange={(v) =>
                    setRows(rows.map((r) => (r.rowId === row.rowId ? { ...r, itemId: v } : r)))
                  }
                  options={itemOptions}
                  placeholder="Select item"
                  disabled={isSubmitting}
                />
              </TD>
              <TD>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={row.quantity}
                  onChange={(e) =>
                    setRows(
                      rows.map((r) =>
                        r.rowId === row.rowId ? { ...r, quantity: e.target.value } : r
                      )
                    )
                  }
                  disabled={isSubmitting}
                  className="text-right tabular-nums"
                />
              </TD>
              <TD className="text-right">
                <button
                  type="button"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-ink"
                  onClick={() => {
                    if (rows.length === 1) {
                      setRows([{ rowId: `${prefix}-1`, itemId: '', quantity: '' }])
                      return
                    }
                    setRows(rows.filter((r) => r.rowId !== row.rowId))
                  }}
                  disabled={isSubmitting}
                  aria-label="Remove line"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  )

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[720px] max-h-[92vh] overflow-y-auto p-5 sm:p-7"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-center justify-between border-b border-hairline pb-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-ink">
              {editing ? 'Edit subcontract job' : 'New subcontract job'}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Send materials to a jobber and receive finished outputs.
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-1.5 hover:bg-surface-2">
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Input label="Job number" value={jobNumber} disabled readOnly />
          <DateField
            label="Job date"
            value={jobDate}
            onChange={(e) => setJobDate(e.target.value)}
            disabled={isSubmitting}
          />
          <Select
            label="Supplier / jobber"
            value={supplierId}
            onChange={setSupplierId}
            disabled={isSubmitting}
            options={suppliers.map((s) => ({
              value: String(s.id),
              label: `${s.supplierCode} — ${s.name}`,
            }))}
          />
          <DateField
            label="Expected return"
            value={expectedReturnDate}
            onChange={(e) => setExpectedReturnDate(e.target.value)}
            disabled={isSubmitting}
          />
          <Select
            label="Issue warehouse"
            value={issueWarehouseId}
            onChange={setIssueWarehouseId}
            disabled={isSubmitting}
            options={warehouses.map((w) => ({
              value: String(w.id),
              label: `${w.warehouseCode} — ${w.name}`,
            }))}
          />
          <Select
            label="Receive warehouse"
            value={receiveWarehouseId}
            onChange={setReceiveWarehouseId}
            disabled={isSubmitting}
            options={warehouses.map((w) => ({
              value: String(w.id),
              label: `${w.warehouseCode} — ${w.name}`,
            }))}
          />
        </div>

        <Input
          label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={isSubmitting}
          placeholder="Job instructions"
        />

        {renderLineTable('Materials to send', materials, setMaterials, 'm')}
        {renderLineTable('Outputs to receive', outputs, setOutputs, 'o')}

        <div className="flex items-center justify-end gap-2.5 border-t border-hairline pt-3">
          <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={isSubmitting} isLoading={isSubmitting}>
            {editing ? 'Save changes' : 'Save job'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
