import { useState, useEffect, useCallback, useMemo } from 'react'
import { Download, Package, RotateCcw } from 'lucide-react'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SearchInput } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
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
import { procurementService } from '../../services/procurementService'
import { toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { GoodsReceiptDetailsModal } from '../procurement/GoodsReceiptDetailsModal'
import { OpeningStockDetailsModal } from './OpeningStockDetailsModal'
import { StockTransferDetailsModal } from './StockTransferDetailsModal'
import { StockAdjustmentDetailsModal } from './StockAdjustmentDetailsModal'
import type { Item, Warehouse } from '../../types/masterData'
import type {
  StockLedgerData,
  StockLedgerEntry,
  OpeningStock,
  StockTransfer,
  StockAdjustment,
} from '../../types/inventory'
import type { GoodsReceipt } from '../../types/procurement'

const TX_TYPE_LABELS: Record<string, string> = {
  OPENING_STOCK: 'Opening stock',
  GOODS_RECEIPT: 'Goods receipt',
  GRN: 'Goods receipt',
  STOCK_TRANSFER_IN: 'Transfer in',
  STOCK_TRANSFER_OUT: 'Transfer out',
  TRANSFER_IN: 'Transfer in',
  TRANSFER_OUT: 'Transfer out',
  STOCK_ADJUSTMENT: 'Stock adjustment',
  ADJUSTMENT_IN: 'Adjustment in',
  ADJUSTMENT_OUT: 'Adjustment out',
  PRODUCTION_CONSUME: 'Production issue',
  PRODUCTION_OUTPUT: 'Production output',
  DISPATCH: 'Customer dispatch',
}

const MOVEMENT_TYPE_FILTERS = [
  { id: '', label: 'All types' },
  { id: 'Goods receipt', label: 'Goods receipt' },
  { id: 'Opening stock', label: 'Opening stock' },
  { id: 'Transfer in', label: 'Transfer in' },
  { id: 'Transfer out', label: 'Transfer out' },
  { id: 'Stock adjustment', label: 'Stock adjustment' },
  { id: 'Adjustment in', label: 'Adjustment in' },
  { id: 'Adjustment out', label: 'Adjustment out' },
  { id: 'Production issue', label: 'Production issue' },
  { id: 'Production output', label: 'Production output' },
  { id: 'Customer dispatch', label: 'Customer dispatch' },
]

function formatTransactionType(raw: string): string {
  if (!raw) return 'Movement'
  const mapped = TX_TYPE_LABELS[raw.toUpperCase()]
  if (mapped) return mapped
  const normalized = raw.toLowerCase().replace(/_/g, ' ')
  return normalized.charAt(0).toUpperCase() + normalized.slice(1)
}

function getMovementBadgeVariant(entry: StockLedgerEntry): BadgeVariant {
  const upper = (entry.transactionType || '').toUpperCase()
  if (upper.includes('TRANSFER')) return 'info'
  if (upper.includes('ADJUSTMENT')) return 'warning'
  if (entry.quantityIn && !entry.quantityOut) return 'success'
  if (entry.quantityOut && !entry.quantityIn) return 'neutral'
  return 'neutral'
}

function getMovementTimestamp(entry: StockLedgerEntry): string {
  return entry.movementDate || entry.createdAt || ''
}

function toLocalDateKey(dateStr: string): string {
  if (!dateStr) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return ''
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

async function mapWithConcurrency<T, R>(
  list: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(list.length)
  let nextIndex = 0

  async function worker() {
    while (nextIndex < list.length) {
      const idx = nextIndex++
      try {
        results[idx] = { status: 'fulfilled', value: await fn(list[idx]) }
      } catch (reason) {
        results[idx] = { status: 'rejected', reason }
      }
    }
  }

  const workers = Array.from({ length: Math.min(limit, list.length) }, () => worker())
  await Promise.all(workers)
  return results
}

export interface StockLedgerPageProps {
  initialItemId?: number | null
  initialWarehouseId?: number | null
}

export function StockLedgerPage({
  initialItemId = null,
  initialWarehouseId = null,
}: StockLedgerPageProps = {}) {
  const [items, setItems] = useState<Item[]>([])
  const [itemsLoaded, setItemsLoaded] = useState(false)
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])

  const [selectedItemId, setSelectedItemId] = useState<number | null>(initialItemId)
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<number | null>(
    initialWarehouseId
  )
  const [search, setSearch] = useState('')
  const [movementTypeFilter, setMovementTypeFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(25)

  const [singleLedger, setSingleLedger] = useState<StockLedgerData | null>(null)
  const [movements, setMovements] = useState<StockLedgerEntry[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  const [selectedGrn, setSelectedGrn] = useState<GoodsReceipt | null>(null)
  const [isGrnModalOpen, setIsGrnModalOpen] = useState(false)
  const [loadingGrnId, setLoadingGrnId] = useState<number | null>(null)

  const [selectedOpeningStock, setSelectedOpeningStock] = useState<OpeningStock | null>(null)
  const [isOpeningStockModalOpen, setIsOpeningStockModalOpen] = useState(false)
  const [loadingOpeningStockId, setLoadingOpeningStockId] = useState<number | null>(null)

  const [selectedStockTransfer, setSelectedStockTransfer] = useState<StockTransfer | null>(null)
  const [isStockTransferModalOpen, setIsStockTransferModalOpen] = useState(false)
  const [loadingStockTransferId, setLoadingStockTransferId] = useState<number | null>(null)

  const [selectedStockAdjustment, setSelectedStockAdjustment] =
    useState<StockAdjustment | null>(null)
  const [isStockAdjustmentModalOpen, setIsStockAdjustmentModalOpen] = useState(false)
  const [loadingStockAdjustmentId, setLoadingStockAdjustmentId] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    masterDataService
      .getItems({ size: 200 })
      .then((res) => {
        if (!cancelled) {
          setItems(res.content)
          setItemsLoaded(true)
        }
      })
      .catch((err) => {
        console.error('Failed to load items for stock ledger', err)
        if (!cancelled) setItemsLoaded(true)
      })

    masterDataService
      .getWarehouses({ size: 100 })
      .then((res) => {
        if (!cancelled) setWarehouses(res.content)
      })
      .catch((err) => console.error('Failed to load warehouses for stock ledger', err))

    return () => {
      cancelled = true
    }
  }, [])

  const sortMovementsNewestFirst = useCallback((rows: StockLedgerEntry[]) => {
    return [...rows].sort((a, b) => {
      const ta = new Date(getMovementTimestamp(a)).getTime() || 0
      const tb = new Date(getMovementTimestamp(b)).getTime() || 0
      if (tb !== ta) return tb - ta
      return b.id - a.id
    })
  }, [])

  useEffect(() => {
    if (selectedItemId === null && !itemsLoaded) return
    let cancelled = false

    const load = async () => {
      try {
        if (selectedItemId !== null) {
          const data = await inventoryService.getStockLedger({
            itemId: selectedItemId,
            warehouseId: selectedWarehouseId ?? undefined,
          })
          if (cancelled) return
          setSingleLedger(data)
          setMovements(sortMovementsNewestFirst(data.movements))
          setError(null)
          return
        }

        setSingleLedger(null)
        if (items.length === 0) {
          setMovements([])
          setError(null)
          return
        }

        const results = await mapWithConcurrency(items, 6, (item) =>
          inventoryService.getStockLedger({
            itemId: item.id,
            warehouseId: selectedWarehouseId ?? undefined,
          })
        )
        if (cancelled) return

        const seen = new Map<number, StockLedgerEntry>()
        let fulfilledCount = 0
        let firstError: unknown = null

        for (const res of results) {
          if (res.status === 'fulfilled') {
            fulfilledCount += 1
            for (const entry of res.value.movements) {
              if (!seen.has(entry.id)) {
                seen.set(entry.id, entry)
              }
            }
          } else if (!firstError) {
            firstError = res.reason
          }
        }

        if (fulfilledCount === 0 && firstError) {
          throw firstError
        }

        setMovements(sortMovementsNewestFirst(Array.from(seen.values())))
        setError(null)
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load stock ledger.')
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    const timer = setTimeout(() => {
      setIsLoading(true)
      void load()
    }, 0)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [
    selectedItemId,
    selectedWarehouseId,
    items,
    itemsLoaded,
    reloadNonce,
    sortMovementsNewestFirst,
  ])

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase()
    return movements.filter((entry) => {
      if (q) {
        const typeLabel = formatTransactionType(entry.transactionType).toLowerCase()
        const matchesSearch =
          entry.referenceNumber.toLowerCase().includes(q) ||
          entry.itemName.toLowerCase().includes(q) ||
          entry.itemCode.toLowerCase().includes(q) ||
          entry.warehouseName.toLowerCase().includes(q) ||
          entry.warehouseCode.toLowerCase().includes(q) ||
          typeLabel.includes(q)
        if (!matchesSearch) return false
      }
      if (movementTypeFilter && formatTransactionType(entry.transactionType) !== movementTypeFilter) {
        return false
      }
      if (fromDate || toDate) {
        const dateKey = toLocalDateKey(getMovementTimestamp(entry))
        if (!dateKey) return false
        if (fromDate && dateKey < fromDate) return false
        if (toDate && dateKey > toDate) return false
      }
      return true
    })
  }, [movements, search, movementTypeFilter, fromDate, toDate])

  const totalPages = Math.max(1, Math.ceil(filteredMovements.length / pageSize))
  const safePage = Math.min(currentPage, totalPages - 1)
  const paginatedMovements = useMemo(() => {
    const start = safePage * pageSize
    return filteredMovements.slice(start, start + pageSize)
  }, [filteredMovements, safePage, pageSize])

  const hasActiveFilters = Boolean(
    selectedItemId !== null ||
      selectedWarehouseId !== null ||
      movementTypeFilter !== '' ||
      search.trim() !== '' ||
      fromDate !== '' ||
      toDate !== ''
  )

  const resetFilters = () => {
    setIsLoading(true)
    setSelectedItemId(null)
    setSelectedWarehouseId(null)
    setMovementTypeFilter('')
    setSearch('')
    setFromDate('')
    setToDate('')
    setCurrentPage(0)
  }

  const handleViewGrn = async (goodsReceiptId: number | null) => {
    if (!goodsReceiptId) return
    try {
      setLoadingGrnId(goodsReceiptId)
      const grn = await procurementService.getGoodsReceiptById(goodsReceiptId)
      setSelectedGrn(grn)
      setIsGrnModalOpen(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load goods receipt details')
    } finally {
      setLoadingGrnId(null)
    }
  }

  const handleViewOpeningStock = async (openingStockId: number | null) => {
    if (!openingStockId) return
    try {
      setLoadingOpeningStockId(openingStockId)
      const stock = await inventoryService.getOpeningStockById(openingStockId)
      setSelectedOpeningStock(stock)
      setIsOpeningStockModalOpen(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load opening stock details')
    } finally {
      setLoadingOpeningStockId(null)
    }
  }

  const handleViewStockTransfer = async (stockTransferId: number | null) => {
    if (!stockTransferId) return
    try {
      setLoadingStockTransferId(stockTransferId)
      const transfer = await inventoryService.getStockTransferById(stockTransferId)
      setSelectedStockTransfer(transfer)
      setIsStockTransferModalOpen(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load stock transfer details')
    } finally {
      setLoadingStockTransferId(null)
    }
  }

  const handleViewStockAdjustment = async (stockAdjustmentId: number | null) => {
    if (!stockAdjustmentId) return
    try {
      setLoadingStockAdjustmentId(stockAdjustmentId)
      const adjustment = await inventoryService.getStockAdjustmentById(stockAdjustmentId)
      setSelectedStockAdjustment(adjustment)
      setIsStockAdjustmentModalOpen(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load stock adjustment details')
    } finally {
      setLoadingStockAdjustmentId(null)
    }
  }

  const handleDownloadGrnPdf = async (receiptId: number, grnNumber: string) => {
    await procurementService.downloadGoodsReceiptPdf(receiptId, grnNumber)
  }

  const handleExportCsv = () => {
    if (filteredMovements.length === 0) return
    const headers = [
      'Date',
      'Reference',
      'Transaction Type',
      'Item Code',
      'Item Name',
      'Warehouse Code',
      'Warehouse Name',
      'Quantity In',
      'Quantity Out',
      'Running Balance',
      'UOM',
    ]
    const rows = filteredMovements.map((m) => [
      toLocalDateKey(getMovementTimestamp(m)),
      `"${m.referenceNumber.replace(/"/g, '""')}"`,
      `"${formatTransactionType(m.transactionType).replace(/"/g, '""')}"`,
      `"${m.itemCode.replace(/"/g, '""')}"`,
      `"${m.itemName.replace(/"/g, '""')}"`,
      `"${m.warehouseCode.replace(/"/g, '""')}"`,
      `"${m.warehouseName.replace(/"/g, '""')}"`,
      m.quantityIn ?? '',
      m.quantityOut ?? '',
      m.runningBalance,
      `"${m.unitOfMeasure.replace(/"/g, '""')}"`,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute(
      'download',
      `stock_ledger_${singleLedger?.itemCode || 'all'}_${new Date().toISOString().split('T')[0]}.csv`
    )
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const selectedItemObj = items.find((it) => it.id === selectedItemId)
  const currentUom =
    singleLedger?.unitOfMeasure || selectedItemObj?.unitOfMeasure || 'units'

  const summaryItems = useMemo(() => {
    if (selectedItemId !== null) {
      const hasLocalFilter = Boolean(search.trim() || movementTypeFilter || fromDate || toDate)
      const totalInVal = hasLocalFilter
        ? filteredMovements.reduce((sum, m) => sum + (m.quantityIn ?? 0), 0)
        : (singleLedger?.totalIn ?? 0)
      const totalOutVal = hasLocalFilter
        ? filteredMovements.reduce((sum, m) => sum + (m.quantityOut ?? 0), 0)
        : (singleLedger?.totalOut ?? 0)
      const closingVal =
        singleLedger?.closingBalance ??
        (filteredMovements[0]?.runningBalance ?? 0)

      return [
        {
          label: 'Total in',
          value: `${formatQuantity(totalInVal)} ${currentUom}`,
          tone: totalInVal > 0 ? ('success' as const) : ('default' as const),
          info: 'Total inbound quantity for the selected item.',
        },
        {
          label: 'Total out',
          value: `${formatQuantity(totalOutVal)} ${currentUom}`,
          info: 'Total outbound quantity for the selected item.',
        },
        {
          label: 'Closing balance',
          value: `${formatQuantity(closingVal)} ${currentUom}`,
          info: 'Latest net stock balance for the selected item and warehouse.',
        },
        {
          label: 'Movements',
          value: filteredMovements.length,
          info: 'Ledger entries matching your current filters.',
        },
      ]
    }

    const inboundCount = filteredMovements.filter((m) => (m.quantityIn ?? 0) > 0).length
    const outboundCount = filteredMovements.filter((m) => (m.quantityOut ?? 0) > 0).length
    const uniqueItems = new Set(filteredMovements.map((m) => m.itemCode)).size

    return [
      {
        label: 'Movements',
        value: filteredMovements.length,
        info: 'All inventory ledger movements matching your current filters.',
      },
      {
        label: 'Inbound entries',
        value: inboundCount,
        tone: inboundCount > 0 ? ('success' as const) : ('default' as const),
        info: 'Movements adding stock (goods receipts, opening stock, transfers in).',
      },
      {
        label: 'Outbound entries',
        value: outboundCount,
        info: 'Movements deducting stock (transfers out, production issues, dispatches).',
      },
      {
        label: 'Items moved',
        value: uniqueItems,
        info: 'Distinct items with ledger entries matching your current filters.',
      },
    ]
  }, [
    selectedItemId,
    search,
    movementTypeFilter,
    fromDate,
    toDate,
    filteredMovements,
    singleLedger,
    currentUom,
  ])

  const movementTypeOptions = useMemo(() => {
    const known = new Set(MOVEMENT_TYPE_FILTERS.map((o) => o.id))
    const extras: Array<{ id: string; label: string }> = []
    for (const m of movements) {
      const label = formatTransactionType(m.transactionType)
      if (!known.has(label)) {
        known.add(label)
        extras.push({ id: label, label })
      }
    }
    return [...MOVEMENT_TYPE_FILTERS, ...extras]
  }, [movements])

  return (
    <>
      <ListPageShell
        toolbar={
          <>
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val)
                setCurrentPage(0)
              }}
              placeholder="Search ref, item, warehouse..."
              className="w-60 sm:w-64"
            />

            <FilterToolbar
              label="Item"
              options={[
                { id: '', label: 'All items' },
                ...items.map((it) => ({
                  id: String(it.id),
                  label: `${it.name} (${it.itemCode})`,
                })),
              ]}
              value={selectedItemId !== null ? String(selectedItemId) : ''}
              onChange={(id) => {
                setIsLoading(true)
                setSelectedItemId(id ? Number(id) : null)
                setCurrentPage(0)
              }}
            />

            <FilterToolbar
              label="Warehouse"
              options={[
                { id: '', label: 'All warehouses' },
                ...warehouses.map((wh) => ({
                  id: String(wh.id),
                  label: `${wh.name} (${wh.warehouseCode})`,
                })),
              ]}
              value={selectedWarehouseId !== null ? String(selectedWarehouseId) : ''}
              onChange={(id) => {
                setIsLoading(true)
                setSelectedWarehouseId(id ? Number(id) : null)
                setCurrentPage(0)
              }}
            />

            <FilterToolbar
              label="Type"
              options={movementTypeOptions}
              value={movementTypeFilter}
              onChange={(id) => {
                setMovementTypeFilter(id)
                setCurrentPage(0)
              }}
            />

            <label className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline bg-surface-1 px-2.5 text-[12.5px] text-ink-subtle">
              <span>From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value)
                  setCurrentPage(0)
                }}
                className="border-0 bg-transparent text-[12.5px] font-medium text-ink tabular-nums focus:outline-none [color-scheme:light]"
              />
            </label>

            <label className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline bg-surface-1 px-2.5 text-[12.5px] text-ink-subtle">
              <span>To</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value)
                  setCurrentPage(0)
                }}
                className="border-0 bg-transparent text-[12.5px] font-medium text-ink tabular-nums focus:outline-none [color-scheme:light]"
              />
            </label>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCsv}
              disabled={filteredMovements.length === 0}
              className="ml-auto"
              title="Export filtered stock ledger as CSV"
            >
              <Download className="h-3.5 w-3.5 text-ink-subtle" />
              Export
            </Button>
          </>
        }
        metrics={!isLoading && !error ? <SummaryStrip items={summaryItems} /> : null}
      >
        {isLoading ? (
          <PanelLoading message="Loading stock ledger movements..." />
        ) : error ? (
          <PanelError
            message={error}
            onRetry={() => {
              setIsLoading(true)
              setReloadNonce((n) => n + 1)
            }}
          />
        ) : (
          <>
            <Table variant="list" bare tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-[10%]">Date</TH>
                  <TH className="w-[11%]">Reference</TH>
                  <TH className="w-[18%]">Item</TH>
                  <TH className="w-[15%]">Warehouse</TH>
                  <TH className="w-[12%]">Type</TH>
                  <TH className="w-[8%] text-right">In</TH>
                  <TH className="w-[8%] text-right">Out</TH>
                  <TH className="w-[9%] text-right">Unit cost</TH>
                  <TH className="w-[9%] text-right">Value / Bal</TH>
                </tr>
              </THead>
              <TBody>
                {paginatedMovements.length === 0 ? (
                  <TR className="hover:bg-transparent">
                    <TD colSpan={9} className="p-0">
                      <TableEmptyState
                        icon={<Package className="h-5 w-5" />}
                        title="No stock movements found"
                        description={
                          hasActiveFilters
                            ? 'No inventory movements match the active filters.'
                            : 'Posted goods receipts, opening stock, transfers, and adjustments appear here automatically.'
                        }
                      />
                    </TD>
                  </TR>
                ) : (
                  paginatedMovements.map((entry) => {
                    const canOpenDetails = Boolean(
                      entry.goodsReceiptId ||
                        entry.openingStockId ||
                        entry.stockTransferId ||
                        entry.stockAdjustmentId
                    )
                    const openDetails = () => {
                      if (entry.goodsReceiptId) handleViewGrn(entry.goodsReceiptId)
                      else if (entry.openingStockId)
                        handleViewOpeningStock(entry.openingStockId)
                      else if (entry.stockTransferId)
                        handleViewStockTransfer(entry.stockTransferId)
                      else if (entry.stockAdjustmentId)
                        handleViewStockAdjustment(entry.stockAdjustmentId)
                    }
                    const isRowLoading =
                      (loadingGrnId != null && loadingGrnId === entry.goodsReceiptId) ||
                      (loadingOpeningStockId != null &&
                        loadingOpeningStockId === entry.openingStockId) ||
                      (loadingStockTransferId != null &&
                        loadingStockTransferId === entry.stockTransferId) ||
                      (loadingStockAdjustmentId != null &&
                        loadingStockAdjustmentId === entry.stockAdjustmentId)

                    return (
                      <TR
                        key={entry.id}
                        clickable={canOpenDetails}
                        onClick={canOpenDetails ? openDetails : undefined}
                      >
                        <TD className="whitespace-nowrap tabular-nums text-ink-subtle">
                          {formatShortDate(getMovementTimestamp(entry))}
                        </TD>

                        <TD className="whitespace-nowrap">
                          {canOpenDetails ? (
                            <span className="text-ref-link inline-flex items-center gap-1.5">
                              <span>{entry.referenceNumber}</span>
                              {isRowLoading && (
                                <span className="h-3 w-3 animate-spin rounded-full border border-info border-t-transparent inline-block" />
                              )}
                            </span>
                          ) : (
                            <span className="text-ref text-ink">{entry.referenceNumber}</span>
                          )}
                        </TD>

                        <TD>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">{entry.itemName}</p>
                            <p className="truncate text-xs text-ink-tertiary tabular-nums">
                              {entry.itemCode}
                            </p>
                          </div>
                        </TD>

                        <TD>
                          <div className="min-w-0">
                            <p className="truncate text-ink">{entry.warehouseName}</p>
                            <p className="truncate text-xs text-ink-tertiary tabular-nums">
                              {entry.warehouseCode}
                            </p>
                          </div>
                        </TD>

                        <TD>
                          <Badge variant={getMovementBadgeVariant(entry)} size="sm">
                            {formatTransactionType(entry.transactionType)}
                          </Badge>
                        </TD>

                        <TD className="text-right tabular-nums font-medium text-success">
                          {entry.quantityIn ? `+${formatQuantity(entry.quantityIn)}` : '—'}
                        </TD>

                        <TD className="text-right tabular-nums font-medium text-destructive">
                          {entry.quantityOut ? `-${formatQuantity(entry.quantityOut)}` : '—'}
                        </TD>

                        <TD className="text-right tabular-nums text-xs text-ink-subtle">
                          {entry.unitCost != null ? Number(entry.unitCost).toFixed(2) : '0.00'}
                        </TD>

                        <TD className="text-right tabular-nums">
                          <div className="font-medium text-ink">
                            {formatQuantity(entry.runningBalance)} {entry.unitOfMeasure}
                          </div>
                          <div className="text-[11px] text-ink-tertiary">
                            {entry.totalValue != null ? `Val ${Number(entry.totalValue).toFixed(2)}` : 'Val 0.00'}
                          </div>
                        </TD>
                      </TR>
                    )
                  })
                )}
              </TBody>
            </Table>

            <TablePagination
              page={safePage}
              totalPages={totalPages}
              totalElements={filteredMovements.length}
              itemLabel="movements"
              pageSize={pageSize}
              onPageSizeChange={(sz) => {
                setPageSize(sz)
                setCurrentPage(0)
              }}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </ListPageShell>

      <GoodsReceiptDetailsModal
        isOpen={isGrnModalOpen}
        receipt={selectedGrn}
        onClose={() => setIsGrnModalOpen(false)}
        onDownloadPdf={handleDownloadGrnPdf}
      />

      <OpeningStockDetailsModal
        isOpen={isOpeningStockModalOpen}
        openingStock={selectedOpeningStock}
        onClose={() => {
          setIsOpeningStockModalOpen(false)
          setSelectedOpeningStock(null)
        }}
      />

      <StockTransferDetailsModal
        isOpen={isStockTransferModalOpen}
        transfer={selectedStockTransfer}
        onClose={() => {
          setIsStockTransferModalOpen(false)
          setSelectedStockTransfer(null)
        }}
      />

      <StockAdjustmentDetailsModal
        isOpen={isStockAdjustmentModalOpen}
        adjustment={selectedStockAdjustment}
        onClose={() => {
          setIsStockAdjustmentModalOpen(false)
          setSelectedStockAdjustment(null)
        }}
      />
    </>
  )
}
