import { useCallback, useEffect, useState } from 'react'
import { Cog, Edit, Eye, RotateCcw } from 'lucide-react'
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
          <FilterToolbar
            label="Condition"
            options={[
              { id: '', label: 'All conditions' },
              { id: 'OPERATIONAL', label: 'Operational' },
              { id: 'UNDER_MAINTENANCE', label: 'Under maintenance' },
              { id: 'BREAKDOWN', label: 'Breakdown' },
            ]}
            value={opsFilter}
            onChange={(id) => setOpsFilter(id as EquipmentOperationalStatus | '')}
          />
          <FilterToolbar
            label="Status"
            options={[
              { id: '', label: 'All statuses' },
              { id: 'ACTIVE', label: 'Active' },
              { id: 'INACTIVE', label: 'Inactive' },
            ]}
            value={recordFilter}
            onChange={(id) => setRecordFilter(id as EquipmentRecordStatus | '')}
          />
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('')
                setOpsFilter('')
                setRecordFilter('')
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
            label: 'Total equipment',
            value: pageData?.totalElements ?? equipment.length,
            hint: `${equipment.length} shown on page`,
            info: 'Total registered equipment assets matching your active filters.',
          },
          {
            label: 'Operational (page)',
            value: equipment.filter((e) => e.operationalStatus === 'OPERATIONAL').length,
            hint: 'Available for production',
            info: 'Assets on this page currently in Operational status.',
            tone: 'success',
          },
          {
            label: 'Under maintenance (page)',
            value: equipment.filter((e) => e.operationalStatus === 'UNDER_MAINTENANCE').length,
            hint: 'Scheduled service',
            info: 'Assets on this page currently under maintenance.',
            tone: equipment.some((e) => e.operationalStatus === 'UNDER_MAINTENANCE')
              ? 'warning'
              : 'default',
          },
          {
            label: 'Breakdowns (page)',
            value: equipment.filter((e) => e.operationalStatus === 'BREAKDOWN').length,
            hint: 'Immediate attention',
            info: 'Assets on this page currently flagged in Breakdown status.',
            tone: equipment.some((e) => e.operationalStatus === 'BREAKDOWN')
              ? 'destructive'
              : 'default',
          },
        ]}
      />

      <TableDetailLayout
        open={isDetailsOpen && !!selected}
        detail={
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
        }
      >
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH className="w-[16%]">Code</TH>
              <TH className="w-[34%]">Equipment</TH>
              <TH data-detail-secondary className="w-[22%]">Location</TH>
              <TH className="w-[16%]">Status</TH>
              <TH className="w-[12%] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading && equipment.length === 0 ? (
              <TR>
                <TD colSpan={5} className="py-16 text-center text-ink-subtle">
                  Loading equipment...
                </TD>
              </TR>
            ) : equipment.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={5} className="p-0">
                  <TableEmptyState
                    icon={<Cog className="h-5 w-5" />}
                    title="No equipment found"
                    description="Register machines before creating maintenance plans or work orders."
                  />
                </TD>
              </TR>
            ) : (
              equipment.map((row) => (
                <TR
                  key={row.id}
                  clickable
                  selected={isDetailsOpen && selected?.id === row.id}
                  aria-expanded={isDetailsOpen && selected?.id === row.id}
                  onClick={() => openDetails(row)}
                >
                  <TD className="whitespace-nowrap">
                    <RefLink>{row.equipmentCode}</RefLink>
                    {row.recordStatus === 'INACTIVE' && (
                      <span className="ml-2 text-xs text-ink-subtle">Inactive</span>
                    )}
                  </TD>
                    <TD className="font-medium text-ink truncate">{row.equipmentName}</TD>
                    <TD data-detail-secondary className="truncate text-ink-subtle">{row.location || '—'}</TD>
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
      </TableDetailLayout>

      <CreateEquipmentModal
        isOpen={isCreateOpen}
        equipmentToEdit={equipmentToEdit}
        onClose={() => {
          setIsCreateOpen(false)
          setEquipmentToEdit(null)
        }}
        onSuccess={() => load(currentPage)}
      />

    </div>
  )
}
