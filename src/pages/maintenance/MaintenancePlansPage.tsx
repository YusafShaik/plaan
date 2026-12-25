import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, Edit, Eye, RotateCcw } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Badge } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  TableDetailLayout,
  THead,
  TBody,
  TR,
  TH,
  TD,
  RefLink,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { Alert } from '../../components/ui/Alert'
import { CreateMaintenancePlanModal } from './CreateMaintenancePlanModal'
import { MaintenancePlanDetailsModal } from './MaintenancePlanDetailsModal'
import { maintenanceService } from '../../services/maintenanceService'
import type {
  MaintenancePlan,
  MaintenancePlanStatus,
  MaintenanceScheduleStatus,
} from '../../types/maintenance'
import type { PageResponse } from '../../types/masterData'

const SCHEDULE_LABEL: Record<MaintenanceScheduleStatus, string> = {
  UPCOMING: 'Upcoming',
  DUE_TODAY: 'Due Today',
  OVERDUE: 'Overdue',
}

function scheduleBadge(status: MaintenanceScheduleStatus) {
  if (status === 'OVERDUE') return <Badge variant="destructive" size="sm">{SCHEDULE_LABEL[status]}</Badge>
  if (status === 'DUE_TODAY') return <Badge variant="warning" size="sm">{SCHEDULE_LABEL[status]}</Badge>
  return <Badge variant="success" size="sm">{SCHEDULE_LABEL[status]}</Badge>
}

function formatDueDate(value: string) {
  const d = new Date(value + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}

export interface MaintenancePlansPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
}

