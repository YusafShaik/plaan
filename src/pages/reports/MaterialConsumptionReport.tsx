import { useCallback, useEffect, useState } from 'react'
import { ReportPageLayout, ReportSummaryCards } from './ReportPageLayout'
import { useReportQuery } from './useReportQuery'
import { DateField } from '../../components/ui/DateField'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD, RefLink, RefCode, TablePagination } from '../../components/ui/Table'
import { ProductionOrderDetailsModal } from '../manufacturing/ProductionOrderDetailsModal'
import { cn } from '../../lib/cn'
import { masterDataService } from '../../services/masterDataService'
import { manufacturingService } from '../../services/manufacturingService'
import { reportsService } from '../../services/reportsService'
import type { Item, Warehouse } from '../../types/masterData'
import type { ProductionOrder } from '../../types/manufacturing'
import type {
  MaterialConsumptionGroup,
  ProductionSummaryStatusFilter,
} from '../../types/reports'

export interface MaterialConsumptionReportProps {
  onBack: () => void
}

type StatusFilter = '' | ProductionSummaryStatusFilter
type UnreconciledFilter = '' | 'true'

function firstDayOfMonthIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatQty(value: number) {
  if (value % 1 === 0) {
    return value.toLocaleString('en-IN', { maximumFractionDigits: 0 })
  }
  return value.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 3 })
}

function statusLabel(status: ProductionSummaryStatusFilter) {
  if (status === 'IN_PROGRESS') return 'In Progress'
  if (status === 'RELEASED') return 'Released'
  if (status === 'COMPLETED') return 'Completed'
  if (status === 'CLOSED') return 'Closed'
  return status
}

function statusBadge(status: ProductionSummaryStatusFilter) {
  if (status === 'COMPLETED' || status === 'CLOSED') {
    return <Badge variant="success">{statusLabel(status)}</Badge>
  }
  if (status === 'IN_PROGRESS') return <Badge variant="warning">In Progress</Badge>
  return <Badge variant="neutral">{statusLabel(status)}</Badge>
}

