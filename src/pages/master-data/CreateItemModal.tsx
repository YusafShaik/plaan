import { useState, useEffect, useMemo, type FormEvent } from 'react'
import { Plus, Sparkles, Hash, X } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Label } from '../../components/ui/Label'
import { Select } from '../../components/ui/Select'
import { Alert } from '../../components/ui/Alert'
import { CustomFieldsSection } from '../../components/ui/CustomFieldsSection'
import { masterDataService } from '../../services/masterDataService'
import type { ItemType, CreateItemPayload, ItemPrefix } from '../../types/masterData'

export interface CreateItemModalProps {
  isOpen: boolean
  onClose: () => void
  itemTypes: ItemType[]
  onSubmit: (payload: CreateItemPayload) => Promise<void>
}

const COMMON_UOM_OPTIONS = [
  { value: 'kg', label: 'kg — Kilogram' },
  { value: 'Nos', label: 'Nos — Numbers' },
  { value: 'L', label: 'L — Liter' },
  { value: 'm', label: 'm — Meter' },
  { value: 'pcs', label: 'pcs — Pieces' },
  { value: 'box', label: 'box — Box' },
  { value: 'roll', label: 'roll — Roll' },
]

function formatPrefixCode(prefix: ItemPrefix, num: number) {
  const pad = String(num).padStart(prefix.paddingDigits || 3, '0')
  return `${prefix.prefix}${pad}`
}

