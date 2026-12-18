import { useCallback, useEffect, useRef, useState } from 'react'
import { Activity, Ban, Layers, MoreHorizontal, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { manufacturingService } from '../../services/manufacturingService'
import { confirmAction, toast } from '../../lib/feedback'
import { formatQuantity } from '../../lib/format'
import { CreateRoutingModal } from './CreateRoutingModal'
import type { Routing, RoutingStatus, WorkCenterLoadRow } from '../../types/manufacturing'
import type { PageResponse } from '../../types/masterData'

const STATUS_FILTERS: Array<{ id: RoutingStatus | ''; label: string }> = [
  { id: '', label: 'All' },
  { id: 'ACTIVE', label: 'Active' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'INACTIVE', label: 'Inactive' },
]

const STATUS_BADGE: Record<RoutingStatus, { variant: BadgeVariant; label: string }> = {
  ACTIVE: { variant: 'success', label: 'Active' },
  DRAFT: { variant: 'warning', label: 'Draft' },
  INACTIVE: { variant: 'neutral', label: 'Inactive' },
}

export interface RoutingsPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
}

export function RoutingsPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
}: RoutingsPageProps = {}) {
  const [rows, setRows] = useState<Routing[]>([])
  const [pageData, setPageData] = useState<PageResponse<Routing> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<RoutingStatus | ''>('')
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateOpen = setControlledModalOpen || setInternalModalOpen
  const [editingDraft, setEditingDraft] = useState<Routing | null>(null)
  const [showLoadReport, setShowLoadReport] = useState(false)
  const [loadRows, setLoadRows] = useState<WorkCenterLoadRow[]>([])
  const [loadLoading, setLoadLoading] = useState(false)

  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuId(null)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const load = useCallback(
    (page = 0) => {
      setIsLoading(true)
      manufacturingService
        .getRoutings({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          page,
          size: pageSize,
        })
        .then((res) => {
          setError(null)
          setRows(res.content)
          setPageData(res)
          setCurrentPage(res.page)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load routings.')
        })
        .finally(() => setIsLoading(false))
    },
    [search, statusFilter, pageSize]
  )

  useEffect(() => {
    const t = setTimeout(() => load(0), 200)
    return () => clearTimeout(t)
  }, [load])

  const refresh = () => load(currentPage)

  const toggleLoadReport = () => {
    const next = !showLoadReport
    setShowLoadReport(next)
    if (next) {
      setLoadLoading(true)
      manufacturingService
        .getWorkCenterLoadReport(7)
        .then(setLoadRows)
        .catch(() => setLoadRows([]))
        .finally(() => setLoadLoading(false))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search routing or product…"
            className="w-64 sm:w-72"
          />
          <FilterToolbar
            label="Status"
            options={STATUS_FILTERS}
            value={statusFilter}
            onChange={(id) => setStatusFilter(id as RoutingStatus | '')}
          />
        </div>
        <Button variant={showLoadReport ? 'primary' : 'secondary'} size="sm" onClick={toggleLoadReport}>
          <Activity className="h-3.5 w-3.5" />
          Work center capacity (7d)
        </Button>
      </div>

      {showLoadReport && (
        <div className="space-y-2 rounded-xl border border-hairline bg-surface-1 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-medium text-ink">
              Work Center Load &amp; Efficiency (7-day shift capacity)
            </h3>
            <span className="text-xs text-ink-tertiary">
              {loadRows.length} active work center(s)
            </span>
          </div>
          {loadLoading ? (
            <p className="text-xs text-ink-subtle py-2">Loading work center capacity...</p>
          ) : loadRows.length === 0 ? (
            <p className="text-xs text-ink-subtle py-2">No active work centers configured.</p>
          ) : (
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>Work center</TH>
                  <TH>Shift capacity</TH>
                  <TH className="text-right">7d Cap (hr)</TH>
                  <TH className="text-right">Planned (hr)</TH>
                  <TH className="text-right">Actual (hr)</TH>
                  <TH className="text-right">Utilization</TH>
                  <TH className="text-right">Efficiency</TH>
                  <TH className="text-right">Scrap</TH>
                </tr>
              </THead>
              <TBody>
                {loadRows.map((wc) => (
                  <TR key={wc.workCenterId}>
                    <TD>
                      <p className="font-medium text-ink">{wc.workCenterName}</p>
                      <p className="text-xs text-ink-tertiary tabular-nums">
                        {wc.workCenterCode}
                        {wc.equipmentName ? ` · ${wc.equipmentName}` : ''}
                      </p>
                    </TD>
                    <TD className="text-xs text-ink-subtle tabular-nums whitespace-nowrap">
                      {wc.shiftsPerDay}×{formatQuantity(wc.hoursPerShift)}h ({formatQuantity(wc.efficiencyPercent)}%)
                    </TD>
                    <TD className="text-right tabular-nums text-xs">{formatQuantity(wc.periodCapacityHours)}</TD>
                    <TD className="text-right tabular-nums text-xs">{formatQuantity(wc.plannedHours)}</TD>
                    <TD className="text-right tabular-nums text-xs font-medium text-ink">
                      {formatQuantity(wc.actualHours)}
                    </TD>
                    <TD className="text-right tabular-nums text-xs">
                      <Badge
                        variant={wc.utilizationPercent > 100 ? 'destructive' : wc.utilizationPercent > 80 ? 'warning' : 'success'}
                        size="sm"
                      >
                        {formatQuantity(wc.utilizationPercent)}%
                      </Badge>
                    </TD>
                    <TD className="text-right tabular-nums text-xs text-ink-subtle">
                      {formatQuantity(wc.measuredEfficiencyPercent)}%
                    </TD>
                    <TD className="text-right tabular-nums text-xs text-ink-subtle">
                      {formatQuantity(wc.totalScrapQty)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Table variant="list" bare>
        <THead>
          <tr>
            <TH>Code</TH>
            <TH>Product</TH>
            <TH>Operations</TH>
            <TH>Status</TH>
            <TH className="w-12" aria-label="Actions" />
          </tr>
        </THead>
        <TBody>
          {isLoading ? (
            <TR>
              <TD colSpan={5} className="text-center text-muted-foreground">
                Loading…
              </TD>
            </TR>
          ) : rows.length === 0 ? (
            <TR className="hover:bg-transparent">
              <TD colSpan={5} className="p-0">
                <TableEmptyState
                  icon={<Layers className="h-5 w-5" />}
                  title="No routings yet"
                  description="Define operation sequences and work centers for finished items."
                  action={
                    <Button variant="primary" size="sm" onClick={() => setIsCreateOpen(true)}>
                      Create routing
                    </Button>
                  }
                />
              </TD>
            </TR>
          ) : (
            rows.map((r) => (
              <TR key={r.id}>
                <TD className="text-ref text-ink whitespace-nowrap">{r.routingCode}</TD>
                <TD>
                  <p className="font-medium text-ink truncate">{r.productName}</p>
                  <span className="block text-xs text-ref text-ink-subtle tabular-nums">
                    {r.productCode}
                  </span>
                </TD>
                <TD className="tabular-nums">{r.totalOperations}</TD>
                <TD>
                  <Badge variant={STATUS_BADGE[r.status].variant} size="sm">
                    {STATUS_BADGE[r.status].label}
                  </Badge>
                </TD>
                <TD className="text-right relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setOpenMenuId(openMenuId === r.id ? null : r.id)
                    }}
                    className="p-1 rounded-md text-ink-subtle hover:text-ink hover:bg-surface-2"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                  {openMenuId === r.id && (
                    <div
                      ref={menuRef}
                      className="absolute right-4 top-10 z-20 w-44 rounded-lg border border-hairline-strong bg-surface-4 p-1 shadow-panel"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {r.status === 'DRAFT' && (
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2"
                          onClick={async () => {
                            setOpenMenuId(null)
                            try {
                              const full = await manufacturingService.getRoutingById(r.id)
                              setEditingDraft(full)
                              setIsCreateOpen(true)
                            } catch (err: unknown) {
                              toast.error(err instanceof Error ? err.message : 'Failed to load')
                            }
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5 text-ink-subtle" />
                          Edit draft
                        </button>
                      )}
                      {r.status === 'DRAFT' && (
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2"
                          onClick={async () => {
                            setOpenMenuId(null)
                            try {
                              await manufacturingService.activateRouting(r.id)
                              toast.success('Routing activated')
                              refresh()
                            } catch (err: unknown) {
                              toast.error(err instanceof Error ? err.message : 'Activate failed')
                            }
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-ink-subtle" />
                          Activate
                        </button>
                      )}
                      {r.status === 'ACTIVE' && (
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2"
                          onClick={async () => {
                            setOpenMenuId(null)
                            const ok = await confirmAction('Deactivate this routing?')
                            if (!ok) return
                            try {
                              await manufacturingService.deactivateRouting(r.id)
                              toast.success('Routing deactivated')
                              refresh()
                            } catch (err: unknown) {
                              toast.error(err instanceof Error ? err.message : 'Deactivate failed')
                            }
                          }}
                        >
                          <Ban className="h-3.5 w-3.5 text-ink-subtle" />
                          Deactivate
                        </button>
                      )}
                      {r.status === 'DRAFT' && (
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2"
                          onClick={async () => {
                            setOpenMenuId(null)
                            const ok = await confirmAction('Delete this draft routing?')
                            if (!ok) return
                            try {
                              await manufacturingService.deleteDraftRouting(r.id)
                              toast.success('Draft deleted')
                              refresh()
                            } catch (err: unknown) {
                              toast.error(err instanceof Error ? err.message : 'Delete failed')
                            }
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-ink-subtle" />
                          Delete
                        </button>
                      )}
                    </div>
                  )}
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
          count={rows.length}
          itemLabel="routings"
          pageSize={pageSize}
          onPageSizeChange={(sz) => {
            setPageSize(sz)
            setCurrentPage(0)
          }}
          onPageChange={load}
        />
      )}

      <CreateRoutingModal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false)
          setEditingDraft(null)
        }}
        onSuccess={refresh}
        initialDraft={editingDraft}
      />
    </div>
  )
}
