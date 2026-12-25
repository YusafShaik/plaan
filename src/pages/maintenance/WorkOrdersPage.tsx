import { useCallback, useEffect, useState } from 'react'
import {
  Eye,
  Plus,
  RotateCcw,
  Wrench,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Badge } from '../../components/ui/Badge'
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
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { CreateMaintenanceWorkOrderModal } from './CreateMaintenanceWorkOrderModal'
import { MaintenanceWorkOrderDetailsModal } from './MaintenanceWorkOrderDetailsModal'
import { maintenanceService } from '../../services/maintenanceService'
import type {
  MaintenanceWorkOrder,
  MaintenanceWorkOrderStatus,
  MaintenanceWorkOrderSummary,
  MaintenanceWorkOrderType,
} from '../../types/maintenance'
import type { PageResponse } from '../../types/masterData'

const STATUS_LABEL: Record<MaintenanceWorkOrderStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

const TYPE_LABEL: Record<MaintenanceWorkOrderType, string> = {
  PREVENTIVE: 'Preventive',
  BREAKDOWN: 'Breakdown',
}

function statusBadge(status: MaintenanceWorkOrderStatus) {
  if (status === 'COMPLETED') return <Badge variant="success">{STATUS_LABEL[status]}</Badge>
  if (status === 'IN_PROGRESS') return <Badge variant="warning">{STATUS_LABEL[status]}</Badge>
  if (status === 'CANCELLED') return <Badge variant="neutral">{STATUS_LABEL[status]}</Badge>
  return <Badge variant="neutral">{STATUS_LABEL[status]}</Badge>
}

export interface WorkOrdersPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
}

