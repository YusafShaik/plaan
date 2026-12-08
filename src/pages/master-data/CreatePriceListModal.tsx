import { useEffect, useState, type FormEvent } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Alert } from '../../components/ui/Alert'
import { masterDataService } from '../../services/masterDataService'
import { toast } from '../../lib/feedback'
import type { Item, PriceList } from '../../types/masterData'

export interface CreatePriceListModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  priceListToEdit?: PriceList | null
}

interface LineRow {
  key: string
  itemId: string
  unitPrice: string
}

export function CreatePriceListModal({
  isOpen,
  onClose,
  onSuccess,
  priceListToEdit,
}: CreatePriceListModalProps) {
  const isEditing = Boolean(priceListToEdit)
  const [code, setCode] = useState('PL-...')
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [active, setActive] = useState(true)
  const [lines, setLines] = useState<LineRow[]>([{ key: '1', itemId: '', unitPrice: '' }])
  const [items, setItems] = useState<Item[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let mounted = true
    Promise.resolve().then(async () => {
      if (!mounted) return
      setError(null)
      setIsLoading(true)
      try {
        const page = await masterDataService.getItems({ active: true, size: 200 })
        if (!mounted) return
        setItems(page.content)

        if (priceListToEdit) {
          const detail = await masterDataService.getPriceListById(priceListToEdit.id)
          if (!mounted) return
          setCode(detail.code)
          setName(detail.name)
          setNotes(detail.notes || '')
          setActive(detail.active)
          setLines(
            detail.items.length > 0
              ? detail.items.map((it, idx) => ({
                  key: String(it.id ?? idx),
                  itemId: String(it.itemId),
                  unitPrice: String(it.unitPrice),
                }))
              : [{ key: '1', itemId: '', unitPrice: '' }]
          )
        } else {
          setName('')
          setNotes('')
          setActive(true)
          setLines([{ key: '1', itemId: '', unitPrice: '' }])
          const next = await masterDataService.getNextPriceListCode()
          if (mounted) setCode(next.nextCode)
        }
      } catch (err: unknown) {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load')
      } finally {
        if (mounted) setIsLoading(false)
      }
    })
    return () => {
      mounted = false
    }
  }, [isOpen, priceListToEdit])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('Name is required.')
      return
    }
    const payloadItems = lines
      .filter((l) => l.itemId && l.unitPrice !== '')
      .map((l) => ({
        itemId: Number(l.itemId),
        unitPrice: Number(l.unitPrice),
      }))
      .filter((l) => Number.isFinite(l.unitPrice) && l.unitPrice >= 0)

    setIsSubmitting(true)
    try {
      if (isEditing && priceListToEdit) {
        await masterDataService.updatePriceList(priceListToEdit.id, {
          name: name.trim(),
          notes: notes.trim() || undefined,
          active,
          items: payloadItems,
        })
        toast.success('Price list updated')
      } else {
        await masterDataService.createPriceList({
          code: code.startsWith('PL-...') ? undefined : code,
          name: name.trim(),
          notes: notes.trim() || undefined,
          active,
          items: payloadItems,
        })
        toast.success('Price list created')
      }
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save price list')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[640px] max-h-[90vh] overflow-y-auto p-5 sm:p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start justify-between border-b border-hairline pb-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {isEditing ? `Edit price list · ${code}` : 'New price list'}
            </h2>
            <p className="mt-0.5 text-xs text-ink-subtle">
              Assign to customers; sales orders pick up unit prices automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-surface-2 text-ink-subtle hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex min-h-14 flex-col justify-center rounded-md border border-hairline bg-surface-2 px-3.5 py-2">
            <span className="text-xs font-medium text-ink-subtle mb-1">Code</span>
            <span className="tabular-nums text-sm font-medium text-ink">{code}</span>
          </div>
          <Input
            label="Name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={isLoading || isSubmitting}
            required
          />
        </div>

        <Input
          label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={isLoading || isSubmitting}
        />

        <Select
          label="Status"
          value={active ? 'active' : 'inactive'}
          onChange={(v) => setActive(v === 'active')}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ]}
          disabled={isLoading || isSubmitting}
        />

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">Prices</h3>
          {lines.map((row) => (
            <div key={row.key} className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <Select
                  label="Item"
                  value={row.itemId}
                  onChange={(v) =>
                    setLines((prev) =>
                      prev.map((r) => (r.key === row.key ? { ...r, itemId: v } : r))
                    )
                  }
                  options={items.map((it) => ({
                    value: String(it.id),
                    label: `${it.name} (${it.itemCode})`,
                  }))}
                  placeholder="Select item..."
                  disabled={isLoading || isSubmitting}
                />
              </div>
              <div className="w-32 shrink-0">
                <Input
                  label="Unit price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={row.unitPrice}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((r) =>
                        r.key === row.key ? { ...r, unitPrice: e.target.value } : r
                      )
                    )
                  }
                  className="tabular-nums"
                  disabled={isLoading || isSubmitting}
                />
              </div>
              <button
                type="button"
                className="mt-5 rounded-md p-2 text-ink-subtle hover:text-destructive cursor-pointer"
                onClick={() =>
                  setLines((prev) =>
                    prev.length <= 1
                      ? [{ key: String(Date.now()), itemId: '', unitPrice: '' }]
                      : prev.filter((r) => r.key !== row.key)
                  )
                }
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              setLines((prev) => [...prev, { key: String(Date.now()), itemId: '', unitPrice: '' }])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add line
          </Button>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-hairline pt-4">
          <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" isLoading={isSubmitting}>
            {isEditing ? 'Save changes' : 'Create price list'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
