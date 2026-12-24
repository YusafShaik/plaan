import { useEffect, useState } from 'react'
import { FileText, Pencil, Trash2 } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { masterDataService } from '../../services/masterDataService'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
import type { PriceList } from '../../types/masterData'

export interface PriceListDetailsDrawerProps {
  priceList: PriceList | null
  refreshKey?: number
  onClose: () => void
  onEdit: (priceList: PriceList) => void
  onDelete: (priceList: PriceList) => void
}

export function PriceListDetailsDrawer({
  priceList,
  refreshKey = 0,
  onClose,
  onEdit,
  onDelete,
}: PriceListDetailsDrawerProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'
  const [detail, setDetail] = useState<PriceList | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (!priceList) return
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setDetail(priceList)
      setIsLoading(true)
    })
    masterDataService
      .getPriceListById(priceList.id)
      .then((res) => {
        if (active) setDetail(res)
      })
      .catch((err) => {
        console.error('Failed to load price list details', err)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [priceList, refreshKey])

  if (!priceList) return null

  const current = detail && detail.id === priceList.id ? detail : priceList

  return (
    <Drawer isOpen onClose={onClose} width="md">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary tabular-nums">{current.code}</span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[22px] font-normal tracking-tight text-ink truncate">{current.name}</h2>
          <Badge variant={current.active ? 'success' : 'neutral'} size="sm">
            {current.active ? 'Active' : 'Inactive'}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 py-2 border-y border-hairline/60">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onDelete(current)}
          >
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
            Delete
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => onEdit(current)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        </div>

        <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-b border-hairline/70 pb-4 text-xs">
          <div className="col-span-2">
            <dt className="text-ink-tertiary">Notes</dt>
            <dd className="mt-1 text-ink flex items-start gap-1.5">
              <FileText className="h-3.5 w-3.5 text-ink-subtle shrink-0 mt-0.5" />
              <span className="whitespace-pre-wrap">{current.notes || '—'}</span>
            </dd>
          </div>
          <div className="border-t border-hairline/60 pt-3">
            <dt className="text-ink-tertiary">Created</dt>
            <dd className="mt-1 text-ink tabular-nums">{formatShortDate(current.createdAt)}</dd>
          </div>
          <div className="border-t border-hairline/60 pt-3">
            <dt className="text-ink-tertiary">Last updated</dt>
            <dd className="mt-1 text-ink tabular-nums">{formatShortDate(current.updatedAt)}</dd>
          </div>
        </dl>

        <div className="space-y-2">
          <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
            Item prices ({current.items?.length ?? current.itemsCount})
          </h3>

          {isLoading && (!current.items || current.items.length === 0) ? (
            <p className="py-6 text-xs text-ink-subtle text-center">Loading item prices…</p>
          ) : !current.items || current.items.length === 0 ? (
            <p className="py-6 text-xs text-ink-subtle text-center">No items in this price list.</p>
          ) : (
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>Item</TH>
                  <TH className="text-right">Unit price</TH>
                </tr>
              </THead>
              <TBody>
                {current.items.map((item) => (
                  <TR key={item.id}>
                    <TD>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-ref text-ink-subtle shrink-0">{item.itemCode}</span>
                        <span className="text-ink truncate">{item.itemName}</span>
                      </div>
                    </TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(item.unitPrice, currency)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>
      </div>
    </Drawer>
  )
}
