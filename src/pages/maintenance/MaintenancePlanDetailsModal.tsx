import { useState } from 'react'
import { Edit, Plus, Power } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { CreateMaintenanceWorkOrderModal } from './CreateMaintenanceWorkOrderModal'
import { maintenanceService } from '../../services/maintenanceService'
import type { MaintenancePlan, MaintenanceScheduleStatus } from '../../types/maintenance'

export interface MaintenancePlanDetailsModalProps {
  isOpen: boolean
  plan: MaintenancePlan | null
  onClose: () => void
  onEdit?: (plan: MaintenancePlan) => void
  onChanged?: () => void
}

const SCHEDULE_LABEL: Record<MaintenanceScheduleStatus, string> = {
  UPCOMING: 'Upcoming',
  DUE_TODAY: 'Due today',
  OVERDUE: 'Overdue',
}

function scheduleBadge(status: MaintenanceScheduleStatus) {
  if (status === 'OVERDUE') return <Badge variant="destructive" size="sm">{SCHEDULE_LABEL[status]}</Badge>
  if (status === 'DUE_TODAY') return <Badge variant="warning" size="sm">{SCHEDULE_LABEL[status]}</Badge>
  return <Badge variant="success" size="sm">{SCHEDULE_LABEL[status]}</Badge>
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value + (value.length === 10 ? 'T00:00:00' : ''))
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function MaintenancePlanDetailsModal({
  isOpen,
  plan,
  onClose,
  onEdit,
  onChanged,
}: MaintenancePlanDetailsModalProps) {
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isCreateWoOpen, setIsCreateWoOpen] = useState(false)

  if (!isOpen || !plan) return null

  const run = async (action: () => Promise<unknown>) => {
    setIsProcessing(true)
    setError(null)
    try {
      await action()
      onChanged?.()
      onClose()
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
              Maintenance plan · {plan.planNumber}
            </span>
            <DrawerCloseButton onClick={onClose} />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[22px] font-normal tracking-tight text-ink">
                {plan.planName}
              </h2>
              {plan.status === 'ACTIVE' ? (
                scheduleBadge(plan.scheduleStatus)
              ) : (
                <Badge variant="neutral" size="sm">Inactive</Badge>
              )}
            </div>
            <p className="text-sm text-ink-subtle">
              <span className="font-medium text-ink">{plan.equipmentName}</span>
              {' · '}
              <span className="tabular-nums">{plan.equipmentCode}</span>
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {plan.status === 'ACTIVE' && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => setIsCreateWoOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create work order
                </Button>
              )}
              {onEdit && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => {
                    onClose()
                    onEdit(plan)
                  }}
                >
                  <Edit className="h-3.5 w-3.5" />
                  Edit
                </Button>
              )}
              {plan.status === 'ACTIVE' ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => run(() => maintenanceService.deactivateMaintenancePlan(plan.id))}
                >
                  <Power className="h-3.5 w-3.5" />
                  Deactivate
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => run(() => maintenanceService.activateMaintenancePlan(plan.id))}
                >
                  <Power className="h-3.5 w-3.5" />
                  Activate
                </Button>
              )}
            </div>
          </div>

          {error && <Alert variant="destructive">{error}</Alert>}

          <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px]">
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Plan number</span>
              <span className="tabular-nums font-medium text-ink">{plan.planNumber}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Frequency</span>
              <span className="tabular-nums text-ink">Every {plan.frequencyDays} days</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">First due date</span>
              <span className="tabular-nums text-ink">{formatDate(plan.firstDueDate)}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Next due date</span>
              <span className="tabular-nums font-medium text-ink">{formatDate(plan.nextDueDate)}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Last completed</span>
              <span className="tabular-nums text-ink">{formatDate(plan.lastCompletedDate)}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Plan status</span>
              <span className="text-ink">{plan.status === 'ACTIVE' ? 'Active' : 'Inactive'}</span>
            </div>
          </div>

          <section className="space-y-1.5">
            <h3 className="text-[12.5px] font-medium text-ink-subtle">Maintenance instructions</h3>
            <p className="text-[13px] leading-relaxed text-ink whitespace-pre-wrap">
              {plan.instructions}
            </p>
          </section>

          {plan.notes && (
            <section className="space-y-1.5 border-t border-hairline/60 pt-4">
              <h3 className="text-[12.5px] font-medium text-ink-subtle">Notes</h3>
              <p className="text-[13px] leading-relaxed text-ink-subtle whitespace-pre-wrap">
                {plan.notes}
              </p>
            </section>
          )}
        </div>
      </Drawer>

      <CreateMaintenanceWorkOrderModal
        isOpen={isCreateWoOpen}
        defaultType="PREVENTIVE"
        defaultPlan={plan}
        onClose={() => setIsCreateWoOpen(false)}
        onSuccess={() => {
          onChanged?.()
        }}
      />
    </>
  )
}
