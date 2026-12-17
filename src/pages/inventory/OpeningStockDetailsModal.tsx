import { PackageCheck, Ban } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { formatQuantity, formatShortDate } from '../../lib/format'
import type { OpeningStock, OpeningStockStatus } from '../../types/inventory'

const STATUS_BADGE: Record<OpeningStockStatus, { variant: BadgeVariant; label: string }> = {
  POSTED: { variant: 'success', label: 'Posted' },
  DRAFT: { variant: 'warning', label: 'Draft' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface OpeningStockDetailsModalProps {
  isOpen: boolean
  openingStock: OpeningStock | null
  onClose: () => void
  onPost?: (id: number) => Promise<void>
  onCancel?: (id: number) => Promise<void>
}

export function OpeningStockDetailsModal({
  isOpen,
  openingStock,
  onClose,
  onPost,
  onCancel,
}: OpeningStockDetailsModalProps) {
  const { orgConfig } = useAuth()
  const lotEnabled = (orgConfig?.flowPolicies?.lotTracking ?? 'NONE') !== 'NONE'

  if (!isOpen || !openingStock) return null

  const badge = STATUS_BADGE[openingStock.status] ?? {
    variant: 'neutral',
    label: openingStock.status,
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="lg">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary">Opening stock</span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[22px] font-normal tracking-tight text-ink tabular-nums">
              {openingStock.openingStockNumber}
            </h2>
            <Badge variant={badge.variant} size="sm">
              {badge.label}
            </Badge>
          </div>
          {openingStock.status === 'DRAFT' && (onPost || onCancel) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {onPost && (
                <Button variant="primary" size="sm" onClick={() => onPost(openingStock.id)}>
                  <PackageCheck className="h-3.5 w-3.5" />
                  Post opening stock
                </Button>
              )}
              {onCancel && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onCancel(openingStock.id)}
                  className="text-destructive hover:bg-destructive-soft"
                >
                  <Ban className="h-3.5 w-3.5" />
                  Cancel draft
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px]">
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Warehouse</span>
            <span className="font-medium text-ink text-right">
              {openingStock.warehouseName}
              <span className="ml-1.5 text-xs tabular-nums text-ink-tertiary font-normal">
                {openingStock.warehouseCode}
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Opening date</span>
            <span className="text-ink tabular-nums">{formatShortDate(openingStock.openingDate)}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Total items</span>
            <span className="text-ink tabular-nums">
              {openingStock.totalItems} {openingStock.totalItems === 1 ? 'item' : 'items'}
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-[12.5px] font-medium text-ink-subtle">
            Initialized items ({openingStock.items.length})
          </h3>

          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Item</TH>
                {lotEnabled && <TH>Lot</TH>}
                {lotEnabled && <TH>Expiry</TH>}
                <TH className="text-right">Quantity</TH>
                <TH className="pl-4">UOM</TH>
              </tr>
            </THead>
            <TBody>
              {openingStock.items.map((item) => (
                <TR key={item.id}>
                  <TD>
                    <p className="text-[13.5px] font-medium text-ink truncate">
                      {item.itemName}
                    </p>
                    <p className="text-xs text-ref text-ink-tertiary">{item.itemCode}</p>
                  </TD>
                  {lotEnabled && (
                    <TD className="tabular-nums text-ref">{item.lotCode || '—'}</TD>
                  )}
                  {lotEnabled && (
                    <TD className="tabular-nums text-ink-subtle whitespace-nowrap">
                      {item.expiryDate ? formatShortDate(item.expiryDate) : '—'}
                    </TD>
                  )}
                  <TD className="text-right tabular-nums font-medium text-success whitespace-nowrap">
                    +{formatQuantity(item.quantity)}
                  </TD>
                  <TD className="pl-4 text-xs text-ink-subtle uppercase whitespace-nowrap">
                    {item.unitOfMeasure}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>

        {openingStock.notes && (
          <div className="space-y-1 pt-2 border-t border-hairline/60">
            <span className="text-[12px] text-ink-tertiary">Notes</span>
            <p className="text-[13px] text-ink whitespace-pre-wrap">{openingStock.notes}</p>
          </div>
        )}
      </div>
    </Drawer>
  )
}