export function CreateItemModal({
  isOpen,
  onClose,
  itemTypes,
  onSubmit,
}: CreateItemModalProps) {
  const [prefixes, setPrefixes] = useState<ItemPrefix[]>([])
  const [selectedPrefixId, setSelectedPrefixId] = useState<string>('')
  const [isNewPrefixMode, setIsNewPrefixMode] = useState(false)
  const [newPrefixString, setNewPrefixString] = useState('ITM-')
  const [newPrefixInitialNumber, setNewPrefixInitialNumber] = useState(0)
  const [isManualCodeEdit, setIsManualCodeEdit] = useState(false)
  const [manualItemCode, setManualItemCode] = useState('')
  const [name, setName] = useState('')
  const [selectedTypeId, setSelectedTypeId] = useState<string>('')
  const [isCreatingNewType, setIsCreatingNewType] = useState(false)
  const [newItemTypeName, setNewItemTypeName] = useState('')
  const [unitOfMeasure, setUnitOfMeasure] = useState('kg')
  const [customUom, setCustomUom] = useState('')
  const [isCustomUom, setIsCustomUom] = useState(false)
  const [alternateUnitOfMeasure, setAlternateUnitOfMeasure] = useState('')
  const [unitsPerAlternate, setUnitsPerAlternate] = useState('')
  const [hsnCode, setHsnCode] = useState('')
  const [barcode, setBarcode] = useState('')
  const [description, setDescription] = useState('')
  const [active, setActive] = useState(true)
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({})
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Load prefixes when modal opens
  useEffect(() => {
    if (isOpen) {
      masterDataService
        .getItemPrefixes()
        .then((data) => {
          setPrefixes(data)
          if (data.length > 0) {
            setSelectedPrefixId(String(data[0].id))
            setIsNewPrefixMode(false)
          } else {
            setIsNewPrefixMode(true)
          }
        })
        .catch((err) => console.error('Failed to load item prefixes', err))
    }
  }, [isOpen])

  const activePrefix = prefixes.find((p) => String(p.id) === selectedPrefixId)

  // Pure computed item code without cascading effect renders
  const computedItemCode = useMemo(() => {
    if (isManualCodeEdit) {
      return manualItemCode
    }
    if (isNewPrefixMode) {
      const cleanPrefix = newPrefixString.trim().toUpperCase() || 'ITM-'
      const num = newPrefixInitialNumber + 1
      const pad = String(num).padStart(3, '0')
      return `${cleanPrefix}${pad}`
    }
    return activePrefix ? activePrefix.nextCode : ''
  }, [isManualCodeEdit, manualItemCode, isNewPrefixMode, newPrefixString, newPrefixInitialNumber, activePrefix])

  const typeOptions = itemTypes.map((t) => ({
    value: String(t.id),
    label: t.name,
  }))

  const prefixOptions = prefixes.map((p) => ({
    value: String(p.id),
    label: `${p.prefix} (Next: ${p.nextCode})`,
  }))

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const finalCode = computedItemCode.trim().toUpperCase()

    if (!finalCode || !name.trim()) {
      setError('Item code and Item name are required.')
      return
    }

    if (!isCreatingNewType && !selectedTypeId) {
      setError('Please select an item type or create a new one.')
      return
    }

    if (isCreatingNewType && !newItemTypeName.trim()) {
      setError('Please enter a name for the new item type.')
      return
    }

    const finalUom = isCustomUom ? customUom.trim() : unitOfMeasure
    if (!finalUom) {
      setError('Unit of measure is required.')
      return
    }

    const altUom = alternateUnitOfMeasure.trim()
    const factorRaw = unitsPerAlternate.trim()
    if (altUom && (!factorRaw || Number(factorRaw) <= 0)) {
      setError('Enter how many base units are in one alternate unit (e.g. 12).')
      return
    }
    if (factorRaw && !altUom) {
      setError('Enter an alternate unit of measure (e.g. Case).')
      return
    }

    setIsLoading(true)
    try {
      const payload: CreateItemPayload = {
        itemCode: finalCode,
        name: name.trim(),
        unitOfMeasure: finalUom,
        alternateUnitOfMeasure: altUom || null,
        unitsPerAlternate: altUom ? Number(factorRaw) : null,
        hsnCode: hsnCode.trim() || null,
        barcode: barcode.trim() || null,
        description: description.trim() || undefined,
        active,
        customFields,
      }

      if (isNewPrefixMode) {
        payload.newPrefix = newPrefixString.trim().toUpperCase()
      } else if (selectedPrefixId) {
        payload.prefixId = Number(selectedPrefixId)
      }

      if (isCreatingNewType) {
        payload.newItemTypeName = newItemTypeName.trim()
      } else {
        payload.itemTypeId = Number(selectedTypeId)
      }

      await onSubmit(payload)

      // Reset
      setName('')
      setSelectedTypeId('')
      setNewItemTypeName('')
      setIsCreatingNewType(false)
      setAlternateUnitOfMeasure('')
      setUnitsPerAlternate('')
      setHsnCode('')
      setBarcode('')
      setDescription('')
      setActive(true)
      setCustomFields({})
      setIsManualCodeEdit(false)
      setManualItemCode('')
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create item.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-[580px]">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.4px] text-ink">
            Add New Item
          </h2>
          <p className="mt-0.5 text-sm text-ink-subtle">
            Define a new item in your organization&apos;s item master.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-md text-ink-subtle hover:text-ink hover:bg-surface-2 cursor-pointer transition-colors"
          title="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="my-4 border-t border-hairline" />

      {error && (
        <Alert variant="destructive" className="mb-4">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Item Code Prefix & Sequence Section */}
        <div className="rounded-md border border-hairline bg-surface-2 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Hash className="h-4 w-4 text-ink-subtle" />
              <Label htmlFor="itemPrefix" required className="mb-0 text-xs font-semibold">
                Item Code & Prefix Sequence
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsNewPrefixMode(!isNewPrefixMode)
                  if (!isNewPrefixMode) {
                    setNewPrefixString('ITM-')
                    setNewPrefixInitialNumber(0)
                  }
                }}
                className="text-xs font-medium text-ink hover:underline cursor-pointer flex items-center gap-1"
              >
                <Plus className="h-3 w-3" />
                <span>{isNewPrefixMode ? 'Select existing prefix' : 'Add new prefix'}</span>
              </button>

              <span className="text-border">|</span>

              <button
                type="button"
                onClick={() => setIsManualCodeEdit(!isManualCodeEdit)}
                className="text-xs text-ink-subtle hover:text-ink cursor-pointer"
              >
                {isManualCodeEdit ? 'Auto-generate' : 'Custom edit'}
              </button>
            </div>
          </div>

          {/* Existing Prefix Selection vs New Prefix Input */}
          {isNewPrefixMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <Input
                id="newPrefixInput"
                label="New prefix (e.g. RAW-, FG-, COMP-)"
                placeholder="e.g. RAW-"
                value={newPrefixString}
                onChange={(e) => setNewPrefixString(e.target.value.toUpperCase())}
                disabled={isLoading}
                autoFocus
              />
              <Input
                id="newPrefixStart"
                label="Starting number (last used)"
                type="number"
                min="0"
                placeholder="0"
                value={newPrefixInitialNumber}
                onChange={(e) => setNewPrefixInitialNumber(Math.max(0, parseInt(e.target.value) || 0))}
                disabled={isLoading}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Select
                label="Code prefix *"
                options={prefixOptions}
                value={selectedPrefixId}
                onChange={setSelectedPrefixId}
                placeholder={prefixes.length === 0 ? 'No prefixes — click Add new prefix' : 'Select code prefix...'}
                disabled={isLoading || prefixes.length === 0}
              />

              {activePrefix && (
                <div className="flex items-center justify-between text-xs text-ink-subtle px-1 pt-0.5">
                  <span>
                    Last number added:{' '}
                    <span className="font-semibold text-ink">{activePrefix.lastNumber}</span>{' '}
                    ({activePrefix.lastNumber > 0 ? formatPrefixCode(activePrefix, activePrefix.lastNumber) : 'None yet'})
                  </span>
                  <span className="text-primary-hover font-medium flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />
                    Next: {activePrefix.nextCode}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Generated or Manually Edited Item Code */}
          <div className="pt-1 border-t border-hairline">
            <Input
              id="itemCode"
              label="Final item code to be assigned"
              placeholder="e.g. ITM-005"
              value={computedItemCode}
              onChange={(e) => {
                setManualItemCode(e.target.value.toUpperCase())
                setIsManualCodeEdit(true)
              }}
              disabled={isLoading || (!isManualCodeEdit && !isNewPrefixMode && prefixes.length > 0)}
              className="tabular-nums text-sm font-medium tracking-wider bg-surface-2"
              rightElement={
                isManualCodeEdit ? (
                  <span className="text-xs text-ink-subtle italic">Manual override</span>
                ) : undefined
              }
            />
          </div>
        </div>

        <Input
          id="name"
          label="Item name *"
          placeholder="e.g. Wood, Screws, Paint, Packaging Box"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={isLoading}
        />

        {isCreatingNewType ? (
          <Input
            id="newItemTypeName"
            label="Item type *"
            placeholder="Enter new type (e.g. Raw Material, Component)"
            value={newItemTypeName}
            onChange={(e) => setNewItemTypeName(e.target.value)}
            disabled={isLoading}
            autoFocus
            rightElement={
              <button
                type="button"
                onClick={() => {
                  setIsCreatingNewType(false)
                  setSelectedTypeId('')
                }}
                className="text-xs font-medium text-ink hover:underline cursor-pointer flex items-center gap-1"
              >
                <Plus className="h-3 w-3" />
                <span>Select existing type</span>
              </button>
            }
          />
        ) : (
          <Select
            label="Item type *"
            options={typeOptions}
            value={selectedTypeId}
            onChange={setSelectedTypeId}
            placeholder={itemTypes.length === 0 ? 'No types yet — click "Add new type"' : 'Select item type...'}
            disabled={isLoading || itemTypes.length === 0}
            rightElement={
              <button
                type="button"
                onClick={() => {
                  setIsCreatingNewType(true)
                  setSelectedTypeId('')
                }}
                className="text-xs font-medium text-ink hover:underline cursor-pointer flex items-center gap-1"
              >
                <Plus className="h-3 w-3" />
                <span>Add new type</span>
              </button>
            }
          />
        )}

        {isCustomUom ? (
          <Input
            id="customUom"
            label="Unit of measure *"
            placeholder="e.g. bundle, drum, sheet"
            value={customUom}
            onChange={(e) => setCustomUom(e.target.value)}
            disabled={isLoading}
            rightElement={
              <button
                type="button"
                onClick={() => setIsCustomUom(false)}
                className="text-xs font-medium text-ink-subtle hover:text-ink cursor-pointer"
              >
                Choose standard unit
              </button>
            }
          />
        ) : (
          <Select
            label="Unit of measure *"
            options={COMMON_UOM_OPTIONS}
            value={unitOfMeasure}
            onChange={setUnitOfMeasure}
            disabled={isLoading}
            rightElement={
              <button
                type="button"
                onClick={() => setIsCustomUom(true)}
                className="text-xs font-medium text-ink-subtle hover:text-ink cursor-pointer"
              >
                Custom unit
              </button>
            }
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Alternate UOM"
            placeholder="e.g. Case, Box"
            value={alternateUnitOfMeasure}
            onChange={(e) => setAlternateUnitOfMeasure(e.target.value)}
            disabled={isLoading}
          />
          <Input
            label="Base units per alternate"
            type="number"
            min="0.0001"
            step="any"
            placeholder="e.g. 12"
            value={unitsPerAlternate}
            onChange={(e) => setUnitsPerAlternate(e.target.value)}
            disabled={isLoading}
            className="tabular-nums"
          />
        </div>
        {(alternateUnitOfMeasure.trim() || unitsPerAlternate.trim()) && (
          <p className="text-xs text-ink-subtle -mt-1">
            Stock stays in base UOM
            {alternateUnitOfMeasure.trim() && unitsPerAlternate.trim() && Number(unitsPerAlternate) > 0
              ? ` · 1 ${alternateUnitOfMeasure.trim()} = ${unitsPerAlternate.trim()} ${isCustomUom ? customUom || 'units' : unitOfMeasure}`
              : ''}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Input
            label="HSN / SAC code"
            placeholder="e.g. 1006"
            value={hsnCode}
            onChange={(e) => setHsnCode(e.target.value)}
            disabled={isLoading}
            className="tabular-nums"
          />
          <Input
            label="Barcode / EAN"
            placeholder="Scan or type barcode"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            disabled={isLoading}
            className="tabular-nums"
          />
        </div>

        <Input
          id="description"
          label="Description (optional)"
          placeholder="Additional material specs or notes"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={isLoading}
        />

        <Select
          label="Status"
          value={active ? 'active' : 'inactive'}
          onChange={(v) => setActive(v === 'active')}
          disabled={isLoading}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ]}
        />

        <CustomFieldsSection
          entityType="ITEM"
          values={customFields}
          onChange={setCustomFields}
        />

        {/* Actions */}
        <div className="mt-6 pt-4 flex items-center justify-end gap-2.5 border-t border-hairline">
          <Button type="button" variant="ghost" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" isLoading={isLoading}>
            Save Item
          </Button>
        </div>
      </form>
    </Modal>
  )
}
