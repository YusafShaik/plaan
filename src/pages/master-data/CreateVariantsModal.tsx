import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Alert } from '../../components/ui/Alert'
import { masterDataService } from '../../services/masterDataService'
import { toast } from '../../lib/feedback'
import type { Item, VariantAttributeAxis } from '../../types/masterData'

export interface CreateVariantsModalProps {
  isOpen: boolean
  parentItem: Item | null
  onClose: () => void
  onSuccess: () => void
}

interface AxisForm {
  rowId: string
  name: string
  valuesRaw: string
}

function cartesianCount(axes: AxisForm[]): number {
  return axes.reduce((acc, a) => {
    const n = a.valuesRaw
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean).length
    return acc * Math.max(n, 0)
  }, axes.length ? 1 : 0)
}

export function CreateVariantsModal({
  isOpen,
  parentItem,
  onClose,
  onSuccess,
}: CreateVariantsModalProps) {
  const [axes, setAxes] = useState<AxisForm[]>([
    { rowId: 'a1', name: 'Size', valuesRaw: 'S, M, L' },
    { rowId: 'a2', name: 'Color', valuesRaw: 'Black, White' },
  ])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setError(null)
    setIsSubmitting(false)
    setAxes([
      { rowId: 'a1', name: 'Size', valuesRaw: 'S, M, L' },
      { rowId: 'a2', name: 'Color', valuesRaw: 'Black, White' },
    ])
  }, [isOpen, parentItem?.id])

  const comboCount = useMemo(() => cartesianCount(axes), [axes])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!parentItem) return
    setError(null)

    const attributes: VariantAttributeAxis[] = []
    for (const axis of axes) {
      const name = axis.name.trim()
      const values = axis.valuesRaw
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
      if (!name || values.length === 0) {
        setError('Each attribute needs a name and comma-separated values.')
        return
      }
      attributes.push({ name, values })
    }

    if (comboCount > 100) {
      setError('Too many combinations (max 100). Reduce values.')
      return
    }

    setIsSubmitting(true)
    try {
      const created = await masterDataService.generateItemVariants(parentItem.id, { attributes })
      toast.success(`Created ${created.length} variant SKU(s)`)
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate variants.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!parentItem) return null

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[560px] max-h-[92vh] overflow-y-auto p-5 sm:p-7"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-start justify-between border-b border-hairline pb-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-ink">Generate variants</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              From {parentItem.itemCode} — {parentItem.name}. Codes become{' '}
              <span className="tabular-nums">{parentItem.itemCode}-…</span>
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-1.5 hover:bg-surface-2">
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="space-y-3">
          {axes.map((axis) => (
            <div key={axis.rowId} className="grid grid-cols-[1fr_1.4fr_auto] gap-2 items-end">
              <Input
                label="Attribute"
                value={axis.name}
                onChange={(e) =>
                  setAxes((prev) =>
                    prev.map((a) => (a.rowId === axis.rowId ? { ...a, name: e.target.value } : a))
                  )
                }
                placeholder="Size"
                disabled={isSubmitting}
              />
              <Input
                label="Values (comma-separated)"
                value={axis.valuesRaw}
                onChange={(e) =>
                  setAxes((prev) =>
                    prev.map((a) =>
                      a.rowId === axis.rowId ? { ...a, valuesRaw: e.target.value } : a
                    )
                  )
                }
                placeholder="S, M, L"
                disabled={isSubmitting}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mb-0.5"
                disabled={isSubmitting || axes.length <= 1}
                onClick={() => setAxes((prev) => prev.filter((a) => a.rowId !== axis.rowId))}
                aria-label="Remove attribute"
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
              setAxes((prev) => [
                ...prev,
                { rowId: `a-${Date.now()}`, name: '', valuesRaw: '' },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add attribute
          </Button>

          <p className="text-xs text-muted-foreground tabular-nums">
            Will create up to {comboCount} SKU{comboCount === 1 ? '' : 's'} (existing codes skipped).
          </p>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-hairline pt-3">
          <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={isSubmitting} isLoading={isSubmitting}>
            Generate variants
          </Button>
        </div>
      </form>
    </Modal>
  )
}
