import { Archive, ArchiveRestore, FileText, Layers, MapPin, Pencil } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { formatShortDate } from '../../lib/format'
import type { Warehouse } from '../../types/masterData'

export interface WarehouseDetailsDrawerProps {
  warehouse: Warehouse | null
  onClose: () => void
  onEdit: (warehouse: Warehouse) => void
  onManageBins: (warehouse: Warehouse) => void
  onToggleStatus: (warehouse: Warehouse) => void
}

export function WarehouseDetailsDrawer({
  warehouse,
  onClose,
  onEdit,
  onManageBins,
  onToggleStatus,
}: WarehouseDetailsDrawerProps) {
  if (!warehouse) return null

  return (
    <Drawer isOpen onClose={onClose} width="md">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary tabular-nums">{warehouse.warehouseCode}</span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[22px] font-normal tracking-tight text-ink truncate">{warehouse.name}</h2>
          <Badge variant={warehouse.active ? 'success' : 'neutral'} size="sm">
            {warehouse.active ? 'Active' : 'Inactive'}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 py-2 border-y border-hairline/60">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onManageBins(warehouse)}
          >
            <Layers className="h-3.5 w-3.5" />
            Manage bins
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onToggleStatus(warehouse)}
          >
            {warehouse.active ? (
              <Archive className="h-3.5 w-3.5 text-destructive" />
            ) : (
              <ArchiveRestore className="h-3.5 w-3.5 text-success" />
            )}
            {warehouse.active ? 'Deactivate' : 'Activate'}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => onEdit(warehouse)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        </div>

        <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-b border-hairline/70 pb-4 text-xs">
          <div className="col-span-2">
            <dt className="text-ink-tertiary">Address / Location</dt>
            <dd className="mt-1 text-ink flex items-start gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-ink-subtle shrink-0 mt-0.5" />
              <span className="whitespace-pre-wrap">{warehouse.address || '—'}</span>
            </dd>
          </div>
          <div className="col-span-2 border-t border-hairline/60 pt-3">
            <dt className="text-ink-tertiary">Description</dt>
            <dd className="mt-1 text-ink flex items-start gap-1.5">
              <FileText className="h-3.5 w-3.5 text-ink-subtle shrink-0 mt-0.5" />
              <span className="whitespace-pre-wrap">{warehouse.description || '—'}</span>
            </dd>
          </div>
          <div className="border-t border-hairline/60 pt-3">
            <dt className="text-ink-tertiary">Created</dt>
            <dd className="mt-1 text-ink tabular-nums">{formatShortDate(warehouse.createdAt)}</dd>
          </div>
          <div className="border-t border-hairline/60 pt-3">
            <dt className="text-ink-tertiary">Last updated</dt>
            <dd className="mt-1 text-ink tabular-nums">{formatShortDate(warehouse.updatedAt)}</dd>
          </div>
        </dl>
      </div>
    </Drawer>
  )
}
