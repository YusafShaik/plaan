import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, GitBranch, PackageSearch, Search } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Input, SearchInput } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
} from '../../components/ui/Table'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { traceabilityService } from '../../services/traceabilityService'
import type {
  BackwardTraceResponse,
  ForwardTraceResponse,
  StockSerial,
  StockSerialStatus,
} from '../../types/traceability'

type TraceView = 'backward' | 'forward' | 'registry'

const SERIAL_BADGE: Record<StockSerialStatus, BadgeVariant> = {
  IN_STOCK: 'success',
  CONSUMED: 'info',
  DISPATCHED: 'neutral',
  SCRAPPED: 'destructive',
  RETURNED: 'warning',
}

export function TraceabilityPage() {
  const [view, setView] = useState<TraceView>('backward')
  const [queryText, setQueryText] = useState('')
  const [backward, setBackward] = useState<BackwardTraceResponse | null>(null)
  const [forward, setForward] = useState<ForwardTraceResponse | null>(null)
  const [serials, setSerials] = useState<StockSerial[]>([])
  const [statusFilter, setStatusFilter] = useState<StockSerialStatus | ''>('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    traceabilityService
      .listSerials(statusFilter ? { status: statusFilter } : undefined)
      .then(setSerials)
      .catch(console.error)
  }, [statusFilter])

  const handleRunTrace = async (e: FormEvent) => {
    e.preventDefault()
    if (!queryText.trim()) return
    setError(null)
    setIsLoading(true)
    try {
      if (view === 'backward') {
        setForward(null)
        setBackward(await traceabilityService.backwardTrace(queryText.trim()))
      } else if (view === 'forward') {
        setBackward(null)
        const val = queryText.trim()
        setForward(
          await traceabilityService.forwardTrace(
            val.toUpperCase().includes('SN') ? { serialNumber: val } : { lotCode: val }
          )
        )
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Trace lookup failed.')
      setBackward(null)
      setForward(null)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <ListPageShell
      toolbar={
        <>
          <FilterToolbar
            label="Mode"
            options={[
              { id: 'backward', label: 'Backward trace (FG serial)' },
              { id: 'forward', label: 'Forward recall (Supplier lot)' },
              { id: 'registry', label: 'Serial registry' },
            ]}
            value={view}
            onChange={(v) => {
              setView(v as TraceView)
              setError(null)
            }}
          />
          {view !== 'registry' ? (
            <form onSubmit={handleRunTrace} className="flex items-center gap-2 ml-auto">
              <Input
                dense
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={
                  view === 'backward'
                    ? 'Enter FG serial (e.g. FG-SN-0001)'
                    : 'Enter supplier lot code (e.g. LOT-101)'
                }
                className="w-72"
              />
              <Button type="submit" variant="primary" size="sm" isLoading={isLoading}>
                <Search className="h-3.5 w-3.5" />
                Trace
              </Button>
            </form>
          ) : (
            <div className="flex items-center gap-2 ml-auto">
              <SearchInput
                value={queryText}
                onChange={setQueryText}
                placeholder="Filter serial, item, lot"
                className="w-60"
              />
              <FilterToolbar
                label="Status"
                options={[
                  { id: '', label: 'All' },
                  { id: 'IN_STOCK', label: 'In stock' },
                  { id: 'CONSUMED', label: 'Consumed' },
                  { id: 'DISPATCHED', label: 'Dispatched' },
                ]}
                value={statusFilter}
                onChange={(s) => setStatusFilter(s as StockSerialStatus | '')}
              />
            </div>
          )}
        </>
      }
      metrics={
        <SummaryStrip
          items={[
            { label: 'Tracked serials', value: serials.length },
            {
              label: 'In stock',
              value: serials.filter((s) => s.status === 'IN_STOCK').length,
              tone: 'success',
            },
            {
              label: 'Dispatched to customers',
              value: serials.filter((s) => s.status === 'DISPATCHED').length,
            },
          ]}
        />
      }
    >
      {error && (
        <div className="mb-4">
          <Alert variant="destructive">{error}</Alert>
        </div>
      )}

      {view === 'backward' && (
        <div className="space-y-4">
          {!backward ? (
            <div className="rounded-lg border border-hairline bg-surface-1 py-12 text-center text-sm text-ink-tertiary">
              <GitBranch className="h-6 w-6 mx-auto mb-2 stroke-[1.5]" />
              Enter a Finished Goods serial number to inspect its complete component bill of genealogy.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border border-hairline bg-surface-1 p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
                <div>
                  <span className="text-xs text-ink-tertiary block">Finished good serial</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {backward.finishedGoodSerial.serialNumber}
                  </span>
                  <span className="block text-xs text-ink-subtle">
                    {backward.finishedGoodSerial.itemName} ({backward.finishedGoodSerial.itemCode})
                  </span>
                </div>
                <div>
                  <span className="text-xs text-ink-tertiary block">Manufactured via</span>
                  <span className="font-medium text-ink">
                    {backward.sourceMoNumber || backward.finishedGoodSerial.sourceGrnNumber || '—'}
                  </span>
                  {backward.sourceMoDate && (
                    <span className="block text-xs text-ink-subtle">
                      {formatShortDate(backward.sourceMoDate)}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-xs text-ink-tertiary block">Shipped / Status</span>
                  <span className="font-medium text-ink">
                    {backward.customerName
                      ? `${backward.customerName} (${backward.dispatchNumber})`
                      : backward.finishedGoodSerial.status}
                  </span>
                </div>
              </div>

              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Component</TH>
                    <TH>Serial / Lot used</TH>
                    <TH className="text-right">Qty used</TH>
                    <TH>Origin GRN</TH>
                    <TH>Supplier</TH>
                  </tr>
                </THead>
                <TBody>
                  {backward.components.map((c, idx) => (
                    <TR key={`${c.componentItemId}-${idx}`}>
                      <TD>
                        <span className="text-ink font-medium">{c.componentItemName}</span>
                        <span className="block text-xs text-ink-tertiary tabular-nums">
                          {c.componentItemCode}
                        </span>
                      </TD>
                      <TD className="tabular-nums text-xs">
                        {c.componentSerialNumber || c.componentLotCode || 'Unlotted'}
                      </TD>
                      <TD className="text-right tabular-nums">{formatQuantity(c.quantityUsed)}</TD>
                      <TD className="tabular-nums text-xs">{c.sourceGrnNumber || '—'}</TD>
                      <TD className="text-ink-subtle">{c.supplierName || '—'}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {view === 'forward' && (
        <div className="space-y-4">
          {!forward ? (
            <div className="rounded-lg border border-hairline bg-surface-1 py-12 text-center text-sm text-ink-tertiary">
              <PackageSearch className="h-6 w-6 mx-auto mb-2 stroke-[1.5]" />
              Enter a Supplier Lot code (or Serial) to run instant Forward Recall across MOs and Customers.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px]">
              <div className="rounded-lg border border-hairline bg-surface-1 p-4 space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-tertiary">
                  1. Origin Receipts ({forward.originReceipts.length})
                </h4>
                {forward.originReceipts.map((o, i) => (
                  <div key={i} className="border-t border-hairline/50 pt-2">
                    <p className="font-medium text-ink">
                      {o.grnNumber} · {o.supplierName}
                    </p>
                    <p className="text-xs text-ink-subtle">
                      {o.itemName} · Lot {o.lotCode}
                    </p>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border border-hairline bg-surface-1 p-4 space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-tertiary">
                  2. Production Orders &amp; Serials ({forward.finishedGoodSerials.length})
                </h4>
                {forward.productionOrders.map((mo) => (
                  <div key={mo.productionOrderId} className="border-t border-hairline/50 pt-2">
                    <p className="font-medium text-ink">
                      {mo.orderNumber} · {mo.productName}
                    </p>
                  </div>
                ))}
                <div className="flex flex-wrap gap-1 pt-1">
                  {forward.finishedGoodSerials.map((s) => (
                    <Badge key={s.serialId} variant={SERIAL_BADGE[s.status]} size="sm">
                      {s.serialNumber}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-hairline bg-surface-1 p-4 space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-tertiary">
                  3. Customer Dispatches ({forward.dispatches.length})
                </h4>
                {forward.dispatches.map((d) => (
                  <div key={d.dispatchId} className="border-t border-hairline/50 pt-2">
                    <p className="font-medium text-ink flex items-center gap-1">
                      {d.dispatchNumber} <ArrowRight className="h-3 w-3" /> {d.customerName}
                    </p>
                    <p className="text-xs text-ink-subtle tabular-nums">
                      Serials: {d.serialNumbers.join(', ')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {view === 'registry' && (
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH>Serial #</TH>
              <TH>Item</TH>
              <TH>Lot</TH>
              <TH>Origin</TH>
              <TH>Consumed / Shipped</TH>
              <TH>Status</TH>
            </tr>
          </THead>
          <TBody>
            {serials.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={6} className="p-0">
                  <TableEmptyState
                    icon={<GitBranch className="h-5 w-5" />}
                    title="No tracked serials yet"
                    description="Enable Serial tracking on an Item, then receive or manufacture units to start tracing."
                  />
                </TD>
              </TR>
            ) : (
              serials
                .filter((s) => {
                  if (!queryText.trim()) return true
                  const q = queryText.trim().toLowerCase()
                  return (
                    s.serialNumber.toLowerCase().includes(q) ||
                    s.itemName.toLowerCase().includes(q) ||
                    (s.lotCode ?? '').toLowerCase().includes(q)
                  )
                })
                .map((s) => (
                  <TR
                    key={s.id}
                    clickable
                    onClick={() => {
                      setQueryText(s.serialNumber)
                      setView('backward')
                    }}
                  >
                    <TD className="font-medium text-ink tabular-nums">{s.serialNumber}</TD>
                    <TD>
                      <span className="text-ink">{s.itemName}</span>
                      <span className="block text-xs text-ink-tertiary tabular-nums">
                        {s.itemCode}
                      </span>
                    </TD>
                    <TD className="tabular-nums text-xs text-ink-subtle">{s.lotCode || '—'}</TD>
                    <TD className="tabular-nums text-xs text-ink-subtle">
                      {s.sourceMoNumber || s.sourceGrnNumber || '—'}
                    </TD>
                    <TD className="text-xs text-ink-subtle">
                      {s.customerName
                        ? `${s.customerName} (${s.dispatchNumber})`
                        : s.consumedMoNumber || '—'}
                    </TD>
                    <TD>
                      <Badge variant={SERIAL_BADGE[s.status]} size="sm">
                        {s.status}
                      </Badge>
                    </TD>
                  </TR>
                ))
            )}
          </TBody>
        </Table>
      )}
    </ListPageShell>
  )
}
