import { useEffect, useState } from 'react'
import { Edit, Plus, Power } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentAttachmentsPanel } from '../../components/ui/DocumentAttachmentsPanel'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { Table, THead, TBody, TR, TH, TD, RefLink } from '../../components/ui/Table'
import { CreateMaintenancePlanModal } from './CreateMaintenancePlanModal'
import { MaintenanceWorkOrderDetailsModal } from './MaintenanceWorkOrderDetailsModal'
import { maintenanceService } from '../../services/maintenanceService'
import type {
  Equipment,
  EquipmentMaintenanceHistoryItem,
  EquipmentOperationalStatus,
  MaintenancePlan,
  MaintenanceScheduleStatus,
  MaintenanceWorkOrder,
  MaintenanceWorkOrderType,
} from '../../types/maintenance'

export interface EquipmentDetailsModalProps {
  isOpen: boolean
  equipment: Equipment | null
  onClose: () => void
  onEdit?: (equipment: Equipment) => void
  onChanged?: () => void
}

const OPS_LABEL: Record<EquipmentOperationalStatus, string> = {
  OPERATIONAL: 'Operational',
  UNDER_MAINTENANCE: 'Under maintenance',
  BREAKDOWN: 'Breakdown',
}

const SCHEDULE_LABEL: Record<MaintenanceScheduleStatus, string> = {
  UPCOMING: 'Upcoming',
  DUE_TODAY: 'Due today',
  OVERDUE: 'Overdue',
}