export function MaintenancePlansPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
}: MaintenancePlansPageProps = {}) {
  const [plans, setPlans] = useState<MaintenancePlan[]>([])
  const [pageData, setPageData] = useState<PageResponse<MaintenancePlan> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<MaintenancePlanStatus | ''>('ACTIVE')
  const [scheduleFilter, setScheduleFilter] = useState<MaintenanceScheduleStatus | ''>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateOpen = setControlledModalOpen || setInternalModalOpen
  const [planToEdit, setPlanToEdit] = useState<MaintenancePlan | null>(null)
  const [selected, setSelected] = useState<MaintenancePlan | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  const load = useCallback(
    (page = 0) => {
      setIsLoading(true)
      setError(null)
      maintenanceService
        .getMaintenancePlans({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          scheduleStatus: scheduleFilter || undefined,
          page,
          size: pageSize,
        })
        .then((res) => {
          setPlans(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load maintenance plans.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, scheduleFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => load(0), 250)
    return () => clearTimeout(timer)
  }, [load])

  const openDetails = (plan: MaintenancePlan) => {
    setSelected(plan)
    setIsDetailsOpen(true)
  }

  const hasFilters = Boolean(search || scheduleFilter || statusFilter !== 'ACTIVE')

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search plans or equipment..."
          />
          <FilterToolbar
            label="Schedule"
            options={[
              { id: '', label: 'All schedules' },
              { id: 'OVERDUE', label: 'Overdue' },
              { id: 'DUE_TODAY', label: 'Due today' },
              { id: 'UPCOMING', label: 'Upcoming' },
            ]}
            value={scheduleFilter}
            onChange={(id) => setScheduleFilter(id as MaintenanceScheduleStatus | '')}
          />
          <FilterToolbar
            label="Status"
            options={[
              { id: '', label: 'All plans' },
              { id: 'ACTIVE', label: 'Active' },
              { id: 'INACTIVE', label: 'Inactive' },
            ]}
            value={statusFilter}
            onChange={(id) => setStatusFilter(id as MaintenancePlanStatus | '')}
          />
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('')
                setScheduleFilter('')
                setStatusFilter('ACTIVE')
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <SummaryStrip
        items={[
          {
            label: 'Total plans',
            value: pageData?.totalElements ?? plans.length,
            hint: `${plans.length} shown on page`,
            info: 'Total preventive maintenance schedules matching your current filters.',
          },
          {
            label: 'Upcoming (page)',
            value: plans.filter((p) => p.status === 'ACTIVE' && p.scheduleStatus === 'UPCOMING').length,
            hint: 'On schedule',
            info: 'Active plans on this page whose next service date is in the future.',
            tone: 'success',
          },
          {
            label: 'Due today (page)',
            value: plans.filter((p) => p.status === 'ACTIVE' && p.scheduleStatus === 'DUE_TODAY').length,
            hint: 'Scheduled today',
            info: 'Active plans on this page due for service today.',
            tone: plans.some((p) => p.status === 'ACTIVE' && p.scheduleStatus === 'DUE_TODAY')
              ? 'warning'
              : 'default',
          },
          {
            label: 'Overdue (page)',
            value: plans.filter((p) => p.status === 'ACTIVE' && p.scheduleStatus === 'OVERDUE').length,
            hint: 'Requires action',
            info: 'Active plans on this page with a past-due service date.',
            tone: plans.some((p) => p.status === 'ACTIVE' && p.scheduleStatus === 'OVERDUE')
              ? 'destructive'
              : 'default',
          },
        ]}
      />

      <TableDetailLayout
        open={isDetailsOpen && !!selected}
        detail={
          <MaintenancePlanDetailsModal
            isOpen={isDetailsOpen}
            plan={selected}
            onClose={() => {
              setIsDetailsOpen(false)
              setSelected(null)
            }}
            onEdit={(plan) => {
              setPlanToEdit(plan)
              setIsCreateOpen(true)
            }}
            onChanged={() => load(currentPage)}
          />
        }
      >
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH className="w-[30%]">Activity</TH>
              <TH className="w-[26%]">Equipment</TH>
              <TH data-detail-secondary className="w-[12%]">Frequency</TH>
              <TH className="w-[10%]">Next due</TH>
              <TH data-detail-secondary className="w-[12%]">Schedule</TH>
              <TH className="w-[10%] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading && plans.length === 0 ? (
              <TR>
                <TD colSpan={6} className="py-16 text-center text-ink-subtle">
                  Loading maintenance plans...
                </TD>
              </TR>
            ) : plans.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={6} className="p-0">
                  <TableEmptyState
                    icon={<CalendarClock className="h-5 w-5" />}
                    title="No maintenance plans found"
                    description="Configure recurring maintenance activities for your equipment."
                  />
                </TD>
              </TR>
            ) : (
              plans.map((plan) => (
                <TR
                  key={plan.id}
                  clickable
                  selected={isDetailsOpen && selected?.id === plan.id}
                  aria-expanded={isDetailsOpen && selected?.id === plan.id}
                  onClick={() => openDetails(plan)}
                >
                    <TD>
                      <p className="truncate">
                        <RefLink className="mr-1.5">{plan.planNumber}</RefLink>
                        <span className="font-medium text-ink">{plan.planName}</span>
                      </p>
                    </TD>
                    <TD>
                      <p className="truncate">
                        <span className="font-medium text-ink">{plan.equipmentName}</span>
                        <span className="ml-1.5 text-xs text-ink-subtle tabular-nums">
                          {plan.equipmentCode}
                        </span>
                      </p>
                    </TD>
                    <TD data-detail-secondary className="tabular-nums text-ink-subtle">{plan.frequencyDays} days</TD>
                    <TD className="tabular-nums text-ink-subtle">
                      {formatDueDate(plan.nextDueDate)}
                    </TD>
                    <TD data-detail-secondary>
                      {plan.status === 'ACTIVE' ? (
                        scheduleBadge(plan.scheduleStatus)
                      ) : (
                        <Badge variant="neutral" size="sm">Inactive</Badge>
                      )}
                    </TD>
                    <TD className="text-right">
                      <div
                        className="inline-flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          title="View"
                          onClick={() => openDetails(plan)}
                          className="rounded-md p-1.5 text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Edit"
                          onClick={() => {
                            setPlanToEdit(plan)
                            setIsCreateOpen(true)
                          }}
                          className="rounded-md p-1.5 text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>

          {pageData && (
            <TablePagination
              page={currentPage}
              totalPages={pageData.totalPages}
              totalElements={pageData.totalElements}
              count={plans.length}
              itemLabel="plans"
              pageSize={pageSize}
              onPageSizeChange={(sz) => {
                setPageSize(sz)
                setCurrentPage(0)
              }}
              onPageChange={load}
            />
          )}
      </TableDetailLayout>

      <CreateMaintenancePlanModal
        isOpen={isCreateOpen}
        planToEdit={planToEdit}
        onClose={() => {
          setIsCreateOpen(false)
          setPlanToEdit(null)
        }}
        onSuccess={() => load(currentPage)}
      />

    </div>
  )
}
