import { useEffect, useState, useCallback, useMemo } from 'react'
import {
  Activity,
  Building2,
  Hash,
  Layers,
  Package,
  Download,
  RotateCcw,
  Plus,
  ArrowLeftRight,
  SlidersHorizontal,
  Warehouse as WarehouseIcon,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { NativeSelect } from '../../components/ui/NativeSelect'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { FilterChips } from '../../components/ui/FilterChips'
import { PageHeader } from '../../components/ui/PageHeader'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import {
  Table,
  THead,
  TBody,
  TFoot,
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
    <div className="space-y-4">
      {showHeader && (
        <PageHeader
          title="Inventory"
          description="Monitor stock across your warehouses."
          actions={
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsOpeningStockModalOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Opening stock
            </Button>
          }
        />
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by item name or code..."
          />

          <NativeSelect
            dense
            className="w-auto min-w-[11rem]"
            value={selectedWarehouseId !== null ? String(selectedWarehouseId) : ''}
            onChange={(e) =>
              setSelectedWarehouseId(e.target.value ? Number(e.target.value) : null)
            }
            aria-label="Filter by warehouse"
          >
            <option value="">All warehouses</option>
            {allWarehouses.map((wh) => (
              <option key={wh.id} value={wh.id}>
                {wh.name} ({wh.warehouseCode})
              </option>
            ))}
          </NativeSelect>

          <FilterChips
            options={QC_FILTER_OPTIONS}
            value={qcFilter}
            onChange={setQcFilter}
            ariaLabel="Filter by inspection status"
          />

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 text-xs text-ink-subtle hover:text-ink underline underline-offset-4 cursor-pointer px-1"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleExportCsv}
          disabled={stockItems.length === 0 || isExporting}
          isLoading={isExporting}
          className="self-start lg:self-auto"
          title="Export all matching stock records as CSV"
        >
          <Download className="h-3.5 w-3.5 text-ink-subtle" />
          Export
        </Button>
      </div>

      <div className="w-full">
        {isLoading && stockItems.length === 0 ? (
          <PanelLoading message="Calculating stock overview..." />
        ) : error ? (
          <PanelError message={error} onRetry={() => loadStock(0)} />
        ) : (
          <div className="space-y-4">
            <SummaryStrip
              variant="cards"
              items={[
                {
                  label: 'Items in stock',
                  value: summary?.itemsInStock ?? 0,
                  hint: 'Unique SKUs stocked',
                },
                {
                  label: 'Warehouses',
                  value: summary?.warehousesWithStock ?? 0,
                  hint: 'Active storage locations',
                },
                {
                  label: 'Stock records',
                  value: summary?.totalStockRecords ?? totalCount,
                  hint: `${visibleItems.length} rows displayed`,
                },
                {
                  label: 'QC exceptions',
                  value: pendingCount + rejectedCount,
                  tone:
                    rejectedCount > 0
                      ? 'destructive'
                      : pendingCount > 0
                        ? 'warning'
                        : 'default',
                  hint: `${pendingCount} pending · ${rejectedCount} rejected`,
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
            <div className="rounded-lg border border-hairline bg-surface-1 overflow-hidden">
              <Table variant="grid" className="border-0 rounded-none" tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-10 text-center">#</TH>
                  <TH icon={<Hash />}>Item code</TH>
                  <TH icon={<Package />}>Item name</TH>
                  <TH icon={<WarehouseIcon />}>Warehouse</TH>
                  {lotEnabled && <TH>Lot</TH>}
                  {lotEnabled && <TH>Expiry</TH>}
                  <TH className="text-right" icon={<Layers />}>On hand</TH>
                  <TH className="text-right" icon={<Activity />}>Pending</TH>
                  <TH className="text-right" icon={<Building2 />}>Rejected</TH>
                  <TH className="text-right" icon={<Package />}>Available</TH>
                  <TH>UOM</TH>
                  <TH className="text-right">Actions</TH>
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
                  visibleItems.map((row, idx) => {
                    const pending = row.pendingInspectionQuantity ?? 0
                    const rejected = row.rejectedQuantity ?? 0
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
                        <TD className="text-center text-xs text-ink-tertiary tabular-nums">
                          {currentPage * pageSize + idx + 1}
                        </TD>
                        <TD>
                          <span
                            className={cn(
                              onInspectLedger ? 'text-ref-link' : 'text-ref text-ink'
                            )}
                          >
                            {row.itemCode}
                          </span>
                        </TD>

                        <TD className="font-medium truncate">{row.itemName}</TD>

                        <TD>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-medium text-ink truncate">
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

                        <TD className="text-right tabular-nums font-medium">
                          {formatQuantity(available)}
                        </TD>

                        <TD className="pl-4 font-mono text-ink-subtle uppercase text-xs">
                          {row.unitOfMeasure}
                        </TD>

                        <TD className="px-3 text-right whitespace-nowrap">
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
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-hairline bg-surface-2 text-ink-subtle hover:border-hairline-strong hover:text-ink cursor-pointer transition-colors"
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
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-hairline bg-surface-2 text-ink-subtle hover:border-hairline-strong hover:text-ink cursor-pointer transition-colors"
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
              {visibleItems.length > 0 && (
                <TFoot>
                  <tr>
                    <TD colSpan={4} className="text-xs text-ink-subtle">
                      Page summary · {visibleItems.length} record{visibleItems.length === 1 ? '' : 's'}
                    </TD>
                    <TD className="text-right tabular-nums font-semibold text-ink">
                      {formatQuantity(
                        visibleItems.reduce((s, r) => s + (r.onHandQuantity ?? 0), 0)
                      )}
                    </TD>
                    <TD className="text-right tabular-nums text-warning">
                      {formatQuantity(
                        visibleItems.reduce((s, r) => s + (r.pendingInspectionQuantity ?? 0), 0)
                      )}
                    </TD>
                    <TD className="text-right tabular-nums text-destructive">
                      {formatQuantity(
                        visibleItems.reduce((s, r) => s + (r.rejectedQuantity ?? 0), 0)
                      )}
                    </TD>
                    <TD className="text-right tabular-nums font-semibold text-ink">
                      {formatQuantity(
                        visibleItems.reduce(
                          (s, r) => s + (r.availableQuantity ?? r.onHandQuantity ?? 0),
                          0
                        )
                      )}
                    </TD>
                    <TD colSpan={2} />
                  </tr>
                </TFoot>
              )}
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
            </div>
          </div>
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
    </div>
  )
}
