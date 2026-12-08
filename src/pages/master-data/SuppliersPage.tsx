import { useEffect, useState, useCallback, useRef } from 'react'
import {
  Activity,
  Building2,
  Check,
  Download,
  Filter,
  Hash,
  Mail,
  MoreHorizontal,
  Plus,
  Power,
  RotateCcw,
  ShieldCheck,
  User,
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
import { CreateSupplierModal } from './CreateSupplierModal'
import { masterDataService } from '../../services/masterDataService'
import { downloadCsv, fetchAllForExport } from '../../lib/export'
import { toast } from '../../lib/feedback'
import type {
  Supplier,
  CreateSupplierPayload,
  PageResponse,
  SupplierSummary,
} from '../../types/masterData'

export interface SuppliersPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  showHeader?: boolean
}

export function SuppliersPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  showHeader = true,
}: SuppliersPageProps = {}) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [summary, setSummary] = useState<SupplierSummary | null>(null)
  const [pageData, setPageData] = useState<PageResponse<Supplier> | null>(null)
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
      .getSupplierSummary()
      .then(setSummary)
      .catch((err) => console.error('Failed to load supplier summary', err))
  }, [])

  const loadSuppliers = useCallback(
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
        .getSuppliers({
          search: search.trim() || undefined,
          active,
          page,
          size: pageSize,
        })
        .then((res) => {
          setSuppliers(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load suppliers.')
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
      loadSuppliers(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [loadSuppliers])

  const handleCreateSupplier = async (payload: CreateSupplierPayload) => {
    await masterDataService.createSupplier(payload)
    loadSummary()
    loadSuppliers(0)
  }

  const handleToggleStatus = async (supplier: Supplier) => {
    try {
      const updated = await masterDataService.toggleSupplierStatus(supplier.id)
      setSuppliers((prev) => prev.map((s) => (s.id === supplier.id ? updated : s)))
      loadSummary()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update supplier status')
    } finally {
      setActiveMenuId(null)
    }
  }

  const handleExport = async () => {
    if (suppliers.length === 0 || isExporting) return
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
          masterDataService.getSuppliers({
            search: search.trim() || undefined,
            active,
            page: 0,
            size,
          }),
        pageData?.totalElements
      )
      downloadCsv(
        `suppliers_export_${new Date().toISOString().slice(0, 10)}.csv`,
        ['Supplier Code', 'Name', 'Contact Person', 'Phone', 'Email', 'GSTIN / Tax ID', 'Status', 'Address'],
        all.map((s) => [
          s.supplierCode,
          s.name,
          s.contactPerson || '',
          s.phone || '',
          s.email || '',
          s.taxId || '',
          s.active ? 'Active' : 'Inactive',
          s.address || '',
        ])
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to export suppliers')
    } finally {
      setIsExporting(false)
    }
  }

  const hasActiveFilters = selectedStatusFilter !== 'all' || search.trim() !== ''

  const clearAllFilters = () => {
    setSelectedStatusFilter('all')
    setSearch('')
  }

  return (
    <div className="space-y-6">
      {/* Optional Standalone Header (skipped when rendered inside MasterDataPage) */}
      {showHeader && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-headline text-ink">
              Suppliers
            </h1>
            <p className="mt-1 text-sm text-ink-subtle">
              Manage procurement vendors, trade partners, and raw material suppliers.
            </p>
          </div>

          <Button
            onClick={() => setIsModalOpen(true)}
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary-hover font-medium px-4 py-2 rounded-md cursor-pointer self-start sm:self-auto"
          >
            <span>Add supplier</span>
          </Button>
        </div>
      )}

      <SummaryStrip
        items={[
          { label: 'Total suppliers', value: summary?.totalSuppliers ?? suppliers.length },
          {
            label: 'Active',
            value: summary?.activeSuppliers ?? suppliers.filter((s) => s.active).length,
            tone:
              (summary?.activeSuppliers ?? suppliers.filter((s) => s.active).length) > 0
                ? 'success'
                : 'default',
          },
          {
            label: 'Inactive',
            value: summary?.inactiveSuppliers ?? suppliers.filter((s) => !s.active).length,
          },
        ]}
      />

      {/* 3. Toolbar: Active filter chip on Left, Right Search + Filter + Export */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          {selectedStatusFilter !== 'all' && (
            <span className="inline-flex items-center gap-2 rounded-md border border-hairline bg-surface-2 px-3.5 py-1.5 text-sm text-ink animate-in fade-in-50 duration-150">
              <span className="text-ink-subtle text-xs font-normal">Status:</span>
              <span className="font-medium">
                {selectedStatusFilter === 'active' ? 'Active' : 'Inactive'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedStatusFilter('all')}
                className="p-0.5 rounded-md hover:bg-muted text-ink-subtle hover:text-ink cursor-pointer transition-colors"
                title="Clear status filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-sm font-medium text-ink-subtle hover:text-ink underline decoration-muted-foreground/40 underline-offset-2 ml-1 cursor-pointer"
            >
              Reset all
            </button>
          )}
        </div>

        {/* Right side controls: Search bar, Filter Dropdown button, Export */}
        <div className="flex items-center gap-2 ml-auto">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search name, code, contact..."
          />

          {/* Filter Dropdown Button & Popover */}
          <div className="relative" ref={filterRef}>
            <button
              type="button"
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              className={`h-8 w-8 flex items-center justify-center rounded-md border transition-colors cursor-pointer relative ${
                isFilterOpen || selectedStatusFilter !== 'all'
                  ? 'border-primary bg-surface-2 text-ink'
                  : 'border-hairline bg-surface-1 text-ink-subtle hover:text-ink'
              }`}
              title="Filter by Status"
            >
              <Filter className="h-3.5 w-3.5" />
              {selectedStatusFilter !== 'all' && (
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
              )}
            </button>

            {isFilterOpen && (
              <div className="absolute right-0 top-full mt-2 z-30 w-64 rounded-lg border border-hairline-strong bg-surface-4 p-3.5 shadow-panel animate-in fade-in-50 zoom-in-95 duration-150">
                <div className="flex items-center justify-between pb-2.5 border-b border-hairline">
                  <span className="text-xs font-semibold text-ink-subtle uppercase tracking-wider">
                    Filter by Status
                  </span>
                  {selectedStatusFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStatusFilter('all')
                        setIsFilterOpen(false)
                      }}
                      className="text-xs font-medium text-ink-subtle hover:text-ink flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                <div className="pt-2.5 space-y-1">
                  {[
                    { value: 'all', label: 'All Statuses' },
                    { value: 'active', label: 'Active Only' },
                    { value: 'inactive', label: 'Inactive Only' },
                  ].map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => {
                        setSelectedStatusFilter(s.value)
                        setIsFilterOpen(false)
                      }}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors cursor-pointer ${
                        selectedStatusFilter === s.value
                          ? 'bg-surface-2 font-medium text-ink'
                          : 'text-ink-subtle hover:bg-surface-2 hover:text-ink'
                      }`}
                    >
                      <span>{s.label}</span>
                      {selectedStatusFilter === s.value && (
                        <Check className="h-4 w-4 text-primary-hover" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Export button */}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleExport}
            disabled={suppliers.length === 0 || isExporting}
          >
            <Download className="h-3.5 w-3.5 text-ink-subtle" />
            <span>{isExporting ? 'Exporting...' : 'Export'}</span>
          </Button>
        </div>
      </div>

      {/* 4. Enterprise Data Table */}
      <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
        <Table className="border-0 rounded-t-lg rounded-b-none overflow-visible" tableClassName="table-fixed">
          <THead>
            <tr>
              <TH className="w-[4%] text-center">#</TH>
              <TH icon={<Hash />} className="w-[12%]">Code</TH>
              <TH icon={<Building2 />} className="w-[21%]">Supplier name</TH>
              <TH icon={<User />} className="w-[15%]">Contact person</TH>
              <TH icon={<Mail />} className="w-[21%]">Contact info</TH>
              <TH icon={<ShieldCheck />} className="w-[12%]">Tax ID</TH>
              <TH icon={<Activity />} className="w-[9%]">Status</TH>
              <TH className="w-[6%] text-right" />
            </tr>
          </THead>
          <TBody>
            {isLoading ? (
              <TR>
                <TD colSpan={8} className="py-16 text-center font-normal text-ink-subtle">
                  Loading suppliers...
                </TD>
              </TR>
            ) : error ? (
              <TR>
                <TD colSpan={8} className="py-16 text-center font-normal text-destructive">
                  {error}
                </TD>
              </TR>
            ) : suppliers.length === 0 ? (
              <TR>
                <TD colSpan={8} className="p-0">
                  <TableEmptyState
                    icon={<Building2 className="h-5 w-5" />}
                    title="No suppliers found"
                    description={
                      hasActiveFilters
                        ? 'Try clearing your filters or changing your search terms.'
                        : 'Register your first vendor or raw material supplier.'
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
                          Add supplier
                        </Button>
                      )
                    }
                  />
                </TD>
              </TR>
            ) : (
              suppliers.map((supplier, idx) => (
                <TR
                  key={supplier.id}
                  clickable
                  className="group"
                >
                  <TD className="text-center font-mono text-xs text-ink-tertiary">
                    {currentPage * pageSize + idx + 1}
                  </TD>

                  <TD className="text-ref text-ink">
                    {supplier.supplierCode}
                  </TD>

                  <TD className="font-medium text-ink truncate">
                    {supplier.name}
                  </TD>

                  <TD className="font-normal truncate">
                    {supplier.contactPerson || '—'}
                  </TD>

                  <TD className="font-normal">
                    <p className="truncate text-ink-subtle">
                      {[supplier.phone, supplier.email].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </TD>

                  <TD className="text-ref text-ink-subtle font-normal truncate">
                    {supplier.taxId || '—'}
                  </TD>

                  <TD>
                    <Badge variant={supplier.active ? 'success' : 'neutral'} size="sm">
                      {supplier.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </TD>

                  <TD className="text-right relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setActiveMenuId(activeMenuId === supplier.id ? null : supplier.id)
                      }}
                      className="p-1 rounded-md text-ink-subtle hover:text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                      title="More actions"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    {activeMenuId === supplier.id && (
                      <div
                        ref={actionMenuRef}
                        className="absolute right-4 top-10 z-20 w-44 rounded-lg border border-hairline-strong bg-surface-4 p-1 shadow-panel animate-in fade-in-50 zoom-in-95 duration-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(supplier)}
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                        >
                          <Power className="h-3.5 w-3.5 text-ink-subtle" />
                          <span>{supplier.active ? 'Deactivate supplier' : 'Activate supplier'}</span>
                        </button>
                      </div>
                    )}
                  </TD>
                </TR>
              ))
            )}
          </TBody>
          {suppliers.length > 0 && (
            <TFoot>
              <tr>
                <td colSpan={8} className="text-ink-subtle">
                  Page summary · {suppliers.length} {suppliers.length === 1 ? 'supplier' : 'suppliers'}
                </td>
              </tr>
            </TFoot>
          )}
        </Table>

        {/* 5. Pagination Bar */}
        {pageData && (
          <TablePagination
            page={currentPage}
            totalPages={pageData.totalPages}
            totalElements={pageData.totalElements}
            count={suppliers.length}
            itemLabel="suppliers"
            pageSize={pageSize}
            onPageSizeChange={(sz) => {
              setPageSize(sz)
              setCurrentPage(0)
            }}
            onPageChange={loadSuppliers}
          />
        )}
      </div>

      {/* 6. Modal for Adding New Supplier */}
      <CreateSupplierModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreateSupplier}
      />
    </div>
  )
}
