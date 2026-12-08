import { useEffect, useState, useCallback, useRef } from 'react'
import {
  Activity,
  Check,
  Download,
  FileText,
  Filter,
  Hash,
  MapPin,
  MoreHorizontal,
  Plus,
  Power,
  RotateCcw,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Badge } from '../../components/ui/Badge'
import {
  Table,
  THead,
  TBody,
  TFoot,
  TR,
  TH,
  TD,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { CreateWarehouseModal } from './CreateWarehouseModal'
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
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeMenuId, setActiveMenuId] = useState<number | null>(null)

  const isModalOpen = controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsModalOpen = setControlledModalOpen || setInternalModalOpen

  const filterRef = useRef<HTMLDivElement>(null)
  const actionMenuRef = useRef<HTMLDivElement>(null)

  // Close menus on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setIsFilterOpen(false)
      }
      if (actionMenuRef.current && !actionMenuRef.current.contains(event.target as Node)) {
        setActiveMenuId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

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

  const handleCreateWarehouse = async (payload: CreateWarehousePayload) => {
    await masterDataService.createWarehouse(payload)
    loadSummary()
    loadWarehouses(0)
  }

  const handleToggleStatus = async (warehouse: Warehouse) => {
    try {
      const updated = await masterDataService.toggleWarehouseStatus(warehouse.id)
      setWarehouses((prev) => prev.map((w) => (w.id === warehouse.id ? updated : w)))
      loadSummary()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update warehouse status')
    } finally {
      setActiveMenuId(null)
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
      {/* 1. Header if rendered standalone */}
      {showHeader && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-hairline pb-3.5">
          <div>
            <h1 className="text-headline text-ink">
              Warehouses
            </h1>
            <p className="mt-1 text-sm text-ink-subtle">
              Manage storage facilities, depots, and inventory locations.
            </p>
          </div>
          <Button
            onClick={() => setIsModalOpen(true)}
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary-hover font-medium px-4 py-2 rounded-md text-sm cursor-pointer"
          >
            <span>+ Add warehouse</span>
          </Button>
        </div>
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

      {/* 3. Toolbar: Active filter chip on Left, Right Search + Filter + Export */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          {selectedStatusFilter !== 'all' && (
            <span className="inline-flex items-center gap-2 rounded-md border border-hairline bg-surface-2 px-3.5 py-1.5 text-sm text-ink animate-in fade-in-50 duration-150">
              <span className="text-ink-subtle text-xs font-normal">Status:</span>
              <span className="font-medium text-xs capitalize">{selectedStatusFilter}</span>
              <button
                type="button"
                onClick={() => setSelectedStatusFilter('all')}
                className="ml-1 rounded-md p-0.5 hover:bg-muted text-ink-subtle hover:text-ink cursor-pointer transition-colors"
                title="Remove filter"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1.5 text-xs text-ink-subtle hover:text-ink underline underline-offset-4 cursor-pointer ml-1"
            >
              <RotateCcw className="h-3 w-3" />
              Reset all
            </button>
          )}
        </div>

        {/* Right side controls: Search bar, Filter Dropdown button, Export */}
        <div className="flex items-center gap-2 ml-auto">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search code, name, location..."
          />

          {/* Filter Dropdown Button & Popover */}
          <div className="relative" ref={filterRef}>
            <button
              type="button"
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                selectedStatusFilter !== 'all' || isFilterOpen
                  ? 'border-primary bg-surface-2 text-ink'
                  : 'border-hairline bg-surface-1 text-ink-subtle hover:text-ink'
              }`}
              title="Filter by status"
            >
              <Filter className="h-3.5 w-3.5" />
            </button>

            {isFilterOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-lg border border-hairline-strong bg-surface-4 p-2 shadow-panel animate-in fade-in-50 zoom-in-95 duration-100">
                <div className="px-2 py-1.5 border-b border-hairline mb-1 flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink">Filter Status</span>
                  {selectedStatusFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedStatusFilter('all')}
                      className="text-xs text-ink-subtle hover:text-ink cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="space-y-0.5">
                  {[
                    { id: 'all', label: 'All Statuses' },
                    { id: 'active', label: 'Active only' },
                    { id: 'inactive', label: 'Inactive only' },
                  ].map((option) => {
                    const isSelected = selectedStatusFilter === option.id
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          setSelectedStatusFilter(option.id)
                          setIsFilterOpen(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-surface-2 text-ink font-semibold'
                            : 'text-ink-subtle hover:bg-surface-2 hover:text-ink'
                        }`}
                      >
                        <span>{option.label}</span>
                        {isSelected && <Check className="h-3.5 w-3.5 text-ink stroke-[2.5]" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Export CSV Button */}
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

      {/* 4. Table Data Section with Row Hover */}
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
          <div className="rounded-lg border border-hairline bg-surface-1">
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
                  <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)}>
                    <Plus className="h-3.5 w-3.5" />
                    Add warehouse
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
            <Table className="border-0 rounded-t-lg rounded-b-none overflow-visible" tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-[4%] text-center">#</TH>
                  <TH icon={<Hash />} className="w-[14%]">Code</TH>
                  <TH icon={<WarehouseIcon />} className="w-[22%]">Warehouse name</TH>
                  <TH icon={<MapPin />} className="w-[24%]">Address / Location</TH>
                  <TH icon={<FileText />} className="w-[20%]">Description</TH>
                  <TH icon={<Activity />} className="w-[10%]">Status</TH>
                  <TH className="w-[6%] text-right" />
                </tr>
              </THead>
              <TBody>
                {warehouses.map((w, idx) => (
                  <TR
                    key={w.id}
                    clickable
                    className="group"
                  >
                    <TD className="text-center font-mono text-xs text-ink-tertiary">
                      {currentPage * pageSize + idx + 1}
                    </TD>

                    <TD className="text-ref text-ink">
                      {w.warehouseCode}
                    </TD>

                    <TD className="font-medium text-ink truncate">
                      {w.name}
                    </TD>

                    <TD className="font-normal text-ink-subtle truncate">
                      {w.address || '—'}
                    </TD>

                    <TD className="font-normal text-ink-subtle truncate">
                      {w.description || '—'}
                    </TD>

                    <TD>
                      <Badge variant={w.active ? 'success' : 'neutral'} size="sm">
                        {w.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TD>

                    <TD className="text-right relative">
                      <button
                        type="button"
                        onClick={() => setActiveMenuId(activeMenuId === w.id ? null : w.id)}
                        className="p-1.5 rounded-md text-ink-subtle hover:text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                        title="Actions"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>

                      {activeMenuId === w.id && (
                        <div
                          ref={actionMenuRef}
                          className="absolute right-4 top-10 z-50 w-40 rounded-lg border border-hairline-strong bg-surface-4 p-1 shadow-panel animate-in fade-in-50 zoom-in-95 duration-100 text-left"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(w)}
                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                          >
                            <Power className="h-3.5 w-3.5 text-ink-subtle" />
                            <span>Mark as {w.active ? 'Inactive' : 'Active'}</span>
                          </button>
                        </div>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
              {warehouses.length > 0 && (
                <TFoot>
                  <tr>
                    <td colSpan={7} className="text-ink-subtle">
                      Page summary · {warehouses.length}{' '}
                      {warehouses.length === 1 ? 'warehouse' : 'warehouses'}
                    </td>
                  </tr>
                </TFoot>
              )}
            </Table>

            {/* 5. Pagination Footer */}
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
          </div>
        )}
      </div>

      {/* Modal Dialog */}
      <CreateWarehouseModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreateWarehouse}
      />
    </div>
  )
}
