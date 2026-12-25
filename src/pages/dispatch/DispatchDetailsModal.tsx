import { useEffect, useState } from 'react'
import { CheckCircle2, Download, Pencil, Trash2 } from 'lucide-react'
import { Drawer, DrawerIconButton } from '../../components/ui/Drawer'
import { RecordFacts, RecordHero } from '../../components/ui/RecordDetails'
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
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      width="lg"
      recordKey={dispatch.id}
      title={`Dispatch order · ${dispatch.dispatchNumber}`}
      headerActions={
        <DrawerIconButton onClick={handleDownloadPdf} disabled={isSubmitting} title="Download delivery challan PDF" aria-label="Download delivery challan PDF">
          <Download aria-hidden className="size-4" />
        </DrawerIconButton>
      }
    >
      <div className="space-y-4">
        <div className="space-y-3">
          <RecordHero
            title={dispatch.customerName}
            secondary={`Sales order ${dispatch.salesOrderNumber}`}
            status={<Badge variant={dispatch.status === 'POSTED' ? 'success' : 'neutral'} size="sm">
              {dispatch.status === 'POSTED' ? 'Posted' : 'Draft'}
            </Badge>}
          />
          <RecordFacts emphasized items={[
            { label: 'Dispatch date', value: formatShortDate(dispatch.dispatchDate) },
            { label: 'Dispatch warehouse', value: dispatch.dispatchWarehouseName },
            { label: 'Total dispatched', value: formatQuantity(dispatch.totalQuantityDispatched) },
          ]} />

          <div className="flex flex-wrap items-center gap-2 pt-1 empty:hidden">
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

          </div>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px] empty:hidden">
          {dispatch.ewayBillNumber && (
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">e-Way Bill</span>
              <span className="font-mono text-[12px] text-ink">
                {dispatch.ewayBillNumber}
                {dispatch.ewayBillValidUntil ? ` · Valid until ${formatShortDate(dispatch.ewayBillValidUntil)}` : ''}
              </span>
            </div>
          )}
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
          <Table variant="list" bare aria-label="Dispatched items" tableClassName="table-fixed [&_:is(th,td)]:[overflow-wrap:anywhere] max-sm:[&_:is(th,td)]:px-1">
            <THead>
              <tr>
                <TH className="w-[32%]">Item</TH>
                <TH className="text-right">Ordered</TH>
                <TH className="text-right" aria-label="Previously dispatched">Prior</TH>
                <TH className="text-right">This dispatch</TH>
                <TH className="text-right" aria-label="Remaining quantity">
                  <span className="sm:hidden">To ship</span>
                  <span className="max-sm:hidden">Remaining</span>
                </TH>
              </tr>
            </THead>
            <TBody>
              {dispatch.items.map((it) => (
                <TR key={it.id}>
                  <TD>
                    <p className="font-medium text-ink">{it.itemName}</p>
                    <p className="text-xs text-ref text-ink-tertiary">{it.itemCode} · {it.unitOfMeasure}</p>
                  </TD>
                  <TD className="text-right text-xs tabular-nums text-ink-subtle">
                    {formatQuantity(it.orderedQuantity)}
                  </TD>
                  <TD className="text-right text-xs tabular-nums text-ink-subtle">
                    {formatQuantity(it.previouslyDispatchedQuantity)}
                  </TD>
                  <TD className="text-right text-xs tabular-nums font-medium text-success">
                    {formatQuantity(it.dispatchQuantity)}
                  </TD>
                  <TD className="text-right text-xs tabular-nums text-ink-subtle">
                    {formatQuantity(it.remainingQuantity)}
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
