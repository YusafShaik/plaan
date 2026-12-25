import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { ReportPageLayout, ReportSummaryCards } from './ReportPageLayout'
import { useReportQuery } from './useReportQuery'
import { DateField } from '../../components/ui/DateField'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { Table, THead, TBody, TR, TH, TD, RefLink, TablePagination } from '../../components/ui/Table'
import { SalesOrderDetailsModal } from '../sales/SalesOrderDetailsModal'
import { masterDataService } from '../../services/masterDataService'
import { salesService } from '../../services/salesService'
import { reportsService } from '../../services/reportsService'
import { useAuth } from '../../hooks/useAuth'
import type { SalesOrder } from '../../types/sales'
import type {
  DeliveryScheduleStatus,
  PendingDispatchRow,
  PendingDispatchStockFilter,
} from '../../types/reports'
import type { Customer, Item, Warehouse } from '../../types/masterData'

export interface PendingDispatchesReportProps {
  onBack: () => void
}

type DeliveryFilter = 'all' | DeliveryScheduleStatus
type StockFilter = '' | PendingDispatchStockFilter

function formatMoney(amount: number, currency: string) {
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '₹'
  return `${symbol}${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

function formatQty(value: number) {
  return value.toLocaleString('en-IN', {
    maximumFractionDigits: 3,
  })
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value + (value.length === 10 ? 'T00:00:00' : ''))
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function deliveryBadge(status: DeliveryScheduleStatus) {
  if (status === 'OVERDUE') return <Badge variant="destructive">Overdue</Badge>
  if (status === 'DUE_TODAY') return <Badge variant="warning">Due Today</Badge>
  if (status === 'UPCOMING') return <Badge variant="neutral">Upcoming</Badge>
  return <Badge variant="neutral">Not Scheduled</Badge>
}

export function PendingDispatchesReport({ onBack }: PendingDispatchesReportProps) {
  const { organization } = useAuth()
  const [customerId, setCustomerId] = useState<number | ''>('')
  const [itemId, setItemId] = useState<number | ''>('')
  const [warehouseId, setWarehouseId] = useState<number | ''>('')
  const [deliveryStatus, setDeliveryStatus] = useState<DeliveryFilter>('all')
  const [expectedFrom, setExpectedFrom] = useState('')
  const [expectedTo, setExpectedTo] = useState('')
  const [stockAvailability, setStockAvailability] = useState<StockFilter>('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  const [customers, setCustomers] = useState<Customer[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [isExporting, setIsExporting] = useState(false)

  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  useEffect(() => {
    Promise.all([
      masterDataService.getCustomers({ size: 200 }),
      masterDataService.getItems({ size: 200 }),
      masterDataService.getWarehouses({ size: 200 }),
    ])
      .then(([customerPage, itemPage, warehousePage]) => {
        setCustomers(customerPage.content)
        setItems(itemPage.content)
        setWarehouses(warehousePage.content)
      })
      .catch(() => {
        setCustomers([])
        setItems([])
        setWarehouses([])
      })
  }, [])

  const filterParams = useMemo(() => ({
    customerId: customerId === '' ? undefined : customerId,
    itemId: itemId === '' ? undefined : itemId,
    warehouseId: warehouseId === '' ? undefined : warehouseId,
    deliveryStatus: deliveryStatus === 'all' ? undefined : deliveryStatus,
    expectedFrom: expectedFrom || undefined,
    expectedTo: expectedTo || undefined,
    stockAvailability: stockAvailability || undefined,
  }), [customerId, itemId, warehouseId, deliveryStatus, expectedFrom, expectedTo, stockAvailability])

  const query = useCallback(
    () => reportsService.getPendingDispatches({
      ...filterParams,
      page,
      size: pageSize,
    }),
    [filterParams, page, pageSize],
  )
  const { report, isLoading, error, setError, load } = useReportQuery(query, 'Failed to load pending dispatches.')

  const currency = report?.currency || organization?.baseCurrency || 'INR'

  const openSo = async (row: PendingDispatchRow) => {
    try {
      const order = await salesService.getSalesOrderById(row.salesOrderId)
      setSelectedOrder(order)
      setIsDetailsOpen(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to open sales order')
    }
  }

  const handleExport = async () => {
    setIsExporting(true)
    setError(null)
    try {
      await reportsService.exportPendingDispatchesCsv(filterParams)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to export CSV')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <>
      <ReportPageLayout
        recordDetails={{
          open: isDetailsOpen && !!selectedOrder,
          content: (
              <SalesOrderDetailsModal
                isOpen={isDetailsOpen}
                order={selectedOrder}
                onClose={() => {
                  setIsDetailsOpen(false)
                  setSelectedOrder(null)
                }}
                onOrderUpdated={load}
              />
          ),
        }}
        categoryLabel="Sales & Dispatch"
        title="Pending Dispatches"
        description="Customer order lines still awaiting dispatch, with stock readiness and delivery urgency."
        onBack={onBack}
        onExport={() => void handleExport()}
        exportDisabled={
          isExporting || isLoading || !report || report.summary.pendingSalesOrders === 0
        }
        filterCount={[customerId, itemId, warehouseId, deliveryStatus !== 'all', expectedFrom, expectedTo, stockAvailability].filter(Boolean).length}
        onClearFilters={() => {
          setCustomerId('')
          setItemId('')
          setWarehouseId('')
          setDeliveryStatus('all')
          setExpectedFrom('')
          setExpectedTo('')
          setStockAvailability('')
          setPage(0)
        }}
        error={error}
        isLoading={isLoading}
        resultCount={report?.lines.totalElements}
        breakdown={
          report && report.lines.content.length > 0 && (
            <div className="mt-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Dispatch readiness</h2>
              <ul className="divide-y divide-hairline">
                {report.lines.content.map((row) => (
                  <li key={`ready-${row.salesOrderItemId}`}>
                    <button
                      type="button"
                      onClick={() => void openSo(row)}
                      className="flex w-full items-start gap-4 px-4 py-3.5 text-left hover:bg-surface-2 transition-colors cursor-pointer"
                    >
                      {row.readyForDispatch ? (
                        <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-ink">
                          {row.orderNumber} — {row.itemName}
                        </div>
                        <div className="text-xs text-ink-subtle mt-0.5">
                          Expected delivery: {formatDate(row.expectedDeliveryDate)}
                        </div>
                      </div>
                      <div
                        className={`text-xs font-medium shrink-0 ${
                          row.readyForDispatch ? 'text-success' : 'text-warning'
                        }`}
                      >
                        {row.readyForDispatch
                          ? 'Ready for Dispatch'
                          : `Shortage: ${formatQty(row.shortageQuantity)} ${row.unitOfMeasure}`}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        }
        filters={
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-[12px] font-medium leading-none text-ink-subtle">
                Delivery Status
              </p>
              <UnderlineTabs
                items={[
                  { id: 'all', label: 'All' },
                  { id: 'OVERDUE', label: 'Overdue' },
                  { id: 'DUE_TODAY', label: 'Due Today' },
                  { id: 'UPCOMING', label: 'Upcoming' },
                  { id: 'NOT_SCHEDULED', label: 'Not Scheduled' },
                ]}
                value={deliveryStatus}
                onChange={(id) => {
                  setDeliveryStatus(id as DeliveryFilter)
                  setPage(0)
                }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Select
                label="Customer"
                value={customerId === '' ? '' : customerId}
                onChange={(v) => {
                  setCustomerId(v ? Number(v) : '')
                  setPage(0)
                }}
                options={[
                  { value: '', label: 'All Customers' },
                  ...customers.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
              <Select
                label="Product"
                value={itemId === '' ? '' : itemId}
                onChange={(v) => {
                  setItemId(v ? Number(v) : '')
                  setPage(0)
                }}
                options={[
                  { value: '', label: 'All Products' },
                  ...items.map((i) => ({
                    value: i.id,
                    label: `${i.itemCode} — ${i.name}`,
                  })),
                ]}
              />
              <Select
                label="Dispatch Warehouse"
                value={warehouseId === '' ? '' : warehouseId}
                onChange={(v) => {
                  setWarehouseId(v ? Number(v) : '')
                  setPage(0)
                }}
                options={[
                  { value: '', label: 'All Warehouses' },
                  ...warehouses.map((w) => ({ value: w.id, label: w.name })),
                ]}
              />
              <Select
                label="Stock Availability"
                value={stockAvailability}
                onChange={(v) => {
                  setStockAvailability(v as StockFilter)
                  setPage(0)
                }}
                options={[
                  { value: '', label: 'All' },
                  { value: 'READY', label: 'Ready to Dispatch' },
                  { value: 'SHORTAGE', label: 'Stock Shortage' },
                ]}
              />
              <DateField
                label="Expected From"
                value={expectedFrom}
                onChange={(e) => {
                  setExpectedFrom(e.target.value)
                  setPage(0)
                }}
              />
              <DateField
                label="Expected To"
                value={expectedTo}
                onChange={(e) => {
                  setExpectedTo(e.target.value)
                  setPage(0)
                }}
              />
            </div>
          </div>
        }
        summary={
          report ? (
            <ReportSummaryCards
              items={[
                { label: 'Pending Sales Orders', value: report.summary.pendingSalesOrders },
                { label: 'Overdue Orders', value: report.summary.overdueOrders },
                {
                  label: 'Pending Order Value',
                  value: formatMoney(report.summary.pendingOrderValue, currency),
                },
                {
                  label: 'Lines with Stock Shortage',
                  value: report.summary.linesWithStockShortage,
                },
              ]}
            />
          ) : null
        }
        footer={
          report ? (
            <TablePagination
              page={page}
              totalPages={report.lines.totalPages}
              totalElements={report.lines.totalElements}
              count={report.lines.content.length}
              itemLabel="pending lines"
              pageSize={pageSize}
              onPageSizeChange={(sz) => {
                setPageSize(sz)
                setPage(0)
              }}
              onPageChange={setPage}
            />
          ) : null
        }
      >
        <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Order / Product</TH>
                <TH data-detail-secondary>Warehouse</TH>
                <TH data-detail-secondary>Ordered</TH>
                <TH data-detail-secondary>Dispatched</TH>
                <TH>Pending</TH>
                <TH data-detail-secondary>Available</TH>
                <TH data-detail-secondary>Shortage</TH>
                <TH data-detail-secondary>Pending Value</TH>
                <TH data-detail-secondary>Expected</TH>
                <TH data-detail-secondary>Days Overdue</TH>
              </tr>
            </THead>
            <TBody>
              {isLoading && !report ? (
                <TR>
                  <TD colSpan={10} className="py-14 text-center text-ink-subtle">
                    Loading pending dispatches...
                  </TD>
                </TR>
              ) : !report || report.lines.content.length === 0 ? (
                <TR>
                  <TD colSpan={10} className="py-14 text-center text-ink-subtle">
                    No pending dispatch lines match the selected filters.
                  </TD>
                </TR>
              ) : (
                report.lines.content.map((row) => (
                  <TR
                    key={row.salesOrderItemId}
                    clickable
                    selected={selectedOrder?.id === row.salesOrderId}
                    onClick={() => void openSo(row)}
                  >
                    <TD>
                      <div className="text-sm text-ink">{row.itemName}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <RefLink>{row.orderNumber}</RefLink>
                        <span className="text-xs text-ink-subtle">
                          · {row.customerName}
                        </span>
                        {deliveryBadge(row.deliveryStatus)}
                      </div>
                      <div className="text-xs text-ref text-ink-subtle mt-0.5">
                        {row.itemCode}
                      </div>
                    </TD>
                    <TD data-detail-secondary className="text-xs text-ink-subtle">{row.warehouseName}</TD>
                    <TD data-detail-secondary className="tabular-nums text-xs tabular-nums">
                      {formatQty(row.orderedQuantity)} {row.unitOfMeasure}
                    </TD>
                    <TD data-detail-secondary className="tabular-nums text-xs tabular-nums">
                      {formatQty(row.dispatchedQuantity)} {row.unitOfMeasure}
                    </TD>
                    <TD className="tabular-nums text-xs tabular-nums font-medium text-ink">
                      {formatQty(row.pendingQuantity)} {row.unitOfMeasure}
                    </TD>
                    <TD data-detail-secondary
                      className={`tabular-nums text-xs tabular-nums ${
                        row.availableStock >= row.pendingQuantity
                          ? 'text-success'
                          : 'text-destructive'
                      }`}
                    >
                      {formatQty(row.availableStock)}
                    </TD>
                    <TD data-detail-secondary
                      className={`tabular-nums text-xs tabular-nums ${
                        row.shortageQuantity > 0 ? 'text-warning' : 'text-ink-subtle'
                      }`}
                    >
                      {row.shortageQuantity > 0 ? formatQty(row.shortageQuantity) : '—'}
                    </TD>
                    <TD data-detail-secondary className="tabular-nums text-xs tabular-nums">
                      {formatMoney(row.pendingValue, currency)}
                    </TD>
                    <TD data-detail-secondary className="text-xs text-ink-subtle">
                      {formatDate(row.expectedDeliveryDate)}
                    </TD>
                    <TD data-detail-secondary className="tabular-nums text-xs tabular-nums text-ink-subtle">
                      {row.daysOverdue != null ? row.daysOverdue : '—'}
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        

      </ReportPageLayout>

    </>
  )
}
