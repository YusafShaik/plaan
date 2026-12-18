import { useEffect, useState } from 'react'
import { Play, CheckCircle2, Ban } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { CompleteMaintenanceModal } from './CompleteMaintenanceModal'
import { MaintenanceSparesPanel } from './MaintenanceSparesPanel'
import { maintenanceService } from '../../services/maintenanceService'
import type {
  MaintenanceWorkOrder,
  MaintenanceWorkOrderPriority,
  MaintenanceWorkOrderStatus,
  MaintenanceWorkOrderType,
} from '../../types/maintenance'

export interface MaintenanceWorkOrderDetailsModalProps {
  isOpen: boolean
  workOrder: MaintenanceWorkOrder | null
  onClose: () => void
  onChanged?: () => void
}

const STATUS_LABEL: Record<MaintenanceWorkOrderStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

const TYPE_LABEL: Record<MaintenanceWorkOrderType, string> = {
  PREVENTIVE: 'Preventive',
  BREAKDOWN: 'Breakdown',
}

const PRIORITY_LABEL: Record<MaintenanceWorkOrderPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
}

function statusBadge(status: MaintenanceWorkOrderStatus) {
  if (status === 'COMPLETED') return <Badge variant="success" size="sm">{STATUS_LABEL[status]}</Badge>
  if (status === 'IN_PROGRESS') return <Badge variant="warning" size="sm">{STATUS_LABEL[status]}</Badge>
  return <Badge variant="neutral" size="sm">{STATUS_LABEL[status]}</Badge>
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value.length === 10 ? value + 'T00:00:00' : value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatDateTime(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDuration(minutes?: number | null) {
  if (minutes == null) return '—'
  if (minutes < 60) return `${minutes} min`
  const hrs = Math.round((minutes / 60) * 10) / 10
  return `${hrs} hr${hrs === 1 ? '' : 's'}`
}

function formatTime(value?: string | null) {
  if (!value) return '—'
  const parts = value.split(':')
  if (parts.length < 2) return value
  const d = new Date()
  d.setHours(Number(parts[0]), Number(parts[1]), 0, 0)
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function MaintenanceWorkOrderDetailsModal({
  isOpen,
  workOrder,
  onClose,
  onChanged,
}: MaintenanceWorkOrderDetailsModalProps) {
  const [current, setCurrent] = useState<MaintenanceWorkOrder | null>(workOrder)
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isCompleteOpen, setIsCompleteOpen] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (isOpen && workOrder) setCurrent(workOrder)
      if (!isOpen) {
        setError(null)
        setIsCompleteOpen(false)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isOpen, workOrder])

  if (!isOpen || !current) return null

  const readOnly = current.status === 'COMPLETED' || current.status === 'CANCELLED'

  const refresh = async () => {
    const fresh = await maintenanceService.getWorkOrderById(current.id)
    setCurrent(fresh)
    onChanged?.()
  }

  const run = async (action: () => Promise<unknown>) => {
    setIsProcessing(true)
    setError(null)
    try {
      await action()
      await refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <>
      <Drawer isOpen={isOpen} onClose={onClose} width="md">
        <div className="space-y-6 pb-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-ink-tertiary tabular-nums">
              Work order · {current.workOrderNumber}
            </span>
            <DrawerCloseButton onClick={onClose} />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[22px] font-normal tracking-tight text-ink">
                {current.activityName}
              </h2>
              {statusBadge(current.status)}
            </div>
            <p className="text-sm text-ink-subtle">
              <span className="font-medium text-ink">{current.equipmentName}</span>
              {' · '}
              <span className="tabular-nums">{current.equipmentCode}</span>
              {' · '}
              {TYPE_LABEL[current.maintenanceType]}
            </p>

            {!readOnly && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {current.status === 'OPEN' && (
                  <>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={isProcessing}
                      onClick={() => run(() => maintenanceService.startWorkOrder(current.id))}
                    >
                      <Play className="h-3.5 w-3.5" />
                      Start maintenance
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={isProcessing}
                      onClick={() => run(() => maintenanceService.cancelWorkOrder(current.id))}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Cancel
                    </Button>
                  </>
                )}
                {current.status === 'IN_PROGRESS' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isProcessing}
                    onClick={() => setIsCompleteOpen(true)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Complete maintenance
                  </Button>
                )}
              </div>
            )}
          </div>

          {error && <Alert variant="destructive">{error}</Alert>}

          <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px]">
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Work order number</span>
              <span className="tabular-nums font-medium text-ink">{current.workOrderNumber}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Work order date</span>
              <span className="tabular-nums text-ink">{formatDate(current.workOrderDate)}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Type</span>
              <span className="text-ink">{TYPE_LABEL[current.maintenanceType]}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Priority</span>
              <span className="text-ink">{PRIORITY_LABEL[current.priority]}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Assigned to</span>
              <span className="text-ink">{current.assignedTo || '—'}</span>
            </div>
            {current.planNumber && (
              <div className="flex items-center justify-between py-2.5 gap-4">
                <span className="text-ink-subtle">Maintenance plan</span>
                <span className="text-ink text-right tabular-nums">
                  {current.planNumber} · {current.planName || ''}
                </span>
              </div>
            )}
            {current.maintenanceType === 'BREAKDOWN' && (
              <>
                <div className="flex items-center justify-between py-2.5 gap-4">
                  <span className="text-ink-subtle">Breakdown date</span>
                  <span className="tabular-nums text-ink">{formatDate(current.breakdownDate)}</span>
                </div>
                <div className="flex items-center justify-between py-2.5 gap-4">
                  <span className="text-ink-subtle">Breakdown time</span>
                  <span className="tabular-nums text-ink">{formatTime(current.breakdownTime)}</span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Started</span>
              <span className="tabular-nums text-ink">{formatDateTime(current.actualStartAt)}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Completed</span>
              <span className="tabular-nums text-ink">{formatDateTime(current.actualEndAt)}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Duration</span>
              <span className="tabular-nums text-ink">{formatDuration(current.durationMinutes)}</span>
            </div>
            {current.maintenanceType === 'BREAKDOWN' && (
              <div className="flex items-center justify-between py-2.5 gap-4">
                <span className="text-ink-subtle">Downtime</span>
                <span className="tabular-nums text-ink">
                  {current.downtimeMinutes != null
                    ? formatDuration(current.downtimeMinutes)
                    : current.status === 'COMPLETED' && current.machineOperational === false
                      ? 'Ongoing'
                      : '—'}
                </span>
              </div>
            )}
          </div>

          <MaintenanceSparesPanel key={current.id} workOrder={current} disabled={isProcessing}
            onIssued={() => {
              void refresh().catch(err => setError(err instanceof Error ? err.message : 'Could not refresh work order totals'))
            }}
          />

          {current.problemDescription && (
            <section className="space-y-1.5">
              <h3 className="text-[12.5px] font-medium text-ink-subtle">
                {current.maintenanceType === 'BREAKDOWN' ? 'Problem description' : 'Activity'}
              </h3>
              <p className="text-[13px] leading-relaxed text-ink whitespace-pre-wrap">
                {current.problemDescription}
              </p>
            </section>
          )}

          {current.instructions && (
            <section className="space-y-1.5">
              <h3 className="text-[12.5px] font-medium text-ink-subtle">
                Maintenance instructions
              </h3>
              <p className="text-[13px] leading-relaxed text-ink whitespace-pre-wrap">
                {current.instructions}
              </p>
            </section>
          )}

          {current.workPerformed && (
            <section className="space-y-1.5 border-t border-hairline/60 pt-4">
              <h3 className="text-[12.5px] font-medium text-ink-subtle">Work performed</h3>
              <p className="text-[13px] leading-relaxed text-ink whitespace-pre-wrap">
                {current.workPerformed}
              </p>
            </section>
          )}

          {current.notes && (
            <section className="space-y-1.5 border-t border-hairline/60 pt-4">
              <h3 className="text-[12.5px] font-medium text-ink-subtle">Notes</h3>
              <p className="text-[13px] leading-relaxed text-ink-subtle whitespace-pre-wrap">
                {current.notes}
              </p>
            </section>
          )}

          {current.completionRemarks && (
            <section className="space-y-1.5 border-t border-hairline/60 pt-4">
              <h3 className="text-[12.5px] font-medium text-ink-subtle">Remarks</h3>
              <p className="text-[13px] leading-relaxed text-ink-subtle whitespace-pre-wrap">
                {current.completionRemarks}
              </p>
            </section>
          )}
        </div>
      </Drawer>

      <CompleteMaintenanceModal
        isOpen={isCompleteOpen}
        workOrder={current}
        onClose={() => setIsCompleteOpen(false)}
        onSuccess={() => {
          void refresh()
        }}
      />
    </>
  )
}
