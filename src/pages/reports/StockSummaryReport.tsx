import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ReportPageLayout, ReportSummaryCards } from './ReportPageLayout'
import { useReportQuery } from './useReportQuery'
import { SearchInput } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Button } from '../../components/ui/Button'
import { Table, THead, TBody, TR, TH, TD, RefLink } from '../../components/ui/Table'
import { cn } from '../../lib/cn'
import { masterDataService } from '../../services/masterDataService'
import { reportsService } from '../../services/reportsService'
import type { ItemType, Warehouse } from '../../types/masterData'
import type { StockOverviewItem } from '../../types/inventory'
import type {
  StockSummaryFilterParams,
  StockSummaryStatusFilter,
} from '../../types/reports'

export interface StockSummaryReportProps {
  onBack: () => void
}

type StatusFilter = '' | StockSummaryStatusFilter

function formatQty(value: number) {
  return value.toLocaleString('en-IN', { maximumFractionDigits: 3 })
}

function qtyClass(value: number, tone: 'pending' | 'rejected' | 'available') {
  if (value <= 0) {
    return tone === 'available' ? 'text-destructive' : 'text-ink-subtle'
  }
  if (tone === 'pending') return 'text-warning'
  if (tone === 'rejected') return 'text-destructive'
  return 'text-success'
}

