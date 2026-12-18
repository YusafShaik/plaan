import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Download, Plus, PackageCheck } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Panel, PanelError, PanelLoading } from '../../components/ui/Panel'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Table, TBody, TD, TH, THead, TR, TableEmptyState } from '../../components/ui/Table'
import { inventoryService } from '../../services/inventoryService'
import { downloadCsv } from '../../lib/export'
import { formatQuantity } from '../../lib/format'
import { navigatePlaan } from '../../lib/navigate'
import type { LowStockAlert } from '../../types/inventory'

export function LowStockAlertsPage() {
  const [alerts, setAlerts] = useState<LowStockAlert[]>([])
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState<string>('ALL')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadAlerts = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const data = await inventoryService.getReorderAlerts()
      setAlerts(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load low-stock reorder alerts.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAlerts()
  }, [loadAlerts])

  const filtered = alerts.filter((a) => {
    if (severityFilter !== 'ALL' && a.severity !== severityFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      a.itemName.toLowerCase().includes(q) ||
      a.itemCode.toLowerCase().includes(q) ||
      (a.itemTypeName?.toLowerCase().includes(q) ?? false)
    )
  })

  const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL').length
  const totalSuggested = alerts.reduce((acc, a) => acc + (a.suggestedOrderQuantity || 0), 0)

  const handleExportCsv = () => {
    if (filtered.length === 0) return
    downloadCsv(
      'low-stock-reorder-alerts.csv',
      [
        'Item Code',
        'Item Name',
        'Severity',
        'On Hand',
        'Reserved',
        'Available',
        'On Order',
        'Reorder Level',
        'Safety Stock',
        'Suggested PO Qty',
        'UOM',
      ],
      filtered.map((a) => [
        a.itemCode,
        a.itemName,
        a.severity,
        a.onHandQuantity,
        a.reservedQuantity,
        a.availableQuantity,
        a.onOrderQuantity,
        a.reorderLevel ?? '',
        a.safetyStock ?? '',
        a.suggestedOrderQuantity,
        a.unitOfMeasure,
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
            placeholder="Search low-stock items..."
          />
          <FilterToolbar
            label="Severity"
            value={severityFilter}
            onChange={setSeverityFilter}
            options={[
              { id: 'ALL', label: 'All alerts' },
              { id: 'CRITICAL', label: 'Critical' },
              { id: 'LOW', label: 'Below reorder' },
            ]}
          />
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
          { label: 'Alerts', value: alerts.length },
          {
            label: 'Critical',
            value: criticalCount,
            tone: criticalCount > 0 ? 'destructive' : 'default',
          },
          { label: 'Suggested PO units', value: formatQuantity(totalSuggested) },
        ]}
      />

      {isLoading ? (
        <PanelLoading message="Evaluating stock levels against reorder thresholds..." />
      ) : error ? (
        <PanelError message={error} onRetry={() => void loadAlerts()} />
      ) : (
        <Panel>
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Item</TH>
                <TH>Severity</TH>
                <TH className="text-right">On hand</TH>
                <TH className="text-right">Reserved</TH>
                <TH className="text-right">Available</TH>
                <TH className="text-right">On order</TH>
                <TH className="text-right">Reorder lvl</TH>
                <TH className="text-right">Suggested PO</TH>
                <TH className="text-right" aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {filtered.length === 0 ? (
                <TR className="hover:bg-transparent">
                  <TD colSpan={9} className="p-0">
                    <TableEmptyState
                      icon={<PackageCheck className="h-5 w-5" />}
                      title="All configured stock levels look healthy"
                      description="Items with Reorder Level or Safety Stock configured appear here when Available + On Order drops below threshold."
                    />
                  </TD>
                </TR>
              ) : (
                filtered.map((a) => (
                  <TR key={a.itemId}>
                    <TD>
                      <p className="font-medium text-ink">{a.itemName}</p>
                      <p className="text-xs text-ink-tertiary tabular-nums">
                        {a.itemCode}
                        {a.leadTimeDays != null ? ` · ${a.leadTimeDays}d lead` : ''}
                      </p>
                    </TD>
                    <TD>
                      <Badge
                        variant={a.severity === 'CRITICAL' ? 'destructive' : 'warning'}
                        size="sm"
                      >
                        <AlertTriangle className="h-3 w-3 mr-1" />
                        {a.severity === 'CRITICAL' ? 'Critical' : 'Low'}
                      </Badge>
                    </TD>
                    <TD className="text-right tabular-nums text-ink-subtle">
                      {formatQuantity(a.onHandQuantity)}
                    </TD>
                    <TD className="text-right tabular-nums text-ink-subtle">
                      {formatQuantity(a.reservedQuantity)}
                    </TD>
                    <TD className="text-right tabular-nums font-medium text-ink">
                      {formatQuantity(a.availableQuantity)}
                    </TD>
                    <TD className="text-right tabular-nums text-ink-subtle">
                      {formatQuantity(a.onOrderQuantity)}
                    </TD>
                    <TD className="text-right tabular-nums text-ink-subtle">
                      {formatQuantity(a.reorderLevel ?? a.safetyStock ?? 0)}
                    </TD>
                    <TD className="text-right tabular-nums font-medium text-ink">
                      {formatQuantity(a.suggestedOrderQuantity)} {a.unitOfMeasure}
                    </TD>
                    <TD className="text-right whitespace-nowrap">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          navigatePlaan({
                            tab: 'procurement',
                            section: 'orders',
                            action: 'create',
                            preselect: {
                              itemId: a.itemId,
                              quantity:
                                a.suggestedOrderQuantity > 0
                                  ? a.suggestedOrderQuantity
                                  : a.reorderLevel ?? 1,
                            },
                          })
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Create Draft PO
                      </Button>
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
