import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Cog,
  Eye,
  Hash,
  Plus,
  RotateCcw,
  Tag,
  Wrench,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import {
  Table,
  THead,
  TBody,
  TFoot,
  TR,
  TH,
  TD,
  RefLink,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { NativeSelect } from '../../components/ui/NativeSelect'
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
          <NativeSelect
            dense
            className="w-auto min-w-[9rem]"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as MaintenanceWorkOrderStatus | '')}
          >
            <option value="">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </NativeSelect>
          <NativeSelect
            dense
            className="w-auto min-w-[9rem]"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as MaintenanceWorkOrderType | '')}
          >
            <option value="">All types</option>
            <option value="PREVENTIVE">Preventive</option>
            <option value="BREAKDOWN">Breakdown</option>
          </NativeSelect>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-xs text-ink-subtle hover:text-ink underline cursor-pointer ml-1"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <SummaryStrip
        variant="cards"
        items={[
          {
            label: 'Total work orders',
            value: pageData?.totalElements ?? orders.length,
            hint: `${orders.length} shown on page`,
          },
          {
            label: 'Open',
            value: openCount,
            tone: openCount > 0 ? 'warning' : 'default',
            hint: 'Awaiting technician start',
          },
          {
            label: 'In progress',
            value: inProgressCount,
            tone: inProgressCount > 0 ? 'info' : 'default',
            hint: 'Active maintenance jobs',
          },
          {
            label: 'Completed',
            value: completedCount,
            tone: completedCount > 0 ? 'success' : 'default',
            hint: 'Equipment restored',
          },
        ]}
      />

      <div className="overflow-hidden rounded-lg border border-hairline bg-surface-1">
        <Table variant="grid" className="border-0 rounded-none shadow-none bg-transparent" tableClassName="table-fixed">
          <THead>
            <tr>
              <TH className="w-10 text-center">#</TH>
              <TH className="w-[14%]" icon={<Hash />}>Reference</TH>
              <TH className="w-[26%]" icon={<Wrench />}>Activity &amp; asset</TH>
              <TH className="w-[20%]" icon={<Cog />}>Equipment</TH>
              <TH className="w-[14%]" icon={<Tag />}>Type</TH>
              <TH className="w-[14%]" icon={<Activity />}>Status</TH>
              <TH className="w-[10%] text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {isLoading && orders.length === 0 ? (
              <TR>
                <TD colSpan={7} className="py-16 text-center text-ink-subtle">
                  Loading work orders...
                </TD>
              </TR>
            ) : orders.length === 0 ? (
              <TR>
                <TD colSpan={7} className="p-0">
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
              orders.map((wo, idx) => (
                <TR
                  key={wo.id}
                  className="cursor-pointer"
                  onClick={() => openDetails(wo)}
                >
                  <TD className="text-center font-mono text-[11px] text-ink-tertiary">
                    {currentPage * 10 + idx + 1}
                  </TD>
                  <TD>
                    <RefLink>{wo.workOrderNumber}</RefLink>
                  </TD>
                  <TD className="font-medium text-ink truncate">{wo.activityName}</TD>
                  <TD className="text-ink-muted truncate">{wo.equipmentName}</TD>
                  <TD className="text-ink-subtle">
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
          {orders.length > 0 && (
            <TFoot>
              <tr>
                <TD colSpan={7} className="text-xs text-ink-subtle">
                  Page summary · {orders.length} work order{orders.length === 1 ? '' : 's'}
                </TD>
              </tr>
            </TFoot>
          )}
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
      </div>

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

      <MaintenanceWorkOrderDetailsModal
        isOpen={isDetailsOpen}
        workOrder={selected}
        onClose={() => {
          setIsDetailsOpen(false)
          setSelected(null)
        }}
        onChanged={refreshAll}
      />
    </div>
  )
}
