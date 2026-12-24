import { useState, useEffect, useMemo, type FormEvent } from 'react'
import { ChevronDown, ChevronUp, Paperclip, Printer, QrCode, ScanLine } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { BarcodeLabelModal } from '../../components/ui/BarcodeLabelModal'
import { BarcodeScannerModal } from '../../components/ui/BarcodeScannerModal'
import {
  buildCode128Svg,
  generateInternalBarcode,
  printBarcodeLabel,
} from '../../lib/barcodeSvg'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { CustomFieldsSection } from '../../components/ui/CustomFieldsSection'
import { DocumentAttachmentsPanel } from '../../components/ui/DocumentAttachmentsPanel'
import { Input } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { masterDataService } from '../../services/masterDataService'
import type {
  Item,
  ItemType,
  ItemTrackingMode,
  CreateItemPayload,
  UpdateItemPayload,
  ItemPrefix,
} from '../../types/masterData'

export interface CreateItemModalProps {
  isOpen: boolean
  onClose: () => void
  itemTypes: ItemType[]
  onSubmit: (payload: CreateItemPayload) => Promise<void>
  itemToEdit?: Item | null
  onUpdate?: (id: number, payload: UpdateItemPayload) => Promise<void>
  initialBarcode?: string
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

export function CreateItemModal({
  isOpen,
  onClose,
  itemTypes,
  onSubmit,
  itemToEdit = null,
  onUpdate,
  initialBarcode = '',
}: CreateItemModalProps) {
  const isEditMode = Boolean(itemToEdit)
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
  const [showMoreDetails, setShowMoreDetails] = useState(false)
  const [showDrawings, setShowDrawings] = useState(false)
  const [alternateUnitOfMeasure, setAlternateUnitOfMeasure] = useState('')
  const [unitsPerAlternate, setUnitsPerAlternate] = useState('')
  const [hsnCode, setHsnCode] = useState('')
  const [defaultGstPercent, setDefaultGstPercent] = useState('')
  const [barcode, setBarcode] = useState('')
  const [description, setDescription] = useState('')
  const [reorderLevel, setReorderLevel] = useState('')
  const [safetyStock, setSafetyStock] = useState('')
  const [maxStockLevel, setMaxStockLevel] = useState('')
  const [leadTimeDays, setLeadTimeDays] = useState('')
  const [trackingMode, setTrackingMode] = useState<ItemTrackingMode>('NONE')
  const [active, setActive] = useState(true)
  const [sellingPrice, setSellingPrice] = useState('')
  const [sellable, setSellable] = useState(true)
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({})
  const [isLoading, setIsLoading] = useState(false)
  const [isScannerOpen, setIsScannerOpen] = useState(false)
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    if (itemToEdit) {
      setName(itemToEdit.name)
      setSelectedTypeId(String(itemToEdit.itemType.id))
      setIsCreatingNewType(false)
      setNewItemTypeName('')
      setIsManualCodeEdit(true)
      setManualItemCode(itemToEdit.itemCode)
      const isStdUom = COMMON_UOM_OPTIONS.some((o) => o.value === itemToEdit.unitOfMeasure)
      setIsCustomUom(!isStdUom)
      setUnitOfMeasure(isStdUom ? itemToEdit.unitOfMeasure : 'kg')
      setCustomUom(!isStdUom ? itemToEdit.unitOfMeasure : '')
      setAlternateUnitOfMeasure(itemToEdit.alternateUnitOfMeasure || '')
      setUnitsPerAlternate(
        itemToEdit.unitsPerAlternate != null ? String(itemToEdit.unitsPerAlternate) : ''
      )
      setHsnCode(itemToEdit.hsnCode || '')
      setDefaultGstPercent(
        itemToEdit.defaultGstPercent != null ? String(itemToEdit.defaultGstPercent) : ''
      )
      setBarcode(itemToEdit.barcode || '')
      setDescription(itemToEdit.description || '')
      setReorderLevel(itemToEdit.reorderLevel != null ? String(itemToEdit.reorderLevel) : '')
      setSafetyStock(itemToEdit.safetyStock != null ? String(itemToEdit.safetyStock) : '')
      setMaxStockLevel(itemToEdit.maxStockLevel != null ? String(itemToEdit.maxStockLevel) : '')
      setLeadTimeDays(itemToEdit.leadTimeDays != null ? String(itemToEdit.leadTimeDays) : '')
      setTrackingMode(itemToEdit.trackingMode || 'NONE')
      setActive(itemToEdit.active)
      setSellingPrice(itemToEdit.sellingPrice != null ? String(itemToEdit.sellingPrice) : '')
      setSellable(itemToEdit.sellable !== false)
      setCustomFields(itemToEdit.customFields || {})
      setShowDrawings(false)
      setShowMoreDetails(
        Boolean(
          itemToEdit.reorderLevel != null ||
            itemToEdit.safetyStock != null ||
            itemToEdit.maxStockLevel != null ||
            itemToEdit.leadTimeDays != null ||
            itemToEdit.hsnCode ||
            itemToEdit.barcode ||
            itemToEdit.alternateUnitOfMeasure ||
            (itemToEdit.trackingMode && itemToEdit.trackingMode !== 'NONE')
        )
      )
      setError(null)
      return
    } else {
      setTrackingMode('NONE')
      setSellingPrice('')
      setSellable(true)
      if (initialBarcode) {
        setBarcode(initialBarcode)
        setShowMoreDetails(true)
      }
    }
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
  }, [isOpen, itemToEdit, initialBarcode])

  const activePrefix = prefixes.find((p) => String(p.id) === selectedPrefixId)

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
  }, [
    isManualCodeEdit,
    manualItemCode,
    isNewPrefixMode,
    newPrefixString,
    newPrefixInitialNumber,
    activePrefix,
  ])

  const typeOptions = itemTypes.map((t) => ({
    value: String(t.id),
    label: t.name,
  }))

  const prefixOptions = prefixes.map((p) => ({
    value: String(p.id),
    label: p.prefix,
    meta: `Next: ${p.nextCode}`,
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
      const parsedReorder = reorderLevel.trim() !== '' ? Number(reorderLevel) : null
      const parsedSafety = safetyStock.trim() !== '' ? Number(safetyStock) : null
      const parsedMax = maxStockLevel.trim() !== '' ? Number(maxStockLevel) : null
      const parsedLead = leadTimeDays.trim() !== '' ? parseInt(leadTimeDays, 10) : null
      const parsedSellingPrice = sellingPrice.trim() !== '' ? Number(sellingPrice) : null
      if (parsedSellingPrice != null && (!Number.isFinite(parsedSellingPrice) || parsedSellingPrice < 0)) {
        setError('Sales price must be zero or positive.')
        setIsLoading(false)
        return
      }

      if (isEditMode && itemToEdit && onUpdate) {
        const updatePayload: UpdateItemPayload = {
          name: name.trim(),
          unitOfMeasure: finalUom,
          alternateUnitOfMeasure: altUom || null,
          unitsPerAlternate: altUom ? Number(factorRaw) : null,
          hsnCode: hsnCode.trim() || null,
          defaultGstPercent: defaultGstPercent.trim() ? Number(defaultGstPercent) : null,
          barcode: barcode.trim() || null,
          description: description.trim() || undefined,
          reorderLevel: parsedReorder,
          safetyStock: parsedSafety,
          maxStockLevel: parsedMax,
          leadTimeDays: parsedLead,
          trackingMode,
          active,
          sellingPrice: parsedSellingPrice,
          sellable,
          customFields,
        }
        if (isCreatingNewType) {
          updatePayload.newItemTypeName = newItemTypeName.trim()
        } else {
          updatePayload.itemTypeId = Number(selectedTypeId)
        }
        await onUpdate(itemToEdit.id, updatePayload)
      } else {
        const payload: CreateItemPayload = {
          itemCode: finalCode,
          name: name.trim(),
          unitOfMeasure: finalUom,
          alternateUnitOfMeasure: altUom || null,
          unitsPerAlternate: altUom ? Number(factorRaw) : null,
          hsnCode: hsnCode.trim() || null,
          defaultGstPercent: defaultGstPercent.trim() ? Number(defaultGstPercent) : null,
          barcode: barcode.trim() || null,
          description: description.trim() || undefined,
          reorderLevel: parsedReorder,
          safetyStock: parsedSafety,
          maxStockLevel: parsedMax,
          leadTimeDays: parsedLead,
          trackingMode,
          active,
          sellingPrice: parsedSellingPrice,
          sellable,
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
      }

      setName('')
      setSelectedTypeId('')
      setNewItemTypeName('')
      setIsCreatingNewType(false)
      setAlternateUnitOfMeasure('')
      setUnitsPerAlternate('')
      setHsnCode('')
      setDefaultGstPercent('')
      setBarcode('')
      setDescription('')
      setReorderLevel('')
      setSafetyStock('')
      setMaxStockLevel('')
      setLeadTimeDays('')
      setActive(true)
      setCustomFields({})
      setIsManualCodeEdit(false)
      setManualItemCode('')
      setShowMoreDetails(false)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save item.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[780px] max-h-[90vh] overflow-y-auto p-6 sm:p-7"
    >
      <div className="space-y-5">
        <ModalHeader
          title={isEditMode ? 'Edit item' : 'Add item'}
          subtitle={
            isEditMode
              ? 'Update item master details and reorder thresholds.'
              : "Define a new item in your organization's item master."
          }
          onClose={onClose}
          disabled={isLoading}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isEditMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_144px_1fr] gap-3.5 items-end">
              <Input
                id="name"
                label="Item name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isLoading}
              />

              <Input
                id="itemCode"
                label="Item code"
                value={itemToEdit?.itemCode || ''}
                disabled
                className="[&_input]:tabular-nums"
              />

              {isCreatingNewType ? (
                <Input
                  id="newItemTypeName"
                  label="Item type"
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
                      className="text-[11.5px] font-medium text-primary hover:underline cursor-pointer"
                    >
                      Existing
                    </button>
                  }
                />
              ) : (
                <Select
                  label="Item type"
                  options={typeOptions}
                  value={selectedTypeId}
                  onChange={setSelectedTypeId}
                  placeholder={itemTypes.length === 0 ? 'Add new type' : 'Select type'}
                  disabled={isLoading || itemTypes.length === 0}
                  rightElement={
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreatingNewType(true)
                        setSelectedTypeId('')
                      }}
                      className="text-[11.5px] font-medium text-primary hover:underline cursor-pointer"
                    >
                      + New type
                    </button>
                  }
                />
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <Input
                  id="name"
                  label="Item name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={isLoading}
                />

                {isCreatingNewType ? (
                  <Input
                    id="newItemTypeName"
                    label="Item type"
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
                        className="text-[11.5px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        Existing
                      </button>
                    }
                  />
                ) : (
                  <Select
                    label="Item type"
                    options={typeOptions}
                    value={selectedTypeId}
                    onChange={setSelectedTypeId}
                    placeholder={itemTypes.length === 0 ? 'Add new type' : 'Select type'}
                    disabled={isLoading || itemTypes.length === 0}
                    rightElement={
                      <button
                        type="button"
                        onClick={() => {
                          setIsCreatingNewType(true)
                          setSelectedTypeId('')
                        }}
                        className="text-[11.5px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        + New type
                      </button>
                    }
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {isNewPrefixMode ? (
                  <div className="grid grid-cols-[1fr_84px] gap-2">
                    <Input
                      id="newPrefixInput"
                      label="New prefix"
                      placeholder="RAW-"
                      value={newPrefixString}
                      onChange={(e) => setNewPrefixString(e.target.value.toUpperCase())}
                      disabled={isLoading}
                      rightElement={
                        prefixes.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setIsNewPrefixMode(false)}
                            className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                          >
                            Existing
                          </button>
                        ) : undefined
                      }
                    />
                    <Input
                      id="newPrefixStart"
                      label="Start #"
                      type="number"
                      min="0"
                      placeholder="0"
                      value={newPrefixInitialNumber}
                      onChange={(e) =>
                        setNewPrefixInitialNumber(Math.max(0, parseInt(e.target.value, 10) || 0))
                      }
                      disabled={isLoading}
                      className="[&_input]:tabular-nums"
                    />
                  </div>
                ) : (
                  <Select
                    label="Code prefix"
                    options={prefixOptions}
                    value={selectedPrefixId}
                    onChange={setSelectedPrefixId}
                    placeholder="Select prefix"
                    disabled={isLoading || prefixes.length === 0}
                    rightElement={
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewPrefixMode(true)
                          setNewPrefixString('ITM-')
                          setNewPrefixInitialNumber(0)
                        }}
                        className="text-[11.5px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        + New prefix
                      </button>
                    }
                  />
                )}

                <Input
                  id="itemCode"
                  label="Item code"
                  value={computedItemCode}
                  onChange={(e) => {
                    setManualItemCode(e.target.value.toUpperCase())
                    setIsManualCodeEdit(true)
                  }}
                  disabled={
                    isLoading || (!isManualCodeEdit && !isNewPrefixMode && prefixes.length > 0)
                  }
                  className="[&_input]:tabular-nums"
                  rightElement={
                    <button
                      type="button"
                      onClick={() => {
                        if (!isManualCodeEdit) setManualItemCode(computedItemCode)
                        setIsManualCodeEdit(!isManualCodeEdit)
                      }}
                      className="text-[11.5px] font-medium text-primary hover:underline cursor-pointer"
                    >
                      {isManualCodeEdit ? 'Auto' : 'Custom'}
                    </button>
                  }
                />
              </div>
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_132px] gap-3.5 items-end">
            {isCustomUom ? (
              <Input
                id="customUom"
                label="Unit of measure"
                value={customUom}
                onChange={(e) => setCustomUom(e.target.value)}
                disabled={isLoading}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setIsCustomUom(false)}
                    className="text-[11.5px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    Standard
                  </button>
                }
              />
            ) : (
              <Select
                label="Unit of measure"
                options={COMMON_UOM_OPTIONS}
                value={unitOfMeasure}
                onChange={setUnitOfMeasure}
                disabled={isLoading}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setIsCustomUom(true)}
                    className="text-[11.5px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    Custom
                  </button>
                }
              />
            )}

            <Select
              label="Traceability / Tracking"
              value={trackingMode}
              onChange={(v) => setTrackingMode(v as ItemTrackingMode)}
              disabled={isLoading}
              searchable={false}
              options={[
                { value: 'NONE', label: 'Standard (No Lot / Expiry)' },
                { value: 'LOT', label: 'Lot / Batch only (Lot required)' },
                { value: 'EXPIRY', label: 'Expiry date only (Expiry required)' },
                { value: 'LOT_EXPIRY', label: 'Lot & Expiry (Both required)' },
                { value: 'OPTIONAL', label: 'Optional Lot & Expiry (Neither required)' },
                { value: 'SERIAL', label: 'Serialized (Individual Units)' },
              ]}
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-3.5 items-end">
            <Input
              id="description"
              label="Description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isLoading}
            />
            <Input
              id="sellingPrice"
              label="Sales price (optional)"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              disabled={isLoading}
              className="[&_input]:tabular-nums"
            />
            <div className="pb-2.5 sm:pl-1">
              <Checkbox
                checked={sellable}
                onChange={(e) => setSellable(e.target.checked)}
                disabled={isLoading}
                label="Sellable in POS & Sales"
              />
            </div>
          </div>

          <div className="border-t border-hairline/70 pt-3.5">
            <button
              type="button"
              onClick={() => setShowMoreDetails((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-subtle hover:text-ink transition-colors cursor-pointer"
            >
              {showMoreDetails ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>Reorder levels, tax code, barcode &amp; alternate UOM (optional)</span>
            </button>

            {showMoreDetails && (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Input
                    label="Reorder level"
                    type="number"
                    min="0"
                    step="any"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    disabled={isLoading}
                    className="[&_input]:tabular-nums"
                  />
                  <Input
                    label="Safety stock"
                    type="number"
                    min="0"
                    step="any"
                    value={safetyStock}
                    onChange={(e) => setSafetyStock(e.target.value)}
                    disabled={isLoading}
                    className="[&_input]:tabular-nums"
                  />
                  <Input
                    label="Max stock"
                    type="number"
                    min="0"
                    step="any"
                    value={maxStockLevel}
                    onChange={(e) => setMaxStockLevel(e.target.value)}
                    disabled={isLoading}
                    className="[&_input]:tabular-nums"
                  />
                  <Input
                    label="Lead time (days)"
                    type="number"
                    min="0"
                    step="1"
                    value={leadTimeDays}
                    onChange={(e) => setLeadTimeDays(e.target.value)}
                    disabled={isLoading}
                    className="[&_input]:tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Input
                    label="Alternate UOM"
                    value={alternateUnitOfMeasure}
                    onChange={(e) => setAlternateUnitOfMeasure(e.target.value)}
                    disabled={isLoading}
                  />
                  <Input
                    label="Base units per alternate"
                    type="number"
                    min="0.0001"
                    step="any"
                    value={unitsPerAlternate}
                    onChange={(e) => setUnitsPerAlternate(e.target.value)}
                    disabled={isLoading}
                    className="[&_input]:tabular-nums"
                  />
                </div>
                {(alternateUnitOfMeasure.trim() || unitsPerAlternate.trim()) && (
                  <p className="text-xs text-ink-tertiary">
                    Stock stays in base UOM
                    {alternateUnitOfMeasure.trim() &&
                    unitsPerAlternate.trim() &&
                    Number(unitsPerAlternate) > 0
                      ? ` · 1 ${alternateUnitOfMeasure.trim()} = ${unitsPerAlternate.trim()} ${isCustomUom ? customUom || 'units' : unitOfMeasure}`
                      : ''}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-[148px_148px_1fr] gap-3.5">
                  <Input
                    label="HSN / SAC code"
                    value={hsnCode}
                    onChange={(e) => setHsnCode(e.target.value)}
                    disabled={isLoading}
                    className="[&_input]:tabular-nums"
                  />
                  <Select
                    label="Default GST %"
                    value={defaultGstPercent}
                    onChange={setDefaultGstPercent}
                    disabled={isLoading}
                    options={[
                      { value: '', label: 'Org default' },
                      { value: '0', label: '0% GST' },
                      { value: '5', label: '5% GST' },
                      { value: '12', label: '12% GST' },
                      { value: '18', label: '18% GST' },
                      { value: '28', label: '28% GST' },
                    ]}
                  />
                  <div className="space-y-2">
                    <Input
                      label="Barcode / EAN"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      disabled={isLoading}
                      className="[&_input]:tabular-nums pr-24"
                      rightElement={
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setBarcode(generateInternalBarcode())}
                            disabled={isLoading}
                            title="Generate barcode for unlabeled item"
                            className="text-[11.5px] font-medium text-primary hover:underline cursor-pointer disabled:opacity-40"
                          >
                            Generate
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsScannerOpen(true)}
                            disabled={isLoading}
                            title="Scan barcode with camera"
                            aria-label="Scan barcode with camera"
                            className="text-ink-subtle hover:text-ink transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <ScanLine className="h-4 w-4" />
                          </button>
                        </div>
                      }
                    />
                    {barcode.trim() && (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-1 px-3 py-2">
                        <div
                          className="h-9 flex-1 max-w-[180px]"
                          dangerouslySetInnerHTML={{
                            __html: buildCode128Svg(barcode.trim(), 36),
                          }}
                        />
                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={() => setIsLabelModalOpen(true)}
                            className="inline-flex items-center gap-1 text-[12px] font-medium text-ink-subtle hover:text-ink cursor-pointer"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            Show QR
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              printBarcodeLabel({
                                code: barcode.trim(),
                                itemName: name.trim() || 'Item label',
                                itemCode:
                                  itemToEdit?.itemCode || manualItemCode.trim() || undefined,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[12px] font-medium text-ink-subtle hover:text-ink cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <CustomFieldsSection
            entityType="ITEM"
            values={customFields}
            onChange={setCustomFields}
          />

          {isEditMode && itemToEdit && (
            <div className="border-t border-hairline/70 pt-3.5">
              <button
                type="button"
                onClick={() => setShowDrawings((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-subtle hover:text-ink transition-colors cursor-pointer"
              >
                {showDrawings ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                <Paperclip className="h-3.5 w-3.5" />
                <span>Engineering drawings &amp; specs</span>
              </button>
              {showDrawings && (
                <div className="mt-3">
                  <DocumentAttachmentsPanel
                    entityType="ITEM"
                    entityId={itemToEdit.id}
                    drawingMode
                    title="Engineering drawings & specs"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-hairline/70 pt-4">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isLoading}>
              Save item
            </Button>
          </div>
        </form>
      </div>
      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={(code) => setBarcode(code)}
        title="Scan item barcode"
        subtitle="Scan a product barcode to attach it to this item."
      />

      <BarcodeLabelModal
        isOpen={isLabelModalOpen}
        onClose={() => setIsLabelModalOpen(false)}
        code={barcode.trim()}
        itemName={name.trim() || 'Item label'}
        itemCode={itemToEdit?.itemCode || manualItemCode.trim() || undefined}
      />
    </Modal>
  )
}
