import { useCallback, useEffect, useState } from 'react'
import { Layers, Play, ShoppingCart, Factory, X } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SearchInput } from '../../components/ui/Input'
import { Panel, PanelError, PanelLoading } from '../../components/ui/Panel'
import { Select } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Table, TBody, TD, TH, THead, TR, TableEmptyState } from '../../components/ui/Table'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { navigatePlaan } from '../../lib/navigate'
import { masterDataService } from '../../services/masterDataService'
import { manufacturingService } from '../../services/manufacturingService'
import type { Supplier } from '../../types/masterData'
import type { MrpRun, MrpSuggestion } from '../../types/manufacturing'

export function MrpWorkbenchPage() {
  const [runs, setRuns] = useState<MrpRun[]>([])
  const [activeRun, setActiveRun] = useState<MrpRun | null>(null)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [horizonDays, setHorizonDays] = useState('30')
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'PURCHASE_ORDER' | 'PRODUCTION_ORDER'>('ALL')
  const [search, setSearch] = useState('')

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [editedQty, setEditedQty] = useState<Record<number, string>>({})
  const [editedSupplier, setEditedSupplier] = useState<Record<number, string>>({})

  const [isLoading, setIsLoading] = useState(true)
  const [isRunning, setIsRunning] = useState(false)
  const [isConverting, setIsConverting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectRun = useCallback((run: MrpRun) => {
    setActiveRun(run)
    const open = run.suggestions.filter((s) => s.status === 'OPEN')
    setSelectedIds(new Set(open.map((s) => s.id)))
    const qMap: Record<number, string> = {}
    const sMap: Record<number, string> = {}
    run.suggestions.forEach((s) => {
      qMap[s.id] = String(s.netShortageQty)
      if (s.preferredSupplierId) sMap[s.id] = String(s.preferredSupplierId)
    })
    setEditedQty(qMap)
    setEditedSupplier(sMap)
  }, [])

  const loadInitial = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [runList, supRes] = await Promise.all([
        manufacturingService.listMrpRuns(),
        masterDataService.getSuppliers({ active: true, size: 100 }),
      ])
      setRuns(runList)
      setSuppliers(supRes.content)
      if (runList.length > 0) {
        const detailed = await manufacturingService.getMrpRunById(runList[0].id)
        selectRun(detailed)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load MRP workbench.')
    } finally {
      setIsLoading(false)
    }
  }, [selectRun])

  useEffect(() => {
    void loadInitial()
  }, [loadInitial])

  const handleRunMrp = async () => {
    setIsRunning(true)
    setError(null)
    try {
      const created = await manufacturingService.executeMrpRun(Number(horizonDays) || 30)
      setRuns((prev) => [created, ...prev])
      selectRun(created)
      toast.success(
        `${created.runNumber} completed: ${created.purchaseSuggestionsCount} Buy, ${created.productionSuggestionsCount} Make`
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'MRP planning run failed.')
    } finally {
      setIsRunning(false)
    }
  }

  const suggestions = activeRun?.suggestions ?? []
  const filtered = suggestions.filter((s) => {
    if (typeFilter !== 'ALL' && s.suggestionType !== typeFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return s.itemName.toLowerCase().includes(q) || s.itemCode.toLowerCase().includes(q)
  })

  const selectedOpenPo = filtered.filter(
    (s) => s.status === 'OPEN' && s.suggestionType === 'PURCHASE_ORDER' && selectedIds.has(s.id)
  )
  const selectedOpenMo = filtered.filter(
    (s) => s.status === 'OPEN' && s.suggestionType === 'PRODUCTION_ORDER' && selectedIds.has(s.id)
  )

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleConvertPos = async () => {
    if (selectedOpenPo.length === 0 || !activeRun) return
    setIsConverting(true)
    try {
      const pos = await manufacturingService.convertMrpToPurchaseOrders(
        selectedOpenPo.map((s) => ({
          suggestionId: s.id,
          supplierId: editedSupplier[s.id] ? Number(editedSupplier[s.id]) : s.preferredSupplierId,
          quantity: editedQty[s.id] ? Number(editedQty[s.id]) : s.netShortageQty,
        }))
      )
      toast.success(`Generated ${pos.length} Draft Purchase Order${pos.length === 1 ? '' : 's'}`)
      const fresh = await manufacturingService.getMrpRunById(activeRun.id)
      selectRun(fresh)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate Draft POs.')
    } finally {
      setIsConverting(false)
    }
  }

  const handleConvertMos = async () => {
    if (selectedOpenMo.length === 0 || !activeRun) return
    setIsConverting(true)
    try {
      const mos = await manufacturingService.convertMrpToProductionOrders(
        selectedOpenMo.map((s) => ({
          suggestionId: s.id,
          quantity: editedQty[s.id] ? Number(editedQty[s.id]) : s.netShortageQty,
        }))
      )
      toast.success(`Generated ${mos.length} Planned Production Order${mos.length === 1 ? '' : 's'}`)
      const fresh = await manufacturingService.getMrpRunById(activeRun.id)
      selectRun(fresh)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate Planned MOs.')
    } finally {
      setIsConverting(false)
    }
  }

  const handleDismiss = async (sug: MrpSuggestion) => {
    if (!activeRun) return
    try {
      await manufacturingService.dismissMrpSuggestion(sug.id)
      const fresh = await manufacturingService.getMrpRunById(activeRun.id)
      selectRun(fresh)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to dismiss suggestion.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search MRP items..."
            className="w-56"
          />
          <FilterToolbar
            label="View"
            value={typeFilter}
            onChange={(v) => setTypeFilter(v as 'ALL' | 'PURCHASE_ORDER' | 'PRODUCTION_ORDER')}
            options={[
              { id: 'ALL', label: 'All (Buy & Make)' },
              { id: 'PURCHASE_ORDER', label: 'Buy (PO)' },
              { id: 'PRODUCTION_ORDER', label: 'Make (MO)' },
            ]}
          />
          {runs.length > 0 && activeRun && (
            <div className="w-40">
              <Select
                value={String(activeRun.id)}
                onChange={(id) => {
                  void manufacturingService.getMrpRunById(Number(id)).then(selectRun)
                }}
                searchable={false}
                options={runs.map((r) => ({
                  value: String(r.id),
                  label: `${r.runNumber} (${r.horizonDays}d)`,
                }))}
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-32">
            <Select
              value={horizonDays}
              onChange={setHorizonDays}
              searchable={false}
              options={[
                { value: '14', label: 'Horizon: 14d' },
                { value: '30', label: 'Horizon: 30d' },
                { value: '60', label: 'Horizon: 60d' },
                { value: '90', label: 'Horizon: 90d' },
              ]}
            />
          </div>
          <Button variant="primary" size="sm" isLoading={isRunning} onClick={() => void handleRunMrp()}>
            <Play className="h-3.5 w-3.5" />
            Run MRP
          </Button>
          {selectedOpenPo.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              isLoading={isConverting}
              onClick={() => void handleConvertPos()}
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              Generate Draft POs ({selectedOpenPo.length})
            </Button>
          )}
          {selectedOpenMo.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              isLoading={isConverting}
              onClick={() => void handleConvertMos()}
            >
              <Factory className="h-3.5 w-3.5" />
              Generate Planned MOs ({selectedOpenMo.length})
            </Button>
          )}
        </div>
      </div>

      {activeRun && (
        <SummaryStrip
          items={[
            { label: 'Active run', value: `${activeRun.runNumber} (${activeRun.horizonDays}d)` },
            { label: 'Items evaluated', value: activeRun.totalItemsEvaluated },
            { label: 'Buy suggestions', value: activeRun.purchaseSuggestionsCount },
            { label: 'Make suggestions', value: activeRun.productionSuggestionsCount },
          ]}
        />
      )}

      {isLoading ? (
        <PanelLoading message="Loading MRP runs..." />
      ) : error ? (
        <PanelError message={error} onRetry={() => void loadInitial()} />
      ) : !activeRun ? (
        <Panel>
          <TableEmptyState
            icon={<Layers className="h-5 w-5" />}
            title="No MRP runs yet"
            description="Run MRP to net open Sales Orders, Production Orders, and Safety Stock against inventory and open POs."
            action={
              <Button variant="primary" size="sm" onClick={() => void handleRunMrp()}>
                <Play className="h-3.5 w-3.5" />
                Run MRP now
              </Button>
            }
          />
        </Panel>
      ) : (
        <Panel>
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH className="w-8" />
                <TH>Item</TH>
                <TH>Action</TH>
                <TH className="text-right">Gross + Safety</TH>
                <TH className="text-right">Stock + On order</TH>
                <TH className="text-right">Order qty</TH>
                <TH>Supplier / Schedule</TH>
                <TH>Status</TH>
                <TH className="text-right" aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {filtered.length === 0 ? (
                <TR className="hover:bg-transparent">
                  <TD colSpan={9} className="p-0">
                    <TableEmptyState
                      icon={<Layers className="h-5 w-5" />}
                      title="No net shortages detected"
                      description="All open Sales Orders, Production Orders, and Safety Stock thresholds are covered by current inventory and open orders."
                    />
                  </TD>
                </TR>
              ) : (
                filtered.map((s) => {
                  const isOpen = s.status === 'OPEN'
                  return (
                    <TR key={s.id}>
                      <TD>
                        {isOpen && (
                          <input
                            type="checkbox"
                            checked={selectedIds.has(s.id)}
                            onChange={() => toggleSelect(s.id)}
                            className="h-3.5 w-3.5 rounded border-hairline-strong accent-primary cursor-pointer"
                          />
                        )}
                      </TD>
                      <TD>
                        <p className="font-medium text-ink">{s.itemName}</p>
                        <p className="text-xs text-ink-tertiary tabular-nums">
                          {s.itemCode} · {s.unitOfMeasure}
                        </p>
                      </TD>
                      <TD>
                        <Badge
                          variant={s.suggestionType === 'PURCHASE_ORDER' ? 'info' : 'warning'}
                          size="sm"
                        >
                          {s.suggestionType === 'PURCHASE_ORDER' ? 'Buy (PO)' : 'Make (MO)'}
                        </Badge>
                      </TD>
                      <TD className="text-right tabular-nums text-xs text-ink-subtle">
                        {formatQuantity(s.grossReqQty)}
                        {s.safetyStockQty > 0 ? ` + ${formatQuantity(s.safetyStockQty)}` : ''}
                      </TD>
                      <TD className="text-right tabular-nums text-xs text-ink-subtle">
                        {formatQuantity(s.onHandQty)} + {formatQuantity(s.onOrderQty)}
                      </TD>
                      <TD className="text-right">
                        {isOpen ? (
                          <input
                            type="number"
                            min="0.001"
                            step="any"
                            value={editedQty[s.id] ?? String(s.netShortageQty)}
                            onChange={(e) =>
                              setEditedQty((prev) => ({ ...prev, [s.id]: e.target.value }))
                            }
                            className="w-24 rounded border border-hairline bg-surface-1 px-2 py-1 text-right text-xs font-medium tabular-nums text-ink focus:outline-none focus:border-primary"
                          />
                        ) : (
                          <span className="tabular-nums font-medium text-ink">
                            {formatQuantity(s.netShortageQty)}
                          </span>
                        )}
                      </TD>
                      <TD>
                        {isOpen && s.suggestionType === 'PURCHASE_ORDER' ? (
                          <div className="space-y-1">
                            <select
                              value={editedSupplier[s.id] ?? ''}
                              onChange={(e) =>
                                setEditedSupplier((prev) => ({
                                  ...prev,
                                  [s.id]: e.target.value,
                                }))
                              }
                              className="w-40 rounded border border-hairline bg-surface-1 px-2 py-1 text-xs text-ink"
                            >
                              <option value="">Select supplier</option>
                              {suppliers.map((sup) => (
                                <option key={sup.id} value={sup.id}>
                                  {sup.name}
                                </option>
                              ))}
                            </select>
                            <p className="text-[11px] text-ink-tertiary tabular-nums">
                              Order {formatShortDate(s.suggestedOrderDate)} · Due{' '}
                              {formatShortDate(s.requiredByDate)}
                            </p>
                          </div>
                        ) : (
                          <div className="text-xs text-ink-subtle tabular-nums">
                            Start {formatShortDate(s.suggestedOrderDate)} · Due{' '}
                            {formatShortDate(s.requiredByDate)}
                          </div>
                        )}
                      </TD>
                      <TD>
                        {s.status === 'CONVERTED' && s.convertedRefNumber ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigatePlaan(
                                s.suggestionType === 'PURCHASE_ORDER'
                                  ? {
                                      tab: 'procurement',
                                      section: 'orders',
                                      openId: s.convertedRefId ?? undefined,
                                    }
                                  : {
                                      tab: 'manufacturing',
                                      section: 'production-orders',
                                      openId: s.convertedRefId ?? undefined,
                                    }
                              )
                            }
                            className="inline-flex items-center rounded bg-success-soft px-2 py-0.5 text-xs font-medium text-success hover:underline cursor-pointer tabular-nums"
                          >
                            {s.convertedRefNumber}
                          </button>
                        ) : (
                          <Badge
                            variant={s.status === 'OPEN' ? 'neutral' : 'destructive'}
                            size="sm"
                          >
                            {s.status}
                          </Badge>
                        )}
                      </TD>
                      <TD className="text-right">
                        {isOpen && (
                          <button
                            type="button"
                            onClick={() => void handleDismiss(s)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-tertiary hover:bg-surface-2 hover:text-destructive cursor-pointer"
                            title="Dismiss"
                            aria-label="Dismiss"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </TD>
                    </TR>
                  )
                })
              )}
            </TBody>
          </Table>
        </Panel>
      )}
    </div>
  )
}