export function MaterialConsumptionReport({ onBack }: MaterialConsumptionReportProps) {
  const [fromDate, setFromDate] = useState(firstDayOfMonthIso)
  const [toDate, setToDate] = useState(todayIso)
  const [productionOrderId, setProductionOrderId] = useState<number | ''>('')
  const [productId, setProductId] = useState<number | ''>('')
  const [materialId, setMaterialId] = useState<number | ''>('')
  const [sourceWarehouseId, setSourceWarehouseId] = useState<number | ''>('')
  const [status, setStatus] = useState<StatusFilter>('')
  const [unreconciledOnly, setUnreconciledOnly] = useState<UnreconciledFilter>('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  const [productionOrders, setProductionOrders] = useState<ProductionOrder[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [isExporting, setIsExporting] = useState(false)

  const [selectedOrder, setSelectedOrder] = useState<ProductionOrder | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  useEffect(() => {
    Promise.all([
      manufacturingService.getProductionOrders({ size: 200 }),
      masterDataService.getItems({ size: 200 }),
      masterDataService.getWarehouses({ size: 200 }),
    ])
      .then(([orderPage, itemPage, warehousePage]) => {
        setProductionOrders(orderPage.content)
        setItems(itemPage.content)
        setWarehouses(warehousePage.content)
      })
      .catch(() => {
        setProductionOrders([])
        setItems([])
        setWarehouses([])
      })
  }, [])

  const query = useCallback(
    () => reportsService.getMaterialConsumption({
      fromDate,
      toDate,
      productionOrderId: productionOrderId === '' ? undefined : productionOrderId,
      productId: productId === '' ? undefined : productId,
      materialId: materialId === '' ? undefined : materialId,
      sourceWarehouseId: sourceWarehouseId === '' ? undefined : sourceWarehouseId,
      status: status || undefined,
      unreconciledOnly: unreconciledOnly === 'true' ? true : undefined,
      page,
      size: pageSize,
    }),
    [
        fromDate,
        toDate,
        productionOrderId,
        productId,
        materialId,
        sourceWarehouseId,
        status,
        unreconciledOnly,
        page,
        pageSize,
      ],
  )
  const { report, isLoading, error, setError } = useReportQuery(query, 'Failed to load material consumption.')

  const openOrder = async (group: MaterialConsumptionGroup) => {
    try {
      const order = await manufacturingService.getProductionOrderById(group.productionOrderId)
      setSelectedOrder(order)
      setIsDetailsOpen(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to open production order')
    }
  }

  const handleExport = async () => {
    setIsExporting(true)
    setError(null)
    try {
      await reportsService.exportMaterialConsumptionCsv({
        fromDate,
        toDate,
        productionOrderId: productionOrderId === '' ? undefined : productionOrderId,
        productId: productId === '' ? undefined : productId,
        materialId: materialId === '' ? undefined : materialId,
        sourceWarehouseId: sourceWarehouseId === '' ? undefined : sourceWarehouseId,
        status: status || undefined,
        unreconciledOnly: unreconciledOnly === 'true' ? true : undefined,
      })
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
              <ProductionOrderDetailsModal
                isOpen={isDetailsOpen}
                order={selectedOrder}
                onClose={() => {
                  setIsDetailsOpen(false)
                  setSelectedOrder(null)
                }}
              />
          ),
        }}
        categoryLabel="Manufacturing"
        title="Material Consumption"
        description="Track required, issued, consumed and returned materials across production orders."
        onBack={onBack}
        onExport={() => void handleExport()}
        exportDisabled={
          isExporting || isLoading || !report || report.summary.productionOrders === 0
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
        filterCount={[productionOrderId, productId, materialId, sourceWarehouseId, status, unreconciledOnly].filter(Boolean).length}
        onClearFilters={() => {
          setProductionOrderId('')
          setProductId('')
          setMaterialId('')
          setSourceWarehouseId('')
          setStatus('')
          setUnreconciledOnly('')
          setPage(0)
        }}
        error={error}
        isLoading={isLoading}
        resultCount={report?.orders.totalElements}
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
              label="Production Order"
              value={productionOrderId === '' ? '' : productionOrderId}
              onChange={(v) => {
                setProductionOrderId(v ? Number(v) : '')
                setPage(0)
              }}
              options={[
                { value: '', label: 'All Production Orders' },
                ...productionOrders.map((o) => ({
                  value: o.id,
                  label: `${o.orderNumber} — ${o.productName}`,
                })),
              ]}
            />
            <Select
              label="Finished Product"
              value={productId === '' ? '' : productId}
              onChange={(v) => {
                setProductId(v ? Number(v) : '')
                setPage(0)
              }}
              options={[
                { value: '', label: 'All Products' },
                ...items.map((item) => ({
                  value: item.id,
                  label: `${item.name} (${item.itemCode})`,
                })),
              ]}
            />
            <Select
              label="Material"
              value={materialId === '' ? '' : materialId}
              onChange={(v) => {
                setMaterialId(v ? Number(v) : '')
                setPage(0)
              }}
              options={[
                { value: '', label: 'All Materials' },
                ...items.map((item) => ({
                  value: item.id,
                  label: `${item.name} (${item.itemCode})`,
                })),
              ]}
            />
            <Select
              label="Source Warehouse"
              value={sourceWarehouseId === '' ? '' : sourceWarehouseId}
              onChange={(v) => {
                setSourceWarehouseId(v ? Number(v) : '')
                setPage(0)
              }}
              options={[
                { value: '', label: 'All Warehouses' },
                ...warehouses.map((w) => ({ value: w.id, label: w.name })),
              ]}
            />
            <Select
              label="Status"
              value={status}
              onChange={(v) => {
                setStatus(v as StatusFilter)
                setPage(0)
              }}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'RELEASED', label: 'Released' },
                { value: 'IN_PROGRESS', label: 'In Progress' },
                { value: 'COMPLETED', label: 'Completed' },
                { value: 'CLOSED', label: 'Closed' },
              ]}
            />
            <Select
              label="Unreconciled Materials Only"
              value={unreconciledOnly}
              onChange={(v) => {
                setUnreconciledOnly(v as UnreconciledFilter)
                setPage(0)
              }}
              options={[
                { value: '', label: 'No' },
                { value: 'true', label: 'Yes' },
              ]}
            />
          </div>
        }
        summary={
          report ? (
            <ReportSummaryCards
              items={[
                { label: 'Production Orders', value: report.summary.productionOrders },
                { label: 'Unique Materials', value: report.summary.uniqueMaterials },
                { label: 'Unreconciled Lines', value: report.summary.unreconciledLines },
              ]}
            />
          ) : null
        }
        footer={
          report ? (
            <TablePagination
              page={page}
              totalPages={report.orders.totalPages}
              totalElements={report.orders.totalElements}
              count={report.orders.content.length}
              itemLabel="production orders"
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
        {isLoading && !report ? (
          <div className="px-2 py-14 text-center text-sm text-ink-subtle">
            Loading material consumption...
          </div>
        ) : !report || report.orders.content.length === 0 ? (
          <div className="px-2 py-14 text-center text-sm text-ink-subtle">
            No material consumption records match the selected filters.
          </div>
        ) : (
          <div className="space-y-4">
            {report.orders.content.map((group) => (
              <section
                key={group.productionOrderId}
                className="border-b border-hairline pb-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => void openOrder(group)}
                      className="text-left cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <RefLink>{group.orderNumber}</RefLink>
                        <span className="text-sm font-medium text-ink">
                          — {group.productName}
                        </span>
                      </div>
                    </button>
                    <p className="mt-1 text-xs text-ink-subtle">
                      Planned production: {formatQty(group.plannedQuantity)}{' '}
                      {group.productUnitOfMeasure} · {statusLabel(group.status)}
                    </p>
                  </div>
                  {statusBadge(group.status)}
                </div>

                <Table variant="list" bare>
                  <THead>
                    <tr>
                      <TH>Material</TH>
                      <TH className="text-right">Required</TH>
                      <TH className="text-right">Issued</TH>
                      <TH data-detail-secondary className="text-right">Consumed</TH>
                      <TH data-detail-secondary className="text-right">Returned</TH>
                      <TH className="text-right">Remaining</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {group.lines.map((line) => (
                      <TR
                        key={line.productionOrderItemId}
                        clickable
                        onClick={() => void openOrder(group)}
                      >
                        <TD>
                          <div className="text-sm font-medium text-ink">
                            {line.materialName}
                          </div>
                          <RefCode className="text-xs text-ink-subtle">
                            {line.materialCode}
                          </RefCode>
                        </TD>
                        <TD className="text-right tabular-nums text-xs tabular-nums">
                          {formatQty(line.requiredQuantity)}
                        </TD>
                        <TD className="text-right tabular-nums text-xs tabular-nums">
                          {formatQty(line.issuedQuantity)}
                        </TD>
                        <TD data-detail-secondary className="text-right tabular-nums text-xs tabular-nums">
                          {formatQty(line.consumedQuantity)}
                        </TD>
                        <TD data-detail-secondary className="text-right tabular-nums text-xs tabular-nums">
                          {formatQty(line.returnedQuantity)}
                        </TD>
                        <TD
                          className={cn(
                            'text-right tabular-nums text-xs tabular-nums font-medium',
                            line.unreconciled ? 'text-warning' : 'text-ink'
                          )}
                        >
                          {formatQty(line.remainingQuantity)}
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </section>
            ))}
          </div>
        )}
      </ReportPageLayout>

    </>
  )
}
