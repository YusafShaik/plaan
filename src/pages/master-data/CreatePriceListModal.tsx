import { useEffect, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { fieldLabel } from '../../components/ui/fieldStyles'
import { toast } from '../../lib/feedback'
import { masterDataService } from '../../services/masterDataService'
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

  const assignedCount = lines.filter((l) => Boolean(l.itemId)).length

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[560px] p-6 sm:p-7">
      <div className="space-y-4">
        <ModalHeader
          title={isEditing ? 'Edit price list' : 'New price list'}
          subtitle="Assign to customers; sales orders pick up unit prices automatically."
          badge={
            isEditing ? (
              <Badge variant="neutral" size="sm">
                {code}
              </Badge>
            ) : undefined
          }
          onClose={onClose}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_148px] gap-3.5">
            <Input
              label="Price list name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isLoading || isSubmitting}
              autoFocus
            />
            <Input
              label="Code"
              value={code}
              disabled
              readOnly
              className="[&_input]:tabular-nums [&_input]:text-ink-subtle"
              rightElement={<span className="text-[11.5px] text-ink-tertiary">Auto</span>}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_148px] gap-3.5">
            <Input
              label="Notes (optional)"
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
          </div>

          <div className="border-t border-hairline/70 pt-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className={fieldLabel + ' mb-0'}>Item prices</span>
              <span className="text-[11.5px] tabular-nums text-ink-tertiary">
                {assignedCount} {assignedCount === 1 ? 'item' : 'items'}
              </span>
            </div>

            <div className="grid grid-cols-[1fr_120px_28px] gap-2 text-[11.5px] text-ink-tertiary">
              <span>Item</span>
              <span className="text-right">Unit price</span>
              <span />
            </div>

            <div className="space-y-2">
              {lines.map((row) => (
                <div
                  key={row.key}
                  className="grid grid-cols-[1fr_120px_28px] items-center gap-2"
                >
                  <Select
                    dense
                    searchable
                    value={row.itemId}
                    onChange={(v) =>
                      setLines((prev) =>
                        prev.map((r) => (r.key === row.key ? { ...r, itemId: v } : r))
                      )
                    }
                    options={items.map((it) => ({
                      value: String(it.id),
                      label: it.name,
                      meta: `${it.itemCode} · ${it.unitOfMeasure}`,
                    }))}
                    placeholder="Select item"
                    disabled={isLoading || isSubmitting}
                  />
                  <Input
                    dense
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={row.unitPrice}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((r) =>
                          r.key === row.key ? { ...r, unitPrice: e.target.value } : r
                        )
                      )
                    }
                    className="[&_input]:text-right [&_input]:tabular-nums"
                    disabled={isLoading || isSubmitting}
                  />
                  {lines.length > 1 ? (
                    <button
                      type="button"
                      className="flex h-8 w-7 items-center justify-center rounded-md text-ink-tertiary hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
                      aria-label="Remove item price"
                      onClick={() =>
                        setLines((prev) => prev.filter((r) => r.key !== row.key))
                      }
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
              disabled={isLoading || isSubmitting}
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  { key: String(Date.now()), itemId: '', unitPrice: '' },
                ])
              }
              className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add item
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              {isEditing ? 'Save changes' : 'Create price list'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
