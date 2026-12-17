import { PackageCheck, Ban } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { formatQuantity, formatShortDate } from '../../lib/format'
import type { StockAdjustment, StockAdjustmentStatus } from '../../types/inventory'

const STATUS_BADGE: Record<StockAdjustmentStatus, { variant: BadgeVariant; label: string }> = {
  POSTED: { variant: 'success', label: 'Posted' },
  DRAFT: { variant: 'warning', label: 'Draft' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface StockAdjustmentDetailsModalProps {
  isOpen: boolean
  adjustment: StockAdjustment | null
  onClose: () => void
  onPost?: (id: number) => Promise<void>
  onCancel?: (id: number) => Promise<void>
}

export function StockAdjustmentDetailsModal({
  isOpen,
  adjustment,
  onClose,
  onPost,
  onCancel,
}: StockAdjustmentDetailsModalProps) {
  if (!isOpen || !adjustment) return null

  const badge = STATUS_BADGE[adjustment.status] ?? {
    variant: 'neutral',
    label: adjustment.status,
  }

  const positiveDiffs = adjustment.items.filter((it) => it.adjustmentQuantity > 0)
  const negativeDiffs = adjustment.items.filter((it) => it.adjustmentQuantity < 0)

  const totalPositiveQty = positiveDiffs.reduce((acc, it) => acc + it.adjustmentQuantity, 0)
  const totalNegativeQty = negativeDiffs.reduce(
    (acc, it) => acc + Math.abs(it.adjustmentQuantity),
    0
  )

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="lg">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary">Stock adjustment</span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[22px] font-normal tracking-tight text-ink tabular-nums">
              {adjustment.adjustmentNumber}
            </h2>
            <Badge variant={badge.variant} size="sm">
              {badge.label}
            </Badge>
          </div>
          {adjustment.status === 'DRAFT' && (onPost || onCancel) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {onPost && (
                <Button variant="primary" size="sm" onClick={() => onPost(adjustment.id)}>
                  <PackageCheck className="h-3.5 w-3.5" />
                  Post adjustment
                </Button>
              )}
              {onCancel && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onCancel(adjustment.id)}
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
              {adjustment.warehouseName}
              <span className="ml-1.5 text-xs tabular-nums text-ink-tertiary font-normal">
                {adjustment.warehouseCode}
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Adjustment date</span>
            <span className="text-ink tabular-nums">
              {formatShortDate(adjustment.adjustmentDate)}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Reason</span>
            <span className="font-medium text-ink text-right">{adjustment.reason}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Net adjustment</span>
            <span className="tabular-nums font-medium text-ink">
              +{formatQuantity(totalPositiveQty)} in · −{formatQuantity(totalNegativeQty)} out
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-[12.5px] font-medium text-ink-subtle">
            Adjusted items ({adjustment.items.length}) · {positiveDiffs.length} in /{' '}
            {negativeDiffs.length} out
          </h3>
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Item</TH>
                <TH className="text-right">System</TH>
                <TH className="text-right">Physical</TH>
                <TH className="text-right">Difference</TH>
                <TH className="pl-4">Movement</TH>
              </tr>
            </THead>
            <TBody>
              {adjustment.items.map((it) => (
                <TR key={it.id}>
                  <TD>
                    <p className="text-[13.5px] font-medium text-ink truncate">
                      {it.itemName}
                    </p>
                    <p className="text-xs text-ref text-ink-tertiary">{it.itemCode}</p>
                  </TD>
                  <TD className="text-right text-xs tabular-nums text-ink-subtle whitespace-nowrap">
                    {formatQuantity(it.systemQuantity)} {it.unitOfMeasure}
                  </TD>
                  <TD className="text-right text-xs tabular-nums font-medium text-ink whitespace-nowrap">
                    {formatQuantity(it.physicalQuantity)} {it.unitOfMeasure}
                  </TD>
                  <TD className="text-right text-xs tabular-nums font-medium whitespace-nowrap">
                    {it.adjustmentQuantity > 0 ? (
                      <span className="text-success">
                        +{formatQuantity(it.adjustmentQuantity)}
                      </span>
                    ) : it.adjustmentQuantity < 0 ? (
                      <span className="text-destructive">
                        {formatQuantity(it.adjustmentQuantity)}
                      </span>
                    ) : (
                      <span className="text-ink-subtle">0</span>
                    )}
                  </TD>
                  <TD className="pl-4">
                    {it.adjustmentQuantity > 0 ? (
                      <Badge variant="success" size="sm">In</Badge>
                    ) : it.adjustmentQuantity < 0 ? (
                      <Badge variant="destructive" size="sm">Out</Badge>
                    ) : (
                      <Badge variant="neutral" size="sm">No diff</Badge>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>

        {adjustment.notes && (
          <div className="space-y-1 pt-2 border-t border-hairline/60">
            <span className="text-[12px] text-ink-tertiary">Notes</span>
            <p className="text-[13px] text-ink whitespace-pre-wrap">{adjustment.notes}</p>
          </div>
        )}
      </div>
    </Drawer>
  )
}
