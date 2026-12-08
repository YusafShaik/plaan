import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Cog,
  Edit,
  Eye,
  Hash,
  MapPin,
  RotateCcw,
  Wrench,
} from 'lucide-react'
import { SearchInput } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  RefLink,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { NativeSelect } from '../../components/ui/NativeSelect'
import { Alert } from '../../components/ui/Alert'
import { CreateEquipmentModal } from './CreateEquipmentModal'
import { EquipmentDetailsModal } from './EquipmentDetailsModal'
import { maintenanceService } from '../../services/maintenanceService'
import type {
  Equipment,
  EquipmentOperationalStatus,
  EquipmentRecordStatus,
} from '../../types/maintenance'
import type { PageResponse } from '../../types/masterData'

const OPS_LABEL: Record<EquipmentOperationalStatus, string> = {
  OPERATIONAL: 'Operational',
  UNDER_MAINTENANCE: 'Under Maintenance',
  BREAKDOWN: 'Breakdown',
}

function operationalBadge(status: EquipmentOperationalStatus) {
  if (status === 'OPERATIONAL') return <Badge variant="success" size="sm">{OPS_LABEL[status]}</Badge>
  if (status === 'UNDER_MAINTENANCE') return <Badge variant="warning" size="sm">{OPS_LABEL[status]}</Badge>
  return <Badge variant="destructive" size="sm">{OPS_LABEL[status]}</Badge>
}

export interface EquipmentPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
}

export function EquipmentPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
}: EquipmentPageProps = {}) {
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [pageData, setPageData] = useState<PageResponse<Equipment> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [opsFilter, setOpsFilter] = useState<EquipmentOperationalStatus | ''>('')
  const [recordFilter, setRecordFilter] = useState<EquipmentRecordStatus | ''>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateOpen = setControlledModalOpen || setInternalModalOpen
  const [equipmentToEdit, setEquipmentToEdit] = useState<Equipment | null>(null)
  const [selected, setSelected] = useState<Equipment | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  const load = useCallback(
    (page = 0) => {
      setIsLoading(true)
      setError(null)
      maintenanceService
        .getEquipment({
          search: search.trim() || undefined,
          operationalStatus: opsFilter || undefined,
          recordStatus: recordFilter || undefined,
          page,
          size: pageSize,
        })
        .then((res) => {
          setEquipment(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load equipment.')
          setIsLoading(false)
        })
    },
    [search, opsFilter, recordFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => load(0), 250)
    return () => clearTimeout(timer)
  }, [load])

  const openDetails = (item: Equipment) => {
    setSelected(item)
    setIsDetailsOpen(true)
  }

  const hasFilters = Boolean(search || opsFilter || recordFilter)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search equipment..."
          />
          <NativeSelect
            dense
            className="w-auto min-w-[10rem]"
            value={opsFilter}
            onChange={(e) => setOpsFilter(e.target.value as EquipmentOperationalStatus | '')}
          >
            <option value="">All conditions</option>
            <option value="OPERATIONAL">Operational</option>
            <option value="UNDER_MAINTENANCE">Under maintenance</option>
            <option value="BREAKDOWN">Breakdown</option>
          </NativeSelect>
          <NativeSelect
            dense
            className="w-auto min-w-[8.5rem]"
            value={recordFilter}
            onChange={(e) => setRecordFilter(e.target.value as EquipmentRecordStatus | '')}
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </NativeSelect>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setOpsFilter('')
                setRecordFilter('')
              }}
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
            label: 'Total equipment',
            value: pageData?.totalElements ?? equipment.length,
            hint: `${equipment.length} shown on page`,
          },
          {
            label: 'Operational',
            value: equipment.filter((e) => e.operationalStatus === 'OPERATIONAL').length,
            hint: 'Available for production',
            tone: 'success',
          },
          {
            label: 'Under maintenance',
            value: equipment.filter((e) => e.operationalStatus === 'UNDER_MAINTENANCE').length,
            hint: 'Scheduled service',
            tone: equipment.some((e) => e.operationalStatus === 'UNDER_MAINTENANCE')
              ? 'warning'
              : 'default',
          },
          {
            label: 'Breakdowns',
            value: equipment.filter((e) => e.operationalStatus === 'BREAKDOWN').length,
            hint: 'Immediate attention',
            tone: equipment.some((e) => e.operationalStatus === 'BREAKDOWN')
              ? 'destructive'
              : 'default',
          },
        ]}
      />

      <div className="rounded-lg border border-hairline bg-surface-1 overflow-hidden">
        <Table className="border-0 rounded-none overflow-visible" tableClassName="table-fixed">
          <THead>
            <tr>
              <TH className="w-[4%] text-center">#</TH>
              <TH icon={<Hash />} className="w-[15%]">Code</TH>
              <TH icon={<Wrench />} className="w-[31%]">Equipment</TH>
              <TH icon={<MapPin />} className="w-[22%]">Location</TH>
              <TH icon={<Activity />} className="w-[16%]">Status</TH>
              <TH className="w-[12%] text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {isLoading && equipment.length === 0 ? (
              <TR>
                <TD colSpan={6} className="py-16 text-center text-ink-subtle">
                  Loading equipment...
                </TD>
              </TR>
            ) : equipment.length === 0 ? (
              <TR>
                <TD colSpan={6} className="p-0">
                  <TableEmptyState
                    icon={<Cog className="h-5 w-5" />}
                    title="No equipment found"
                    description="Register machines before creating maintenance plans or work orders."
                  />
                </TD>
              </TR>
            ) : (
              equipment.map((row, idx) => (
                <TR
                  key={row.id}
                  clickable
                  onClick={() => openDetails(row)}
                >
                  <TD className="text-center font-mono text-xs text-ink-tertiary">
                    {currentPage * pageSize + idx + 1}
                  </TD>
                  <TD>
                    <RefLink>{row.equipmentCode}</RefLink>
                    {row.recordStatus === 'INACTIVE' && (
                      <span className="ml-2 text-xs text-ink-subtle">Inactive</span>
                    )}
                  </TD>
                  <TD className="font-medium text-ink truncate">{row.equipmentName}</TD>
                  <TD className="truncate text-ink-subtle">{row.location || '—'}</TD>
                  <TD>{operationalBadge(row.operationalStatus)}</TD>
                  <TD className="text-right">
                    <div
                      className="inline-flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title="View"
                        onClick={() => openDetails(row)}
                        className="rounded-md p-1.5 text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Edit"
                        onClick={() => {
                          setEquipmentToEdit(row)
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
            count={equipment.length}
            itemLabel="equipment"
            pageSize={pageSize}
            onPageSizeChange={(sz) => {
              setPageSize(sz)
              setCurrentPage(0)
            }}
            onPageChange={load}
          />
        )}
      </div>

      <CreateEquipmentModal
        isOpen={isCreateOpen}
        equipmentToEdit={equipmentToEdit}
        onClose={() => {
          setIsCreateOpen(false)
          setEquipmentToEdit(null)
        }}
        onSuccess={() => load(currentPage)}
      />

      <EquipmentDetailsModal
        isOpen={isDetailsOpen}
        equipment={selected}
        onClose={() => {
          setIsDetailsOpen(false)
          setSelected(null)
        }}
        onEdit={(item) => {
          setEquipmentToEdit(item)
          setIsCreateOpen(true)
        }}
        onChanged={() => load(currentPage)}
      />
    </div>
  )
}
