import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle2, ClipboardList, Plus, ShieldAlert } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Input, SearchInput, Textarea } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
} from '../../components/ui/Table'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { masterDataService } from '../../services/masterDataService'
import { qualityService } from '../../services/qualityService'
import type { Item } from '../../types/masterData'
import type {
  InProcessInspection,
  IpqcDisposition,
  NcrSeverity,
  NcrSourceType,
  NcrStatus,
  NonConformanceReport,
} from '../../types/quality'

const IPQC_BADGE: Record<IpqcDisposition, BadgeVariant> = {
  PENDING: 'neutral',
  PASSED: 'success',
  FAILED: 'destructive',
  REWORK: 'warning',
  NCR_RAISED: 'warning',
}

const NCR_STATUS_BADGE: Record<NcrStatus, BadgeVariant> = {
  OPEN: 'destructive',
  IN_ANALYSIS: 'warning',
  CAPA_IMPLEMENTED: 'info',
  CLOSED: 'success',
}

const NCR_SEVERITY_BADGE: Record<NcrSeverity, BadgeVariant> = {
  MINOR: 'neutral',
  MAJOR: 'warning',
  CRITICAL: 'destructive',
}

const IPQC_FILTERS = [
  { id: '', label: 'All' },
  { id: 'PASSED', label: 'Passed' },
  { id: 'REWORK', label: 'Rework' },
  { id: 'FAILED', label: 'Failed' },
  { id: 'NCR_RAISED', label: 'NCR raised' },
]

const NCR_FILTERS = [
  { id: '', label: 'All' },
  { id: 'OPEN', label: 'Open' },
  { id: 'IN_ANALYSIS', label: 'In analysis' },
  { id: 'CAPA_IMPLEMENTED', label: 'CAPA implemented' },
  { id: 'CLOSED', label: 'Closed' },
]

