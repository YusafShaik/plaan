import { useEffect, useState, useCallback, useMemo } from 'react'
import {
  Package,
  Download,
  RotateCcw,
  Plus,
  ArrowLeftRight,
  SlidersHorizontal,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { inventoryService } from '../../services/inventoryService'
import { masterDataService } from '../../services/masterDataService'
import { downloadCsv, fetchAllForExport } from '../../lib/export'
import { navigatePlaan } from '../../lib/navigate'
import { formatQuantity } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
import { useAuth } from '../../hooks/useAuth'
import { EnterOpeningStockModal } from './EnterOpeningStockModal'
import type { PageResponse, Warehouse } from '../../types/masterData'
import type {
  StockOverviewItem,
  StockOverviewSummary,
} from '../../types/inventory'

const QC_FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'PENDING', label: 'Pending QC' },
  { id: 'REJECTED', label: 'Has rejected' },
]

export interface StockOverviewPageProps {
  showHeader?: boolean
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  onInspectLedger?: (itemId: number, warehouseId: number) => void
  initialFilter?: Record<string, string>
}

export function StockOverviewPage({
  showHeader = true,
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  onInspectLedger,
  initialFilter,
}: StockOverviewPageProps = {}) {
  const { orgConfig } = useAuth()
  const lotEnabled = (orgConfig?.flowPolicies?.lotTracking ?? 'NONE') !== 'NONE'
  const [stockItems, setStockItems] = useState<StockOverviewItem[]>([])
  const [summary, setSummary] = useState<StockOverviewSummary | null>(null)
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [pageData, setPageData] = useState<PageResponse<StockOverviewItem> | null>(null)

  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<number | null>(null)
  const [qcFilter, setQcFilter] = useState<string>(() => initialFilter?.qc || 'all')
  const [isExporting, setIsExporting] = useState(false)

  const [internalOpeningStockModalOpen, setInternalOpeningStockModalOpen] = useState(false)
  const isOpeningStockModalOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalOpeningStockModalOpen
  const setIsOpeningStockModalOpen =
    setControlledModalOpen || setInternalOpeningStockModalOpen
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!initialFilter?.qc) return
    const nextQc = initialFilter.qc
    Promise.resolve().then(() => setQcFilter(nextQc))
  }, [initialFilter])

  useEffect(() => {
    masterDataService
      .getWarehouses({ size: 100 })
      .then((res) => setWarehouses(res.content))
      .catch((err) => console.error('Failed to load warehouses for filter', err))
  }, [])

  const loadSummary = useCallback(() => {
    inventoryService
      .getStockOverviewSummary()
      .then(setSummary)
      .catch((err) => console.error('Failed to load stock overview summary', err))
  }, [])

  const loadStock = useCallback(
    (page = 0) => {
      setIsLoading(true)
      setError(null)

      if (qcFilter !== 'all') {
        fetchAllForExport((size) =>
          inventoryService.getStockOverview({
            search: search.trim() || undefined,
            warehouseId: selectedWarehouseId !== null ? selectedWarehouseId : undefined,
            page: 0,
            size,
          })
        )
          .then((all) => {
            setStockItems(all)
            setPageData(null)
            setCurrentPage(0)
            setIsLoading(false)
          })
          .catch((err: unknown) => {
            setError(err instanceof Error ? err.message : 'Failed to load stock overview.')
            setIsLoading(false)
          })
        return
      }

      inventoryService
        .getStockOverview({
          search: search.trim() || undefined,
          warehouseId: selectedWarehouseId !== null ? selectedWarehouseId : undefined,
          page,
          size: pageSize,
        })
        .then((res) => {
          setStockItems(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load stock overview.')
          setIsLoading(false)
        })
    },
    [search, selectedWarehouseId, qcFilter, pageSize]
  )

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadStock(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [loadStock])

  const visibleItems = useMemo(() => {
    if (qcFilter === 'PENDING') {
      return stockItems.filter((i) => (i.pendingInspectionQuantity ?? 0) > 0)
    }
    if (qcFilter === 'REJECTED') {
      return stockItems.filter((i) => (i.rejectedQuantity ?? 0) > 0)
    }
    return stockItems
  }, [stockItems, qcFilter])

  const allWarehouses = useMemo(() => {
    const map = new Map<number, { id: number; name: string; warehouseCode: string }>()
    warehouses.forEach((w) => {
      map.set(w.id, { id: w.id, name: w.name, warehouseCode: w.warehouseCode })
    })
    stockItems.forEach((s) => {
      if (!map.has(s.warehouseId)) {
        map.set(s.warehouseId, {
          id: s.warehouseId,
          name: s.warehouseName,
          warehouseCode: s.warehouseCode,
        })
      }
    })
    return Array.from(map.values())
  }, [warehouses, stockItems])

  const handleExportCsv = async () => {
    if (stockItems.length === 0 || isExporting) return
    setIsExporting(true)
    try {
      const all = await fetchAllForExport(
        (size) =>
          inventoryService.getStockOverview({
            search: search.trim() || undefined,
            warehouseId: selectedWarehouseId !== null ? selectedWarehouseId : undefined,
            page: 0,
            size,
          }),
        pageData?.totalElements
      )
      const exportRows =
        qcFilter === 'PENDING'
          ? all.filter((i) => (i.pendingInspectionQuantity ?? 0) > 0)
          : qcFilter === 'REJECTED'
          ? all.filter((i) => (i.rejectedQuantity ?? 0) > 0)
          : all
      downloadCsv(
        `stock_overview_export_${new Date().toISOString().split('T')[0]}.csv`,
        [
          'Item Code',
          'Item Name',
          'Warehouse Code',
          'Warehouse Name',
          'On Hand',
          'Pending Inspection',
          'Rejected',
          'Reserved',
          'Available',
          'UOM',
        ],
        exportRows.map((item) => [
          item.itemCode,
          item.itemName,
          item.warehouseCode,
          item.warehouseName,
          item.onHandQuantity,
          item.pendingInspectionQuantity ?? 0,
          item.rejectedQuantity ?? 0,
          item.reservedQuantity ?? 0,
          item.availableQuantity ?? item.onHandQuantity,
          item.unitOfMeasure,
        ])
      )
    } catch {
      toast.error('Failed to export stock overview.')
    } finally {
      setIsExporting(false)
    }
  }

  const hasActiveFilters =
    selectedWarehouseId !== null || search.trim() !== '' || qcFilter !== 'all'

  const clearAllFilters = () => {
    setSelectedWarehouseId(null)
    setQcFilter('all')
    setSearch('')
  }

  const totalCount = pageData?.totalElements ?? stockItems.length
  const pendingCount = stockItems.filter((s) => (s.pendingInspectionQuantity ?? 0) > 0).length
  const rejectedCount = stockItems.filter((s) => (s.rejectedQuantity ?? 0) > 0).length

  return (
    <ListPageShell
      title={showHeader ? 'Inventory' : undefined}
      description={showHeader ? 'Monitor stock across your warehouses.' : undefined}
      actions={
        showHeader ? (
          <Button
            variant="primary"
            size="md"
            onClick={() => setIsOpeningStockModalOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            Opening stock
          </Button>
        ) : undefined
      }
      toolbar={
        <>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by item name or code..."
            className="w-64 sm:w-72"
          />
          <FilterToolbar
            label="Warehouse"
            options={[
              { id: '', label: 'All warehouses' },
              ...allWarehouses.map((wh) => ({
                id: String(wh.id),
                label: `${wh.name} (${wh.warehouseCode})`,
              })),
            ]}
            value={selectedWarehouseId !== null ? String(selectedWarehouseId) : ''}
            onChange={(id) => setSelectedWarehouseId(id ? Number(id) : null)}
          />
          <FilterToolbar
            label="Inspection"
            options={QC_FILTER_OPTIONS}
            value={qcFilter}
            onChange={setQcFilter}
          />
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearAllFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportCsv}
            disabled={stockItems.length === 0 || isExporting}
            isLoading={isExporting}
            className="ml-auto"
            title="Export all matching stock records as CSV"
          >
            <Download className="h-3.5 w-3.5 text-ink-subtle" />
            Export
          </Button>
        </>
      }
      metrics={
        !isLoading && !error ? (
          <SummaryStrip
            items={[
              {
                label: 'Items in stock',
                value: summary?.itemsInStock ?? 0,
                hint: 'Unique SKUs stocked',
                info: 'Number of distinct active items with stock balances across warehouses.',
              },
              {
                label: 'Warehouses',
                value: summary?.warehousesWithStock ?? 0,
                hint: 'Locations with stock',
                info: 'Count of warehouses currently holding non-zero inventory.',
              },
              {
                label: 'Stock records',
                value: summary?.totalStockRecords ?? totalCount,
                hint: `${visibleItems.length} rows displayed`,
                info: 'Total item-warehouse-lot stock lines across your inventory.',
              },
              {
                label: 'QC exceptions (page)',
                value: pendingCount + rejectedCount,
                tone:
                  rejectedCount > 0
                    ? 'destructive'
                    : pendingCount > 0
                      ? 'warning'
                      : 'default',
                hint: `${pendingCount} pending · ${rejectedCount} rejected`,
                info: 'Lots on this page awaiting QC approval or marked rejected. Click to filter.',
                onClick: () =>
                  setQcFilter(
                    qcFilter === 'all'
                      ? pendingCount > 0
                        ? 'PENDING'
                        : 'REJECTED'
                      : 'all'
                  ),
              },
            ]}
          />
        ) : null
      }
    >
      <div className="w-full">
        {isLoading && stockItems.length === 0 ? (
          <PanelLoading message="Calculating stock overview..." />
        ) : error ? (
          <PanelError message={error} onRetry={() => loadStock(0)} />
        ) : (
          <>
              <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>Item code</TH>
                  <TH>Item name</TH>
                  <TH>Warehouse</TH>
                  {lotEnabled && <TH>Lot</TH>}
                  {lotEnabled && <TH>Expiry</TH>}
                  <TH className="text-right">On hand</TH>
                  <TH className="text-right">Pending</TH>
                  <TH className="text-right">Rejected</TH>
                  <TH className="text-right">Reserved</TH>
                  <TH className="text-right">Available</TH>
                  <TH>UOM</TH>
                  <TH className="text-right" aria-label="Actions" />
                </tr>
              </THead>
              <TBody>
                {visibleItems.length === 0 ? (
                  <TR className="hover:bg-transparent">
                    <TD colSpan={lotEnabled ? 12 : 10} className="p-0">
                      <TableEmptyState
                        icon={<Package className="h-5 w-5" />}
                        title="No stock records found"
                        description={
                          hasActiveFilters
                            ? 'No stock matches your search or filter criteria.'
                            : 'Post goods receipts or enter opening stock to start tracking warehouse balances.'
                        }
                        action={
                          hasActiveFilters ? (
                            <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reset filters
                            </Button>
                          ) : (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => setIsOpeningStockModalOpen(true)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Opening stock
                            </Button>
                          )
                        }
                      />
                    </TD>
                  </TR>
                ) : (
                  visibleItems.map((row) => {
                    const pending = row.pendingInspectionQuantity ?? 0
                    const rejected = row.rejectedQuantity ?? 0
                    const reserved = row.reservedQuantity ?? 0
                    const available = row.availableQuantity ?? row.onHandQuantity
                    return (
                      <TR
                        key={`${row.itemId}-${row.warehouseId}-${row.lotCode ?? ''}-${row.expiryDate ?? ''}`}
                        clickable={!!onInspectLedger}
                        onClick={
                          onInspectLedger
                            ? () => onInspectLedger(row.itemId, row.warehouseId)
                            : undefined
                        }
                        className="group"
                      >
                        <TD className="whitespace-nowrap">
                          <span
                            className={cn(
                              onInspectLedger ? 'text-ref-link' : 'text-ref text-ink'
                            )}
                          >
                            {row.itemCode}
                          </span>
                        </TD>

                        <TD className="font-medium text-ink max-w-[220px] truncate">{row.itemName}</TD>

                        <TD>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-ink truncate">
                              {row.warehouseName}
                            </span>
                            <span className="text-xs text-ink-tertiary shrink-0 tabular-nums">
                              {row.warehouseCode}
                            </span>
                          </div>
                        </TD>

                        {lotEnabled && (
                          <TD className="text-ref text-ink tabular-nums">
                            {row.lotCode || '—'}
                          </TD>
                        )}
                        {lotEnabled && (
                          <TD className="text-xs tabular-nums text-ink-subtle">
                            {row.expiryDate || '—'}
                          </TD>
                        )}

                        <TD className="text-right tabular-nums font-medium">
                          {formatQuantity(row.onHandQuantity)}
                        </TD>

                        <TD className="text-right tabular-nums">
                          {pending > 0 ? (
                            <span className="inline-flex items-center justify-end gap-1.5 font-medium text-warning">
                              <span className="h-1.5 w-1.5 rounded-full bg-warning shrink-0" />
                              {formatQuantity(pending)}
                            </span>
                          ) : (
                            <span className="text-ink-subtle font-normal">0</span>
                          )}
                        </TD>

                        <TD className="text-right tabular-nums">
                          {rejected > 0 ? (
                            <span className="inline-flex items-center justify-end gap-1.5 font-medium text-destructive">
                              <span className="h-1.5 w-1.5 rounded-full bg-destructive shrink-0" />
                              {formatQuantity(rejected)}
                            </span>
                          ) : (
                            <span className="text-ink-subtle font-normal">0</span>
                          )}
                        </TD>

                        <TD className="text-right tabular-nums">
                          {reserved > 0 ? (
                            <span className="font-medium text-primary">
                              {formatQuantity(reserved)}
                            </span>
                          ) : (
                            <span className="text-ink-subtle font-normal">0</span>
                          )}
                        </TD>

                        <TD className="text-right tabular-nums font-medium">
                          {formatQuantity(available)}
                        </TD>

                        <TD className="pl-4 text-ink-subtle uppercase text-xs tabular-nums">
                          {row.unitOfMeasure}
                        </TD>

                        <TD className="text-right whitespace-nowrap">
                          <div
                            className="inline-flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                navigatePlaan({
                                  tab: 'inventory',
                                  section: 'transfers',
                                  action: 'create',
                                  preselect: {
                                    itemId: row.itemId,
                                    warehouseId: row.warehouseId,
                                  },
                                })
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-tertiary hover:bg-surface-2 hover:text-ink cursor-pointer transition-colors"
                              title="Transfer stock"
                              aria-label="Transfer stock"
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                navigatePlaan({
                                  tab: 'inventory',
                                  section: 'adjustments',
                                  action: 'create',
                                  preselect: {
                                    itemId: row.itemId,
                                    warehouseId: row.warehouseId,
                                  },
                                })
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-tertiary hover:bg-surface-2 hover:text-ink cursor-pointer transition-colors"
                              title="Adjust stock"
                              aria-label="Adjust stock"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </TD>
                      </TR>
                    )
                  })
                )}
              </TBody>
            </Table>

            {pageData && (
              <TablePagination
                page={currentPage}
                totalPages={pageData.totalPages}
                totalElements={totalCount}
                count={visibleItems.length}
                itemLabel="stock records"
                onPageChange={loadStock}
                pageSize={pageSize}
                onPageSizeChange={(sz) => {
                  setPageSize(sz)
                  setCurrentPage(0)
                }}
              />
            )}
          </>
        )}
      </div>

      <EnterOpeningStockModal
        isOpen={isOpeningStockModalOpen}
        onClose={() => setIsOpeningStockModalOpen(false)}
        onSuccess={() => {
          loadStock(currentPage)
          loadSummary()
        }}
      />
    </ListPageShell>
  )
}
