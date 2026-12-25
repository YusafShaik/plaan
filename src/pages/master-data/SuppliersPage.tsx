import { useEffect, useState, useCallback } from 'react'
import {
  Archive,
  ArchiveRestore,
  Building2,
  Download,
  Pencil,
  Plus,
  RotateCcw,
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
import { CreateSupplierModal } from './CreateSupplierModal'
import { SupplierDetailsDrawer } from './SupplierDetailsDrawer'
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
  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const [supplierToEdit, setSupplierToEdit] = useState<Supplier | null>(null)
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const isModalOpen = controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsModalOpen = setControlledModalOpen || setInternalModalOpen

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

  const handleSubmitSupplier = async (payload: CreateSupplierPayload) => {
    if (supplierToEdit) {
      const updated = await masterDataService.updateSupplier(supplierToEdit.id, payload)
      setSuppliers((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
      setSelectedSupplier((current) => (current?.id === updated.id ? updated : current))
      toast.success(`Updated ${updated.supplierCode}`)
      loadSummary()
      return
    }
    await masterDataService.createSupplier(payload)
    loadSummary()
    loadSuppliers(0)
  }

  const handleOpenAdd = () => {
    setSupplierToEdit(null)
    setIsModalOpen(true)
  }

  const handleOpenEdit = (supplier: Supplier) => {
    setSupplierToEdit(supplier)
    setIsModalOpen(true)
  }

  const handleToggleStatus = async (supplier: Supplier) => {
    try {
      const updated = await masterDataService.toggleSupplierStatus(supplier.id)
      setSuppliers((prev) => prev.map((s) => (s.id === supplier.id ? updated : s)))
      setSelectedSupplier((current) => (current?.id === updated.id ? updated : current))
      loadSummary()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update supplier status')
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
      {showHeader && (
        <PageHeader
          title="Suppliers"
          description="Manage procurement vendors, trade partners, and raw material suppliers."
          actions={
            <Button variant="primary" size="sm" onClick={handleOpenAdd}>
              <Plus className="h-3.5 w-3.5" />
              Add supplier
            </Button>
          }
        />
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
            placeholder="Search name, code, contact..."
            className="w-64 sm:w-72"
          />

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

      <TableDetailLayout
        open={!!selectedSupplier}
        detail={
          <SupplierDetailsDrawer
            supplier={selectedSupplier}
            onClose={() => setSelectedSupplier(null)}
            onEdit={handleOpenEdit}
            onToggleStatus={handleToggleStatus}
          />
        }
      >
        <Table variant="list" bare tableClassName="table-fixed">
          <THead>
            <tr>
              <TH className="w-[92px] whitespace-nowrap">Code</TH>
              <TH>Supplier name</TH>
              <TH data-detail-secondary>Contact person</TH>
              <TH data-detail-secondary>Contact info</TH>
              <TH data-detail-secondary>Tax ID</TH>
              <TH className="w-[84px] text-right">Status</TH>
              <TH className="w-[108px] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading ? (
              <TR>
                <TD colSpan={7} className="py-16 text-center font-normal text-ink-subtle">
                  Loading suppliers...
                </TD>
              </TR>
            ) : error ? (
              <TR>
                <TD colSpan={7} className="py-16 text-center font-normal text-destructive">
                  {error}
                </TD>
              </TR>
            ) : suppliers.length === 0 ? (
              <TR>
                <TD colSpan={7} className="p-0">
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
                        <Button variant="primary" size="sm" onClick={handleOpenAdd}>
                          <Plus className="h-3.5 w-3.5" />
                          Add supplier
                        </Button>
                      )
                    }
                  />
                </TD>
              </TR>
            ) : (
              suppliers.map((supplier) => (
                <TR
                  key={supplier.id}
                  clickable
                  selected={selectedSupplier?.id === supplier.id}
                  aria-expanded={selectedSupplier?.id === supplier.id}
                  className="group"
                  onClick={() => setSelectedSupplier(supplier)}
                >
                  <TD className="whitespace-nowrap">
                    <span className="text-ref-link">{supplier.supplierCode}</span>
                  </TD>

                    <TD className="font-medium text-ink truncate">
                      {supplier.name}
                    </TD>

                    <TD data-detail-secondary className="font-normal truncate">
                      {supplier.contactPerson || '—'}
                    </TD>

                    <TD data-detail-secondary className="font-normal">
                      <p className="truncate text-ink-subtle">
                        {[supplier.phone, supplier.email].filter(Boolean).join(' · ') || '—'}
                      </p>
                    </TD>

                    <TD data-detail-secondary className="text-ref text-ink-subtle font-normal truncate">
                      {supplier.taxId || '—'}
                    </TD>

                    <TD className="whitespace-nowrap text-right">
                      <Badge variant={supplier.active ? 'success' : 'neutral'} size="sm">
                        {supplier.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TD>

                    <TD className="w-[1%] whitespace-nowrap text-right">
                      <RowActions>
                        <RowActionButton
                          label="Edit supplier"
                          icon={<Pencil />}
                          onClick={() => handleOpenEdit(supplier)}
                        />
                        <RowActionButton
                          label={supplier.active ? 'Deactivate supplier' : 'Activate supplier'}
                          icon={supplier.active ? <Archive /> : <ArchiveRestore />}
                          tone={supplier.active ? 'destructive' : 'success'}
                          onClick={() => handleToggleStatus(supplier)}
                        />
                      </RowActions>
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
      </TableDetailLayout>


      <CreateSupplierModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setSupplierToEdit(null)
        }}
        onSubmit={handleSubmitSupplier}
        supplierToEdit={supplierToEdit}
      />
    </div>
  )
}
