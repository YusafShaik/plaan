import { Archive, ArchiveRestore, Layers, Pencil, QrCode } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { CustomFieldsReadOnly } from '../../components/ui/CustomFieldsSection'
import { DocumentAttachmentsPanel } from '../../components/ui/DocumentAttachmentsPanel'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
import type { Item, ItemTrackingMode } from '../../types/masterData'

const TRACKING_MODE_LABELS: Record<ItemTrackingMode, string> = {
  NONE: 'Standard (No Lot / Expiry)',
  LOT: 'Lot / Batch only',
  EXPIRY: 'Expiry date only',
  LOT_EXPIRY: 'Lot & Expiry',
  OPTIONAL: 'Optional Lot & Expiry',
  SERIAL: 'Serialized (Individual Units)',
}

export interface ItemDetailsDrawerProps {
  item: Item | null
  onClose: () => void
  onEdit: (item: Item) => void
  onShowLabel: (item: Item) => void
  onManageVariants: (item: Item) => void
  onToggleStatus: (item: Item) => void
}

export function ItemDetailsDrawer({
  item,
  onClose,
  onEdit,
  onShowLabel,
  onManageVariants,
  onToggleStatus,
}: ItemDetailsDrawerProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  if (!item) return null

  const hasStockPolicy =
    item.reorderLevel != null ||
    item.safetyStock != null ||
    item.maxStockLevel != null ||
    item.leadTimeDays != null

  const variantAttrs = item.variantAttributes
    ? Object.entries(item.variantAttributes).filter(([, v]) => v != null && String(v).trim() !== '')
    : []

  return (
    <Drawer isOpen onClose={onClose} width="md">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary tabular-nums">{item.itemCode}</span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[22px] font-normal tracking-tight text-ink truncate">{item.name}</h2>
          <Badge variant={item.active ? 'success' : 'neutral'} size="sm">
            {item.active ? 'Active' : 'Inactive'}
          </Badge>
          {item.sellable === false && (
            <Badge variant="warning" size="sm">
              Not sellable
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 py-2 border-y border-hairline/60">
          <Button type="button" variant="outline" size="sm" onClick={() => onShowLabel(item)}>
            <QrCode className="h-3.5 w-3.5" />
            QR / Barcode
          </Button>
          {!item.parentItemId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onManageVariants(item)}
            >
              <Layers className="h-3.5 w-3.5" />
              Variants
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => onToggleStatus(item)}>
            {item.active ? (
              <Archive className="h-3.5 w-3.5 text-destructive" />
            ) : (
              <ArchiveRestore className="h-3.5 w-3.5 text-success" />
            )}
            {item.active ? 'Deactivate' : 'Activate'}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => onEdit(item)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        </div>

        <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-b border-hairline/70 pb-4 text-xs">
          <div>
            <dt className="text-ink-tertiary">Type</dt>
            <dd className="mt-1 font-medium text-ink truncate">{item.itemType.name}</dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">Unit of measure</dt>
            <dd className="mt-1 font-medium text-ink">
              {item.unitOfMeasure}
              {item.alternateUnitOfMeasure && item.unitsPerAlternate != null && (
                <span className="block font-normal text-ink-subtle tabular-nums">
                  1 {item.alternateUnitOfMeasure} = {item.unitsPerAlternate} {item.unitOfMeasure}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">Sales price</dt>
            <dd className="mt-1 text-ink tabular-nums">
              {item.sellingPrice != null ? formatMoney(item.sellingPrice, currency) : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">Tracking mode</dt>
            <dd className="mt-1 text-ink">
              {TRACKING_MODE_LABELS[item.trackingMode || 'NONE']}
            </dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">HSN / SAC code</dt>
            <dd className="mt-1 text-ink text-ref">{item.hsnCode || '—'}</dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">Default GST</dt>
            <dd className="mt-1 text-ink tabular-nums">
              {item.defaultGstPercent != null ? `${item.defaultGstPercent}%` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">Barcode</dt>
            <dd className="mt-1 text-ink text-ref">{item.barcode || '—'}</dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">Created</dt>
            <dd className="mt-1 text-ink tabular-nums">{formatShortDate(item.createdAt)}</dd>
          </div>

          {(item.parentItemCode || (!item.parentItemId && (item.variantCount ?? 0) > 0) || variantAttrs.length > 0) && (
            <div className="col-span-2 border-t border-hairline/60 pt-3 grid grid-cols-2 gap-x-5 gap-y-3">
              {item.parentItemCode && (
                <div>
                  <dt className="text-ink-tertiary">Parent item</dt>
                  <dd className="mt-1 text-ink text-ref">{item.parentItemCode}</dd>
                </div>
              )}
              {!item.parentItemId && (item.variantCount ?? 0) > 0 && (
                <div>
                  <dt className="text-ink-tertiary">Variants</dt>
                  <dd className="mt-1 text-ink tabular-nums">{item.variantCount}</dd>
                </div>
              )}
              {variantAttrs.length > 0 && (
                <div className="col-span-2">
                  <dt className="text-ink-tertiary">Variant attributes</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">
                    {variantAttrs.map(([k, v]) => (
                      <Badge key={k} variant="neutral" size="sm">
                        {k}: {String(v)}
                      </Badge>
                    ))}
                  </dd>
                </div>
              )}
            </div>
          )}

          {hasStockPolicy && (
            <div className="col-span-2 border-t border-hairline/60 pt-3 grid grid-cols-2 gap-x-5 gap-y-3">
              <div>
                <dt className="text-ink-tertiary">Reorder level</dt>
                <dd className="mt-1 text-ink tabular-nums">
                  {item.reorderLevel != null ? item.reorderLevel : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-ink-tertiary">Safety stock</dt>
                <dd className="mt-1 text-ink tabular-nums">
                  {item.safetyStock != null ? item.safetyStock : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-ink-tertiary">Max stock level</dt>
                <dd className="mt-1 text-ink tabular-nums">
                  {item.maxStockLevel != null ? item.maxStockLevel : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-ink-tertiary">Lead time</dt>
                <dd className="mt-1 text-ink tabular-nums">
                  {item.leadTimeDays != null ? `${item.leadTimeDays} days` : '—'}
                </dd>
              </div>
            </div>
          )}

          <div className="col-span-2 border-t border-hairline/60 pt-3">
            <dt className="text-ink-tertiary">Description</dt>
            <dd className="mt-1 text-ink whitespace-pre-wrap">{item.description || '—'}</dd>
          </div>
        </dl>

        <CustomFieldsReadOnly entityType="ITEM" values={item.customFields} />

        <DocumentAttachmentsPanel
          entityType="ITEM"
          entityId={item.id}
          drawingMode
          readOnly
          title="Engineering drawings & specs"
        />
      </div>
    </Drawer>
  )
}
