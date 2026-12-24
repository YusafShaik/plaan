import { useCallback, useEffect, useState } from 'react'
import { Download, Layers, RotateCcw } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SearchInput } from '../../components/ui/Input'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Table, TBody, TD, TH, THead, TR, TableEmptyState } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { downloadCsv } from '../../lib/export'
import { formatMoney, formatQuantity } from '../../lib/format'
import { manufacturingService } from '../../services/manufacturingService'
import type { JobCostingReportRow, ProductionOrderStatus } from '../../types/manufacturing'

const STATUS_OPTIONS = [
  { id: '', label: 'All orders' },
  { id: 'IN_PROGRESS', label: 'In progress' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CLOSED', label: 'Closed' },
]

export function JobCostingReportPage() {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const [rows, setRows] = useState<JobCostingReportRow[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProductionOrderStatus | ''>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadReport = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const data = await manufacturingService.getJobCostingReport({
        status: statusFilter || undefined,
      })
      setRows(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load job costing report.')
    } finally {
      setIsLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  const filtered = rows.filter((r) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      r.orderNumber.toLowerCase().includes(q) ||
      r.productName.toLowerCase().includes(q) ||
      r.productCode.toLowerCase().includes(q) ||
      (r.salesOrderNumber?.toLowerCase().includes(q) ?? false)
    )
  })

  const totalPlanned = filtered.reduce((acc, r) => acc + (r.totalPlannedCost || 0), 0)
  const totalActual = filtered.reduce((acc, r) => acc + (r.totalActualCost || 0), 0)
  const totalVariance = totalActual - totalPlanned
  const shortClosedCount = filtered.filter((r) => r.shortClosed).length

  const handleExportCsv = () => {
    if (filtered.length === 0) return
    downloadCsv(
      'production-job-costing-report.csv',
      [
        'Order #',
        'Product',
        'Status',
        'Planned Qty',
        'Received Qty',
        'Scrap Qty',
        'Planned Material',
        'Actual Material',
        'Planned Labor',
        'Actual Labor',
        'Overhead',
        'Total Planned',
        'Total Actual',
        'Variance',
        'Unit Mfg Cost',
        'Linked SO',
        'Sales Revenue',
        'Gross Margin %',
      ],
      filtered.map((r) => [
        r.orderNumber,
        `${r.productCode} - ${r.productName}`,
        r.status,
        r.productionQuantity,
        r.receivedQuantity,
        r.scrapQuantity,
        r.plannedMaterialCost,
        r.actualMaterialCost,
        r.plannedLaborCost,
        r.actualLaborCost,
        r.overheadCost,
        r.totalPlannedCost,
        r.totalActualCost,
        r.totalVariance,
        r.unitManufacturedCost,
        r.salesOrderNumber ?? '',
        r.salesRevenue ?? '',
        r.grossMarginPercent ?? '',
      ])
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search MO #, product, or SO #..."
            className="w-64 sm:w-72"
          />
          <FilterToolbar
            label="Status"
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as ProductionOrderStatus | '')}
          />
          {(search || statusFilter) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('')
                setStatusFilter('')
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
        >
          <Download className="h-3.5 w-3.5 text-ink-subtle" />
          CSV
        </Button>
      </div>

      <SummaryStrip
        items={[
          { label: 'Total planned cost', value: formatMoney(totalPlanned, currency) },
          { label: 'Total actual cost', value: formatMoney(totalActual, currency) },
          {
            label: 'Cost variance',
            value: formatMoney(totalVariance, currency),
            tone: totalVariance > 0 ? 'destructive' : 'success',
          },
          { label: 'Short-closed orders', value: shortClosedCount },
        ]}
      />

      {isLoading ? (
        <PanelLoading message="Computing production job costing & variance..." />
      ) : error ? (
        <PanelError message={error} onRetry={() => void loadReport()} />
      ) : (
        <div className="overflow-x-auto">
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Work order</TH>
                <TH>Output / Scrap</TH>
                <TH className="text-right">Material (Pln / Act)</TH>
                <TH className="text-right">Labor + OH</TH>
                <TH className="text-right">Actual total</TH>
                <TH className="text-right">Unit cost</TH>
                <TH className="text-right">Variance</TH>
                <TH className="text-right">SO Margin</TH>
              </tr>
            </THead>
            <TBody>
              {filtered.length === 0 ? (
                <TR className="hover:bg-transparent">
                  <TD colSpan={8} className="p-0">
                    <TableEmptyState
                      icon={<Layers className="h-5 w-5" />}
                      title="No job costing records yet"
                      description="Create and run Production Orders with material issues and work center rates to analyze variances and margins."
                    />
                  </TD>
                </TR>
              ) : (
                filtered.map((r) => (
                  <TR key={r.productionOrderId}>
                    <TD>
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-ink tabular-nums">{r.orderNumber}</span>
                        {r.shortClosed && (
                          <Badge variant="warning" size="sm">
                            Short-closed
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-ink-tertiary truncate">
                        {r.productName} · {r.status}
                      </p>
                    </TD>
                    <TD className="tabular-nums text-xs">
                      <span className="text-ink font-medium">
                        {formatQuantity(r.receivedQuantity)} / {formatQuantity(r.productionQuantity)}
                      </span>
                      {r.scrapQuantity > 0 && (
                        <span className="block text-destructive">
                          Scrap: {formatQuantity(r.scrapQuantity)}
                        </span>
                      )}
                    </TD>
                    <TD className="text-right tabular-nums text-xs">
                      <span className="text-ink-subtle">
                        {formatMoney(r.plannedMaterialCost, r.currency || currency)}
                      </span>
                      {' / '}
                      <span className="font-medium text-ink">
                        {formatMoney(r.actualMaterialCost, r.currency || currency)}
                      </span>
                    </TD>
                    <TD className="text-right tabular-nums text-xs text-ink">
                      {formatMoney((r.actualLaborCost || 0) + (r.overheadCost || 0), r.currency || currency)}
                    </TD>
                    <TD className="text-right tabular-nums font-medium text-ink">
                      {formatMoney(r.totalActualCost, r.currency || currency)}
                    </TD>
                    <TD className="text-right tabular-nums text-ink-subtle">
                      {formatMoney(r.unitManufacturedCost, r.currency || currency)}
                    </TD>
                    <TD
                      className={`text-right tabular-nums font-medium ${
                        r.totalVariance > 0 ? 'text-destructive' : 'text-success'
                      }`}
                    >
                      {r.totalVariance > 0 ? '+' : ''}
                      {formatMoney(r.totalVariance, r.currency || currency)}
                    </TD>
                    <TD className="text-right tabular-nums text-xs">
                      {r.salesOrderNumber ? (
                        <div>
                          <span className="font-medium text-ink">
                            {r.grossMarginPercent != null ? `${r.grossMarginPercent.toFixed(1)}%` : '—'}
                          </span>
                          <span className="block text-ink-tertiary">{r.salesOrderNumber}</span>
                        </div>
                      ) : (
                        <span className="text-ink-tertiary">—</span>
                      )}
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </div>
      )}
    </div>
  )
}