export function IpqcRecordsPage() {
  const [records, setRecords] = useState<InProcessInspection[]>([])
  const [search, setSearch] = useState('')
  const [dispositionFilter, setDispositionFilter] = useState<IpqcDisposition | ''>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [raisingFor, setRaisingFor] = useState<InProcessInspection | null>(null)
  const [defectDesc, setDefectDesc] = useState('')
  const [severity, setSeverity] = useState<NcrSeverity>('MAJOR')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const load = useCallback(() => {
    setError(null)
    qualityService
      .getIpqcRecords()
      .then((res) => {
        setRecords(res)
        setIsLoading(false)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load IPQC records.')
        setIsLoading(false)
      })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = records.filter((r) => {
    if (dispositionFilter && r.disposition !== dispositionFilter) return false
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    return (
      r.inspectionNumber.toLowerCase().includes(q) ||
      r.orderNumber.toLowerCase().includes(q) ||
      r.operationName.toLowerCase().includes(q) ||
      r.itemName.toLowerCase().includes(q)
    )
  })

  const passedCount = records.filter((r) => r.disposition === 'PASSED').length
  const failedOrReworkCount = records.filter(
    (r) => r.disposition === 'FAILED' || r.disposition === 'REWORK' || r.disposition === 'NCR_RAISED'
  ).length

  const handleRaiseNcr = async (e: FormEvent) => {
    e.preventDefault()
    if (!raisingFor) return
    setIsSubmitting(true)
    try {
      await qualityService.createNcr({
        sourceType: 'IPQC',
        sourceId: raisingFor.id,
        sourceRefNumber: raisingFor.inspectionNumber,
        itemId: raisingFor.itemId,
        defectQty: Math.max(raisingFor.failedQty || 0, raisingFor.reworkQty || 0, 1),
        severity,
        defectDescription:
          defectDesc.trim() || `IPQC ${raisingFor.disposition} on ${raisingFor.operationName}`,
      })
      toast.success('NCR raised from IPQC record')
      setRaisingFor(null)
      setDefectDesc('')
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to raise NCR')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
      <ListPageShell
        toolbar={
          <>
            <SearchInput
              placeholder="Search IPQC #, MO #, operation, item"
              value={search}
              onChange={setSearch}
              className="w-64 sm:w-72"
            />
            <FilterToolbar
              label="Disposition"
              options={IPQC_FILTERS}
              value={dispositionFilter}
              onChange={(id) => setDispositionFilter(id as IpqcDisposition | '')}
            />
          </>
        }
        metrics={
          <SummaryStrip
            items={[
              { label: 'Total checks', value: records.length },
              { label: 'Passed', value: passedCount, tone: 'success' },
              {
                label: 'Failed / Rework / NCR',
                value: failedOrReworkCount,
                tone: failedOrReworkCount > 0 ? 'warning' : 'default',
              },
            ]}
          />
        }
      >
        {error && (
          <div className="mb-4">
            <Alert variant="destructive">{error}</Alert>
          </div>
        )}
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH>IPQC #</TH>
              <TH>MO & Operation</TH>
              <TH>Item</TH>
              <TH>Date</TH>
              <TH className="text-right">Inspected / Pass / Fail</TH>
              <TH>Disposition</TH>
              <TH aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading ? (
              <TR>
                <TD colSpan={7} className="py-10 text-center text-ink-tertiary">
                  Loading in-process inspections...
                </TD>
              </TR>
            ) : filtered.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={7} className="p-0">
                  <TableEmptyState
                    icon={<ClipboardList className="h-5 w-5" />}
                    title="No in-process QC checks yet"
                    description="Record IPQC checkpoints directly from Released / In-Progress Manufacturing Orders."
                  />
                </TD>
              </TR>
            ) : (
              filtered.map((rec) => (
                <TR key={rec.id}>
                  <TD className="font-medium text-ink tabular-nums">{rec.inspectionNumber}</TD>
                  <TD>
                    <span className="text-ink font-medium">{rec.orderNumber}</span>
                    <span className="block text-xs text-ink-tertiary">
                      #{rec.sequenceNo} {rec.operationName}
                    </span>
                  </TD>
                  <TD>
                    <span className="text-ink">{rec.itemName}</span>
                    <span className="block text-xs text-ink-tertiary tabular-nums">
                      {rec.itemCode}
                    </span>
                  </TD>
                  <TD className="text-ink-subtle tabular-nums">
                    {formatShortDate(rec.inspectionDate)}
                  </TD>
                  <TD className="text-right tabular-nums text-xs">
                    <span className="text-ink">{formatQuantity(rec.inspectedQty)}</span>
                    <span className="text-ink-tertiary">
                      {' '}
                      / {formatQuantity(rec.passedQty)} / {formatQuantity(rec.failedQty)}
                    </span>
                  </TD>
                  <TD>
                    <Badge variant={IPQC_BADGE[rec.disposition]} size="sm">
                      {rec.disposition}
                    </Badge>
                  </TD>
                  <TD className="text-right">
                    {(rec.disposition === 'FAILED' || rec.disposition === 'REWORK') && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setRaisingFor(rec)
                          setSeverity(rec.disposition === 'FAILED' ? 'MAJOR' : 'MINOR')
                          setDefectDesc(rec.notes || rec.measuredValues || '')
                        }}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Raise NCR
                      </Button>
                    )}
                  </TD>
                </TR>
              ))
            )}
          </TBody>
        </Table>
      </ListPageShell>

      <Modal
        isOpen={Boolean(raisingFor)}
        onClose={() => {
          if (!isSubmitting) setRaisingFor(null)
        }}
        className="!max-w-[460px]"
      >
        <form onSubmit={handleRaiseNcr} className="space-y-4">
          <ModalHeader
            title="Raise Non-Conformance Report"
            subtitle={raisingFor ? `Source ${raisingFor.inspectionNumber} · ${raisingFor.operationName}` : undefined}
            onClose={() => setRaisingFor(null)}
            disabled={isSubmitting}
          />
          <Select
            label="Severity"
            value={severity}
            onChange={(v) => setSeverity(v as NcrSeverity)}
            options={[
              { value: 'MINOR', label: 'Minor' },
              { value: 'MAJOR', label: 'Major' },
              { value: 'CRITICAL', label: 'Critical' },
            ]}
          />
          <Textarea
            label="Defect description"
            rows={3}
            value={defectDesc}
            onChange={(e) => setDefectDesc(e.target.value)}
            placeholder="Describe observed non-conformance"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setRaisingFor(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              Create NCR
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}

