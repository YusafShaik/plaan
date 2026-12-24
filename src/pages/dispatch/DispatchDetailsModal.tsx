import { useEffect, useState } from 'react'
import { CheckCircle2, Download, Pencil, Trash2 } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { dispatchService } from '../../services/dispatchService'
import { confirmAction, toast } from '../../lib/feedback'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import type { DispatchOrder } from '../../types/dispatch'

export interface DispatchDetailsModalProps {
  isOpen: boolean
  dispatch: DispatchOrder | null
  onClose: () => void
  onEdit?: (dispatch: DispatchOrder) => void
  onDownloadPdf?: (dispatchId: number, dispatchNumber: string) => Promise<void>
  onDispatchUpdated?: () => void
}

export function DispatchDetailsModal({
  isOpen,
  dispatch,
  onClose,
  onEdit,
  onDownloadPdf,
  onDispatchUpdated,
}: DispatchDetailsModalProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.resolve().then(() => {
      setError(null)
    })
  }, [isOpen, dispatch?.id])

  if (!isOpen || !dispatch) return null

  const hasTransportDetails = Boolean(
    dispatch.transporterName ||
      dispatch.vehicleNumber ||
      dispatch.transportReference ||
      dispatch.freightAmount != null
  )

  const handlePost = async () => {
    setIsSubmitting(true)
    setError(null)
    try {
      await dispatchService.postDispatchOrder(dispatch.id)
      toast.success(`Dispatch ${dispatch.dispatchNumber} posted`)
      onDispatchUpdated?.()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to post dispatch.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDownloadPdf = async () => {
    setIsSubmitting(true)
    try {
      if (onDownloadPdf) {
        await onDownloadPdf(dispatch.id, dispatch.dispatchNumber)
      } else {
        await dispatchService.downloadDispatchOrderPdf(dispatch.id, dispatch.dispatchNumber)
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to download PDF')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    const ok = await confirmAction({
      title: `Delete draft dispatch ${dispatch.dispatchNumber}?`,
      description: 'This draft dispatch order will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return

    setIsSubmitting(true)
    setError(null)
    try {
      await dispatchService.deleteDispatchOrder(dispatch.id)
      toast.success(`Draft dispatch ${dispatch.dispatchNumber} deleted`)
      onDispatchUpdated?.()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete dispatch.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="lg">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary">Dispatch order</span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="tabular-nums text-[22px] font-normal tracking-tight text-ink">
              {dispatch.dispatchNumber}
            </h2>
            {dispatch.status === 'POSTED' ? (
              <Badge variant="success" size="sm">Posted</Badge>
            ) : (
              <Badge variant="neutral" size="sm">Draft</Badge>
            )}
          </div>
          <p className="text-sm text-ink-subtle">
            <span className="font-medium text-ink">{dispatch.customerName}</span>
            {' · '}Sales order {dispatch.salesOrderNumber}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {dispatch.status === 'DRAFT' && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSubmitting}
                  className="text-destructive hover:bg-destructive-soft"
                  onClick={() => void handleDelete()}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
                {onEdit && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => {
                      onEdit(dispatch)
                      onClose()
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                )}
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => void handlePost()}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isSubmitting ? 'Posting...' : 'Post dispatch'}
                </Button>
              </>
            )}

            {dispatch.status === 'POSTED' && !dispatch.ewayBillNumber && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSubmitting}
                onClick={async () => {
                  setIsSubmitting(true)
                  setError(null)
                  try {
                    await dispatchService.generateEwayBill(dispatch.id, {
                      transporterId: dispatch.transporterId ?? undefined,
                      vehicleNumber: dispatch.vehicleNumber ?? undefined,
                    })
                    toast.success(`e-Way Bill generated for ${dispatch.dispatchNumber}`)
                    onDispatchUpdated?.()
                  } catch (err: unknown) {
                    setError(err instanceof Error ? err.message : 'Failed to generate e-Way Bill.')
                  } finally {
                    setIsSubmitting(false)
                  }
                }}
              >
                Generate e-Way Bill
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isSubmitting}
              title="Download Delivery Challan PDF"
              onClick={handleDownloadPdf}
            >
              <Download className="h-3.5 w-3.5 text-ink-subtle" />
              Challan PDF
            </Button>
          </div>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px]">
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Dispatch date</span>
            <span className="tabular-nums text-ink">{formatShortDate(dispatch.dispatchDate)}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Dispatch warehouse</span>
            <span className="font-medium text-ink">{dispatch.dispatchWarehouseName}</span>
          </div>
          {dispatch.ewayBillNumber && (
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">e-Way Bill</span>
              <span className="font-mono text-[12px] text-ink">
                {dispatch.ewayBillNumber}
                {dispatch.ewayBillValidUntil ? ` · Valid until ${formatShortDate(dispatch.ewayBillValidUntil)}` : ''}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Total dispatched</span>
            <span className="font-medium tabular-nums text-ink">
              {formatQuantity(dispatch.totalQuantityDispatched)} items
            </span>
          </div>
          {dispatch.shippingAddress && (
            <div className="flex items-start justify-between py-2.5 gap-4">
              <span className="text-ink-subtle shrink-0">Shipping address</span>
              <span className="text-ink text-right whitespace-pre-wrap">
                {dispatch.shippingAddress}
              </span>
            </div>
          )}
          {hasTransportDetails && (
            <div className="flex items-start justify-between py-2.5 gap-4">
              <span className="text-ink-subtle shrink-0">Transport</span>
              <span className="text-ink text-right">
                {[
                  dispatch.transporterName,
                  dispatch.vehicleNumber,
                  dispatch.transportReference && `LR ${dispatch.transportReference}`,
                  dispatch.freightAmount != null &&
                    `Freight ${formatMoney(dispatch.freightAmount, currency)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          )}
        </div>

        <section className="space-y-2.5">
          <h3 className="text-[12.5px] font-medium text-ink-subtle">Dispatched items</h3>
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Item</TH>
                <TH className="text-right">Ordered</TH>
                <TH className="text-right">Prev. dispatched</TH>
                <TH className="text-right">This dispatch</TH>
                <TH className="text-right">Remaining</TH>
                <TH className="pl-4">UOM</TH>
              </tr>
            </THead>
            <TBody>
              {dispatch.items.map((it) => (
                <TR key={it.id}>
                  <TD>
                    <p className="font-medium text-ink truncate">{it.itemName}</p>
                    <p className="text-xs text-ref text-ink-tertiary">{it.itemCode}</p>
                  </TD>
                  <TD className="text-right text-xs tabular-nums text-ink-subtle whitespace-nowrap">
                    {formatQuantity(it.orderedQuantity)}
                  </TD>
                  <TD className="text-right text-xs tabular-nums text-ink-subtle whitespace-nowrap">
                    {formatQuantity(it.previouslyDispatchedQuantity)}
                  </TD>
                  <TD className="text-right text-xs tabular-nums font-medium text-success whitespace-nowrap">
                    {formatQuantity(it.dispatchQuantity)}
                  </TD>
                  <TD className="text-right text-xs tabular-nums text-ink-subtle whitespace-nowrap">
                    {formatQuantity(it.remainingQuantity)}
                  </TD>
                  <TD className="pl-4 text-xs text-ink-subtle uppercase whitespace-nowrap">
                    {it.unitOfMeasure}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </section>

        {dispatch.notes && (
          <div className="space-y-1 pt-2 border-t border-hairline/60">
            <p className="text-[12px] text-ink-tertiary">Notes</p>
            <p className="text-[13px] text-ink whitespace-pre-wrap">{dispatch.notes}</p>
          </div>
        )}
      </div>
    </Drawer>
  )
}
