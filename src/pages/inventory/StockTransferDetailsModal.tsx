import { PackageCheck, Ban } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { formatQuantity, formatShortDate } from '../../lib/format'
import type { StockTransfer, StockTransferStatus } from '../../types/inventory'

const STATUS_BADGE: Record<StockTransferStatus, { variant: BadgeVariant; label: string }> = {
  POSTED: { variant: 'success', label: 'Posted' },
  DRAFT: { variant: 'warning', label: 'Draft' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface StockTransferDetailsModalProps {
  isOpen: boolean
  transfer: StockTransfer | null
  onClose: () => void
  onPost?: (id: number) => Promise<void>
  onCancel?: (id: number) => Promise<void>
}

export function StockTransferDetailsModal({
  isOpen,
  transfer,
  onClose,
  onPost,
  onCancel,
}: StockTransferDetailsModalProps) {
  if (!isOpen || !transfer) return null

  const badge = STATUS_BADGE[transfer.status] ?? {
    variant: 'neutral',
    label: transfer.status,
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="md">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary">Stock transfer</span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[22px] font-normal tracking-tight text-ink tabular-nums">
              {transfer.transferNumber}
            </h2>
            <Badge variant={badge.variant} size="sm">
              {badge.label}
            </Badge>
          </div>
          {transfer.status === 'DRAFT' && (onPost || onCancel) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {onPost && (
                <Button variant="primary" size="sm" onClick={() => onPost(transfer.id)}>
                  <PackageCheck className="h-3.5 w-3.5" />
                  Post transfer
                </Button>
              )}
              {onCancel && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onCancel(transfer.id)}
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
            <span className="text-ink-subtle">From warehouse</span>
            <span className="font-medium text-ink text-right">
              {transfer.fromWarehouseName}
              <span className="ml-1.5 text-xs tabular-nums text-ink-tertiary font-normal">
                {transfer.fromWarehouseCode}
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">To warehouse</span>
            <span className="font-medium text-ink text-right">
              {transfer.toWarehouseName}
              <span className="ml-1.5 text-xs tabular-nums text-ink-tertiary font-normal">
                {transfer.toWarehouseCode}
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Transfer date</span>
            <span className="text-ink tabular-nums">{formatShortDate(transfer.transferDate)}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Total quantity</span>
            <span className="text-ink tabular-nums font-medium">
              {formatQuantity(transfer.totalQuantity)} units ({transfer.totalItems}{' '}
              {transfer.totalItems === 1 ? 'item' : 'items'})
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-[12.5px] font-medium text-ink-subtle">
            Transferred items ({transfer.items.length})
          </h3>

          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Item</TH>
                <TH className="text-right">Transfer qty</TH>
                <TH className="pl-4">UOM</TH>
              </tr>
            </THead>
            <TBody>
              {transfer.items.map((item) => (
                <TR key={item.id}>
                  <TD>
                    <p className="text-[13.5px] font-medium text-ink truncate">
                      {item.itemName}
                    </p>
                    <p className="text-xs text-ref text-ink-tertiary">{item.itemCode}</p>
                  </TD>
                  <TD className="text-right tabular-nums font-medium text-ink whitespace-nowrap">
                    {formatQuantity(item.transferQuantity)}
                  </TD>
                  <TD className="pl-4 text-xs text-ink-subtle uppercase whitespace-nowrap">
                    {item.unitOfMeasure}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>

        {transfer.notes && (
          <div className="space-y-1 pt-2 border-t border-hairline/60">
            <span className="text-[12px] text-ink-tertiary">Notes</span>
            <p className="text-[13px] text-ink whitespace-pre-wrap">{transfer.notes}</p>
          </div>
        )}
      </div>
    </Drawer>
  )
}
