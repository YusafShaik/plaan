import { Archive, ArchiveRestore, Mail, MapPin, Pencil, Phone, UserRound } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { formatShortDate } from '../../lib/format'
import type { Supplier } from '../../types/masterData'

export interface SupplierDetailsDrawerProps {
  supplier: Supplier | null
  onClose: () => void
  onEdit: (supplier: Supplier) => void
  onToggleStatus: (supplier: Supplier) => void
}

export function SupplierDetailsDrawer({
  supplier,
  onClose,
  onEdit,
  onToggleStatus,
}: SupplierDetailsDrawerProps) {
  if (!supplier) return null

  return (
    <Drawer isOpen onClose={onClose} width="md">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary tabular-nums">{supplier.supplierCode}</span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[22px] font-normal tracking-tight text-ink truncate">{supplier.name}</h2>
          <Badge variant={supplier.active ? 'success' : 'neutral'} size="sm">
            {supplier.active ? 'Active' : 'Inactive'}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 py-2 border-y border-hairline/60">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onToggleStatus(supplier)}
          >
            {supplier.active ? (
              <Archive className="h-3.5 w-3.5 text-destructive" />
            ) : (
              <ArchiveRestore className="h-3.5 w-3.5 text-success" />
            )}
            {supplier.active ? 'Deactivate' : 'Activate'}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => onEdit(supplier)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        </div>

        <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-b border-hairline/70 pb-4 text-xs">
          <div>
            <dt className="text-ink-tertiary">Contact person</dt>
            <dd className="mt-1 font-medium text-ink flex items-center gap-1.5">
              <UserRound className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
              <span className="truncate">{supplier.contactPerson || '—'}</span>
            </dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">GSTIN / Tax ID</dt>
            <dd className="mt-1 font-medium text-ink text-ref">{supplier.taxId || '—'}</dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">Phone</dt>
            <dd className="mt-1 text-ink flex items-center gap-1.5 tabular-nums">
              <Phone className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
              <span className="truncate">{supplier.phone || '—'}</span>
            </dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">Email</dt>
            <dd className="mt-1 text-ink flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
              <span className="truncate">{supplier.email || '—'}</span>
            </dd>
          </div>
          <div className="col-span-2 border-t border-hairline/60 pt-3">
            <dt className="text-ink-tertiary">Business address</dt>
            <dd className="mt-1 text-ink flex items-start gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-ink-subtle shrink-0 mt-0.5" />
              <span className="whitespace-pre-wrap">{supplier.address || '—'}</span>
            </dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">Created</dt>
            <dd className="mt-1 text-ink tabular-nums">{formatShortDate(supplier.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-ink-tertiary">Last updated</dt>
            <dd className="mt-1 text-ink tabular-nums">{formatShortDate(supplier.updatedAt)}</dd>
          </div>
        </dl>
      </div>
    </Drawer>
  )
}
