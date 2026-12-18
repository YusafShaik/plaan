import { useCallback, useEffect, useState } from 'react'
import { Download, Layers } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Panel, PanelLoading, PanelError } from '../../components/ui/Panel'
import { Select } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Table, THead, TBody, TR, TH, TD, TableEmptyState } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { inventoryService } from '../../services/inventoryService'
import { masterDataService } from '../../services/masterDataService'
import { downloadCsv } from '../../lib/export'
import { formatMoney, formatQuantity } from '../../lib/format'
import { toast } from '../../lib/feedback'
import type { InventoryValuationReport, ValuationMethod } from '../../types/inventory'
import type { Warehouse } from '../../types/masterData'

export function InventoryValuationPage() {
  const { organization, user } = useAuth()
  const currency = organization?.baseCurrency
  const isAdmin =
    user?.role === 'ROLE_ORG_ADMIN' ||
    user?.role === 'ROLE_ADMIN' ||
    user?.role === 'ROLE_PLATFORM_ADMIN'

  const [report, setReport] = useState<InventoryValuationReport | null>(null)
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [search, setSearch] = useState('')
  const [warehouseId, setWarehouseId] = useState<string>('ALL')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadReport = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const data = await inventoryService.getValuationReport({
        warehouseId: warehouseId !== 'ALL' ? Number(warehouseId) : undefined,
        search: search.trim() || undefined,
      })
      setReport(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory valuation report.')
    } finally {
      setIsLoading(false)
    }
  }, [warehouseId, search])

  useEffect(() => {
    masterDataService
      .getWarehouses({ size: 100 })
      .then((res) => setWarehouses(res.content))
      .catch(() => {})
  }, [])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  const handleMethodChange = async (method: string) => {
    try {
      await inventoryService.updateValuationMethod(method as ValuationMethod)
      toast.success(`Valuation method set to ${method}`)
      await loadReport()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update valuation method.')
    }
  }

  const handleExportCsv = () => {
    if (!report) return
    const headers = ['Item Code', 'Item Name', 'Warehouse', 'Method', 'Qty On Hand', 'UOM', 'Weighted Unit Cost', 'Total Value']
    const rows = report.items.map((r) => [
      r.itemCode,
      r.itemName,
      r.warehouseName,
      r.valuationMethod,
      String(r.quantityOnHand),
      r.unitOfMeasure,
      String(r.weightedUnitCost),
      String(r.totalValue),
    ])
    downloadCsv('inventory-valuation.csv', headers, rows)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search items or warehouses..."
          />
          <FilterToolbar
            label="Warehouse"
            value={warehouseId}
            onChange={setWarehouseId}
            options={[
              { id: 'ALL', label: 'All warehouses' },
              ...warehouses.map((w) => ({ id: String(w.id), label: w.name })),
            ]}
          />
          {isAdmin && report && (
            <div className="w-44">
              <Select
                value={report.organizationValuationMethod}
                onChange={(v) => void handleMethodChange(v)}
                searchable={false}
                options={[
                  { value: 'FIFO', label: 'Method: FIFO' },
                  { value: 'WEIGHTED_AVG', label: 'Method: Weighted Avg' },
                ]}
              />
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportCsv}
            disabled={!report || report.items.length === 0}
          >
            <Download className="h-3.5 w-3.5 text-ink-subtle" />
            CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              void inventoryService.downloadValuationReportPdf({
                warehouseId: warehouseId !== 'ALL' ? Number(warehouseId) : undefined,
                search: search.trim() || undefined,
              })
            }
            disabled={!report || report.items.length === 0}
          >
            <Download className="h-3.5 w-3.5 text-ink-subtle" />
            PDF
          </Button>
        </div>
      </div>

      {report && (
        <SummaryStrip
          items={[
            {
              label: 'Valuation method',
              value: report.organizationValuationMethod === 'WEIGHTED_AVG' ? 'Weighted Avg' : 'FIFO',
            },
            {
              label: 'Valued stock lines',
              value: report.itemWarehouseCount,
            },
            {
              label: 'Total on hand',
              value: formatQuantity(report.totalQuantity),
            },
            {
              label: 'Total stock value',
              value: formatMoney(report.totalValuation, currency, 2),
              tone: 'success',
            },
          ]}
        />
      )}

      {isLoading ? (
        <PanelLoading message="Calculating inventory valuation layers..." />
      ) : error ? (
        <PanelError message={error} onRetry={() => void loadReport()} />
      ) : (
        <Panel>
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Item</TH>
                <TH>Warehouse</TH>
                <TH>Method</TH>
                <TH className="text-right">Qty on hand</TH>
                <TH className="text-right">Unit cost</TH>
                <TH className="text-right">Total value</TH>
              </tr>
            </THead>
            <TBody>
              {!report || report.items.length === 0 ? (
                <TR className="hover:bg-transparent">
                  <TD colSpan={6} className="p-0">
                    <TableEmptyState
                      icon={<Layers className="h-5 w-5" />}
                      title="No open valuation layers"
                      description="Receive goods (GRN), post opening stock, or complete production receipts to build FIFO / Weighted Average cost layers."
                    />
                  </TD>
                </TR>
              ) : (
                report.items.map((row) => (
                  <TR key={`${row.warehouseId}-${row.itemId}`}>
                    <TD>
                      <p className="font-medium text-ink">{row.itemName}</p>
                      <p className="text-xs text-ink-tertiary tabular-nums">
                        {row.itemCode} · {row.unitOfMeasure}
                      </p>
                    </TD>
                    <TD className="text-sm text-ink">{row.warehouseName}</TD>
                    <TD>
                      <Badge variant="neutral" size="sm">
                        {row.valuationMethod}
                      </Badge>
                    </TD>
                    <TD className="text-right tabular-nums text-ink">
                      {formatQuantity(row.quantityOnHand)} {row.unitOfMeasure}
                    </TD>
                    <TD className="text-right tabular-nums text-ink-subtle">
                      {formatMoney(row.weightedUnitCost, currency, 2)}
                    </TD>
                    <TD className="text-right tabular-nums font-medium text-ink">
                      {formatMoney(row.totalValue, currency, 2)}
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </Panel>
      )}
    </div>
  )
}
