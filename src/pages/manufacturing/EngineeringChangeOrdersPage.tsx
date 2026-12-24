import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  GitCompare,
  Plus,
  Rocket,
  Send,
  XCircle,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Modal, ModalFooter, ModalHeader } from '../../components/ui/Modal'
import { Input, Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
} from '../../components/ui/Table'
import { manufacturingService } from '../../services/manufacturingService'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { confirmAction, toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
import type {
  Bom,
  BomDiffResponse,
  BomDiffType,
  EcoStatus,
  EngineeringChangeOrder,
} from '../../types/manufacturing'

const STATUS_FILTERS: Array<{ id: EcoStatus | ''; label: string }> = [
  { id: '', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'IN_REVIEW', label: 'In review' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'IMPLEMENTED', label: 'Implemented' },
  { id: 'REJECTED', label: 'Rejected' },
]

const STATUS_BADGE: Record<EcoStatus, { variant: BadgeVariant; label: string }> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  IN_REVIEW: { variant: 'warning', label: 'In review' },
  APPROVED: { variant: 'info', label: 'Approved' },
  IMPLEMENTED: { variant: 'success', label: 'Implemented' },
  REJECTED: { variant: 'destructive', label: 'Rejected' },
}

const DIFF_BADGE: Record<BomDiffType, { variant: BadgeVariant; label: string; rowClass: string }> = {
  ADDED: { variant: 'success', label: 'Added', rowClass: 'bg-emerald-50/60' },
  REMOVED: { variant: 'destructive', label: 'Removed', rowClass: 'bg-rose-50/60' },
  CHANGED: { variant: 'warning', label: 'Changed', rowClass: 'bg-amber-50/60' },
  UNCHANGED: { variant: 'neutral', label: 'Unchanged', rowClass: '' },
}

export interface EngineeringChangeOrdersPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  showCreateButton?: boolean
}

