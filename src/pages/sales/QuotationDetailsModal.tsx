import { useState } from 'react'
import { ArrowRight, CheckCircle2, CopyPlus, Download, FileText, Pencil, Send } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Drawer } from '../../components/ui/Drawer'
import { Table, TBody, TD, TH, THead, TR } from '../../components/ui/Table'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { salesService } from '../../services/salesService'
import type { Quotation, QuotationStatus } from '../../types/sales'

export interface QuotationDetailsModalProps {
  isOpen: boolean
  quotation: Quotation | null
  onClose: () => void
  onEdit?: (quote: Quotation) => void
  onUpdated: (nextActive?: Quotation) => void
  onConverted?: (salesOrderId: number) => void
}

const STATUS_VARIANT: Record<
  QuotationStatus,
  'neutral' | 'info' | 'warning' | 'success' | 'destructive'
> = {
  DRAFT: 'neutral',
  SENT: 'info',
  REVISED: 'warning',
  ACCEPTED: 'success',
  REJECTED: 'destructive',
  EXPIRED: 'neutral',
  CONVERTED: 'success',
}

export function QuotationDetailsModal({
  isOpen,
  quotation,
  onClose,
  onEdit,
  onUpdated,
  onConverted,
}: QuotationDetailsModalProps) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  if (!quotation) return null

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr(null)
    try {
      await fn()
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Action failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="md">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium uppercase tracking-[0.04em] text-ink-tertiary">
            <FileText className="h-3.5 w-3.5" />
            Quotation · Rev {quotation.revisionNumber}
          </span>
          <div className="flex items-center gap-1">
            {(quotation.status === 'DRAFT' || quotation.status === 'SENT') && onEdit && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onEdit(quotation)
                  onClose()
                }}
                disabled={busy}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                void salesService.downloadQuotationPdf(
                  quotation.id,
                  quotation.quoteNumber,
                  quotation.revisionNumber
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
              PDF
            </Button>
          </div>
        </div>

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-medium tracking-[-0.02em] text-ink tabular-nums">
              {quotation.quoteNumber}{' '}
              <span className="text-sm font-normal text-ink-subtle">
                Rev {quotation.revisionNumber}
              </span>
            </h2>
            <p className="text-sm text-ink-subtle mt-0.5">{quotation.customerName}</p>
          </div>
          <Badge variant={STATUS_VARIANT[quotation.status]}>{quotation.status}</Badge>
        </div>

        {err && <Alert variant="destructive">{err}</Alert>}

        <div className="flex flex-wrap items-center gap-2">
          {quotation.status === 'DRAFT' && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  const updated = await salesService.updateQuotationStatus(quotation.id, 'SENT')
                  toast.success(`Marked ${quotation.quoteNumber} as Sent`)
                  onUpdated(updated)
                })
              }
            >
              <Send className="h-3.5 w-3.5" />
              Mark sent
            </Button>
          )}
          {(quotation.status === 'DRAFT' || quotation.status === 'SENT') && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  const updated = await salesService.updateQuotationStatus(quotation.id, 'ACCEPTED')
                  toast.success(`Marked ${quotation.quoteNumber} as Accepted`)
                  onUpdated(updated)
                })
              }
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark accepted
            </Button>
          )}
          {quotation.status !== 'CONVERTED' && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  const rev = await salesService.reviseQuotation(quotation.id)
                  toast.success(`Created Rev ${rev.revisionNumber}`)
                  onUpdated(rev)
                })
              }
            >
              <CopyPlus className="h-3.5 w-3.5" />
              New revision
            </Button>
          )}
          {(quotation.status === 'DRAFT' ||
            quotation.status === 'SENT' ||
            quotation.status === 'ACCEPTED') && (
            <Button
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  const so = await salesService.convertQuotationToSalesOrder(quotation.id)
                  toast.success(`Converted to Sales Order ${so.orderNumber}`)
                  onUpdated()
                  onClose()
                  onConverted?.(so.id)
                })
              }
            >
              Convert to Sales Order
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-y border-hairline/70 py-3.5 text-[13px]">
          <div>
            <dt className="text-[12px] text-ink-tertiary">Quote date</dt>
            <dd className="mt-1 tabular-nums text-ink">{formatShortDate(quotation.quoteDate)}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-ink-tertiary">Valid until</dt>
            <dd className="mt-1 tabular-nums text-ink">
              {quotation.validUntil ? formatShortDate(quotation.validUntil) : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-ink-tertiary">Payment terms</dt>
            <dd className="mt-1 text-ink truncate">{quotation.paymentTerms || '—'}</dd>
          </div>
          {quotation.convertedSalesOrderNumber && (
            <div className="col-span-2 sm:col-span-3">
              <dt className="text-[12px] text-ink-tertiary">Converted Sales Order</dt>
              <dd className="mt-1 text-primary font-medium tabular-nums">
                {quotation.convertedSalesOrderNumber}
              </dd>
            </div>
          )}
        </dl>

        <Table variant="list" bare>
          <THead>
            <tr>
              <TH>Item</TH>
              <TH className="text-right">Qty</TH>
              <TH className="text-right">Rate</TH>
              <TH className="text-right">GST</TH>
              <TH className="text-right">Total</TH>
            </tr>
          </THead>
          <TBody>
            {quotation.items.map((it) => (
              <TR key={it.id}>
                <TD>
                  <p className="font-medium text-ink">{it.itemName}</p>
                  <p className="text-xs text-ink-tertiary tabular-nums">
                    {it.itemCode}
                    {it.hsnCode ? ` · HSN ${it.hsnCode}` : ''}
                  </p>
                </TD>
                <TD className="text-right tabular-nums text-ink-subtle">
                  {formatQuantity(it.quantity)} {it.unitOfMeasure}
                </TD>
                <TD className="text-right tabular-nums text-ink-subtle">
                  {formatMoney(it.unitPrice, quotation.currency)}
                </TD>
                <TD className="text-right tabular-nums text-ink-subtle">
                  {it.gstPercent}%
                </TD>
                <TD className="text-right tabular-nums font-medium text-ink">
                  {formatMoney(it.lineTotal, quotation.currency)}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>

        <div className="space-y-1.5 border-t border-hairline/70 pt-3 text-[13px]">
          <div className="flex justify-between text-ink-subtle">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatMoney(quotation.subtotal, quotation.currency)}</span>
          </div>
          <div className="flex justify-between text-ink-subtle">
            <span>GST / Tax</span>
            <span className="tabular-nums">{formatMoney(quotation.taxAmount, quotation.currency)}</span>
          </div>
          <div className="flex justify-between font-medium text-ink pt-1">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(quotation.totalAmount, quotation.currency)}</span>
          </div>
        </div>
      </div>
    </Drawer>
  )
}
