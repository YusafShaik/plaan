import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Alert } from '../../components/ui/Alert'
import { manufacturingService } from '../../services/manufacturingService'
import { masterDataService } from '../../services/masterDataService'
import { toast } from '../../lib/feedback'
import type { Item } from '../../types/masterData'
import type { Routing, WorkCenter } from '../../types/manufacturing'

export interface CreateRoutingModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialDraft?: Routing | null
}

interface OpRow {
  rowId: string
  operationName: string
  workCenterId: number | null
  standardMinutes: string
}

export function CreateRoutingModal({
  isOpen,
  onClose,
  onSuccess,
  initialDraft,
}: CreateRoutingModalProps) {
  const [routingCode, setRoutingCode] = useState('RTG-...')
  const [productId, setProductId] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<OpRow[]>([
    { rowId: 'r1', operationName: '', workCenterId: null, standardMinutes: '0' },
  ])
  const [items, setItems] = useState<Item[]>([])
  const [workCenters, setWorkCenters] = useState<WorkCenter[]>([])
  const [newWcName, setNewWcName] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setProductId(null)
    setNotes('')
    setError(null)
    setNewWcName('')
    setRows([{ rowId: `r-${Date.now()}`, operationName: '', workCenterId: null, standardMinutes: '0' }])
  }

  useEffect(() => {
    if (!isOpen) return
    masterDataService.getItems({ active: true, size: 300 }).then((r) => setItems(r.content)).catch(console.error)
    manufacturingService.listActiveWorkCenters().then(setWorkCenters).catch(console.error)

    if (initialDraft) {
      setRoutingCode(initialDraft.routingCode)
      setProductId(initialDraft.productId)
      setNotes(initialDraft.notes || '')
      setRows(
        initialDraft.operations.length
          ? initialDraft.operations.map((op) => ({
              rowId: `op-${op.id}`,
              operationName: op.operationName,
              workCenterId: op.workCenterId,
              standardMinutes: String(op.standardMinutes ?? 0),
            }))
          : [{ rowId: `r-${Date.now()}`, operationName: '', workCenterId: null, standardMinutes: '0' }]
      )
      setError(null)
    } else {
      reset()
      manufacturingService
        .getNextRoutingCode()
        .then((r) => setRoutingCode(r.nextCode))
        .catch(console.error)
    }
  }, [isOpen, initialDraft])

  const productOptions = useMemo(
    () => items.map((i) => ({ value: i.id, label: `${i.itemCode} — ${i.name}` })),
    [items]
  )

  const wcOptions = useMemo(
    () => workCenters.map((w) => ({ value: w.id, label: `${w.code} — ${w.name}` })),
    [workCenters]
  )

  const handleAddWorkCenter = async () => {
    const name = newWcName.trim()
    if (!name) return
    try {
      const created = await manufacturingService.createWorkCenter({ name })
      setWorkCenters((prev) => [...prev, created].sort((a, b) => a.code.localeCompare(b.code)))
      setNewWcName('')
      toast.success(`Work center ${created.code} created`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create work center')
    }
  }

  const submit = async (activate: boolean) => {
    setError(null)
    if (!productId) {
      setError('Select a product.')
      return
    }
    const operations = []
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const name = row.operationName.trim()
      if (!name || row.workCenterId == null) {
        setError('Each operation needs a name and work center.')
        return
      }
      const mins = Number(row.standardMinutes)
      if (Number.isNaN(mins) || mins < 0) {
        setError('Standard minutes must be zero or greater.')
        return
      }
      operations.push({
        sequenceNo: i + 1,
        operationName: name,
        workCenterId: row.workCenterId,
        standardMinutes: mins,
      })
    }

    setIsSubmitting(true)
    try {
      if (initialDraft) {
        await manufacturingService.updateRouting(initialDraft.id, {
          productId,
          notes: notes.trim() || undefined,
          saveAndActivate: activate,
          operations,
        })
        toast.success(activate ? 'Routing saved & activated' : 'Routing draft updated')
      } else {
        await manufacturingService.createRouting({
          routingCode,
          productId,
          notes: notes.trim() || undefined,
          saveAndActivate: activate,
          operations,
        })
        toast.success(activate ? 'Routing created & activated' : 'Routing draft saved')
      }
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save routing.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submit(false)
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[720px] max-h-[92vh] overflow-y-auto p-5 sm:p-7"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-start justify-between border-b border-hairline pb-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-ink">
              {initialDraft ? 'Edit routing' : 'Create routing'}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Operation sequence and work centers for a finished item.
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-1.5 hover:bg-surface-2">
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Routing code" value={routingCode} disabled readOnly />
          <Select
            label="Product"
            value={productId ?? ''}
            onChange={(v) => setProductId(v ? Number(v) : null)}
            options={productOptions}
            placeholder="Select product…"
            disabled={isSubmitting}
          />
        </div>

        <Input
          label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={isSubmitting}
        />

        <div className="space-y-3">
          <p className="text-sm font-medium text-ink">Operations</p>
          {rows.map((row, idx) => (
            <div key={row.rowId} className="grid grid-cols-[auto_1.2fr_1.4fr_0.7fr_auto] gap-2 items-end">
              <span className="mb-2 text-sm tabular-nums text-muted-foreground w-6">{idx + 1}</span>
              <Input
                label="Operation"
                value={row.operationName}
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r) =>
                      r.rowId === row.rowId ? { ...r, operationName: e.target.value } : r
                    )
                  )
                }
                placeholder="Cut"
                disabled={isSubmitting}
              />
              <Select
                label="Work center"
                value={row.workCenterId ?? ''}
                onChange={(v) =>
                  setRows((prev) =>
                    prev.map((r) =>
                      r.rowId === row.rowId
                        ? { ...r, workCenterId: v ? Number(v) : null }
                        : r
                    )
                  )
                }
                options={wcOptions}
                placeholder="Select…"
                disabled={isSubmitting}
              />
              <Input
                label="Std min"
                value={row.standardMinutes}
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r) =>
                      r.rowId === row.rowId ? { ...r, standardMinutes: e.target.value } : r
                    )
                  )
                }
                disabled={isSubmitting}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mb-0.5"
                disabled={isSubmitting || rows.length <= 1}
                onClick={() => setRows((prev) => prev.filter((r) => r.rowId !== row.rowId))}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isSubmitting}
            onClick={() =>
              setRows((prev) => [
                ...prev,
                {
                  rowId: `r-${Date.now()}`,
                  operationName: '',
                  workCenterId: null,
                  standardMinutes: '0',
                },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add operation
          </Button>
        </div>

        <div className="flex flex-wrap items-end gap-2 border-t border-hairline pt-3">
          <Input
            label="New work center"
            value={newWcName}
            onChange={(e) => setNewWcName(e.target.value)}
            placeholder="Assembly line A"
            disabled={isSubmitting}
            className="min-w-[200px] flex-1"
          />
          <Button type="button" variant="secondary" size="sm" onClick={() => void handleAddWorkCenter()}>
            Add work center
          </Button>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-hairline pt-3">
          <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="secondary" size="sm" disabled={isSubmitting} isLoading={isSubmitting}>
            Save draft
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={isSubmitting}
            onClick={() => void submit(true)}
          >
            Save &amp; activate
          </Button>
        </div>
      </form>
    </Modal>
  )
}