function operationalBadge(status: EquipmentOperationalStatus) {
  if (status === 'OPERATIONAL') return <Badge variant="success" size="sm">{OPS_LABEL[status]}</Badge>
  if (status === 'UNDER_MAINTENANCE') return <Badge variant="warning" size="sm">{OPS_LABEL[status]}</Badge>
  return <Badge variant="destructive" size="sm">{OPS_LABEL[status]}</Badge>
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

export function EquipmentDetailsModal({
  isOpen,
  equipment,
  onClose,
  onEdit,
  onChanged,
}: EquipmentDetailsModalProps) {
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [plans, setPlans] = useState<MaintenancePlan[]>([])
  const [plansLoading, setPlansLoading] = useState(false)
  const [history, setHistory] = useState<EquipmentMaintenanceHistoryItem[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [isCreatePlanOpen, setIsCreatePlanOpen] = useState(false)
  const [historyWorkOrder, setHistoryWorkOrder] = useState<MaintenanceWorkOrder | null>(null)
  const [isHistoryWoOpen, setIsHistoryWoOpen] = useState(false)

  const TYPE_LABEL: Record<MaintenanceWorkOrderType, string> = {
    PREVENTIVE: 'Preventive',
    BREAKDOWN: 'Breakdown',
  }

  const loadPlans = (equipmentId: number) => {
    setPlansLoading(true)
    maintenanceService
      .getMaintenancePlansByEquipment(equipmentId)
      .then(setPlans)
      .catch(() => setPlans([]))
      .finally(() => setPlansLoading(false))
  }

  const loadHistory = (equipmentId: number) => {
    setHistoryLoading(true)
    maintenanceService
      .getEquipmentMaintenanceHistory(equipmentId)
      .then(setHistory)
      .catch(() => setHistory([]))
      .finally(() => setHistoryLoading(false))
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!isOpen || !equipment) {
        setPlans([])
        setHistory([])
        return
      }
      loadPlans(equipment.id)
      loadHistory(equipment.id)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isOpen, equipment])

  const formatDuration = (minutes?: number | null) => {
    if (minutes == null) return '—'
    if (minutes < 60) return `${minutes} min`
    const hrs = Math.round((minutes / 60) * 10) / 10
    return `${hrs} hr${hrs === 1 ? '' : 's'}`
  }

  const formatHistoryDate = (value: string) => {
    const d = new Date(value + (value.length === 10 ? 'T00:00:00' : ''))
    if (Number.isNaN(d.getTime())) return value
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
  }

  const openHistoryWorkOrder = async (workOrderId: number) => {
    try {
      const wo = await maintenanceService.getWorkOrderById(workOrderId)
      setHistoryWorkOrder(wo)
      setIsHistoryWoOpen(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to open work order')
    }
  }

  if (!isOpen || !equipment) return null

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
      <Drawer isOpen={isOpen} onClose={onClose} width="lg">
        <div className="space-y-6 pb-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-ink-tertiary tabular-nums">
              Equipment · {equipment.equipmentCode}
            </span>
            <DrawerCloseButton onClick={onClose} />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[22px] font-normal tracking-tight text-ink">
                {equipment.equipmentName}
              </h2>
              {operationalBadge(equipment.operationalStatus)}
            </div>
            {(equipment.manufacturer || equipment.location) && (
              <p className="text-sm text-ink-subtle">
                {[equipment.manufacturer, equipment.location].filter(Boolean).join(' · ')}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {equipment.recordStatus === 'ACTIVE' && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => setIsCreatePlanOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add plan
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
                    onEdit(equipment)
                  }}
                >
                  <Edit className="h-3.5 w-3.5" />
                  Edit
                </Button>
              )}
              {equipment.recordStatus === 'ACTIVE' ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() => run(() => maintenanceService.deactivateEquipment(equipment.id))}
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
                  onClick={() => run(() => maintenanceService.activateEquipment(equipment.id))}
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
              <span className="text-ink-subtle">Manufacturer</span>
              <span className="text-ink">{equipment.manufacturer || '—'}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Model number</span>
              <span className="text-ink tabular-nums">{equipment.modelNumber || '—'}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Serial number</span>
              <span className="text-ink tabular-nums">{equipment.serialNumber || '—'}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Installation date</span>
              <span className="text-ink tabular-nums">{formatDate(equipment.installationDate)}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Location</span>
              <span className="text-ink">{equipment.location || '—'}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-ink-subtle">Record status</span>
              <span className="text-ink">
                {equipment.recordStatus === 'ACTIVE' ? 'Active' : 'Inactive'}
              </span>
            </div>
          </div>

          {equipment.description && (
            <section className="space-y-1.5">
              <h3 className="text-[12.5px] font-medium text-ink-subtle">Description</h3>
              <p className="text-[13px] leading-relaxed text-ink whitespace-pre-wrap">
                {equipment.description}
              </p>
            </section>
          )}

          <section className="space-y-2.5">
            <h3 className="text-[12.5px] font-medium text-ink-subtle">Maintenance plans</h3>
            {plansLoading ? (
              <p className="py-4 text-xs text-ink-subtle">Loading plans...</p>
            ) : plans.length === 0 ? (
              <p className="py-4 text-xs text-ink-subtle border-y border-hairline/60">
                No maintenance plans configured.
              </p>
            ) : (
              <div className="divide-y divide-hairline/60 border-y border-hairline/60">
                {plans.map((plan) => (
                  <div
                    key={plan.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-ink truncate">{plan.planName}</p>
                      <p className="text-xs text-ink-subtle mt-0.5 tabular-nums">
                        Every {plan.frequencyDays} days · Next {formatDate(plan.nextDueDate)}
                      </p>
                    </div>
                    <div className="shrink-0">
                      {plan.status === 'ACTIVE' ? (
                        scheduleBadge(plan.scheduleStatus)
                      ) : (
                        <Badge variant="neutral" size="sm">Inactive</Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2.5">
            <h3 className="text-[12.5px] font-medium text-ink-subtle">Maintenance history</h3>
            {historyLoading ? (
              <p className="py-4 text-xs text-ink-subtle">Loading history...</p>
            ) : history.length === 0 ? (
              <p className="py-4 text-xs text-ink-subtle border-y border-hairline/60">
                No maintenance records available.
              </p>
            ) : (
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Date</TH>
                    <TH>Activity</TH>
                    <TH>Type</TH>
                    <TH className="text-right">Duration</TH>
                  </tr>
                </THead>
                <TBody>
                  {history.map((item) => (
                    <TR
                      key={item.workOrderId}
                      clickable
                      onClick={() => void openHistoryWorkOrder(item.workOrderId)}
                    >
                      <TD className="text-xs text-ink-subtle tabular-nums whitespace-nowrap">
                        {formatHistoryDate(item.date)}
                      </TD>
                      <TD>
                        <div className="text-[13px] font-medium text-ink">{item.activity}</div>
                        <RefLink className="text-xs">{item.workOrderNumber}</RefLink>
                      </TD>
                      <TD className="text-xs text-ink-subtle">
                        {TYPE_LABEL[item.type]}
                      </TD>
                      <TD className="text-xs text-ink-subtle text-right tabular-nums whitespace-nowrap">
                        {formatDuration(item.durationMinutes)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </section>

          <DocumentAttachmentsPanel
            entityType="EQUIPMENT"
            entityId={equipment.id}
            drawingMode
            title="Manuals, schematics & calibration certs"
          />
        </div>
      </Drawer>

      <CreateMaintenancePlanModal
        isOpen={isCreatePlanOpen}
        defaultEquipmentId={equipment.id}
        onClose={() => setIsCreatePlanOpen(false)}
        onSuccess={() => {
          loadPlans(equipment.id)
          onChanged?.()
        }}
      />

      <MaintenanceWorkOrderDetailsModal
        isOpen={isHistoryWoOpen}
        workOrder={historyWorkOrder}
        onClose={() => {
          setIsHistoryWoOpen(false)
          setHistoryWorkOrder(null)
        }}
        onChanged={() => {
          if (equipment) loadHistory(equipment.id)
          onChanged?.()
        }}
      />
    </>
  )
}
