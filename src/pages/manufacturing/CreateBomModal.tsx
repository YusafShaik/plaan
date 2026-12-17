import { useState, useEffect, useMemo, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Layers, Plus, Trash2, X } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import { formatQuantity } from '../../lib/format'
import { manufacturingService } from '../../services/manufacturingService'
import { masterDataService } from '../../services/masterDataService'
import type { Item } from '../../types/masterData'
import type { Bom, BomItemPayload } from '../../types/manufacturing'

export interface CreateBomModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialDraft?: Bom | null
}

interface ComponentRowState {
  id: string
  materialId: number | null
  quantity: string | number
  unitOfMeasure: string
}

const emptyBomRow = (id: string): ComponentRowState => ({
  id,
  materialId: null,
  quantity: '',
  unitOfMeasure: '',
})

export function CreateBomModal({
  isOpen,
  onClose,
  onSuccess,
  initialDraft,
}: CreateBomModalProps) {
  const { organization } = useAuth()
  const [bomCode, setBomCode] = useState('BOM-...')
  const [productId, setProductId] = useState<number | null>(null)
  const [editingProduct, setEditingProduct] = useState(false)
  const [outputQuantity, setOutputQuantity] = useState<string | number>(1)
  const [expectedYieldPercent, setExpectedYieldPercent] = useState<string | number>(100)
  const [notes, setNotes] = useState('')
  const [rows, setRows] = useState<ComponentRowState[]>([emptyBomRow('row-1')])

  const [items, setItems] = useState<Item[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const resetForm = useCallback(() => {
    setProductId(null)
    setEditingProduct(false)
    setOutputQuantity(1)
    setExpectedYieldPercent(100)
    setNotes('')
    setError(null)
    setRows([emptyBomRow(`row-${Date.now()}`)])
  }, [])

  const handleClose = useCallback(() => {
    if (isSubmitting) return
    resetForm()
    onClose()
  }, [isSubmitting, onClose, resetForm])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, handleClose])

  useEffect(() => {
    if (!isOpen) return

    if (!initialDraft) {
      manufacturingService
        .getNextBomCode()
        .then((res) => setBomCode(res.nextCode))
        .catch(console.error)

      Promise.resolve().then(resetForm)
    } else {
      Promise.resolve().then(() => {
        setError(null)
        setBomCode(initialDraft.bomCode)
        setProductId(initialDraft.productId)
        setEditingProduct(false)
        setOutputQuantity(initialDraft.outputQuantity)
        setExpectedYieldPercent(initialDraft.expectedYieldPercent ?? 100)
        setNotes(initialDraft.notes || '')
        setRows(
          initialDraft.items.map((it) => ({
            id: `item-${it.id}`,
            materialId: it.materialId,
            quantity: it.quantity,
            unitOfMeasure: it.unitOfMeasure,
          }))
        )
      })
    }

    masterDataService
      .getItems({ active: true, size: 200 })
      .then((res) => setItems(res.content))
      .catch(console.error)
  }, [isOpen, initialDraft, resetForm])

  const selectedProduct = useMemo(
    () => items.find((i) => i.id === productId) || null,
    [items, productId]
  )

  const selectedMaterialIds = useMemo(
    () => new Set(rows.map((r) => r.materialId).filter((id): id is number => id !== null)),
    [rows]
  )

  const handleSelectMaterial = (rowId: string, materialIdStr: string) => {
    const id = materialIdStr ? Number(materialIdStr) : null
    const item = id !== null ? items.find((i) => i.id === id) : undefined
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? {
              ...r,
              materialId: id,
              unitOfMeasure: item?.unitOfMeasure ?? '',
            }
          : r
      )
    )
  }

  const handleQuantityChange = (rowId: string, val: string) => {
    if (val !== '' && Number(val) < 0) return
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, quantity: val } : r)))
  }

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      emptyBomRow(`row-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`),
    ])
  }

  const handleRemoveRow = (rowId: string) => {
    if (rows.length === 1) {
      setRows([emptyBomRow(`row-${Date.now()}`)])
      return
    }
    setRows((prev) => prev.filter((r) => r.id !== rowId))
  }

  const validate = (saveAndActivate: boolean): string | null => {
    if (!productId) return 'Please select a product.'
    if (outputQuantity === '' || Number(outputQuantity) <= 0) {
      return 'Output quantity must be greater than zero.'
    }
    if (
      expectedYieldPercent === '' ||
      Number(expectedYieldPercent) <= 0 ||
      Number(expectedYieldPercent) > 200
    ) {
      return 'Expected yield must be between 0 and 200%.'
    }

    const validRows = rows.filter((r) => r.materialId !== null)
    if (saveAndActivate && validRows.length === 0) {
      return 'At least one component material is required to activate a BOM.'
    }

    for (const r of validRows) {
      if (r.materialId === productId) {
        return `The output product (${selectedProduct?.name}) cannot be its own component material.`
      }
    }

    const seen = new Set<number>()
    for (const r of validRows) {
      if (seen.has(r.materialId!)) {
        const mat = items.find((i) => i.id === r.materialId)
        return `Duplicate component material: ${mat?.name || 'Material'}.`
      }
      seen.add(r.materialId!)
    }

    for (const r of validRows) {
      if (r.quantity === '' || Number(r.quantity) <= 0) {
        const mat = items.find((i) => i.id === r.materialId)
        return `Quantity for "${mat?.name || 'component'}" must be greater than zero.`
      }
    }

    return null
  }

  const handleSubmit = async (saveAndActivate: boolean) => {
    const valError = validate(saveAndActivate)
    if (valError) {
      setError(valError)
      return
    }

    const validRows = rows.filter((r) => r.materialId !== null && Number(r.quantity) > 0)

    try {
      setIsSubmitting(true)
      setError(null)

      const payloadItems: BomItemPayload[] = validRows.map((r) => ({
        materialId: r.materialId!,
        quantity: Number(r.quantity),
      }))

      if (initialDraft) {
        await manufacturingService.updateBom(initialDraft.id, {
          productId: productId!,
          outputQuantity: Number(outputQuantity),
          expectedYieldPercent: Number(expectedYieldPercent),
          notes: notes.trim() || undefined,
          saveAndActivate,
          items: payloadItems,
        })
      } else {
        await manufacturingService.createBom({
          bomCode:
            bomCode.startsWith('BOM-') && !bomCode.includes('...') ? bomCode : undefined,
          productId: productId!,
          outputQuantity: Number(outputQuantity),
          expectedYieldPercent: Number(expectedYieldPercent),
          notes: notes.trim() || undefined,
          saveAndActivate,
          items: payloadItems,
        })
      }

      toast.success(
        saveAndActivate
          ? 'Bill of materials saved and activated.'
          : 'Draft bill of materials saved.'
      )
      onSuccess()
      resetForm()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred while saving BOM.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  const productInitials = (selectedProduct?.name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')

  const previewRows = rows.filter((r) => r.materialId !== null)

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-8">
      <div
        className="fixed inset-0 bg-ink/25 backdrop-blur-[3px] animate-mercury-overlay"
        onClick={handleClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={initialDraft ? 'Edit bill of materials' : 'Create bill of materials'}
        className="relative z-10 flex flex-col lg:flex-row w-full max-w-[1040px] max-h-[88vh] rounded-2xl border border-hairline bg-surface-1 text-ink shadow-panel overflow-hidden animate-mercury-modal"
      >
        {/* Left pane — BOM Form */}
        <div className="flex flex-1 flex-col min-h-0 bg-surface-1 lg:w-[56%]">
          <div className="flex items-center justify-between px-6 pt-5 lg:hidden">
            <span className="text-[13px] tabular-nums text-ink-tertiary">{bomCode}</span>
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[1.6]" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 sm:py-8">
            <div className="mx-auto w-full max-w-[520px] space-y-5">
              <h2 className="text-[22px] leading-[1.25] font-normal tracking-[-0.02em] text-ink">
                {initialDraft ? `Edit bill of materials (${bomCode})` : 'Create bill of materials'}
              </h2>

              {error && <Alert variant="destructive">{error}</Alert>}

              {/* Output product card / selector */}
              <div className="space-y-1.5">
                <p className="text-[12.5px] font-normal text-ink-subtle">Output product *</p>
                {selectedProduct && !editingProduct ? (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-1 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[12px] font-medium text-primary">
                        {productInitials}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-ink">
                          {selectedProduct.name}
                        </p>
                        <p className="truncate text-[12px] tabular-nums text-ink-tertiary">
                          {selectedProduct.itemCode} · {selectedProduct.unitOfMeasure}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingProduct(true)}
                      className="text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                ) : (
                  <Select
                    searchable
                    value={productId ?? ''}
                    onChange={(val) => {
                      setProductId(val ? Number(val) : null)
                      if (val) setEditingProduct(false)
                    }}
                    disabled={isSubmitting}
                    placeholder="Select finished product..."
                    options={items.map((it) => ({
                      value: it.id,
                      label: it.name,
                      meta: `${it.itemCode} · ${it.unitOfMeasure}`,
                    }))}
                  />
                )}
              </div>

              {/* Recipe details */}
              <div className="space-y-3.5">
                <p className="text-[13.5px] font-medium text-ink">Batch settings</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="BOM code"
                    value={bomCode}
                    disabled
                    className="[&_input]:tabular-nums [&_input]:text-ink-subtle"
                    rightElement={<span className="text-[11.5px] text-ink-tertiary">Auto</span>}
                  />
                  <Input
                    label="Output qty *"
                    type="number"
                    min="0.0001"
                    step="any"
                    placeholder="1"
                    value={outputQuantity}
                    onChange={(e) => {
                      const val = e.target.value
                      if (val !== '' && Number(val) < 0) return
                      setOutputQuantity(val)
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
                    label="Expected yield"
                    type="number"
                    min="0.01"
                    max="200"
                    step="any"
                    placeholder="100"
                    value={expectedYieldPercent}
                    onChange={(e) => {
                      const val = e.target.value
                      if (val !== '' && Number(val) < 0) return
                      setExpectedYieldPercent(val)
                    }}
                    disabled={isSubmitting}
                    className="[&_input]:tabular-nums [&_input]:pr-7"
                    rightElement={<span className="text-[11.5px] text-ink-tertiary">%</span>}
                  />
                </div>
              </div>

              {/* Borderless inline component materials */}
              <div className="space-y-3">
                <div className="grid grid-cols-[1fr_108px_44px_24px] gap-2 text-[12px] font-normal text-ink-tertiary">
                  <span>Component material</span>
                  <span className="text-right">Quantity</span>
                  <span className="text-right">UOM</span>
                  <span />
                </div>

                <div className="space-y-2">
                  {rows.map((row) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-[1fr_108px_44px_24px] items-center gap-2"
                    >
                      <Select
                        dense
                        searchable
                        value={row.materialId !== null ? String(row.materialId) : ''}
                        onChange={(val) => handleSelectMaterial(row.id, val)}
                        disabled={isSubmitting}
                        placeholder="Select material..."
                        options={items
                          .filter((it) => it.id !== productId)
                          .map((it) => {
                            const usedElsewhere =
                              selectedMaterialIds.has(it.id) && row.materialId !== it.id
                            return {
                              value: it.id,
                              label: usedElsewhere ? `${it.name} (Added)` : it.name,
                              meta: `${it.itemCode} · ${it.unitOfMeasure}`,
                              disabled: usedElsewhere,
                            }
                          })}
                      />

                      <Input
                        dense
                        type="number"
                        min="0.0001"
                        step="any"
                        placeholder="0"
                        value={row.quantity}
                        onChange={(e) => handleQuantityChange(row.id, e.target.value)}
                        disabled={isSubmitting}
                        className="[&_input]:text-right [&_input]:tabular-nums"
                      />

                      <span className="text-right text-[11.5px] uppercase text-ink-tertiary truncate">
                        {row.unitOfMeasure || '—'}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.id)}
                        disabled={isSubmitting || (rows.length <= 1 && !row.materialId)}
                        aria-label="Remove material"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-ink-tertiary hover:bg-destructive-soft hover:text-destructive disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleAddRow}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:text-primary-hover cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add material
                </button>
              </div>

              <Textarea
                label="Assembly & process notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="border-t border-hairline/70 bg-surface-1 px-6 sm:px-8 py-4">
            <div className="mx-auto flex max-w-[520px] items-center justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={handleClose}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <div className="flex items-center gap-2">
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
                  {isSubmitting ? 'Saving...' : 'Save & activate'}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Right pane — Live BOM Preview */}
        <div className="hidden lg:flex lg:w-[44%] flex-col bg-surface-2 p-6 overflow-y-auto border-l border-hairline/60">
          <div className="flex justify-end pb-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-subtle hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-4 w-4 stroke-[1.6]" />
            </button>
          </div>

          <div className="mx-auto w-full rounded-xl border border-hairline bg-surface-1 p-6 shadow-xs space-y-6">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-[24px] leading-tight font-normal tracking-[-0.02em] text-ink">
                Bill of Materials
              </h3>
              <Badge variant={initialDraft ? 'warning' : 'neutral'} size="sm">
                {initialDraft ? 'Editing draft' : 'Recipe'}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-4 text-[11.5px] leading-relaxed">
              <div>
                <p className="text-ink-tertiary mb-1">Output product</p>
                <p className="font-medium text-ink">
                  {selectedProduct?.name || 'Select product'}
                </p>
                {selectedProduct?.itemCode && (
                  <p className="text-ink-subtle tabular-nums mt-0.5">
                    {selectedProduct.itemCode}
                  </p>
                )}
              </div>
              <div>
                <p className="text-ink-tertiary mb-1">Organization</p>
                <p className="font-medium text-ink">{organization?.name || 'Plaan'}</p>
                <p className="text-ink-subtle tabular-nums mt-0.5">
                  Yield {expectedYieldPercent || 100}%
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-ink-tertiary mb-1">Details</p>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">BOM code</span>
                  <span className="tabular-nums text-ink">{bomCode}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">Batch qty</span>
                  <span className="tabular-nums text-ink">
                    {formatQuantity(Number(outputQuantity || 0))}{' '}
                    {selectedProduct?.unitOfMeasure || ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-tertiary">Components</span>
                  <span className="tabular-nums text-ink">{previewRows.length}</span>
                </div>
              </div>
            </div>

            <div className="border-t border-hairline pt-4">
              <div className="grid grid-cols-[1fr_64px_56px] gap-2 pb-2 text-[11px] text-ink-tertiary border-b border-hairline/70">
                <span>Material</span>
                <span className="text-right">Qty</span>
                <span className="text-right">UOM</span>
              </div>

              {previewRows.length === 0 ? (
                <p className="py-5 text-center text-[12px] text-ink-tertiary">
                  Selected component materials appear here.
                </p>
              ) : (
                <div className="divide-y divide-hairline/60">
                  {previewRows.map((row) => {
                    const mat = items.find((i) => i.id === row.materialId)
                    const qty = row.quantity !== '' ? Number(row.quantity) : 0
                    return (
                      <div
                        key={row.id}
                        className="grid grid-cols-[1fr_64px_56px] gap-2 py-2.5 text-[12px] text-ink"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-ink">{mat?.name || 'Material'}</p>
                          {mat?.itemCode && (
                            <p className="text-[11px] text-ink-tertiary tabular-nums">
                              {mat.itemCode}
                            </p>
                          )}
                        </div>
                        <span className="text-right tabular-nums font-medium text-ink">
                          {formatQuantity(qty)}
                        </span>
                        <span className="text-right text-ink-subtle uppercase">
                          {row.unitOfMeasure || '—'}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between border-t border-hairline pt-3">
                <span className="flex items-center gap-1.5 text-[12.5px] text-ink-subtle">
                  <Layers className="h-3.5 w-3.5 text-primary" />
                  Total components
                </span>
                <span className="text-[13.5px] font-medium tabular-nums text-ink">
                  {previewRows.length} {previewRows.length === 1 ? 'material' : 'materials'}
                </span>
              </div>
            </div>

            {notes.trim() && (
              <div className="border-t border-hairline pt-4 text-[11.5px]">
                <p className="text-ink-tertiary mb-1">Instructions</p>
                <p className="text-ink-subtle whitespace-pre-wrap">{notes}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
