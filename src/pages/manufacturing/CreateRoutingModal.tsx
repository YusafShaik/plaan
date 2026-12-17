import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { fieldLabel } from '../../components/ui/fieldStyles'
import { toast } from '../../lib/feedback'
import { manufacturingService } from '../../services/manufacturingService'
import { masterDataService } from '../../services/masterDataService'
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

const emptyOpRow = (rowId: string): OpRow => ({
  rowId,
  operationName: '',
  workCenterId: null,
  standardMinutes: '0',
})

export function CreateRoutingModal({
  isOpen,
  onClose,
  onSuccess,
  initialDraft,
}: CreateRoutingModalProps) {
  const [routingCode, setRoutingCode] = useState('RTG-...')
  const [productId, setProductId] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<OpRow[]>([emptyOpRow('r1')])
  const [items, setItems] = useState<Item[]>([])
  const [workCenters, setWorkCenters] = useState<WorkCenter[]>([])
  const [showNewWc, setShowNewWc] = useState(false)
  const [newWcName, setNewWcName] = useState('')
  const [isAddingWc, setIsAddingWc] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setProductId(null)
    setNotes('')
    setError(null)
    setShowNewWc(false)
    setNewWcName('')
    setRows([emptyOpRow(`r-${Date.now()}`)])
  }

  useEffect(() => {
    if (!isOpen) return
    masterDataService
      .getItems({ active: true, size: 300 })
      .then((r) => setItems(r.content))
      .catch(console.error)
    manufacturingService.listActiveWorkCenters().then(setWorkCenters).catch(console.error)

    const timer = setTimeout(() => {
      if (initialDraft) {
        setRoutingCode(initialDraft.routingCode)
        setProductId(initialDraft.productId)
        setNotes(initialDraft.notes || '')
        setShowNewWc(false)
        setNewWcName('')
        setRows(
          initialDraft.operations.length
            ? initialDraft.operations.map((op) => ({
                rowId: `op-${op.id}`,
                operationName: op.operationName,
                workCenterId: op.workCenterId,
                standardMinutes: String(op.standardMinutes ?? 0),
              }))
            : [emptyOpRow(`r-${Date.now()}`)]
        )
        setError(null)
      } else {
        reset()
        manufacturingService
          .getNextRoutingCode()
          .then((r) => setRoutingCode(r.nextCode))
          .catch(console.error)
      }
    }, 0)
    return () => clearTimeout(timer)
  }, [isOpen, initialDraft])

  const productOptions = useMemo(
    () =>
      items.map((i) => ({
        value: i.id,
        label: i.name,
        meta: `${i.itemCode} · ${i.unitOfMeasure}`,
      })),
    [items]
  )

  const wcOptions = useMemo(
    () =>
      workCenters.map((w) => ({
        value: w.id,
        label: w.name,
        meta: w.code,
      })),
    [workCenters]
  )

  const handleAddWorkCenter = async () => {
    const name = newWcName.trim()
    if (!name) return
    try {
      setIsAddingWc(true)
      const created = await manufacturingService.createWorkCenter({ name })
      setWorkCenters((prev) => [...prev, created].sort((a, b) => a.code.localeCompare(b.code)))
      setNewWcName('')
      setShowNewWc(false)
      toast.success(`Work center ${created.code} created`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create work center')
    } finally {
      setIsAddingWc(false)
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
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
      className="!max-w-[560px] max-h-[90vh] overflow-y-auto"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <ModalHeader
          title={initialDraft ? 'Edit routing' : 'Create routing'}
          subtitle="Operation sequence and work centers for a finished item."
          badge={
            initialDraft ? (
              <Badge variant="warning" size="sm">
                {routingCode}
              </Badge>
            ) : undefined
          }
          onClose={() => {
            if (!isSubmitting) onClose()
          }}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Select
            label="Product"
            searchable
            value={productId ?? ''}
            onChange={(v) => setProductId(v ? Number(v) : null)}
            options={productOptions}
            placeholder="Select product"
            disabled={isSubmitting}
          />

          <Input
            label="Routing code"
            value={routingCode}
            disabled
            readOnly
            className="[&_input]:tabular-nums [&_input]:text-ink-subtle"
            rightElement={<span className="text-[11.5px] text-ink-tertiary">Auto</span>}
          />
        </div>

        <div className="border-t border-hairline/70 pt-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className={fieldLabel + ' mb-0'}>Operations</span>
            <button
              type="button"
              onClick={() => setShowNewWc((prev) => !prev)}
              className="text-[12.5px] font-medium text-primary hover:text-primary-hover cursor-pointer"
            >
              {showNewWc ? 'Cancel new work center' : '+ New work center'}
            </button>
          </div>

          {showNewWc && (
            <div className="flex items-center gap-2 rounded-lg bg-surface-2/70 p-2.5">
              <Input
                dense
                value={newWcName}
                onChange={(e) => setNewWcName(e.target.value)}
                placeholder="Work center name"
                disabled={isAddingWc || isSubmitting}
                className="flex-1"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={isAddingWc}
                disabled={!newWcName.trim() || isSubmitting}
                onClick={() => void handleAddWorkCenter()}
              >
                Add
              </Button>
            </div>
          )}

          <div className="grid grid-cols-[20px_1fr_1.15fr_88px_28px] gap-2 text-[11.5px] text-ink-tertiary">
            <span className="text-center">#</span>
            <span>Operation</span>
            <span>Work center</span>
            <span className="text-right">Duration</span>
            <span />
          </div>

          <div className="space-y-2.5">
            {rows.map((row, idx) => (
              <div
                key={row.rowId}
                className="grid grid-cols-[20px_1fr_1.15fr_88px_28px] gap-2 items-center"
              >
                <span className="text-center text-xs tabular-nums text-ink-tertiary">
                  {idx + 1}
                </span>

                <Input
                  dense
                  value={row.operationName}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((r) =>
                        r.rowId === row.rowId ? { ...r, operationName: e.target.value } : r
                      )
                    )
                  }
                  disabled={isSubmitting}
                />

                <Select
                  dense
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
                  placeholder="Work center"
                  disabled={isSubmitting}
                />

                <Input
                  dense
                  type="number"
                  min="0"
                  step="any"
                  value={row.standardMinutes}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((r) =>
                        r.rowId === row.rowId ? { ...r, standardMinutes: e.target.value } : r
                      )
                    )
                  }
                  disabled={isSubmitting}
                  className="[&_input]:tabular-nums [&_input]:pr-9"
                  rightElement={<span className="text-[11px] text-ink-tertiary">min</span>}
                />

                {rows.length > 1 ? (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setRows((prev) => prev.filter((r) => r.rowId !== row.rowId))}
                    aria-label="Remove operation"
                    className="flex h-8 w-7 items-center justify-center rounded-md text-ink-tertiary hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() =>
              setRows((prev) => [...prev, emptyOpRow(`r-${Date.now()}`)])
            }
            className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add operation
          </button>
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
            onClick={() => {
              if (!isSubmitting) onClose()
            }}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="secondary"
            disabled={isSubmitting}
            isLoading={isSubmitting}
          >
            Save draft
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={isSubmitting}
            onClick={() => void submit(true)}
          >
            {isSubmitting ? 'Saving...' : 'Save & activate'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