export function WorkOrdersPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
}: WorkOrdersPageProps = {}) {
  const [orders, setOrders] = useState<MaintenanceWorkOrder[]>([])
  const [pageData, setPageData] = useState<PageResponse<MaintenanceWorkOrder> | null>(null)
  const [summary, setSummary] = useState<MaintenanceWorkOrderSummary | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<MaintenanceWorkOrderStatus | ''>('')
  const [typeFilter, setTypeFilter] = useState<MaintenanceWorkOrderType | ''>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateOpen = setControlledModalOpen || setInternalModalOpen
  const [selected, setSelected] = useState<MaintenanceWorkOrder | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  const loadSummary = useCallback(() => {
    maintenanceService
      .getWorkOrderSummary()
      .then(setSummary)
      .catch(() => setSummary(null))
  }, [])

  const load = useCallback(
    (page = 0) => {
      setIsLoading(true)
      setError(null)
      maintenanceService
        .getWorkOrders({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          type: typeFilter || undefined,
          page,
          size: pageSize,
        })
        .then((res) => {
          setOrders(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load work orders.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, typeFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      load(0)
      loadSummary()
    }, 250)
    return () => clearTimeout(timer)
  }, [load, loadSummary])

  const openDetails = (wo: MaintenanceWorkOrder) => {
    setSelected(wo)
    setIsDetailsOpen(true)
  }

  const refreshAll = () => {
    load(currentPage)
    loadSummary()
  }

  const hasFilters = Boolean(search || statusFilter || typeFilter)
  const clearFilters = () => {
    setSearch('')
    setStatusFilter('')
    setTypeFilter('')
  }

  const openCount = summary?.openCount ?? 0
  const inProgressCount = summary?.inProgressCount ?? 0
  const completedCount = summary?.completedCount ?? 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search work orders..."
          />
          <FilterToolbar
            label="Status"
            options={[
              { id: '', label: 'All statuses' },
              { id: 'OPEN', label: 'Open' },
              { id: 'IN_PROGRESS', label: 'In progress' },
              { id: 'COMPLETED', label: 'Completed' },
              { id: 'CANCELLED', label: 'Cancelled' },
            ]}
            value={statusFilter}
            onChange={(id) => setStatusFilter(id as MaintenanceWorkOrderStatus | '')}
          />
          <FilterToolbar
            label="Type"
            options={[
              { id: '', label: 'All types' },
              { id: 'PREVENTIVE', label: 'Preventive' },
              { id: 'BREAKDOWN', label: 'Breakdown' },
            ]}
            value={typeFilter}
            onChange={(id) => setTypeFilter(id as MaintenanceWorkOrderType | '')}
          />
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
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
            label: 'Total work orders',
            value: pageData?.totalElements ?? orders.length,
            hint: `${orders.length} shown on page`,
            info: 'Total maintenance work orders matching your current filters.',
          },
          {
            label: 'Open (page)',
            value: openCount,
            tone: openCount > 0 ? 'warning' : 'default',
            hint: 'Awaiting start',
            info: 'Work orders on this page waiting for technician assignment or start.',
          },
          {
            label: 'In progress (page)',
            value: inProgressCount,
            tone: inProgressCount > 0 ? 'info' : 'default',
            hint: 'Active jobs',
            info: 'Work orders on this page currently in progress.',
          },
          {
            label: 'Completed (page)',
            value: completedCount,
            tone: completedCount > 0 ? 'success' : 'default',
            hint: 'Closed jobs',
            info: 'Completed maintenance work orders on the current page.',
          },
        ]}
      />

      <TableDetailLayout
        open={isDetailsOpen && !!selected}
        detail={
          <MaintenanceWorkOrderDetailsModal
            isOpen={isDetailsOpen}
            workOrder={selected}
            onClose={() => {
              setIsDetailsOpen(false)
              setSelected(null)
            }}
            onChanged={refreshAll}
          />
        }
      >
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH className="w-[15%]">Reference</TH>
              <TH className="w-[27%]">Activity &amp; asset</TH>
              <TH data-detail-secondary className="w-[22%]">Equipment</TH>
              <TH data-detail-secondary className="w-[14%]">Type</TH>
              <TH className="w-[12%]">Status</TH>
              <TH className="w-[10%] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading && orders.length === 0 ? (
              <TR>
                <TD colSpan={6} className="py-16 text-center text-ink-subtle">
                  Loading work orders...
                </TD>
              </TR>
            ) : orders.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={6} className="p-0">
                  <TableEmptyState
                    icon={<Wrench className="h-5 w-5" />}
                    title="No work orders found"
                    description={
                      hasFilters
                        ? 'No work orders match your current search or filter criteria.'
                        : 'Create a breakdown work order or start one from a maintenance plan.'
                    }
                    action={
                      hasFilters ? (
                        <Button variant="secondary" size="sm" onClick={clearFilters}>
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reset filters
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setIsCreateOpen(true)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          New work order
                        </Button>
                      )
                    }
                  />
                </TD>
              </TR>
            ) : (
              orders.map((wo) => (
                <TR
                  key={wo.id}
                  clickable
                  selected={isDetailsOpen && selected?.id === wo.id}
                  aria-expanded={isDetailsOpen && selected?.id === wo.id}
                  onClick={() => openDetails(wo)}
                >
                  <TD className="whitespace-nowrap">
                    <RefLink>{wo.workOrderNumber}</RefLink>
                  </TD>
                    <TD className="font-medium text-ink truncate">{wo.activityName}</TD>
                    <TD data-detail-secondary className="text-ink-muted truncate">{wo.equipmentName}</TD>
                    <TD data-detail-secondary className="text-ink-subtle">
                      {TYPE_LABEL[wo.maintenanceType]}
                    </TD>
                    <TD>{statusBadge(wo.status)}</TD>
                    <TD className="text-right">
                      <div
                        className="inline-flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          title="View"
                          onClick={() => openDetails(wo)}
                          className="rounded-md p-1.5 text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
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
              count={orders.length}
              itemLabel="work orders"
              pageSize={pageSize}
              onPageSizeChange={(sz) => {
                setPageSize(sz)
                setCurrentPage(0)
              }}
              onPageChange={load}
            />
          )}
      </TableDetailLayout>

      <CreateMaintenanceWorkOrderModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={(id) => {
          refreshAll()
          if (id) {
            maintenanceService.getWorkOrderById(id).then((wo) => {
              setSelected(wo)
              setIsDetailsOpen(true)
            })
          }
        }}
      />

    </div>
  )
}
