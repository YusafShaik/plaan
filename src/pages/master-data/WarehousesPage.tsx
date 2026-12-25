import { useEffect, useState, useCallback } from 'react'
import {
  Archive,
  ArchiveRestore,
  Download,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Warehouse as WarehouseIcon,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Badge } from '../../components/ui/Badge'
import {
  Table,
  TableDetailLayout,
  THead,
  TBody,
  TR,
  TH,
  TD,
  RowActions,
  RowActionButton,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { CreateWarehouseModal } from './CreateWarehouseModal'
import { WarehouseDetailsDrawer } from './WarehouseDetailsDrawer'
import { WarehouseBinsModal } from './WarehouseBinsModal'
import { masterDataService } from '../../services/masterDataService'
import { downloadCsv, fetchAllForExport } from '../../lib/export'
import { toast } from '../../lib/feedback'
import type {
  Warehouse,
  CreateWarehousePayload,
  PageResponse,
  WarehouseSummary,
} from '../../types/masterData'

export interface WarehousesPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  showHeader?: boolean
}

export function WarehousesPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  showHeader = true,
}: WarehousesPageProps = {}) {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [summary, setSummary] = useState<WarehouseSummary | null>(null)
  const [pageData, setPageData] = useState<PageResponse<Warehouse> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [isExporting, setIsExporting] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all')
  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const [warehouseToEdit, setWarehouseToEdit] = useState<Warehouse | null>(null)
  const [selectedWarehouse, setSelectedWarehouse] = useState<Warehouse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [binsWarehouse, setBinsWarehouse] = useState<Warehouse | null>(null)

  const isModalOpen = controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsModalOpen = setControlledModalOpen || setInternalModalOpen

  const loadSummary = useCallback(() => {
    masterDataService
      .getWarehouseSummary()
      .then(setSummary)
      .catch((err) => console.error('Failed to load warehouse summary', err))
  }, [])

  const loadWarehouses = useCallback(
    (page = 0) => {
      setIsLoading(true)
      setError(null)

      const active =
        selectedStatusFilter === 'active'
          ? true
          : selectedStatusFilter === 'inactive'
          ? false
          : undefined

      masterDataService
        .getWarehouses({
          search: search.trim() || undefined,
          active,
          page,
          size: pageSize,
        })
        .then((res) => {
          setWarehouses(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load warehouses.')
          setIsLoading(false)
        })
    },
    [search, selectedStatusFilter, pageSize]
  )

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadWarehouses(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [loadWarehouses])

  const handleSubmitWarehouse = async (payload: CreateWarehousePayload) => {
    if (warehouseToEdit) {
      const updated = await masterDataService.updateWarehouse(warehouseToEdit.id, payload)
      setWarehouses((prev) => prev.map((w) => (w.id === updated.id ? updated : w)))
      setSelectedWarehouse((current) => (current?.id === updated.id ? updated : current))
      toast.success(`Updated ${updated.warehouseCode}`)
      loadSummary()
      return
    }
    await masterDataService.createWarehouse(payload)
    loadSummary()
    loadWarehouses(0)
  }

  const handleOpenAdd = () => {
    setWarehouseToEdit(null)
    setIsModalOpen(true)
  }

  const handleOpenEdit = (warehouse: Warehouse) => {
    setWarehouseToEdit(warehouse)
    setIsModalOpen(true)
  }

  const handleToggleStatus = async (warehouse: Warehouse) => {
    try {
      const updated = await masterDataService.toggleWarehouseStatus(warehouse.id)
      setWarehouses((prev) => prev.map((w) => (w.id === warehouse.id ? updated : w)))
      setSelectedWarehouse((current) => (current?.id === updated.id ? updated : current))
      loadSummary()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update warehouse status')
    }
  }

  const handleExport = async () => {
    if (warehouses.length === 0 || isExporting) return
    setIsExporting(true)
    try {
      const active =
        selectedStatusFilter === 'active'
          ? true
          : selectedStatusFilter === 'inactive'
          ? false
          : undefined
      const all = await fetchAllForExport(
        (size) =>
          masterDataService.getWarehouses({
            search: search.trim() || undefined,
            active,
            page: 0,
            size,
          }),
        pageData?.totalElements
      )
      downloadCsv(
        `warehouses_export_${new Date().toISOString().split('T')[0]}.csv`,
        ['Warehouse Code', 'Name', 'Address / Location', 'Description', 'Status'],
        all.map((w) => [
          w.warehouseCode,
          w.name,
          w.address || '',
          w.description || '',
          w.active ? 'Active' : 'Inactive',
        ])
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to export warehouses')
    } finally {
      setIsExporting(false)
    }
  }

  const hasActiveFilters = selectedStatusFilter !== 'all' || search.trim() !== ''

  const clearAllFilters = () => {
    setSelectedStatusFilter('all')
    setSearch('')
  }

  const totalCount = pageData?.totalElements ?? warehouses.length

  return (
    <div className="space-y-6">
      {showHeader && (
        <PageHeader
          title="Warehouses"
          description="Manage storage facilities, depots, and inventory locations."
          actions={
            <Button variant="primary" size="sm" onClick={handleOpenAdd}>
              <Plus className="h-3.5 w-3.5" />
              Add warehouse
            </Button>
          }
        />
      )}

      <SummaryStrip
        items={[
          { label: 'Total warehouses', value: summary?.totalWarehouses ?? warehouses.length },
          {
            label: 'Active',
            value: summary?.activeWarehouses ?? warehouses.filter((w) => w.active).length,
            tone:
              (summary?.activeWarehouses ?? warehouses.filter((w) => w.active).length) > 0
                ? 'success'
                : 'default',
          },
          {
            label: 'Inactive',
            value: summary?.inactiveWarehouses ?? warehouses.filter((w) => !w.active).length,
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <FilterToolbar
            label="Status"
            options={[
              { id: 'all', label: 'All statuses' },
              { id: 'active', label: 'Active' },
              { id: 'inactive', label: 'Inactive' },
            ]}
            value={selectedStatusFilter}
            onChange={(v) => setSelectedStatusFilter(v)}
          />
          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={clearAllFilters}>
              <RotateCcw className="h-3 w-3" />
              Reset
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search code, name, location..."
            className="w-64 sm:w-72"
          />

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleExport}
            disabled={warehouses.length === 0 || isExporting}
            title="Export as CSV"
          >
            <Download className="h-3.5 w-3.5 text-ink-subtle" />
            <span className="hidden sm:inline">{isExporting ? 'Exporting...' : 'Export'}</span>
          </Button>
        </div>
      </div>

      {/* 4. Table Data Section */}
      <div className="w-full">
        {isLoading && warehouses.length === 0 ? (
          <div className="py-20 text-center">
            <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="mt-3 text-xs text-ink-subtle">Loading warehouses...</p>
          </div>
        ) : error ? (
          <div className="py-16 text-center">
            <p className="text-sm font-medium text-destructive">{error}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => loadWarehouses(0)}
              className="mt-3"
            >
              Retry
            </Button>
          </div>
        ) : warehouses.length === 0 ? (
          <TableEmptyState
            icon={<WarehouseIcon className="h-5 w-5" />}
            title="No warehouses found"
            description={
              hasActiveFilters
                ? 'No warehouses match your current filter criteria. Try resetting filters.'
                : 'Register your first warehouse or storage facility.'
            }
            action={
              hasActiveFilters ? (
                <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset filters
                </Button>
              ) : (
                <Button variant="primary" size="sm" onClick={handleOpenAdd}>
                  <Plus className="h-3.5 w-3.5" />
                  Add warehouse
                </Button>
              )
            }
          />
        ) : (
          <>
            <TableDetailLayout
              open={!!selectedWarehouse}
              detail={
                <WarehouseDetailsDrawer
                  warehouse={selectedWarehouse}
                  onClose={() => setSelectedWarehouse(null)}
                  onEdit={handleOpenEdit}
                  onManageBins={(w) => setBinsWarehouse(w)}
                  onToggleStatus={handleToggleStatus}
                />
              }
            >
              <Table variant="list" bare tableClassName="table-fixed">
                <THead>
                  <tr>
                    <TH className="w-[92px] whitespace-nowrap">Code</TH>
                    <TH>Warehouse name</TH>
                    <TH data-detail-secondary>Address / Location</TH>
                    <TH data-detail-secondary>Description</TH>
                    <TH className="w-[84px] text-right">Status</TH>
                    <TH className="w-[144px] text-right" aria-label="Actions" />
                  </tr>
                </THead>
                <TBody>
                  {warehouses.map((w) => (
                    <TR
                      key={w.id}
                      clickable
                      selected={selectedWarehouse?.id === w.id}
                      aria-expanded={selectedWarehouse?.id === w.id}
                      className="group"
                      onClick={() => setSelectedWarehouse(w)}
                    >
                      <TD className="whitespace-nowrap">
                        <span className="text-ref-link">{w.warehouseCode}</span>
                      </TD>

                      <TD className="font-medium text-ink truncate">
                        {w.name}
                      </TD>

                      <TD data-detail-secondary className="font-normal text-ink-subtle truncate">
                        {w.address || '—'}
                      </TD>

                      <TD data-detail-secondary className="font-normal text-ink-subtle truncate">
                        {w.description || '—'}
                      </TD>

                      <TD className="whitespace-nowrap text-right">
                        <Badge variant={w.active ? 'success' : 'neutral'} size="sm">
                          {w.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TD>

                      <TD className="w-[1%] whitespace-nowrap text-right">
                        <RowActions>
                          <RowActionButton
                            label="Edit warehouse"
                            icon={<Pencil />}
                            onClick={() => handleOpenEdit(w)}
                          />
                          <RowActionButton
                            label="Manage bins"
                            icon={<Layers />}
                            onClick={() => setBinsWarehouse(w)}
                          />
                          <RowActionButton
                            label={w.active ? 'Deactivate warehouse' : 'Activate warehouse'}
                            icon={w.active ? <Archive /> : <ArchiveRestore />}
                            tone={w.active ? 'destructive' : 'success'}
                            onClick={() => handleToggleStatus(w)}
                          />
                        </RowActions>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>

              {pageData && (
                <TablePagination
                  page={currentPage}
                  totalPages={pageData.totalPages}
                  totalElements={totalCount}
                  count={warehouses.length}
                  itemLabel="warehouses"
                  pageSize={pageSize}
                  onPageSizeChange={(sz) => {
                    setPageSize(sz)
                    setCurrentPage(0)
                  }}
                  onPageChange={loadWarehouses}
                />
              )}
            </TableDetailLayout>
          </>
        )}
      </div>


      <CreateWarehouseModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setWarehouseToEdit(null)
        }}
        onSubmit={handleSubmitWarehouse}
        warehouseToEdit={warehouseToEdit}
      />
      <WarehouseBinsModal
        isOpen={Boolean(binsWarehouse)}
        warehouse={binsWarehouse}
        onClose={() => setBinsWarehouse(null)}
      />
    </div>
  )
}
