import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ReportPageLayout, ReportSummaryCards } from './ReportPageLayout'
import { useReportQuery } from './useReportQuery'
import { DateField } from '../../components/ui/DateField'
import { Select } from '../../components/ui/Select'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { Table, THead, TBody, TR, TH, TD, RefLink } from '../../components/ui/Table'
import { MaintenancePlanDetailsModal } from '../maintenance/MaintenancePlanDetailsModal'
import { MaintenanceWorkOrderDetailsModal } from '../maintenance/MaintenanceWorkOrderDetailsModal'
import { maintenanceService } from '../../services/maintenanceService'
import { reportsService } from '../../services/reportsService'
import type {
  Equipment,
  MaintenancePlan,
  MaintenanceScheduleStatus,
  MaintenanceWorkOrder,
} from '../../types/maintenance'
import type {
  DueOverdueMaintenanceRow,
  DueOverdueWorkOrderStatusFilter,
} from '../../types/reports'

export interface DueOverdueMaintenanceReportProps {
  onBack: () => void
}

type DueFilter = 'all' | MaintenanceScheduleStatus
type WorkOrderFilter = '' | DueOverdueWorkOrderStatusFilter

function formatDate(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value + (value.length === 10 ? 'T00:00:00' : ''))
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function dueBadge(status: MaintenanceScheduleStatus) {
  if (status === 'OVERDUE') return <Badge variant="destructive">Overdue</Badge>
  if (status === 'DUE_TODAY') return <Badge variant="warning">Due Today</Badge>
  return <Badge variant="neutral">Upcoming</Badge>
}

function workOrderStatusLabel(row: DueOverdueMaintenanceRow) {
  if (!row.workOrderStatus) return 'Not Created'
  if (row.workOrderStatus === 'IN_PROGRESS') return 'In Progress'
  return 'Open'
}

