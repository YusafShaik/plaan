import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { DateField } from '../../components/ui/DateField'
import { Input } from '../../components/ui/Input'
import { Modal, ModalFooter, ModalHeader } from '../../components/ui/Modal'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import { Select } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { masterDataService } from '../../services/masterDataService'
import { schedulingService } from '../../services/schedulingService'
import type { Item } from '../../types/masterData'
import type {
  AtpCtpResult,
  ScheduledOperationBar,
  SchedulingBoard,
  WorkCenterCalendarEntryType,
} from '../../types/scheduling'

const DAYS_VISIBLE = 10

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00`)
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

function formatDayShort(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`)
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' })
}

export function SchedulingGanttPage() {
  const [fromDate, setFromDate] = useState(() => new Date().toISOString().split('T')[0])
  const toDate = useMemo(() => addDaysIso(fromDate, DAYS_VISIBLE - 1), [fromDate])

  const [board, setBoard] = useState<SchedulingBoard | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isAutoScheduling, setIsAutoScheduling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragOpId, setDragOpId] = useState<number | null>(null)
  const [dropError, setDropError] = useState<string | null>(null)

  // Manual slot edit modal
  const [editingOp, setEditingOp] = useState<ScheduledOperationBar | null>(null)
  const [editStart, setEditStart] = useState('')
  const [editEnd, setEditEnd] = useState('')
  const [editWcCode, setEditWcCode] = useState('')
  const [allowOverload, setAllowOverload] = useState(false)
  const [editErr, setEditErr] = useState<string | null>(null)
  const [isSavingSlot, setIsSavingSlot] = useState(false)

  // Calendar / blackout modal
  const [showCalModal, setShowCalModal] = useState(false)
  const [calWcId, setCalWcId] = useState('')
  const [calType, setCalType] = useState<WorkCenterCalendarEntryType>('MAINTENANCE_BLACKOUT')
  const [calTitle, setCalTitle] = useState('')
  const [calStart, setCalStart] = useState(() => `${new Date().toISOString().split('T')[0]}T08:00`)
  const [calEnd, setCalEnd] = useState(() => `${new Date().toISOString().split('T')[0]}T12:00`)

  // ATP / CTP modal
  const [showAtpModal, setShowAtpModal] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [atpItemId, setAtpItemId] = useState('')
  const [atpQty, setAtpQty] = useState('10')
  const [atpReqDate, setAtpReqDate] = useState(() => addDaysIso(new Date().toISOString().split('T')[0], 7))
  const [atpResult, setAtpResult] = useState<AtpCtpResult | null>(null)
  const [isCheckingAtp, setIsCheckingAtp] = useState(false)

  const days = useMemo(
    () => Array.from({ length: DAYS_VISIBLE }, (_, idx) => addDaysIso(fromDate, idx)),
    [fromDate]
  )

  const loadBoard = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const data = await schedulingService.getBoard(fromDate, toDate)
      setBoard(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load production schedule')
    } finally {
      setIsLoading(false)
    }
  }, [fromDate, toDate])

  useEffect(() => {
    void loadBoard()
  }, [loadBoard])

  useEffect(() => {
    if (!showAtpModal || items.length > 0) return
    masterDataService
      .getItems({ active: true, size: 200 })
      .then((res) => {
        setItems(res.content)
        if (res.content.length > 0 && !atpItemId) setAtpItemId(String(res.content[0].id))
      })
      .catch(() => {})
  }, [showAtpModal, items.length, atpItemId])

  const handleAutoSchedule = async () => {
    setIsAutoScheduling(true)
    setDropError(null)
    try {
      const updated = await schedulingService.autoSchedule(fromDate)
      setBoard(updated)
      toast.success(`Auto-scheduled ${updated.scheduledCount} operations across finite capacity`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Auto-schedule failed')
    } finally {
      setIsAutoScheduling(false)
    }
  }

  const handleDropOnCell = async (wcCode: string, dayIso: string) => {
    if (dragOpId == null) return
    const op = board?.operations.find((o) => o.id === dragOpId)
    setDragOpId(null)
    if (!op) return
    setDropError(null)

    const targetStart = `${dayIso}T08:00:00`
    try {
      await schedulingService.rescheduleOperation(op.id, {
        scheduledStartAt: targetStart,
        workCenterCode: wcCode,
        allowOverload: false,
      })
      toast.success(`Moved ${op.orderNumber} Op ${op.sequenceNo} to ${wcCode} · ${formatDayShort(dayIso)}`)
      await loadBoard()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Cannot move operation to selected slot'
      setDropError(msg)
      toast.error(msg)
    }
  }

  const openEditSlot = (op: ScheduledOperationBar) => {
    setEditingOp(op)
    setEditStart(op.scheduledStartAt ? op.scheduledStartAt.slice(0, 16) : `${fromDate}T08:00`)
    setEditEnd(op.scheduledEndAt ? op.scheduledEndAt.slice(0, 16) : '')
    setEditWcCode(op.workCenterCode || '')
    setAllowOverload(false)
    setEditErr(null)
  }

  const handleSaveSlot = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingOp || !editStart) return
    setIsSavingSlot(true)
    setEditErr(null)
    try {
      await schedulingService.rescheduleOperation(editingOp.id, {
        scheduledStartAt: editStart.length === 16 ? `${editStart}:00` : editStart,
        scheduledEndAt: editEnd ? (editEnd.length === 16 ? `${editEnd}:00` : editEnd) : null,
        workCenterCode: editWcCode || null,
        allowOverload,
      })
      toast.success(`Updated ${editingOp.orderNumber} Op ${editingOp.sequenceNo}`)
      setEditingOp(null)
      await loadBoard()
    } catch (err: unknown) {
      setEditErr(err instanceof Error ? err.message : 'Schedule validation failed')
    } finally {
      setIsSavingSlot(false)
    }
  }

  const handleCreateCalendar = async (e: FormEvent) => {
    e.preventDefault()
    if (!calTitle.trim()) return
    try {
      await schedulingService.createCalendarEntry({
        workCenterId: calWcId ? Number(calWcId) : null,
        entryType: calType,
        title: calTitle.trim(),
        startAt: calStart.length === 16 ? `${calStart}:00` : calStart,
        endAt: calEnd.length === 16 ? `${calEnd}:00` : calEnd,
      })
      toast.success('Work center calendar window added')
      setShowCalModal(false)
      setCalTitle('')
      await loadBoard()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create blackout entry')
    }
  }

  const handleCheckAtpCtp = async (e: FormEvent) => {
    e.preventDefault()
    if (!atpItemId) return
    setIsCheckingAtp(true)
    try {
      const res = await schedulingService.calculateAtpCtp({
        itemId: Number(atpItemId),
        quantity: Number(atpQty) || 1,
        requestedDate: atpReqDate || undefined,
      })
      setAtpResult(res)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'ATP/CTP check failed')
    } finally {
      setIsCheckingAtp(false)
    }
  }

  const windowStartMs = new Date(`${fromDate}T00:00:00`).getTime()
  const windowTotalMs = DAYS_VISIBLE * 24 * 60 * 60 * 1000
  const unscheduledOps = board?.operations.filter((o) => !o.scheduledStartAt || !o.scheduledEndAt) ?? []

  return (
    <div className="space-y-4">
      <SummaryStrip
        items={[
          { label: 'Scheduled ops', value: board?.scheduledCount ?? 0 },
          { label: 'Unscheduled', value: board?.unscheduledCount ?? 0 },
          { label: 'Conflicts / overloads', value: board?.conflictCount ?? 0 },
          { label: 'Blackout windows', value: board?.blackouts.length ?? 0 },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setFromDate(addDaysIso(fromDate, -7))}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev week
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setFromDate(new Date().toISOString().split('T')[0])}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setFromDate(addDaysIso(fromDate, 7))}
          >
            Next week
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setShowAtpModal(true)}>
            <CalendarClock className="h-3.5 w-3.5" />
            ATP / CTP promise
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => setShowCalModal(true)}>
            <Plus className="h-3.5 w-3.5" />
            Blackout / holiday
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            isLoading={isAutoScheduling}
            onClick={() => void handleAutoSchedule()}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto-schedule MO queue
          </Button>
        </div>
      </div>

      {dropError && <Alert variant="destructive">{dropError}</Alert>}

      {isLoading && !board ? (
        <PanelLoading message="Loading finite-capacity Gantt schedule..." />
      ) : error ? (
        <PanelError message={error} onRetry={() => void loadBoard()} />
      ) : board && board.workCenters.length === 0 ? (
        <Alert variant="info">
          No active work centers found. Create Work Centers under Manufacturing &rarr; Routings to use the Gantt scheduler.
        </Alert>
      ) : board ? (
        <>
          <div className="rounded-lg border border-hairline bg-surface-1 overflow-x-auto">
            <div className="min-w-[1040px]">
              {/* Header timeline */}
              <div className="grid grid-cols-[230px_1fr] border-b border-hairline bg-surface-2/60">
                <div className="px-3.5 py-2.5 text-[11.5px] font-medium text-ink-subtle border-r border-hairline">
                  Work Center &amp; Load
                </div>
                <div
                  className="grid"
                  style={{ gridTemplateColumns: `repeat(${DAYS_VISIBLE}, minmax(0, 1fr))` }}
                >
                  {days.map((d) => {
                    const isSun = new Date(`${d}T00:00:00`).getDay() === 0
                    return (
                      <div
                        key={d}
                        className={`px-2 py-2.5 text-center text-[11.5px] font-medium border-r last:border-r-0 border-hairline ${
                          isSun ? 'bg-surface-2/70 text-ink-tertiary' : 'text-ink-subtle'
                        }`}
                      >
                        {formatDayShort(d)}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Swimlanes */}
              {board.workCenters.map((wc) => {
                const wcOps = board.operations.filter(
                  (o) =>
                    o.workCenterCode?.toUpperCase() === wc.code.toUpperCase() &&
                    o.scheduledStartAt &&
                    o.scheduledEndAt
                )
                const wcBlackouts = board.blackouts.filter(
                  (b) => !b.workCenterCode || b.workCenterCode.toUpperCase() === wc.code.toUpperCase()
                )

                return (
                  <div
                    key={wc.id}
                    className="grid grid-cols-[230px_1fr] border-b last:border-b-0 border-hairline"
                  >
                    <div className="px-3.5 py-3 border-r border-hairline bg-surface-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink truncate">{wc.name}</span>
                        <Badge
                          variant={
                            wc.utilizationPercent > 100
                              ? 'destructive'
                              : wc.utilizationPercent >= 75
                              ? 'warning'
                              : 'neutral'
                          }
                          size="sm"
                        >
                          {wc.utilizationPercent}%
                        </Badge>
                      </div>
                      <p className="text-[11px] text-ink-subtle tabular-nums">
                        {wc.code} · {wc.dailyCapacityHours}h/day
                        {wc.equipmentCode ? ` · ${wc.equipmentCode}` : ''}
                      </p>
                    </div>

                    <div className="relative min-h-[72px]">
                      {/* Drop grid background */}
                      <div
                        className="grid h-full"
                        style={{ gridTemplateColumns: `repeat(${DAYS_VISIBLE}, minmax(0, 1fr))` }}
                      >
                        {days.map((d) => {
                          const isSun = new Date(`${d}T00:00:00`).getDay() === 0
                          return (
                            <div
                              key={d}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault()
                                void handleDropOnCell(wc.code, d)
                              }}
                              className={`h-full min-h-[72px] border-r last:border-r-0 border-hairline/70 transition-colors ${
                                isSun ? 'bg-surface-2/40' : 'hover:bg-primary/5'
                              }`}
                            />
                          )
                        })}
                      </div>

                      {/* Blackout & maintenance bands */}
                      {wcBlackouts.map((blk) => {
                        const sMs = new Date(blk.startAt).getTime()
                        const eMs = new Date(blk.endAt).getTime()
                        const leftPct = Math.max(0, ((sMs - windowStartMs) / windowTotalMs) * 100)
                        const rightPct = Math.min(100, ((eMs - windowStartMs) / windowTotalMs) * 100)
                        const widthPct = rightPct - leftPct
                        if (widthPct <= 0) return null
                        return (
                          <div
                            key={`${wc.code}-${blk.key}`}
                            title={`${blk.title} (${blk.startAt.slice(0, 16)} → ${blk.endAt.slice(0, 16)})`}
                            style={{ left: `${leftPct}%`, width: `${Math.max(widthPct, 1.5)}%` }}
                            className="absolute top-1 bottom-1 rounded bg-surface-2/85 border border-dashed border-hairline-strong px-1.5 py-0.5 text-[10px] text-ink-subtle flex items-start justify-between gap-1 overflow-hidden"
                          >
                            <span className="truncate font-medium">{blk.title}</span>
                            {blk.editable && blk.calendarId && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await schedulingService.deleteCalendarEntry(blk.calendarId!)
                                  toast.success('Blackout removed')
                                  void loadBoard()
                                }}
                                className="text-ink-tertiary hover:text-destructive cursor-pointer shrink-0"
                                title="Delete blackout"
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </div>
                        )
                      })}

                      {/* Scheduled operation bars */}
                      {wcOps.map((op, idx) => {
                        const sMs = new Date(op.scheduledStartAt!).getTime()
                        const eMs = new Date(op.scheduledEndAt!).getTime()
                        const leftPct = Math.max(0, ((sMs - windowStartMs) / windowTotalMs) * 100)
                        const rightPct = Math.min(100, ((eMs - windowStartMs) / windowTotalMs) * 100)
                        const widthPct = rightPct - leftPct
                        if (widthPct <= 0) return null
                        const laneOffsetTop = 10 + (idx % 2) * 28
                        const bad = op.hasConflict || op.hasBlackoutOverlap
                        return (
                          <button
                            key={op.id}
                            type="button"
                            draggable={op.status !== 'COMPLETED'}
                            onDragStart={() => setDragOpId(op.id)}
                            onDragEnd={() => setDragOpId(null)}
                            onClick={() => openEditSlot(op)}
                            title={`${op.orderNumber} · Op ${op.sequenceNo} ${op.operationName} (${op.scheduledStartAt?.slice(0, 16)} → ${op.scheduledEndAt?.slice(0, 16)}) — Click to edit or drag to reschedule`}
                            style={{
                              left: `${leftPct}%`,
                              width: `${Math.max(widthPct, 4)}%`,
                              top: `${laneOffsetTop}px`,
                            }}
                            className={`absolute h-6 rounded px-2 text-left text-[11px] font-medium truncate flex items-center gap-1 shadow-xs border cursor-grab active:cursor-grabbing transition-colors ${
                              bad
                                ? 'bg-destructive/15 border-destructive text-destructive'
                                : op.status === 'COMPLETED'
                                ? 'bg-success-soft border-success/40 text-success'
                                : 'bg-primary/12 border-primary/40 text-ink hover:bg-primary/20'
                            }`}
                          >
                            {bad && <AlertTriangle className="h-3 w-3 shrink-0" />}
                            <span className="truncate">
                              {op.orderNumber} · Op {op.sequenceNo} ({op.operationName})
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {unscheduledOps.length > 0 && (
            <div className="rounded-lg border border-hairline bg-surface-1 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-ink">
                  Unscheduled Operations ({unscheduledOps.length}) — drag onto a Work Center slot or click Auto-schedule
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {unscheduledOps.map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    draggable
                    onDragStart={() => setDragOpId(op.id)}
                    onDragEnd={() => setDragOpId(null)}
                    onClick={() => openEditSlot(op)}
                    className="rounded-md border border-hairline bg-surface-2 px-2.5 py-1.5 text-xs text-ink hover:border-primary cursor-grab active:cursor-grabbing flex items-center gap-1.5"
                  >
                    <Cpu className="h-3.5 w-3.5 text-ink-subtle" />
                    <span className="font-medium">{op.orderNumber}</span>
                    <span className="text-ink-subtle">
                      Op {op.sequenceNo} · {op.operationName} ({op.durationMinutes}m)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* Edit Schedule Slot Modal */}
      <Modal
        isOpen={Boolean(editingOp)}
        onClose={() => setEditingOp(null)}
        className="!max-w-[500px]"
      >
        <ModalHeader
          title={editingOp ? `${editingOp.orderNumber} · Op ${editingOp.sequenceNo}` : 'Schedule'}
          subtitle={editingOp ? `${editingOp.operationName} (${editingOp.productName})` : undefined}
          onClose={() => setEditingOp(null)}
        />
        <form onSubmit={handleSaveSlot} className="space-y-4">
          {editErr && <Alert variant="destructive">{editErr}</Alert>}
          <Select
            label="Work center"
            value={editWcCode}
            onChange={setEditWcCode}
            options={(board?.workCenters ?? []).map((wc) => ({
              value: wc.code,
              label: `${wc.name} (${wc.code})`,
            }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Scheduled start *"
              type="datetime-local"
              value={editStart}
              onChange={(e) => setEditStart(e.target.value)}
            />
            <Input
              label="Scheduled end (optional)"
              type="datetime-local"
              value={editEnd}
              onChange={(e) => setEditEnd(e.target.value)}
            />
          </div>
          <Checkbox
            label="Allow work center overload (flag conflict badge instead of blocking)"
            checked={allowOverload}
            onChange={(e) => setAllowOverload(e.target.checked)}
          />
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => setEditingOp(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSavingSlot}>
              Save schedule
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* Add Blackout / Holiday Modal */}
      <Modal
        isOpen={showCalModal}
        onClose={() => setShowCalModal(false)}
        className="!max-w-[500px]"
      >
        <ModalHeader
          title="Add Calendar Blackout / Shift Window"
          subtitle="Block planned maintenance or holidays on a Work Center (or plant-wide)."
          onClose={() => setShowCalModal(false)}
        />
        <form onSubmit={handleCreateCalendar} className="space-y-4">
          <Select
            label="Work center"
            value={calWcId}
            onChange={setCalWcId}
            options={[
              { value: '', label: 'All Work Centers (Plant-wide)' },
              ...(board?.workCenters ?? []).map((w) => ({
                value: String(w.id),
                label: `${w.name} (${w.code})`,
              })),
            ]}
          />
          <Select
            label="Type"
            value={calType}
            onChange={(v) => setCalType(v as WorkCenterCalendarEntryType)}
            options={[
              { value: 'MAINTENANCE_BLACKOUT', label: 'Maintenance Blackout' },
              { value: 'HOLIDAY', label: 'Plant Holiday' },
              { value: 'SHIFT_OVERRIDE', label: 'Extra / Weekend Shift Override' },
            ]}
          />
          <Input
            label="Title *"
            placeholder="e.g. Spindle Calibration / Diwali Shutdown"
            value={calTitle}
            onChange={(e) => setCalTitle(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Start *"
              type="datetime-local"
              value={calStart}
              onChange={(e) => setCalStart(e.target.value)}
            />
            <Input
              label="End *"
              type="datetime-local"
              value={calEnd}
              onChange={(e) => setCalEnd(e.target.value)}
            />
          </div>
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => setShowCalModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Add window
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* ATP / CTP Promise Modal */}
      <Modal
        isOpen={showAtpModal}
        onClose={() => setShowAtpModal(false)}
        className="!max-w-[600px] max-h-[90vh] overflow-y-auto"
      >
        <ModalHeader
          title="ATP / CTP Delivery Promise"
          subtitle="Check available stock and finite work-center routing capacity for a customer order."
          onClose={() => setShowAtpModal(false)}
        />
        <form onSubmit={handleCheckAtpCtp} className="space-y-4">
          <Select
            searchable
            label="Product / Item *"
            value={atpItemId}
            onChange={setAtpItemId}
            options={items.map((it) => ({
              value: String(it.id),
              label: it.name,
              meta: it.itemCode,
            }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Quantity *"
              type="number"
              min="1"
              step="any"
              value={atpQty}
              onChange={(e) => setAtpQty(e.target.value)}
            />
            <DateField
              label="Requested delivery date"
              value={atpReqDate}
              onChange={(e) => setAtpReqDate(e.target.value)}
            />
          </div>
          <ModalFooter>
            <Button type="submit" variant="primary" isLoading={isCheckingAtp}>
              Calculate promise date
            </Button>
          </ModalFooter>
        </form>

        {atpResult && (
          <div className="mt-4 pt-4 border-t border-hairline space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <p className="text-ink-subtle">Available ATP</p>
                <p className="font-semibold text-ink tabular-nums">
                  {formatQuantity(atpResult.currentAvailableStock)}
                </p>
              </div>
              <div>
                <p className="text-ink-subtle">Net to produce</p>
                <p className="font-semibold text-ink tabular-nums">
                  {formatQuantity(atpResult.netToProduceQuantity)}
                </p>
              </div>
              <div>
                <p className="text-ink-subtle">Promised date</p>
                <p className="font-semibold text-ink">
                  {formatShortDate(atpResult.promisedDeliveryDate)}
                </p>
              </div>
              <div>
                <p className="text-ink-subtle">Status</p>
                <Badge variant={atpResult.meetsRequestedDate ? 'success' : 'warning'} size="sm">
                  {atpResult.availableToPromiseNow
                    ? 'In stock (ATP)'
                    : atpResult.meetsRequestedDate
                    ? 'Meets date (CTP)'
                    : 'Later than requested'}
                </Badge>
              </div>
            </div>
            {atpResult.bottleneckWorkCenterCode && (
              <p className="text-xs text-ink-subtle">
                Bottleneck work center: <span className="font-medium text-ink">{atpResult.bottleneckWorkCenterCode}</span>
              </p>
            )}
            {atpResult.routingSteps.length > 0 && (
              <div className="space-y-1.5">
                {atpResult.routingSteps.map((s) => (
                  <div
                    key={s.sequenceNo}
                    className="flex items-center justify-between rounded border border-hairline/70 px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-medium text-ink">
                      Op {s.sequenceNo}: {s.operationName} ({s.workCenterCode})
                    </span>
                    <span className="text-ink-subtle tabular-nums">
                      {s.startAt.slice(0, 16)} &rarr; {s.endAt.slice(0, 16)} ({s.estimatedMinutes}m)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
