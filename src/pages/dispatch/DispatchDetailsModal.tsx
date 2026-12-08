import { useEffect, useState } from 'react'
import { CheckCircle2, Download, Pencil, Trash2 } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentPreviewModal } from '../../components/ui/DocumentPreviewModal'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { dispatchService } from '../../services/dispatchService'
import { toDispatchOrderPreview } from '../../lib/documentPreviews'
import { confirmAction, toast } from '../../lib/feedback'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import type { DispatchOrder } from '../../types/dispatch'

export interface DispatchDetailsModalProps {
  isOpen: boolean
  dispatch: DispatchOrder | null
  onClose: () => void
  onEdit?: (dispatch: DispatchOrder) => void
  onDispatchUpdated?: () => void
}

export function DispatchDetailsModal({
  isOpen,
  dispatch,
  onClose,
  onEdit,
  onDispatchUpdated,
}: DispatchDetailsModalProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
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
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="tabular-nums text-xl font-semibold tracking-[-0.4px] text-ink">
                {dispatch.dispatchNumber}
              </h2>
              {dispatch.status === 'POSTED' ? (
                <Badge variant="success">Posted</Badge>
              ) : (
                <Badge variant="neutral">Draft</Badge>
              )}
            </div>
            <p className="mt-1 text-sm font-medium text-ink">
              {dispatch.customerName} · Sales order {dispatch.salesOrderNumber}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {dispatch.status === 'DRAFT' && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSubmitting}
                  className="text-destructive hover:text-destructive"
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

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isSubmitting}
              title="Preview Delivery Challan & Download PDF"
              onClick={() => setIsPreviewOpen(true)}
            >
              <Download className="h-3.5 w-3.5 text-ink-subtle" />
              Challan PDF
            </Button>

            <DrawerCloseButton onClick={onClose} />
          </div>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-md border border-hairline bg-surface-2 p-3.5">
          <div>
            <p className="text-xs font-medium text-ink-subtle">Dispatch date</p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-ink">
              {formatShortDate(dispatch.dispatchDate)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-ink-subtle">Sales order</p>
            <p className="mt-1 text-sm font-medium tabular-nums text-ink">
              {dispatch.salesOrderNumber}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-ink-subtle">Dispatch warehouse</p>
            <p className="mt-1 text-sm font-semibold text-ink truncate">
              {dispatch.dispatchWarehouseName}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-ink-subtle">Total dispatched</p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-ink">
              {formatQuantity(dispatch.totalQuantityDispatched)} items
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-md border border-hairline bg-surface-2 p-3.5 space-y-1">
            <p className="font-medium text-ink-subtle">Shipping address</p>
            <p className="text-ink whitespace-pre-wrap">
              {dispatch.shippingAddress || 'No shipping address specified.'}
            </p>
          </div>

          <div className="rounded-md border border-hairline bg-surface-2 p-3.5 space-y-1">
            <p className="font-medium text-ink-subtle">Transport details</p>
            {hasTransportDetails ? (
              <div className="space-y-0.5 text-ink">
                <p>
                  <span className="text-ink-subtle">Carrier:</span>{' '}
                  {dispatch.transporterName || '—'}
                </p>
                <p>
                  <span className="text-ink-subtle">Vehicle:</span>{' '}
                  <span className="tabular-nums">{dispatch.vehicleNumber || '—'}</span>
                </p>
                <p>
                  <span className="text-ink-subtle">LR / Ref:</span>{' '}
                  <span className="tabular-nums">{dispatch.transportReference || '—'}</span>
                </p>
                <p>
                  <span className="text-ink-subtle">Freight:</span>{' '}
                  <span className="tabular-nums">
                    {dispatch.freightAmount != null
                      ? formatMoney(dispatch.freightAmount, currency)
                      : '—'}
                  </span>
                </p>
              </div>
            ) : (
              <p className="text-ink-subtle">No carrier details recorded.</p>
            )}
          </div>
        </div>

        <section className="space-y-2.5">
          <h3 className="text-sm font-semibold text-ink">Dispatched items</h3>
          <Table tableClassName="table-fixed">
            <THead>
              <tr>
                <TH className="w-[36%]">Item</TH>
                <TH className="w-[12%] text-right">Ordered</TH>
                <TH className="w-[15%] text-right">Prev. dispatched</TH>
                <TH className="w-[14%] text-right">This dispatch</TH>
                <TH className="w-[13%] text-right">Remaining</TH>
                <TH className="w-[10%] pl-4">UOM</TH>
              </tr>
            </THead>
            <TBody>
              {dispatch.items.map((it) => (
                <TR key={it.id}>
                  <TD>
                    <p className="font-medium text-ink truncate">{it.itemName}</p>
                    <p className="text-ref text-ink-subtle">{it.itemCode}</p>
                  </TD>
                  <TD className="text-right tabular-nums text-ink-subtle">
                    {formatQuantity(it.orderedQuantity)}
                  </TD>
                  <TD className="text-right tabular-nums text-ink-subtle">
                    {formatQuantity(it.previouslyDispatchedQuantity)}
                  </TD>
                  <TD className="text-right tabular-nums font-medium text-success">
                    {formatQuantity(it.dispatchQuantity)}
                  </TD>
                  <TD className="text-right tabular-nums text-ink-subtle">
                    {formatQuantity(it.remainingQuantity)}
                  </TD>
                  <TD className="pl-4 text-xs text-ink-subtle uppercase">
                    {it.unitOfMeasure}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </section>

        {dispatch.notes && (
          <div className="rounded-md border border-hairline bg-surface-2 p-3.5">
            <p className="text-xs font-medium text-ink-subtle mb-1">Notes</p>
            <p className="text-sm text-ink whitespace-pre-wrap">{dispatch.notes}</p>
          </div>
        )}
      </div>

      <DocumentPreviewModal
        isOpen={isPreviewOpen}
        document={
          isPreviewOpen
            ? toDispatchOrderPreview(dispatch, organization?.name || 'Plaan')
            : null
        }
        onClose={() => setIsPreviewOpen(false)}
      />
    </Drawer>
  )
}