export function EngineeringChangeOrdersPage({
  isModalOpen: controlledOpen,
  setIsModalOpen: setControlledOpen,
  showCreateButton = true,
}: EngineeringChangeOrdersPageProps = {}) {
  const [ecos, setEcos] = useState<EngineeringChangeOrder[]>([])
  const [statusFilter, setStatusFilter] = useState<EcoStatus | ''>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [internalOpen, setInternalOpen] = useState(false)
  const isCreateOpen = controlledOpen !== undefined ? controlledOpen : internalOpen
  const setIsCreateOpen = setControlledOpen || setInternalOpen

  const [selectedEco, setSelectedEco] = useState<EngineeringChangeOrder | null>(null)
  const [diff, setDiff] = useState<BomDiffResponse | null>(null)
  const [diffLoading, setDiffLoading] = useState(false)
  const [effDateInput, setEffDateInput] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  // Create ECO modal state
  const [allBoms, setAllBoms] = useState<Bom[]>([])
  const [itemId, setItemId] = useState<string>('')
  const [fromBomId, setFromBomId] = useState<string>('')
  const [toBomId, setToBomId] = useState<string>('')
  const [reason, setReason] = useState('')
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [changeSummary, setChangeSummary] = useState('')
  const [impactNotes, setImpactNotes] = useState('')
  const [creating, setCreating] = useState(false)

  const loadEcos = useCallback(() => {
    setLoading(true)
    manufacturingService
      .listEcos(statusFilter)
      .then((res) => {
        setEcos(res)
        setError(null)
        setLoading(false)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load change orders.')
        setLoading(false)
      })
  }, [statusFilter])

  useEffect(() => {
    loadEcos()
  }, [loadEcos])

  useEffect(() => {
    if (!isCreateOpen) return
    manufacturingService
      .getBoms({ size: 200, sortBy: 'createdAt', direction: 'desc' })
      .then((res) => setAllBoms(res.content))
      .catch(() => {})
  }, [isCreateOpen])

  useEffect(() => {
    if (!selectedEco) {
      setDiff(null)
      return
    }
    setEffDateInput(selectedEco.effectiveDate || new Date().toISOString().slice(0, 10))
    if (!selectedEco.fromBomId) {
      setDiff(null)
      return
    }
    setDiffLoading(true)
    manufacturingService
      .diffBoms(selectedEco.fromBomId, selectedEco.toBomId)
      .then((res) => {
        setDiff(res)
        setDiffLoading(false)
      })
      .catch(() => {
        setDiff(null)
        setDiffLoading(false)
      })
  }, [selectedEco])

  const productOptions = useMemo(() => {
    const map = new Map<number, { value: string; label: string }>()
    for (const b of allBoms) {
      if (!map.has(b.productId)) {
        map.set(b.productId, {
          value: String(b.productId),
          label: `${b.productName} (${b.productCode})`,
        })
      }
    }
    return Array.from(map.values())
  }, [allBoms])

  const itemBoms = useMemo(
    () => allBoms.filter((b) => String(b.productId) === itemId),
    [allBoms, itemId]
  )

  const handleSelectProduct = (pid: string) => {
    setItemId(pid)
    const matching = allBoms.filter((b) => String(b.productId) === pid)
    const currentActive = matching.find((b) => b.status === 'ACTIVE')
    const draftTarget = matching.find((b) => b.status === 'DRAFT')
    setFromBomId(currentActive ? String(currentActive.id) : '')
    setToBomId(draftTarget ? String(draftTarget.id) : '')
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!itemId || !toBomId || !reason.trim()) {
      toast.error('Product, target BOM revision, and reason are required.')
      return
    }
    setCreating(true)
    try {
      const created = await manufacturingService.createEco({
        itemId: Number(itemId),
        fromBomId: fromBomId ? Number(fromBomId) : undefined,
        toBomId: Number(toBomId),
        reason: reason.trim(),
        changeSummary: changeSummary.trim() || undefined,
        impactNotes: impactNotes.trim() || undefined,
        effectiveDate: effectiveDate || undefined,
      })
      toast.success(`Created ${created.ecoNumber}`)
      setIsCreateOpen(false)
      setItemId('')
      setFromBomId('')
      setToBomId('')
      setReason('')
      setChangeSummary('')
      setImpactNotes('')
      loadEcos()
      setSelectedEco(created)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create ECO')
    } finally {
      setCreating(false)
    }
  }

  const runAction = async (
    eco: EngineeringChangeOrder,
    fn: () => Promise<EngineeringChangeOrder>,
    msg: string
  ) => {
    setBusyId(eco.id)
    try {
      const updated = await fn()
      toast.success(msg)
      setSelectedEco(updated)
      loadEcos()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  const handleReject = async (eco: EngineeringChangeOrder) => {
    const ok = await confirmAction({
      title: `Reject ${eco.ecoNumber}?`,
      description: 'This engineering change order will be marked as Rejected.',
      confirmLabel: 'Reject ECO',
      variant: 'destructive',
    })
    if (!ok) return
    await runAction(eco, () => manufacturingService.rejectEco(eco.id, 'Rejected by reviewer'), `${eco.ecoNumber} rejected`)
  }

  const draftCount = ecos.filter((e) => e.status === 'DRAFT').length
  const reviewCount = ecos.filter((e) => e.status === 'IN_REVIEW').length
  const approvedCount = ecos.filter((e) => e.status === 'APPROVED').length
  const implementedCount = ecos.filter((e) => e.status === 'IMPLEMENTED').length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FilterToolbar
          label="Status"
          options={STATUS_FILTERS}
          value={statusFilter}
          onChange={(id) => setStatusFilter(id as EcoStatus | '')}
        />
        {showCreateButton && (
          <Button variant="primary" size="sm" onClick={() => setIsCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New ECO
          </Button>
        )}
      </div>

      {loading && ecos.length === 0 ? (
        <PanelLoading message="Loading engineering change orders..." />
      ) : error ? (
        <PanelError message={error} onRetry={loadEcos} />
      ) : (
        <div className="space-y-5">
          <SummaryStrip
            items={[
              { label: 'Total ECOs', value: ecos.length, hint: 'Change requests' },
              {
                label: 'In review',
                value: reviewCount + draftCount,
                hint: `${reviewCount} pending approval`,
                tone: reviewCount > 0 ? 'warning' : 'default',
              },
              {
                label: 'Ready to promote',
                value: approvedCount,
                hint: 'Approved ECOs',
                tone: approvedCount > 0 ? 'info' : 'default',
              },
              {
                label: 'Implemented',
                value: implementedCount,
                hint: 'Promoted to active BOM',
                tone: 'success',
              },
            ]}
          />

          <Table variant="list" bare>
            <THead>
              <tr>
                <TH className="w-[12%]">ECO #</TH>
                <TH className="w-[24%]">Product</TH>
                <TH className="w-[20%]">Revision cutover</TH>
                <TH className="w-[22%]">Reason</TH>
                <TH className="w-[11%]">Effective</TH>
                <TH className="w-[11%] pl-4">Status</TH>
              </tr>
            </THead>
            <TBody>
              {ecos.length === 0 ? (
                <TR className="hover:bg-transparent">
                  <TD colSpan={6} className="p-0">
                    <TableEmptyState
                      icon={<GitCompare className="h-5 w-5" />}
                      title="No engineering change orders"
                      description="Clone an existing BOM revision into a Draft, then create an ECO to review diff changes and promote it atomically."
                    />
                  </TD>
                </TR>
              ) : (
                ecos.map((eco) => {
                  const badge = STATUS_BADGE[eco.status] ?? { variant: 'neutral', label: eco.status }
                  return (
                    <TR key={eco.id} clickable onClick={() => setSelectedEco(eco)}>
                      <TD className="whitespace-nowrap">
                        <span className="text-ref-link">{eco.ecoNumber}</span>
                      </TD>
                      <TD>
                        <p className="truncate font-medium text-ink">{eco.itemName}</p>
                        <p className="text-xs text-ink-tertiary tabular-nums">{eco.itemCode}</p>
                      </TD>
                      <TD className="text-xs tabular-nums text-ink-subtle whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span>{eco.fromRevision || 'None'}</span>
                          <ArrowRight className="h-3 w-3 text-ink-tertiary" />
                          <span className="font-medium text-ink">{eco.toRevision || eco.toBomCode}</span>
                        </span>
                      </TD>
                      <TD>
                        <p className="truncate text-[13px] text-ink">{eco.reason}</p>
                      </TD>
                      <TD className="text-xs tabular-nums text-ink-subtle whitespace-nowrap">
                        {eco.effectiveDate ? formatShortDate(eco.effectiveDate) : 'Immediate'}
                      </TD>
                      <TD className="pl-4">
                        <Badge variant={badge.variant} size="sm">
                          {badge.label}
                        </Badge>
                      </TD>
                    </TR>
                  )
                })
              )}
            </TBody>
          </Table>
        </div>
      )}

      {/* Create ECO Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => !creating && setIsCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <ModalHeader
            title="New Engineering Change Order"
            subtitle="Link a cloned draft BOM revision to compare changes and govern promotion."
          />

          <Select
            label="Product *"
            value={itemId}
            options={productOptions}
            onChange={handleSelectProduct}
            placeholder="Select product..."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="From BOM (current)"
              value={fromBomId}
              options={itemBoms.map((b) => ({
                value: String(b.id),
                label: `${b.revision || 'Rev A'} · ${b.bomCode} (${b.status})`,
              }))}
              onChange={setFromBomId}
              placeholder="Baseline..."
              disabled={!itemId}
            />
            <Select
              label="To BOM revision *"
              value={toBomId}
              options={itemBoms.map((b) => ({
                value: String(b.id),
                label: `${b.revision || 'Rev B'} · ${b.bomCode} (${b.status})`,
              }))}
              onChange={setToBomId}
              placeholder="Target revision..."
              disabled={!itemId}
            />
          </div>

          <Input
            label="Change reason *"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Substitute aluminum heatsink for RoHS compliance"
            required
          />

          <Input
            label="Target effective date"
            type="date"
            value={effectiveDate}
            onChange={(e) => setEffectiveDate(e.target.value)}
          />

          <Textarea
            label="Change summary"
            rows={2}
            value={changeSummary}
            onChange={(e) => setChangeSummary(e.target.value)}
            placeholder="Technical summary of component or yield modifications"
          />

          <Textarea
            label="Impact notes"
            rows={2}
            value={impactNotes}
            onChange={(e) => setImpactNotes(e.target.value)}
            placeholder="Inventory disposition, tooling, or open MO impact"
          />

          <ModalFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={creating}>
              {creating ? 'Creating...' : 'Create ECO'}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* ECO Detail + Side-by-Side Diff Drawer */}
      {selectedEco && (
        <Drawer isOpen={Boolean(selectedEco)} onClose={() => setSelectedEco(null)} width="lg">
          <div className="space-y-6 pb-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-ink-tertiary">Engineering change order</span>
              <DrawerCloseButton onClick={() => setSelectedEco(null)} />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-[22px] font-normal tracking-tight text-ink tabular-nums">
                  {selectedEco.ecoNumber}
                </h2>
                <Badge variant={STATUS_BADGE[selectedEco.status].variant} size="sm">
                  {STATUS_BADGE[selectedEco.status].label}
                </Badge>
              </div>
              <p className="text-sm text-ink-subtle">
                <span className="font-medium text-ink">{selectedEco.itemName}</span>
                <span className="ml-1.5 text-xs text-ink-tertiary tabular-nums">
                  {selectedEco.itemCode}
                </span>
                {' · '}
                {selectedEco.fromBomCode
                  ? `${selectedEco.fromRevision || 'Rev A'} (${selectedEco.fromBomCode})`
                  : 'Initial'}{' '}
                → <span className="font-medium text-ink">{selectedEco.toRevision || 'Rev B'} ({selectedEco.toBomCode})</span>
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                {selectedEco.status === 'DRAFT' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busyId === selectedEco.id}
                    onClick={() =>
                      runAction(
                        selectedEco,
                        () => manufacturingService.submitEco(selectedEco.id),
                        `${selectedEco.ecoNumber} submitted for review`
                      )
                    }
                  >
                    <Send className="h-3.5 w-3.5" />
                    Submit for review
                  </Button>
                )}
                {(selectedEco.status === 'DRAFT' || selectedEco.status === 'IN_REVIEW') && (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busyId === selectedEco.id}
                    onClick={() =>
                      runAction(
                        selectedEco,
                        () => manufacturingService.approveEco(selectedEco.id),
                        `${selectedEco.ecoNumber} approved`
                      )
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </Button>
                )}
                {selectedEco.status === 'APPROVED' && (
                  <>
                    <Input
                      dense
                      type="date"
                      value={effDateInput}
                      onChange={(e) => setEffDateInput(e.target.value)}
                      className="w-40"
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={busyId === selectedEco.id}
                      onClick={() =>
                        runAction(
                          selectedEco,
                          () => manufacturingService.implementEco(selectedEco.id, effDateInput || undefined),
                          `${selectedEco.ecoNumber} implemented — ${selectedEco.toBomCode} promoted`
                        )
                      }
                    >
                      <Rocket className="h-3.5 w-3.5" />
                      Implement &amp; promote BOM
                    </Button>
                  </>
                )}
                {selectedEco.status !== 'IMPLEMENTED' && selectedEco.status !== 'REJECTED' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="text-destructive hover:bg-destructive-soft"
                    disabled={busyId === selectedEco.id}
                    onClick={() => handleReject(selectedEco)}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                )}
              </div>
            </div>

            <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px]">
              <div className="flex items-center justify-between py-2.5 gap-4">
                <span className="text-ink-subtle">Reason</span>
                <span className="font-medium text-ink text-right">{selectedEco.reason}</span>
              </div>
              <div className="flex items-center justify-between py-2.5 gap-4">
                <span className="text-ink-subtle">Effective date</span>
                <span className="text-ink tabular-nums">
                  {selectedEco.effectiveDate ? formatShortDate(selectedEco.effectiveDate) : 'On implementation'}
                </span>
              </div>
              {selectedEco.approvedBy && (
                <div className="flex items-center justify-between py-2.5 gap-4">
                  <span className="text-ink-subtle">Approved by</span>
                  <span className="text-ink">{selectedEco.approvedBy}</span>
                </div>
              )}
              {selectedEco.implementedBy && (
                <div className="flex items-center justify-between py-2.5 gap-4">
                  <span className="text-ink-subtle">Implemented by</span>
                  <span className="text-ink">{selectedEco.implementedBy}</span>
                </div>
              )}
            </div>

            {(selectedEco.changeSummary || selectedEco.impactNotes) && (
              <div className="space-y-2 text-[13px]">
                {selectedEco.changeSummary && (
                  <div>
                    <span className="text-xs text-ink-tertiary">Change summary</span>
                    <p className="text-ink whitespace-pre-wrap">{selectedEco.changeSummary}</p>
                  </div>
                )}
                {selectedEco.impactNotes && (
                  <div>
                    <span className="text-xs text-ink-tertiary">Impact notes</span>
                    <p className="text-ink whitespace-pre-wrap">{selectedEco.impactNotes}</p>
                  </div>
                )}
              </div>
            )}

            {/* Side-by-side BOM Revision Diff */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-ink-subtle flex items-center gap-1.5">
                  <GitCompare className="h-3.5 w-3.5" />
                  BOM Revision Diff
                </span>
                {diff && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <Badge variant="success" size="sm">+{diff.addedCount} added</Badge>
                    <Badge variant="destructive" size="sm">-{diff.removedCount} removed</Badge>
                    <Badge variant="warning" size="sm">{diff.changedCount} changed</Badge>
                  </div>
                )}
              </div>

              {diffLoading ? (
                <p className="text-xs text-ink-subtle">Computing BOM diff...</p>
              ) : !selectedEco.fromBomId ? (
                <p className="text-xs text-ink-subtle">No baseline BOM selected to diff against.</p>
              ) : diff ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-ink-subtle">
                    <span>
                      Output: {formatQuantity(diff.fromOutputQuantity)} →{' '}
                      <strong className="text-ink">{formatQuantity(diff.toOutputQuantity)}</strong>
                    </span>
                    <span>
                      Yield: {formatQuantity(diff.fromExpectedYieldPercent)}% →{' '}
                      <strong className="text-ink">{formatQuantity(diff.toExpectedYieldPercent)}%</strong>
                    </span>
                  </div>

                  <Table variant="list" bare>
                    <THead>
                      <tr>
                        <TH>Material</TH>
                        <TH>Diff</TH>
                        <TH className="text-right">{diff.fromRevision}</TH>
                        <TH className="text-right">{diff.toRevision}</TH>
                        <TH className="text-right">Delta</TH>
                      </tr>
                    </THead>
                    <TBody>
                      {diff.lines.map((line) => {
                        const dBadge = DIFF_BADGE[line.changeType]
                        return (
                          <TR key={line.materialId} className={cn(dBadge.rowClass)}>
                            <TD>
                              <p className="font-medium text-ink truncate">{line.materialName}</p>
                              <p className="text-xs text-ink-tertiary tabular-nums">{line.materialCode}</p>
                            </TD>
                            <TD>
                              <Badge variant={dBadge.variant} size="sm">{dBadge.label}</Badge>
                            </TD>
                            <TD className="text-right tabular-nums text-xs text-ink-subtle">
                              {formatQuantity(line.fromQuantity)} {line.unitOfMeasure}
                            </TD>
                            <TD className="text-right tabular-nums text-xs font-medium text-ink">
                              {formatQuantity(line.toQuantity)} {line.unitOfMeasure}
                            </TD>
                            <TD className="text-right tabular-nums text-xs font-medium">
                              {line.deltaQuantity > 0 ? `+${formatQuantity(line.deltaQuantity)}` : formatQuantity(line.deltaQuantity)}
                            </TD>
                          </TR>
                        )
                      })}
                    </TBody>
                  </Table>
                </div>
              ) : null}
            </div>
          </div>
        </Drawer>
      )}
    </div>
  )
}
