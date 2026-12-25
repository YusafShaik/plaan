import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ReportPageLayout, ReportSummaryCards } from './ReportPageLayout'
import { useReportQuery } from './useReportQuery'
import { DateField } from '../../components/ui/DateField'
import { Select } from '../../components/ui/Select'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { Table, THead, TBody, TR, TH, TD, RefCode, RefLink } from '../../components/ui/Table'
import { MovementRecordDetails } from '../inventory/MovementRecordDetails'
import { hasMovementRecord, useMovementRecord } from '../inventory/useMovementRecord'
import { masterDataService } from '../../services/masterDataService'
import { reportsService } from '../../services/reportsService'
import type { Item, Warehouse } from '../../types/masterData'
import type {
  StockMovementTypeFilter,
} from '../../types/reports'

export interface StockMovementsReportProps {
  onBack: () => void
}

type MovementTypeFilter = '' | StockMovementTypeFilter

function firstDayOfMonthIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatQty(value: number | null | undefined) {
  if (value === null || value === undefined) return '—'
  if (value % 1 === 0) {
    return value.toLocaleString('en-IN', { maximumFractionDigits: 0 })
  }
  return value.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 3 })
}

function formatQtyWithUom(value: number, uom?: string | null) {
  const qty = formatQty(value)
  return uom ? `${qty} ${uom}` : qty
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

const MOVEMENT_TYPE_OPTIONS: Array<{ value: MovementTypeFilter; label: string }> = [
  { value: '', label: 'All Types' },
  { value: 'OPENING_STOCK', label: 'Opening Stock' },
  { value: 'GOODS_RECEIPT', label: 'Goods Receipt' },
  { value: 'TRANSFER_IN', label: 'Stock Transfer In' },
  { value: 'TRANSFER_OUT', label: 'Stock Transfer Out' },
  { value: 'ADJUSTMENT', label: 'Stock Adjustment' },
  { value: 'MATERIAL_ISSUE', label: 'Material Issue' },
  { value: 'MATERIAL_RETURN', label: 'Material Return' },
  { value: 'PRODUCTION_RECEIPT', label: 'Production Receipt' },
  { value: 'SALES_DISPATCH', label: 'Sales Dispatch' },
  { value: 'SALES_RETURN', label: 'Sales Return' },
]

export function StockMovementsReport({ onBack }: StockMovementsReportProps) {
  const [fromDate, setFromDate] = useState(firstDayOfMonthIso)
  const [toDate, setToDate] = useState(todayIso)
  const [itemId, setItemId] = useState<number | ''>('')
  const [warehouseId, setWarehouseId] = useState<number | ''>('')
  const [movementType, setMovementType] = useState<MovementTypeFilter>('')
  const [reference, setReference] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize] = useState(50)

  const [items, setItems] = useState<Item[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [isExporting, setIsExporting] = useState(false)

  useEffect(() => {
    Promise.all([
      masterDataService.getItems({ size: 200 }),
      masterDataService.getWarehouses({ size: 200 }),
    ])
      .then(([itemPage, warehousePage]) => {
        setItems(itemPage.content)
        setWarehouses(warehousePage.content)
      })
      .catch(() => {
        setItems([])
        setWarehouses([])
      })
  }, [])

  const query = useCallback(
    () => reportsService.getStockMovements({
      fromDate,
      toDate,
      itemId: itemId === '' ? undefined : itemId,
      warehouseId: warehouseId === '' ? undefined : warehouseId,
      movementType: movementType || undefined,
      reference: reference.trim() || undefined,
      page,
      size: pageSize,
    }),
    [fromDate, toDate, itemId, warehouseId, movementType, reference, page, pageSize],
  )
  const { report, isLoading, error, setError } = useReportQuery(query, 'Failed to load stock movements.', 200)

  const { selection, loadingKey, open, close } = useMovementRecord<string>(setError)

  const handleExport = async () => {
    setIsExporting(true)
    setError(null)
    try {
      await reportsService.exportStockMovementsCsv({
        fromDate,
        toDate,
        itemId: itemId === '' ? undefined : itemId,
        warehouseId: warehouseId === '' ? undefined : warehouseId,
        movementType: movementType || undefined,
        reference: reference.trim() || undefined,
      })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to export CSV')
    } finally {
      setIsExporting(false)
    }
  }

  const summary = report?.summary
  const uom = summary?.unitOfMeasure
  const summaryCards =
    summary == null
      ? null
      : summary.focused
        ? (
            <ReportSummaryCards
              items={[
                {
                  label: 'Opening Balance',
                  value: formatQtyWithUom(summary.openingBalance, uom),
                },
                {
                  label: 'Total Incoming',
                  value: formatQtyWithUom(summary.totalIncoming, uom),
                },
                {
                  label: 'Total Outgoing',
                  value: formatQtyWithUom(summary.totalOutgoing, uom),
                },
                {
                  label: 'Closing Balance',
                  value: formatQtyWithUom(summary.closingBalance, uom),
                },
              ]}
            />
          )
        : (
            <ReportSummaryCards
              items={[
                { label: 'Movements', value: summary.movementCount },
                { label: 'Incoming Transactions', value: summary.incomingCount },
                { label: 'Outgoing Transactions', value: summary.outgoingCount },
              ]}
            />
          )

  return (
    <>
      <ReportPageLayout
        recordDetails={{
          open: Boolean(selection),
          content: <MovementRecordDetails record={selection?.record} onClose={close} />,
        }}
        categoryLabel="Inventory"
        title="Stock Movements"
        description="Track incoming and outgoing inventory transactions."
        onBack={onBack}
        onExport={() => void handleExport()}
        exportDisabled={
          isExporting || isLoading || !report || report.summary.movementCount === 0
        }
        period={{
          from: fromDate,
          to: toDate,
          onChange: (from, to) => {
            setFromDate(from)
            setToDate(to)
            setPage(0)
          },
        }}
        filterCount={[itemId, warehouseId, movementType, reference.trim()].filter(Boolean).length}
        onClearFilters={() => {
          setItemId('')
          setWarehouseId('')
          setMovementType('')
          setReference('')
          setPage(0)
        }}
        error={error}
        isLoading={isLoading}
        resultCount={report?.movements.totalElements}
        filters={
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <DateField
              label="From Date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value)
                setPage(0)
              }}
            />
            <DateField
              label="To Date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value)
                setPage(0)
              }}
            />
            <Select
              label="Item"
              value={itemId === '' ? '' : itemId}
              onChange={(v) => {
                setItemId(v ? Number(v) : '')
                setPage(0)
              }}
              options={[
                { value: '', label: 'All Items' },
                ...items.map((item) => ({
                  value: item.id,
                  label: `${item.name} (${item.itemCode})`,
                })),
              ]}
            />
            <Select
              label="Warehouse"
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
              label="Movement Type"
              value={movementType}
              onChange={(v) => {
                setMovementType(v as MovementTypeFilter)
                setPage(0)
              }}
              options={MOVEMENT_TYPE_OPTIONS}
            />
            <Input
              label="Reference Number"
              value={reference}
              onChange={(e) => {
                setReference(e.target.value)
                setPage(0)
              }}
              placeholder="Search reference..."
            />
          </div>
        }
        summary={summaryCards}
        footer={
          report && report.movements.totalElements > 0 ? (
            <div className="flex items-center justify-between border-t border-hairline pt-4 text-xs text-ink-subtle">
              <div>
                Showing {report.movements.content.length} of {report.movements.totalElements}{' '}
                rows
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0 || isLoading}
                  className="h-8 gap-1 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <span>
                  Page {page + 1} of {Math.max(1, report.movements.totalPages)}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page + 1 >= report.movements.totalPages || isLoading}
                  className="h-8 gap-1 text-xs"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Date / Reference</TH>
                <TH>Item</TH>
                <TH data-detail-secondary>Warehouse</TH>
                <TH>Movement</TH>
                <TH className="text-right">In</TH>
                <TH className="text-right">Out</TH>
                <TH data-detail-secondary className="text-right">Balance</TH>
                <TH data-detail-secondary>UOM</TH>
              </tr>
            </THead>
            <TBody>
              {isLoading && !report ? (
                <TR>
                  <TD colSpan={8} className="py-14 text-center text-ink-subtle">
                    Loading stock movements...
                  </TD>
                </TR>
              ) : !report || report.movements.content.length === 0 ? (
                <TR>
                  <TD colSpan={8} className="py-14 text-center text-ink-subtle">
                    No stock movements match the selected filters.
                  </TD>
                </TR>
              ) : (
                report.movements.content.map((row, index) => {
                  const openable = hasMovementRecord(row)
                  const rowKey = row.openingBalanceRow
                    ? `opening-${row.itemId}-${row.warehouseId}`
                    : String(row.id ?? `${row.movementDate}-${index}`)
                  const isRefLoading = loadingKey === rowKey

                  return (
                    <TR
                      key={rowKey}
                      clickable={openable}
                      selected={selection?.key === rowKey}
                      aria-expanded={openable ? selection?.key === rowKey : undefined}
                      onClick={openable ? () => {
                        setError(null)
                        void open(row, rowKey)
                      } : undefined}
                    >
                      <TD className="whitespace-nowrap">
                        <div className="text-sm text-ink">{formatDate(row.movementDate)}</div>
                        {row.openingBalanceRow ? (
                          <span className="text-xs text-ink-subtle">—</span>
                        ) : openable ? (
                          <RefLink className="text-xs inline-flex items-center gap-1">
                            {row.referenceNumber || '—'}
                            {isRefLoading && (
                              <span className="h-3 w-3 animate-spin rounded-full border border-info border-t-transparent inline-block" />
                            )}
                          </RefLink>
                        ) : (
                          <RefCode className="text-xs text-ink-subtle">
                            {row.referenceNumber || '—'}
                          </RefCode>
                        )}
                      </TD>
                      <TD>
                        <div className="text-sm font-medium text-ink">{row.itemName}</div>
                        <RefCode className="text-xs text-ink-subtle">{row.itemCode}</RefCode>
                      </TD>
                      <TD data-detail-secondary className="text-sm text-ink">{row.warehouseName}</TD>
                      <TD className="text-sm text-ink">{row.movementTypeLabel}</TD>
                      <TD className="text-right tabular-nums text-xs tabular-nums text-success">
                        {row.quantityIn != null ? formatQty(row.quantityIn) : '—'}
                      </TD>
                      <TD className="text-right tabular-nums text-xs tabular-nums text-destructive">
                        {row.quantityOut != null ? formatQty(row.quantityOut) : '—'}
                      </TD>
                      <TD data-detail-secondary className="text-right tabular-nums text-xs tabular-nums font-medium text-ink">
                        {formatQty(row.runningBalance)}
                      </TD>
                      <TD data-detail-secondary className="text-xs text-ink-subtle">{row.unitOfMeasure}</TD>
                    </TR>
                  )
                })
              )}
            </TBody>
          </Table>
        
      </ReportPageLayout>

    </>
  )
}