export interface NcrCapaPageProps {
  isCreateOpen: boolean
  setIsCreateOpen: (open: boolean) => void
}

export function NcrCapaPage({ isCreateOpen, setIsCreateOpen }: NcrCapaPageProps) {
  const [ncrs, setNcrs] = useState<NonConformanceReport[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<NcrStatus | ''>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [sourceType, setSourceType] = useState<NcrSourceType>('IQC')
  const [itemId, setItemId] = useState<number | null>(null)
  const [defectQty, setDefectQty] = useState('1')
  const [severity, setSeverity] = useState<NcrSeverity>('MAJOR')
  const [defectDesc, setDefectDesc] = useState('')
  const [ownerName, setOwnerName] = useState('')

  const [activeNcr, setActiveNcr] = useState<NonConformanceReport | null>(null)
  const [rootCause, setRootCause] = useState('')
  const [correctiveAction, setCorrectiveAction] = useState('')
  const [preventiveAction, setPreventiveAction] = useState('')
  const [capaStatus, setCapaStatus] = useState<NcrStatus>('IN_ANALYSIS')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const load = useCallback(() => {
    setError(null)
    qualityService
      .getNcrs(statusFilter ? { status: statusFilter } : undefined)
      .then((res) => {
        setNcrs(res)
        setIsLoading(false)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load NCRs.')
        setIsLoading(false)
      })
  }, [statusFilter])

  useEffect(() => {
    load()
    masterDataService
      .getItems({ active: true, size: 200 })
      .then((r) => setItems(r.content))
      .catch(console.error)
  }, [load])

  const filtered = ncrs.filter((n) => {
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    return (
      n.ncrNumber.toLowerCase().includes(q) ||
      n.itemName.toLowerCase().includes(q) ||
      (n.sourceRefNumber ?? '').toLowerCase().includes(q)
    )
  })

  const openCount = ncrs.filter((n) => n.status === 'OPEN' || n.status === 'IN_ANALYSIS').length
  const closedCount = ncrs.filter((n) => n.status === 'CLOSED').length

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!itemId) {
      toast.error('Select an item')
      return
    }
    setIsSubmitting(true)
    try {
      await qualityService.createNcr({
        sourceType,
        itemId,
        defectQty: Number(defectQty || 1),
        severity,
        defectDescription: defectDesc.trim() || undefined,
        ownerName: ownerName.trim() || undefined,
      })
      toast.success('NCR created')
      setIsCreateOpen(false)
      setItemId(null)
      setDefectDesc('')
      setOwnerName('')
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create NCR')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSaveCapa = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeNcr) return
    setIsSubmitting(true)
    try {
      await qualityService.updateNcrCapa(activeNcr.id, {
        rootCause: rootCause.trim(),
        correctiveAction: correctiveAction.trim(),
        preventiveAction: preventiveAction.trim(),
        status: capaStatus,
      })
      toast.success('CAPA updated')
      setActiveNcr(null)
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update CAPA')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCloseNcr = async () => {
    if (!activeNcr) return
    setIsSubmitting(true)
    try {
      await qualityService.updateNcrCapa(activeNcr.id, {
        rootCause: rootCause.trim(),
        correctiveAction: correctiveAction.trim(),
        preventiveAction: preventiveAction.trim(),
        status: 'CAPA_IMPLEMENTED',
      })
      await qualityService.closeNcr(activeNcr.id)
      toast.success(`${activeNcr.ncrNumber} closed`)
      setActiveNcr(null)
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to close NCR')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
      <ListPageShell
        toolbar={
          <>
            <SearchInput
              placeholder="Search NCR #, source ref, item"
              value={search}
              onChange={setSearch}
              className="w-64 sm:w-72"
            />
            <FilterToolbar
              label="Status"
              options={NCR_FILTERS}
              value={statusFilter}
              onChange={(id) => setStatusFilter(id as NcrStatus | '')}
            />
          </>
        }
        metrics={
          <SummaryStrip
            items={[
              { label: 'Total NCRs', value: ncrs.length },
              {
                label: 'Open / In analysis',
                value: openCount,
                tone: openCount > 0 ? 'warning' : 'default',
              },
              { label: 'Closed', value: closedCount, tone: 'success' },
            ]}
          />
        }
      >
        {error && (
          <div className="mb-4">
            <Alert variant="destructive">{error}</Alert>
          </div>
        )}
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH>NCR #</TH>
              <TH>Source</TH>
              <TH>Item</TH>
              <TH>Severity</TH>
              <TH className="text-right">Defect qty</TH>
              <TH>Status</TH>
              <TH aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading ? (
              <TR>
                <TD colSpan={7} className="py-10 text-center text-ink-tertiary">
                  Loading NCRs...
                </TD>
              </TR>
            ) : filtered.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={7} className="p-0">
                  <TableEmptyState
                    icon={<AlertCircle className="h-5 w-5" />}
                    title="No non-conformance reports"
                    description="Raise an NCR from failed IQC/IPQC inspections or create one directly."
                    action={
                      <Button variant="primary" size="sm" onClick={() => setIsCreateOpen(true)}>
                        <Plus className="h-3.5 w-3.5" />
                        New NCR
                      </Button>
                    }
                  />
                </TD>
              </TR>
            ) : (
              filtered.map((n) => (
                <TR key={n.id}>
                  <TD className="font-medium text-ink tabular-nums">{n.ncrNumber}</TD>
                  <TD>
                    <span className="text-ink">{n.sourceType}</span>
                    {n.sourceRefNumber && (
                      <span className="block text-xs text-ink-tertiary tabular-nums">
                        {n.sourceRefNumber}
                      </span>
                    )}
                  </TD>
                  <TD>
                    <span className="text-ink">{n.itemName}</span>
                    <span className="block text-xs text-ink-tertiary tabular-nums">
                      {n.itemCode}
                    </span>
                  </TD>
                  <TD>
                    <Badge variant={NCR_SEVERITY_BADGE[n.severity]} size="sm">
                      {n.severity}
                    </Badge>
                  </TD>
                  <TD className="text-right tabular-nums">{formatQuantity(n.defectQty)}</TD>
                  <TD>
                    <Badge variant={NCR_STATUS_BADGE[n.status]} size="sm">
                      {n.status.replace('_', ' ')}
                    </Badge>
                  </TD>
                  <TD className="text-right">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setActiveNcr(n)
                        setRootCause(n.rootCause || '')
                        setCorrectiveAction(n.correctiveAction || '')
                        setPreventiveAction(n.preventiveAction || '')
                        setCapaStatus(n.status === 'OPEN' ? 'IN_ANALYSIS' : n.status)
                      }}
                    >
                      {n.status === 'CLOSED' ? 'View CAPA' : 'Manage CAPA'}
                    </Button>
                  </TD>
                </TR>
              ))
            )}
          </TBody>
        </Table>
      </ListPageShell>

      <Modal
        isOpen={isCreateOpen}
        onClose={() => {
          if (!isSubmitting) setIsCreateOpen(false)
        }}
        className="!max-w-[480px]"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <ModalHeader
            title="New Non-Conformance Report"
            subtitle="Log a quality defect and initiate CAPA."
            onClose={() => setIsCreateOpen(false)}
            disabled={isSubmitting}
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Source"
              value={sourceType}
              onChange={(v) => setSourceType(v as NcrSourceType)}
              options={[
                { value: 'IQC', label: 'Incoming QC' },
                { value: 'IPQC', label: 'In-Process QC' },
                { value: 'FQC', label: 'Finished Goods QC' },
                { value: 'CUSTOMER_RETURN', label: 'Customer Return' },
                { value: 'OTHER', label: 'Other' },
              ]}
            />
            <Select
              label="Severity"
              value={severity}
              onChange={(v) => setSeverity(v as NcrSeverity)}
              options={[
                { value: 'MINOR', label: 'Minor' },
                { value: 'MAJOR', label: 'Major' },
                { value: 'CRITICAL', label: 'Critical' },
              ]}
            />
          </div>
          <Select
            label="Item"
            searchable
            value={itemId ?? ''}
            onChange={(v) => setItemId(v ? Number(v) : null)}
            options={items.map((i) => ({
              value: i.id,
              label: i.name,
              meta: i.itemCode,
            }))}
            placeholder="Select item"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Defect qty"
              type="number"
              min="0.001"
              step="any"
              value={defectQty}
              onChange={(e) => setDefectQty(e.target.value)}
            />
            <Input
              label="Owner name (optional)"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="QA / Production owner"
            />
          </div>
          <Textarea
            label="Defect description"
            rows={2}
            value={defectDesc}
            onChange={(e) => setDefectDesc(e.target.value)}
            placeholder="Describe defect details"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              Create NCR
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(activeNcr)}
        onClose={() => {
          if (!isSubmitting) setActiveNcr(null)
        }}
        className="!max-w-[520px]"
      >
        <form onSubmit={handleSaveCapa} className="space-y-4">
          <ModalHeader
            title={activeNcr ? `${activeNcr.ncrNumber} · CAPA` : 'CAPA'}
            subtitle={activeNcr ? `${activeNcr.itemName} (${activeNcr.sourceType})` : undefined}
            badge={
              activeNcr ? (
                <Badge variant={NCR_STATUS_BADGE[activeNcr.status]} size="sm">
                  {activeNcr.status}
                </Badge>
              ) : undefined
            }
            onClose={() => setActiveNcr(null)}
            disabled={isSubmitting}
          />
          {activeNcr?.defectDescription && (
            <div className="rounded-lg bg-surface-2/70 p-3 text-xs text-ink-subtle">
              <span className="font-medium text-ink block mb-0.5">Defect reported</span>
              {activeNcr.defectDescription}
            </div>
          )}
          <Textarea
            label="Root cause analysis"
            rows={2}
            value={rootCause}
            onChange={(e) => setRootCause(e.target.value)}
            disabled={activeNcr?.status === 'CLOSED'}
            placeholder="5-Why / Fishbone finding"
          />
          <Textarea
            label="Corrective action (immediate fix)"
            rows={2}
            value={correctiveAction}
            onChange={(e) => setCorrectiveAction(e.target.value)}
            disabled={activeNcr?.status === 'CLOSED'}
            placeholder="Containment and correction taken"
          />
          <Textarea
            label="Preventive action (systemic)"
            rows={2}
            value={preventiveAction}
            onChange={(e) => setPreventiveAction(e.target.value)}
            disabled={activeNcr?.status === 'CLOSED'}
            placeholder="Process / tooling / SOP update to prevent recurrence"
          />
          {activeNcr?.status !== 'CLOSED' && (
            <Select
              label="CAPA workflow stage"
              value={capaStatus}
              onChange={(v) => setCapaStatus(v as NcrStatus)}
              options={[
                { value: 'IN_ANALYSIS', label: 'In analysis' },
                { value: 'CAPA_IMPLEMENTED', label: 'CAPA implemented (Ready to close)' },
              ]}
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setActiveNcr(null)}>
              Close
            </Button>
            {activeNcr?.status !== 'CLOSED' && (
              <>
                <Button type="submit" variant="secondary" isLoading={isSubmitting}>
                  Save CAPA
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={isSubmitting}
                  onClick={() => void handleCloseNcr()}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Sign off & close NCR
                </Button>
              </>
            )}
          </div>
        </form>
      </Modal>
    </>
  )
}
