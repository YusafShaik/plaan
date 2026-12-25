import { Table, THead, TBody, TR, TH, TD, RefCode } from '../../components/ui/Table'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import type { PurchaseInvoiceItem, SalesInvoiceItem } from '../../types/finance'

export function InvoiceRecordItems({ items, currency }: {
  items: Array<PurchaseInvoiceItem | SalesInvoiceItem>
  currency?: string | null
}) {
  if (items.length === 0) return <p className="text-sm text-ink-subtle">No line items recorded.</p>

  return (
    <Table aria-label="Invoice line items" tableClassName="table-fixed [&_:is(th,td)]:px-1.5">
      <THead>
        <tr>
          <TH className="w-1/2">Item</TH>
          <TH className="w-1/5 text-right">Quantity</TH>
          <TH className="w-[30%] text-right">Amount</TH>
        </tr>
      </THead>
      <TBody>
        {items.map((item) => (
          <TR key={item.id}>
            <TD className="align-top">
              <p className="font-medium [overflow-wrap:anywhere]">{item.itemName}</p>
              <p className="mt-0.5 text-xs text-ink-subtle [overflow-wrap:anywhere]">
                {item.itemCode}
                {item.hsnCode && ` · HSN ${item.hsnCode}`}
                {item.gstPercent ? ` · ${item.gstPercent}% GST` : ''}
                {item.discountAmount ? ` · Discount ${formatMoney(item.discountAmount, currency, 2)}` : ''}
              </p>
            </TD>
            <TD className="text-right align-top tabular-nums">
              {formatQuantity(item.quantity)}
              <p className="text-xs text-ink-subtle [overflow-wrap:anywhere]">{item.unitOfMeasure}</p>
            </TD>
            <TD className="text-right align-top font-medium tabular-nums [overflow-wrap:anywhere]">
              {formatMoney(item.lineTotal ?? item.lineAmount, currency, 2)}
              <p className="mt-0.5 text-xs font-normal text-ink-subtle">{formatMoney(item.unitPrice, currency, 2)} each</p>
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  )
}

interface InvoiceActivityEntry {
  id: number
  reference: string
  date: string
  method?: string
  amount: number
}

export function InvoiceRecordActivity({ entries, currency, emptyMessage }: {
  entries: InvoiceActivityEntry[]
  currency?: string | null
  emptyMessage: string
}) {
  if (entries.length === 0) return <p className="text-sm text-ink-subtle">{emptyMessage}</p>

  return (
    <ul className="divide-y divide-hairline border-y border-hairline">
      {entries.map(({ id, reference, date, method, amount }) => (
        <li key={id} className="flex items-start justify-between gap-3 py-3 text-sm">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <RefCode className="font-medium text-ink">{reference}</RefCode>
            <p className="mt-0.5 text-xs text-ink-subtle">{formatShortDate(date)}{method && ` · ${method}`}</p>
          </div>
          <span className="max-w-[45%] text-right font-medium tabular-nums [overflow-wrap:anywhere]">{formatMoney(amount, currency, 2)}</span>
        </li>
      ))}
    </ul>
  )
}