export function DueOverdueMaintenanceReport({ onBack }: DueOverdueMaintenanceReportProps) {
  const [equipmentId, setEquipmentId] = useState<number | ''>('')
  const [dueStatus, setDueStatus] = useState<DueFilter>('all')
  const [nextDueFrom, setNextDueFrom] = useState('')
  const [nextDueTo, setNextDueTo] = useState('')
  const [workOrderStatus, setWorkOrderStatus] = useState<WorkOrderFilter>('')
  const [page, setPage] = useState(0)
  const [pageSize] = useState(20)

  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [isExporting, setIsExporting] = useState(false)

  const [selectedPlan, setSelectedPlan] = useState<MaintenancePlan | null>(null)
  const [isPlanOpen, setIsPlanOpen] = useState(false)
  const [selectedWorkOrder, setSelectedWorkOrder] = useState<MaintenanceWorkOrder | null>(null)
  const [isWorkOrderOpen, setIsWorkOrderOpen] = useState(false)
  const latestDetailRequest = useRef(0)

  useEffect(() => {
    maintenanceService
      .getEquipment({ size: 200, recordStatus: 'ACTIVE' })
      .then((pageData) => setEquipment(pageData.content))
      .catch(() => setEquipment([]))
  }, [])

  const filterParams = useMemo(() => ({
    equipmentId: equipmentId === '' ? undefined : equipmentId,
    dueStatus: dueStatus === 'all' ? undefined : dueStatus,
    nextDueFrom: nextDueFrom || undefined,
    nextDueTo: nextDueTo || undefined,
    workOrderStatus: workOrderStatus || undefined,
  }), [equipmentId, dueStatus, nextDueFrom, nextDueTo, workOrderStatus])

  const query = useCallback(
    () => reportsService.getDueOverdueMaintenance({
      ...filterParams,
      page,
      size: pageSize,
    }),
    [filterParams, page, pageSize],
  )
  const { report, isLoading, error, setError, load } = useReportQuery(query, 'Failed to load due & overdue maintenance.')

  const openPlan = async (row: DueOverdueMaintenanceRow) => {
    const request = ++latestDetailRequest.current
    try {
      const plan = await maintenanceService.getMaintenancePlanById(row.maintenancePlanId)
      if (request !== latestDetailRequest.current) return
      setIsWorkOrderOpen(false)
      setSelectedWorkOrder(null)
      setSelectedPlan(plan)
      setIsPlanOpen(true)
    } catch (err: unknown) {
      if (request === latestDetailRequest.current) setError(err instanceof Error ? err.message : 'Failed to open maintenance plan')
    }
  }

  const openWorkOrder = async (
    event: MouseEvent,
    row: DueOverdueMaintenanceRow
  ) => {
    event.stopPropagation()
    if (!row.workOrderId) return
    const request = ++latestDetailRequest.current
    try {
      const workOrder = await maintenanceService.getWorkOrderById(row.workOrderId)
      if (request !== latestDetailRequest.current) return
      setIsPlanOpen(false)
      setSelectedPlan(null)
      setSelectedWorkOrder(workOrder)
      setIsWorkOrderOpen(true)
    } catch (err: unknown) {
      if (request === latestDetailRequest.current) setError(err instanceof Error ? err.message : 'Failed to open work order')
    }
  }

  const handleExport = async () => {
    setIsExporting(true)
    setError(null)
    try {
      await reportsService.exportDueOverdueMaintenanceCsv(filterParams)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to export CSV')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <>
      <ReportPageLayout
        recordDetails={{
          open: isPlanOpen || isWorkOrderOpen,
          content: (
              <>
                <MaintenancePlanDetailsModal
                  isOpen={isPlanOpen}
                  plan={selectedPlan}
                  onClose={() => {
                    latestDetailRequest.current += 1
                    setIsPlanOpen(false)
                    setSelectedPlan(null)
                  }}
                  onChanged={load}
                />
                <MaintenanceWorkOrderDetailsModal
                  isOpen={isWorkOrderOpen}
                  workOrder={selectedWorkOrder}
                  onClose={() => {
                    latestDetailRequest.current += 1
                    setIsWorkOrderOpen(false)
                    setSelectedWorkOrder(null)
                  }}
                  onChanged={load}
                />
              </>
          ),
        }}
        categoryLabel="Maintenance"
        title="Due & Overdue Maintenance"
        description="Active preventive maintenance plans with due status and linked open work orders."
        onBack={onBack}
        onExport={() => void handleExport()}
        exportDisabled={
          isExporting || isLoading || !report || report.summary.maintenancePlans === 0
        }
        filterCount={[equipmentId, dueStatus !== 'all', nextDueFrom, nextDueTo, workOrderStatus].filter(Boolean).length}
        onClearFilters={() => {
          setEquipmentId('')
          setDueStatus('all')
          setNextDueFrom('')
          setNextDueTo('')
          setWorkOrderStatus('')
          setPage(0)
        }}
        error={error}
        isLoading={isLoading}
        resultCount={report?.plans.totalElements}
        filters={
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-[12px] font-medium leading-none text-ink-subtle">Due Status</p>
              <UnderlineTabs
                items={[
                  { id: 'all', label: 'All' },
                  { id: 'OVERDUE', label: 'Overdue' },
                  { id: 'DUE_TODAY', label: 'Due Today' },
                  { id: 'UPCOMING', label: 'Upcoming' },
                ]}
                value={dueStatus}
                onChange={(id) => {
                  setDueStatus(id as DueFilter)
                  setPage(0)
                }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Select
                label="Equipment"
                value={equipmentId === '' ? '' : equipmentId}
                onChange={(v) => {
                  setEquipmentId(v ? Number(v) : '')
                  setPage(0)
                }}
                options={[
                  { value: '', label: 'All Equipment' },
                  ...equipment.map((eq) => ({
                    value: eq.id,
                    label: `${eq.equipmentCode} — ${eq.equipmentName}`,
                  })),
                ]}
              />
              <Select
                label="Work Order Status"
                value={workOrderStatus}
                onChange={(v) => {
                  setWorkOrderStatus(v as WorkOrderFilter)
                  setPage(0)
                }}
                options={[
                  { value: '', label: 'All' },
                  { value: 'NOT_CREATED', label: 'Not Created' },
                  { value: 'OPEN', label: 'Open' },
                  { value: 'IN_PROGRESS', label: 'In Progress' },
                ]}
              />
              <DateField
                label="Next Due From"
                value={nextDueFrom}
                onChange={(e) => {
                  setNextDueFrom(e.target.value)
                  setPage(0)
                }}
              />
              <DateField
                label="Next Due To"
                value={nextDueTo}
                onChange={(e) => {
                  setNextDueTo(e.target.value)
                  setPage(0)
                }}
              />
            </div>
          </div>
        }
        summary={
          report ? (
            <ReportSummaryCards
              items={[
                { label: 'Maintenance Plans', value: report.summary.maintenancePlans },
                { label: 'Overdue', value: report.summary.overdue },
                { label: 'Due Today', value: report.summary.dueToday },
                { label: 'Upcoming', value: report.summary.upcoming },
              ]}
            />
          ) : null
        }
        footer={
          report && report.plans.totalElements > 0 ? (
            <div className="flex items-center justify-between border-t border-hairline pt-4 text-xs text-ink-subtle">
              <div>
                Showing {report.plans.content.length} of {report.plans.totalElements} plans
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0 || isLoading}
                  className="h-8 gap-1 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <span>
                  Page {page + 1} of {Math.max(1, report.plans.totalPages)}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page + 1 >= report.plans.totalPages || isLoading}
                  className="h-8 gap-1 text-xs"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Equipment / Plan</TH>
                <TH data-detail-secondary>Frequency</TH>
                <TH data-detail-secondary>Last Completed</TH>
                <TH>Next Due</TH>
                <TH>Status</TH>
                <TH>Work Order</TH>
              </tr>
            </THead>
            <TBody>
              {isLoading && !report ? (
                <TR>
                  <TD colSpan={6} className="py-14 text-center text-ink-subtle">
                    Loading due & overdue maintenance...
                  </TD>
                </TR>
              ) : !report || report.plans.content.length === 0 ? (
                <TR>
                  <TD colSpan={6} className="py-14 text-center text-ink-subtle">
                    No active maintenance plans match the selected filters.
                  </TD>
                </TR>
              ) : (
                report.plans.content.map((row) => (
                  <TR
                    key={row.maintenancePlanId}
                    clickable
                    selected={(isPlanOpen && selectedPlan?.id === row.maintenancePlanId) || (isWorkOrderOpen && selectedWorkOrder?.id === row.workOrderId)}
                    onClick={() => void openPlan(row)}
                  >
                    <TD>
                      <div className="text-sm text-ink">{row.equipmentName}</div>
                      <div className="text-sm text-ink-subtle mt-0.5">{row.planName}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <RefLink>{row.planNumber}</RefLink>
                        <span className="text-xs text-ref text-ink-subtle">
                          {row.equipmentCode}
                        </span>
                      </div>
                    </TD>
                    <TD data-detail-secondary className="text-xs text-ink-subtle">
                      Every {row.frequencyDays} days
                    </TD>
                    <TD data-detail-secondary className="text-xs text-ink-subtle">
                      {formatDate(row.lastCompletedDate)}
                    </TD>
                    <TD className="text-xs text-ink-subtle">
                      {formatDate(row.nextDueDate)}
                    </TD>
                    <TD>
                      <div className="space-y-1">
                        {dueBadge(row.dueStatus)}
                        {row.daysOverdue != null && (
                          <div className="text-xs text-destructive">
                            {row.daysOverdue}d overdue
                          </div>
                        )}
                      </div>
                    </TD>
                    <TD>
                      {row.workOrderNumber ? (
                        <div className="space-y-1">
                          <button
                            type="button"
                            className="text-ref-link cursor-pointer"
                            onClick={(e) => void openWorkOrder(e, row)}
                          >
                            {row.workOrderNumber}
                          </button>
                          <div className="text-xs text-ink-subtle">
                            {workOrderStatusLabel(row)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-sm text-ink-subtle">Not Created</span>
                      )}
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        
      </ReportPageLayout>


    </>
  )
}