export function StockSummaryReport({ onBack }: StockSummaryReportProps) {
  const [search, setSearch] = useState('')
  const [warehouseId, setWarehouseId] = useState<number | ''>('')
  const [itemTypeId, setItemTypeId] = useState<number | ''>('')
  const [stockStatus, setStockStatus] = useState<StatusFilter>('')
  const [page, setPage] = useState(0)
  const [pageSize] = useState(20)

  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [itemTypes, setItemTypes] = useState<ItemType[]>([])
  const [isExporting, setIsExporting] = useState(false)

  useEffect(() => {
    Promise.all([
      masterDataService.getWarehouses({ size: 200 }),
      masterDataService.getItemTypes(),
    ])
      .then(([warehousePage, types]) => {
        setWarehouses(warehousePage.content)
        setItemTypes(types)
      })
      .catch(() => {
        setWarehouses([])
        setItemTypes([])
      })
  }, [])

  const filterParams = useMemo<StockSummaryFilterParams>(() => ({
    search: search.trim() || undefined,
    warehouseId: warehouseId === '' ? undefined : warehouseId,
    itemTypeId: itemTypeId === '' ? undefined : itemTypeId,
    stockStatus: stockStatus || undefined,
  }), [search, warehouseId, itemTypeId, stockStatus])

  const query = useCallback(
    () => reportsService.getStockSummary({
      ...filterParams,
      page,
      size: pageSize,
    }),
    [filterParams, page, pageSize],
  )
  const { report, isLoading, error, setError } = useReportQuery(query, 'Failed to load stock summary.', 250)

  const openLedger = (row: StockOverviewItem) => {
    sessionStorage.setItem(
      'plaan_inventory_focus',
      JSON.stringify({
        tab: 'ledger',
        itemId: row.itemId,
        warehouseId: row.warehouseId,
      })
    )
    window.dispatchEvent(
      new CustomEvent('plaan_navigate', {
        detail: { tab: 'inventory' },
      })
    )
  }

  const handleExport = async () => {
    setIsExporting(true)
    setError(null)
    try {
      await reportsService.exportStockSummaryCsv(filterParams)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to export CSV')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <ReportPageLayout
      categoryLabel="Inventory"
      title="Stock Summary"
      description="Current stock position across warehouses"
      onBack={onBack}
      onExport={() => void handleExport()}
      exportDisabled={isExporting || isLoading || !report || report.rows.totalElements === 0}
      filterCount={[search.trim(), warehouseId, itemTypeId, stockStatus].filter(Boolean).length}
      onClearFilters={() => {
        setSearch('')
        setWarehouseId('')
        setItemTypeId('')
        setStockStatus('')
        setPage(0)
      }}
      error={error}
      isLoading={isLoading}
      resultCount={report?.rows.totalElements}
      quickFilters={
        <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(0)
            }}
            placeholder="Search item code or name..."
            className="w-full sm:w-56"
        />
      }
      filters={
        <div className="space-y-3">

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
              label="Item Type"
              value={itemTypeId === '' ? '' : itemTypeId}
              onChange={(v) => {
                setItemTypeId(v ? Number(v) : '')
                setPage(0)
              }}
              options={[
                { value: '', label: 'All Types' },
                ...itemTypes.map((t) => ({ value: t.id, label: t.name })),
              ]}
            />
            <Select
              label="Stock Status"
              value={stockStatus}
              onChange={(v) => {
                setStockStatus(v as StatusFilter)
                setPage(0)
              }}
              options={[
                { value: '', label: 'All' },
                { value: 'AVAILABLE', label: 'Available' },
                { value: 'NO_AVAILABLE_STOCK', label: 'No Available Stock' },
                { value: 'QUALITY_HOLD', label: 'Quality Hold' },
              ]}
            />
          </div>
        </div>
      }
      summary={
        report ? (
          <ReportSummaryCards
            items={[
              { label: 'Items in Stock', value: report.summary.itemsInStock },
              {
                label: 'Items with No Available Stock',
                value: report.summary.itemsWithNoAvailableStock,
              },
              { label: 'Items Pending QC', value: report.summary.itemsPendingQc },
              { label: 'Items with Rejections', value: report.summary.itemsWithRejections },
            ]}
          />
        ) : null
      }
      footer={
        report && report.rows.totalElements > 0 ? (
          <div className="flex items-center justify-between border-t border-hairline pt-4 text-xs text-ink-subtle">
            <div>
              Showing {report.rows.content.length} of {report.rows.totalElements} stock records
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
                Page {page + 1} of {Math.max(1, report.rows.totalPages)}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((p) => p + 1)}
                disabled={page + 1 >= report.rows.totalPages || isLoading}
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
      <Table variant="list" bare tableClassName="table-fixed md:table-auto">
          <THead>
            <tr>
              <TH className="max-md:w-[38%] max-md:px-2">Item</TH>
              <TH className="hidden md:table-cell">Type</TH>
              <TH className="max-md:px-2">Warehouse</TH>
              <TH className="hidden md:table-cell">UOM</TH>
              <TH className="hidden md:table-cell">On Hand</TH>
              <TH className="hidden md:table-cell">Pending QC</TH>
              <TH className="hidden md:table-cell">Rejected</TH>
              <TH className="max-md:w-[29%] max-md:px-2 max-md:text-right">Available</TH>
            </tr>
          </THead>
          <TBody>
            {isLoading && !report ? (
              <TR>
                <TD colSpan={8} className="py-14 text-center text-ink-subtle">
                  Loading stock summary...
                </TD>
              </TR>
            ) : !report || report.rows.content.length === 0 ? (
              <TR>
                <TD colSpan={8} className="py-14 text-center text-ink-subtle">
                  No stock records match the selected filters.
                </TD>
              </TR>
            ) : (
              report.rows.content.map((row) => (
                <TR
                  key={JSON.stringify([row.itemId, row.warehouseId, row.lotCode, row.expiryDate])}
                  clickable
                  onClick={() => openLedger(row)}
                >
                  <TD className="max-md:px-2">
                    <div className="text-sm font-medium text-ink wrap-anywhere">{row.itemName}</div>
                    <RefLink className="text-xs">{row.itemCode}</RefLink>
                  </TD>
                  <TD className="hidden text-xs text-ink-subtle md:table-cell">{row.itemTypeName || '—'}</TD>
                  <TD className="text-sm text-ink wrap-anywhere max-md:px-2">{row.warehouseName}</TD>
                  <TD className="hidden text-xs text-ink-subtle md:table-cell">{row.unitOfMeasure}</TD>
                  <TD className="hidden text-xs tabular-nums md:table-cell">
                    {formatQty(row.onHandQuantity)}
                  </TD>
                  <TD
                    className={cn(
                      'hidden text-xs tabular-nums md:table-cell',
                      qtyClass(row.pendingInspectionQuantity, 'pending')
                    )}
                  >
                    {formatQty(row.pendingInspectionQuantity)}
                  </TD>
                  <TD
                    className={cn(
                      'hidden text-xs tabular-nums md:table-cell',
                      qtyClass(row.rejectedQuantity, 'rejected')
                    )}
                  >
                    {formatQty(row.rejectedQuantity)}
                  </TD>
                  <TD
                    className={cn(
                      'text-xs font-medium tabular-nums max-md:px-2 max-md:text-right',
                      qtyClass(row.availableQuantity, 'available')
                    )}
                  >
                    {formatQty(row.availableQuantity)}
                    <p className="mt-1 font-normal text-ink-subtle md:hidden">{formatQty(row.onHandQuantity)} on hand</p>
                  </TD>
                </TR>
              ))
            )}
          </TBody>
        </Table>

    </ReportPageLayout>
  )
}
