import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, ClipboardCheck, Clock, Layers, Plus, Send } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DateField } from '../../components/ui/DateField'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Input, Textarea } from '../../components/ui/Input'
import { Modal, ModalFooter, ModalHeader } from '../../components/ui/Modal'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import { Select } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Table, TBody, TD, TH, THead, TR, TableEmptyState } from '../../components/ui/Table'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { confirmAction, toast } from '../../lib/feedback'
import { useAuth } from '../../hooks/useAuth'
import { isOrgAdminUser } from '../../lib/moduleAccess'
import { masterDataService } from '../../services/masterDataService'
import { orgConfigService } from '../../services/orgConfigService'
import { warehouseBinService } from '../../services/warehouseBinService'
import type { OrgUser } from '../../types/config'
import type { Warehouse } from '../../types/masterData'
import type {
  AbcClassificationRow,
  CycleCount,
  CycleCountStatus,
  WarehouseBin,
} from '../../types/warehouseBins'

const STATUS_BADGE: Record<CycleCountStatus, { variant: BadgeVariant; label: string }> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  IN_PROGRESS: { variant: 'info', label: 'In progress' },
  PENDING_APPROVAL: { variant: 'warning', label: 'Pending approval' },
  POSTED: { variant: 'success', label: 'Posted' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

const ABC_BADGE: Record<string, BadgeVariant> = {
  A: 'destructive',
  B: 'warning',
  C: 'neutral',
}

export interface CycleCountsPageProps {
  isGenerateOpen?: boolean
  setIsGenerateOpen?: (open: boolean) => void
}

export function CycleCountsPage({
  isGenerateOpen: controlledGenerateOpen,
  setIsGenerateOpen: setControlledGenerateOpen,
}: CycleCountsPageProps = {}) {
  const { organization, user } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const [counts, setCounts] = useState<CycleCount[]>([])
  const [orgUsers, setOrgUsers] = useState<OrgUser[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [statusFilter, setStatusFilter] = useState<CycleCountStatus | ''>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [activeSheet, setActiveSheet] = useState<CycleCount | null>(null)
  const [draftEntries, setDraftEntries] = useState<Record<number, string>>({})
  const [isActionLoading, setIsActionLoading] = useState(false)

  // Generate modal
  const [internalGenerateModal, setInternalGenerateModal] = useState(false)
  const showGenerateModal =
    controlledGenerateOpen !== undefined ? controlledGenerateOpen : internalGenerateModal
  const setShowGenerateModal = setControlledGenerateOpen ?? setInternalGenerateModal
  const [genWarehouseId, setGenWarehouseId] = useState<string>('')
  const [genZone, setGenZone] = useState('')
  const [genAbc, setGenAbc] = useState<'ALL' | 'A' | 'B' | 'C'>('ALL')
  const [genBinId, setGenBinId] = useState<string>('')
  const [genBins, setGenBins] = useState<WarehouseBin[]>([])
  const [genDate, setGenDate] = useState(() => new Date().toISOString().split('T')[0])
  const [genNotes, setGenNotes] = useState('')
  const [genError, setGenError] = useState<string | null>(null)

  // ABC analysis modal
  const [showAbcModal, setShowAbcModal] = useState(false)
  const [abcRows, setAbcRows] = useState<AbcClassificationRow[]>([])
  const [abcWhFilter, setAbcWhFilter] = useState<string>('')

  const loadCounts = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const list = await warehouseBinService.listCycleCounts(statusFilter || undefined)
      setCounts(list)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load cycle counts')
    } finally {
      setIsLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    void loadCounts()
    orgConfigService.getOrgUsers().then(setOrgUsers).catch(() => {})
  }, [loadCounts])

  useEffect(() => {
    masterDataService
      .getWarehouses({ active: true, size: 100 })
      .then((res) => {
        setWarehouses(res.content)
        if (res.content.length > 0 && !genWarehouseId) {
          setGenWarehouseId(String(res.content[0].id))
        }
      })
      .catch(() => {})
  }, [genWarehouseId])

  useEffect(() => {
    if (!genWarehouseId) {
      setGenBins([])
      return
    }
    warehouseBinService
      .listBins(Number(genWarehouseId), true)
      .then(setGenBins)
      .catch(() => setGenBins([]))
  }, [genWarehouseId])

  const openWorksheet = (cc: CycleCount) => {
    setActiveSheet(cc)
    const map: Record<number, string> = {}
    cc.items.forEach((it) => {
      map[it.id] = it.countedQty != null ? String(it.countedQty) : ''
    })
    setDraftEntries(map)
  }

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault()
    if (!genWarehouseId) {
      setGenError('Select a warehouse.')
      return
    }
    setIsActionLoading(true)
    setGenError(null)
    try {
      const created = await warehouseBinService.generateCycleCount({
        warehouseId: Number(genWarehouseId),
        zone: genZone.trim() || null,
        abcClass: genAbc,
        binId: genBinId ? Number(genBinId) : null,
        countDate: genDate,
        notes: genNotes.trim() || undefined,
      })
      toast.success(`Cycle count ${created.countNumber} generated (${created.totalLines} lines)`)
      setShowGenerateModal(false)
      setGenZone('')
      setGenBinId('')
      setGenNotes('')
      await loadCounts()
      openWorksheet(created)
    } catch (err: unknown) {
      setGenError(err instanceof Error ? err.message : 'Failed to generate cycle count')
    } finally {
      setIsActionLoading(false)
    }
  }

  const buildCountPayload = () => {
    if (!activeSheet) return []
    return activeSheet.items.map((it) => {
      const raw = draftEntries[it.id]
      const parsed = raw !== undefined && raw.trim() !== '' ? Number(raw) : null
      return {
        cycleCountItemId: it.id,
        countedQty: parsed != null && Number.isFinite(parsed) ? parsed : null,
      }
    })
  }

  const handleSaveCounts = async () => {
    if (!activeSheet) return
    setIsActionLoading(true)
    try {
      const updated = await warehouseBinService.saveCounts(activeSheet.id, {
        items: buildCountPayload(),
      })
      toast.success('Physical counts saved')
      openWorksheet(updated)
      await loadCounts()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save counts')
    } finally {
      setIsActionLoading(false)
    }
  }

  const handleSubmitApproval = async () => {
    if (!activeSheet) return
    setIsActionLoading(true)
    try {
      await warehouseBinService.saveCounts(activeSheet.id, { items: buildCountPayload() })
      const submitted = await warehouseBinService.submitForApproval(activeSheet.id)
      toast.success(`${submitted.countNumber} submitted for approval`)
      openWorksheet(submitted)
      await loadCounts()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit cycle count')
    } finally {
      setIsActionLoading(false)
    }
  }

  const handleApproveAndPost = async () => {
    if (!activeSheet) return
    const ok = await confirmAction({
      title: `Approve & post ${activeSheet.countNumber}?`,
      description: 'Non-zero count variances will automatically create and post valued Stock Adjustments.',
      confirmLabel: 'Approve & post',
    })
    if (!ok) return
    setIsActionLoading(true)
    try {
      await warehouseBinService.saveCounts(activeSheet.id, { items: buildCountPayload() })
      const posted = await warehouseBinService.approveAndPost(activeSheet.id)
      toast.success(
        posted.postedAdjustmentNumber
          ? `Posted cycle count & Stock Adjustment ${posted.postedAdjustmentNumber}`
          : `Posted cycle count ${posted.countNumber} (zero variance)`
      )
      openWorksheet(posted)
      await loadCounts()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to post cycle count')
    } finally {
      setIsActionLoading(false)
    }
  }

  const openAbcPreview = async (whId?: number) => {
    setShowAbcModal(true)
    try {
      const list = await warehouseBinService.getAbcClassification(whId)
      setAbcRows(list)
    } catch {
      setAbcRows([])
    }
  }

  const canEdit = activeSheet && activeSheet.status !== 'POSTED' && activeSheet.status !== 'CANCELLED'
  const eligibleApprovers = orgUsers.filter(
    (u) =>
      u.active &&
      (u.role === 'ROLE_ORG_ADMIN' ||
        u.role === 'ROLE_ADMIN' ||
        u.role === 'ROLE_MANAGER' ||
        u.role === 'ROLE_STORE_MANAGER')
  )
  const approverSummary =
    eligibleApprovers.length > 0
      ? `Org Admin / Manager (${eligibleApprovers.map((u) => u.fullName).join(', ')})`
      : 'Org Admin / Admin / Manager'
  const canApproveCycleCount =
    isOrgAdminUser(user) ||
    user?.role === 'ROLE_MANAGER' ||
    user?.role === 'ROLE_STORE_MANAGER'

  return (
    <div className="space-y-4">
      <SummaryStrip
        items={[
          { label: 'Total sheets', value: counts.length },
          {
            label: 'Open / In progress',
            value: counts.filter((c) => c.status === 'DRAFT' || c.status === 'IN_PROGRESS').length,
          },
          {
            label: 'Pending approval',
            value: counts.filter((c) => c.status === 'PENDING_APPROVAL').length,
          },
          {
            label: 'Posted adjustments',
            value: counts.filter((c) => c.status === 'POSTED').length,
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <FilterToolbar
          label="Status"
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as CycleCountStatus | '')}
          options={[
            { id: '', label: 'All sheets' },
            { id: 'DRAFT', label: 'Draft' },
            { id: 'IN_PROGRESS', label: 'In progress' },
            { id: 'PENDING_APPROVAL', label: 'Pending approval' },
            { id: 'POSTED', label: 'Posted' },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void openAbcPreview(abcWhFilter ? Number(abcWhFilter) : undefined)}
          >
            <Layers className="h-3.5 w-3.5" />
            ABC Pareto
          </Button>
          {controlledGenerateOpen === undefined && (
            <Button variant="primary" size="sm" onClick={() => setShowGenerateModal(true)}>
              <Plus className="h-3.5 w-3.5" />
              Generate cycle count
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <PanelLoading message="Loading cycle count sheets..." />
      ) : error ? (
        <PanelError message={error} onRetry={() => void loadCounts()} />
      ) : counts.length === 0 ? (
        <TableEmptyState
          title="No cycle count sheets yet"
          description="Generate an ABC or Zone cycle count sheet to reconcile physical bin stock with system balances."
        />
      ) : (
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH>Count #</TH>
              <TH>Date</TH>
              <TH>Warehouse</TH>
              <TH>Scope</TH>
              <TH className="text-right">Lines</TH>
              <TH className="text-right">Variances</TH>
              <TH className="text-right">Value impact</TH>
              <TH>Status</TH>
              <TH className="text-right">Action</TH>
            </tr>
          </THead>
          <TBody>
            {counts.map((c) => {
              const st = STATUS_BADGE[c.status]
              return (
                <TR key={c.id} clickable onClick={() => openWorksheet(c)}>
                  <TD className="font-medium text-ink tabular-nums">{c.countNumber}</TD>
                  <TD className="text-ink-subtle">{formatShortDate(c.countDate)}</TD>
                  <TD>
                    <p className="font-medium text-ink">{c.warehouseName}</p>
                    <p className="text-xs text-ink-subtle">{c.warehouseCode}</p>
                  </TD>
                  <TD className="text-xs text-ink-subtle">
                    ABC: {c.abcClass || 'ALL'}
                    {c.zone ? ` · Zone ${c.zone}` : ''}
                  </TD>
                  <TD className="text-right tabular-nums">{c.totalLines}</TD>
                  <TD className="text-right tabular-nums">
                    {c.varianceLines > 0 ? (
                      <Badge variant="warning" size="sm">
                        {c.varianceLines}
                      </Badge>
                    ) : (
                      '0'
                    )}
                  </TD>
                  <TD className="text-right tabular-nums font-medium">
                    {formatMoney(c.totalVarianceValue, currency)}
                  </TD>
                  <TD>
                    <Badge variant={st.variant} size="sm">
                      {st.label}
                    </Badge>
                    {c.status === 'PENDING_APPROVAL' && (
                      <p className="mt-0.5 text-[11px] text-ink-tertiary truncate max-w-[200px]">
                        Awaiting {approverSummary}
                      </p>
                    )}
                  </TD>
                  <TD className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        openWorksheet(c)
                      }}
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      {c.status === 'POSTED' ? 'View' : 'Count'}
                    </Button>
                  </TD>
                </TR>
              )
            })}
          </TBody>
        </Table>
      )}

      {/* Generate Cycle Count Modal */}
      <Modal
        isOpen={showGenerateModal}
        onClose={() => setShowGenerateModal(false)}
        className="!max-w-[520px] max-h-[90vh] overflow-y-auto"
      >
        <ModalHeader
          title="Generate Cycle Count Sheet"
          subtitle="Snapshot live system balances by Warehouse, Zone, Bin, or ABC Pareto class."
          onClose={() => setShowGenerateModal(false)}
        />
        <form onSubmit={handleGenerate} className="space-y-4">
          {genError && <Alert variant="destructive">{genError}</Alert>}
          <Select
            label="Warehouse *"
            value={genWarehouseId}
            onChange={(val) => {
              setGenWarehouseId(val)
              setGenBinId('')
            }}
            options={warehouses.map((w) => ({
              value: String(w.id),
              label: `${w.name} (${w.warehouseCode})`,
            }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="ABC value class"
              value={genAbc}
              onChange={(v) => setGenAbc(v as 'ALL' | 'A' | 'B' | 'C')}
              options={[
                { value: 'ALL', label: 'All items (A + B + C)' },
                { value: 'A', label: 'Class A (Top 80% value)' },
                { value: 'B', label: 'Class B (Next 15% value)' },
                { value: 'C', label: 'Class C (Remaining 5%)' },
              ]}
            />
            <DateField
              label="Count date *"
              value={genDate}
              onChange={(e) => setGenDate(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Zone filter (optional)"
              placeholder="e.g. Z-A"
              value={genZone}
              onChange={(e) => setGenZone(e.target.value)}
            />
            <Select
              label="Specific bin (optional)"
              value={genBinId}
              onChange={setGenBinId}
              placeholder="All bins / warehouse"
              options={[
                { value: '', label: 'All bins / warehouse' },
                ...genBins.map((b) => ({ value: String(b.id), label: b.fullLocationCode })),
              ]}
            />
          </div>
          <Textarea
            label="Notes"
            rows={2}
            value={genNotes}
            onChange={(e) => setGenNotes(e.target.value)}
          />
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => setShowGenerateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isActionLoading}>
              Generate sheet
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* Worksheet Modal */}
      <Modal
        isOpen={Boolean(activeSheet)}
        onClose={() => setActiveSheet(null)}
        className="!max-w-[920px] max-h-[90vh] overflow-y-auto"
      >
        <ModalHeader
          title={activeSheet ? `Cycle Count ${activeSheet.countNumber}` : 'Cycle Count'}
          subtitle={
            activeSheet
              ? `${activeSheet.warehouseName} · ${formatShortDate(activeSheet.countDate)} · ABC ${activeSheet.abcClass || 'ALL'}${
                  activeSheet.postedAdjustmentNumber
                    ? ` · Posted Adjustment ${activeSheet.postedAdjustmentNumber}`
                    : ''
                }`
              : undefined
          }
          onClose={() => setActiveSheet(null)}
        />
        {activeSheet && (
          <div className="space-y-4">
            {activeSheet.status === 'PENDING_APPROVAL' && (
              <div className="rounded-lg border border-hairline bg-surface-2/40 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12.5px] font-medium text-ink">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-warning" />
                    <span>Awaiting approval from {approverSummary}</span>
                  </div>
                  <span className="text-[11.5px] text-ink-tertiary">
                    Role: Org Admin / Admin / Manager
                  </span>
                </div>
                {eligibleApprovers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-5">
                    {eligibleApprovers.map((approver) => (
                      <span
                        key={approver.id}
                        className="inline-flex items-center gap-1 rounded-md border border-hairline bg-surface-1 px-2 py-0.5 text-[11px] text-ink-subtle"
                      >
                        <span className="font-medium text-ink">{approver.fullName}</span>
                        {approver.email && (
                          <span className="text-ink-tertiary">· {approver.email}</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="overflow-x-auto">
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Item</TH>
                    <TH>Bin</TH>
                    <TH>ABC</TH>
                    <TH className="text-right">System qty</TH>
                    <TH className="text-right w-32">Counted qty</TH>
                    <TH className="text-right">Variance</TH>
                    <TH className="text-right">Value impact</TH>
                  </tr>
                </THead>
                <TBody>
                  {activeSheet.items.map((line) => {
                    const rawVal = draftEntries[line.id] ?? ''
                    const parsed = rawVal.trim() !== '' ? Number(rawVal) : line.countedQty ?? null
                    const liveVariance =
                      parsed != null && Number.isFinite(parsed)
                        ? parsed - line.systemQty
                        : line.varianceQty
                    const liveImpact = liveVariance * line.unitCostSnapshot
                    return (
                      <TR key={line.id}>
                        <TD>
                          <p className="font-medium text-ink">{line.itemName}</p>
                          <p className="text-xs text-ink-subtle">
                            {line.itemCode} · {line.unitOfMeasure}
                          </p>
                        </TD>
                        <TD className="text-xs text-ink-subtle">
                          {line.binCode
                            ? [line.zone, line.rack, line.binCode].filter(Boolean).join(' / ')
                            : 'Warehouse'}
                        </TD>
                        <TD>
                          <Badge variant={ABC_BADGE[line.abcClass] || 'neutral'} size="sm">
                            {line.abcClass}
                          </Badge>
                        </TD>
                        <TD className="text-right tabular-nums text-ink-subtle">
                          {formatQuantity(line.systemQty)}
                        </TD>
                        <TD className="text-right">
                          {canEdit ? (
                            <Input
                              dense
                              type="number"
                              min="0"
                              step="any"
                              value={rawVal}
                              onChange={(e) =>
                                setDraftEntries((prev) => ({ ...prev, [line.id]: e.target.value }))
                              }
                              className="w-28 ml-auto [&_input]:text-right [&_input]:tabular-nums"
                            />
                          ) : (
                            <span className="tabular-nums font-medium">
                              {line.countedQty != null ? formatQuantity(line.countedQty) : '—'}
                            </span>
                          )}
                        </TD>
                        <TD className="text-right tabular-nums">
                          {parsed == null ? (
                            '—'
                          ) : (
                            <Badge
                              variant={
                                liveVariance === 0
                                  ? 'neutral'
                                  : liveVariance > 0
                                  ? 'success'
                                  : 'destructive'
                              }
                              size="sm"
                            >
                              {liveVariance > 0 ? '+' : ''}
                              {formatQuantity(liveVariance)}
                            </Badge>
                          )}
                        </TD>
                        <TD className="text-right tabular-nums text-xs">
                          {parsed == null ? '—' : formatMoney(liveImpact, currency)}
                        </TD>
                      </TR>
                    )
                  })}
                </TBody>
              </Table>
            </div>

            <ModalFooter>
              <Button type="button" variant="secondary" onClick={() => setActiveSheet(null)}>
                Close
              </Button>
              {canEdit && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    isLoading={isActionLoading}
                    onClick={() => void handleSaveCounts()}
                  >
                    Save counts
                  </Button>
                  {activeSheet.status !== 'PENDING_APPROVAL' && (
                    <Button
                      type="button"
                      variant="secondary"
                      isLoading={isActionLoading}
                      onClick={() => void handleSubmitApproval()}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Submit approval
                    </Button>
                  )}
                  {canApproveCycleCount ? (
                    <Button
                      type="button"
                      variant="primary"
                      isLoading={isActionLoading}
                      onClick={() => void handleApproveAndPost()}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve &amp; post
                    </Button>
                  ) : (
                    <span className="text-[12px] text-ink-tertiary">
                      Awaiting Org Admin, Admin, or Manager sign-off
                    </span>
                  )}
                </>
              )}
            </ModalFooter>
          </div>
        )}
      </Modal>

      {/* ABC Pareto Classification Modal */}
      <Modal
        isOpen={showAbcModal}
        onClose={() => setShowAbcModal(false)}
        className="!max-w-[760px] max-h-[90vh] overflow-y-auto"
      >
        <ModalHeader
          title="ABC Inventory Classification"
          subtitle="Pareto value ranking: Class A (top 80% value), B (next 15%), C (bottom 5%)."
          onClose={() => setShowAbcModal(false)}
        />
        <div className="space-y-3">
          <Select
            label="Filter warehouse"
            value={abcWhFilter}
            onChange={(val) => {
              setAbcWhFilter(val)
              void openAbcPreview(val ? Number(val) : undefined)
            }}
            options={[
              { value: '', label: 'All warehouses' },
              ...warehouses.map((w) => ({ value: String(w.id), label: w.name })),
            ]}
          />
          {abcRows.length === 0 ? (
            <TableEmptyState
              title="No valued stock layers found"
              description="Post stock receipts to populate ABC inventory classification."
            />
          ) : (
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>Item</TH>
                  <TH>Warehouse</TH>
                  <TH className="text-right">Qty</TH>
                  <TH className="text-right">Value</TH>
                  <TH className="text-right">Cum. %</TH>
                  <TH>ABC</TH>
                </tr>
              </THead>
              <TBody>
                {abcRows.map((r) => (
                  <TR key={`${r.warehouseId}-${r.itemId}`}>
                    <TD>
                      <p className="font-medium text-ink">{r.itemName}</p>
                      <p className="text-xs text-ink-subtle">{r.itemCode}</p>
                    </TD>
                    <TD className="text-ink-subtle">{r.warehouseName}</TD>
                    <TD className="text-right tabular-nums">{formatQuantity(r.onHandQty)}</TD>
                    <TD className="text-right tabular-nums font-medium">
                      {formatMoney(r.totalValue, currency)}
                    </TD>
                    <TD className="text-right tabular-nums text-ink-subtle">
                      {r.cumulativeSharePercent.toFixed(1)}%
                    </TD>
                    <TD>
                      <Badge variant={ABC_BADGE[r.abcClass] || 'neutral'} size="sm">
                        {r.abcClass}
                      </Badge>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>
      </Modal>
    </div>
  )
}
