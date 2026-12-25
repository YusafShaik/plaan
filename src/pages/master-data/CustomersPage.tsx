import { useEffect, useState, useCallback } from 'react'
import {
  Archive,
  ArchiveRestore,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  TableDetailLayout,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
  TablePagination,
  RowActions,
  RowActionButton,
} from '../../components/ui/Table'
import { CreateCustomerModal } from './CreateCustomerModal'
import { CustomerDetailsDrawer } from './CustomerDetailsDrawer'
import { masterDataService } from '../../services/masterDataService'
import { confirmAction, toast } from '../../lib/feedback'
import type { Customer, PageResponse } from '../../types/masterData'

export interface CustomersPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  showHeader?: boolean
}

export function CustomersPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  showHeader = true,
}: CustomersPageProps = {}) {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [pageData, setPageData] = useState<PageResponse<Customer> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const [customerToEdit, setCustomerToEdit] = useState<Customer | null>(null)
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const isModalOpen = controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsModalOpen = setControlledModalOpen || setInternalModalOpen

  const loadCustomers = useCallback(
    (page = 0) => {
      setIsLoading(true)
      setError(null)

      const active =
        statusFilter === 'active'
          ? true
          : statusFilter === 'inactive'
          ? false
          : undefined

      masterDataService
        .getCustomers({
          search: search.trim() || undefined,
          active,
          page,
          size: pageSize,
        })
        .then((res) => {
          setCustomers(res.content)
          setSelectedCustomer((current) =>
            current ? res.content.find((c) => c.id === current.id) ?? current : null
          )
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load customers.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCustomers(0)
    }, 200)
    return () => clearTimeout(timer)
  }, [loadCustomers])

  const handleOpenAdd = () => {
    setCustomerToEdit(null)
    setIsModalOpen(true)
  }

  const handleOpenEdit = (customer: Customer) => {
    setCustomerToEdit(customer)
    setIsModalOpen(true)
  }

  const handleToggleStatus = async (customer: Customer) => {
    try {
      const updated = await masterDataService.toggleCustomerStatus(customer.id)
      setSelectedCustomer((current) => (current?.id === updated.id ? updated : current))
      loadCustomers(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update customer status.')
    }
  }

  const handleDelete = async (customer: Customer) => {
    const ok = await confirmAction({
      title: `Delete customer ${customer.name}?`,
      description: `This will permanently remove customer ${customer.customerCode}.`,
      confirmLabel: 'Delete customer',
    })
    if (!ok) return

    try {
      await masterDataService.deleteCustomer(customer.id)
      setSelectedCustomer((current) => (current?.id === customer.id ? null : current))
      loadCustomers(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete customer.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search customers..."
            className="w-64 sm:w-72"
          />

          <FilterToolbar
            label="Status"
            options={[
              { id: 'all', label: 'All statuses' },
              { id: 'active', label: 'Active' },
              { id: 'inactive', label: 'Inactive' },
            ]}
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as 'all' | 'active' | 'inactive')}
          />

          {(search || statusFilter !== 'all') && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('')
                setStatusFilter('all')
              }}
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </Button>
          )}
        </div>

        {/* Add lives in MasterDataPage header when embedded (showHeader=false) */}
        {showHeader && (
          <div className="flex items-center gap-2.5">
            <Button type="button" variant="primary" size="sm" onClick={handleOpenAdd}>
              <Plus className="h-3.5 w-3.5" />
              Add customer
            </Button>
          </div>
        )}
      </div>

      {/* Table Section matching Screenshot 1 */}
      <div className="w-full">
        {isLoading && customers.length === 0 ? (
          <div className="py-20 text-center">
            <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="mt-3 text-xs text-ink-subtle">Loading customers...</p>
          </div>
        ) : error ? (
          <div className="py-16 text-center">
            <p className="text-sm font-medium text-destructive">{error}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setIsLoading(true)
                loadCustomers(0)
              }}
              className="mt-3"
            >
              Retry
            </Button>
          </div>
        ) : customers.length === 0 ? (
          <TableEmptyState
            icon={<Users className="h-5 w-5" />}
            title="No customers found"
            description="Customer Master maintains customer organizations and shipping details for sales and dispatch."
            action={
              <Button size="sm" variant="primary" onClick={handleOpenAdd}>
                <Plus className="h-3.5 w-3.5" />
                Add customer
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            <SummaryStrip
              items={[
                {
                  label: 'Total customers',
                  value: pageData?.totalElements ?? customers.length,
                  hint: `${customers.length} shown on page`,
                  info: 'Total customers matching your active search and status filter.',
                },
                {
                  label: 'Active (page)',
                  value: customers.filter((c) => c.active).length,
                  tone: 'success',
                  info: 'Active customers shown on this page.',
                },
                {
                  label: 'Inactive (page)',
                  value: customers.filter((c) => !c.active).length,
                  info: 'Inactive customers shown on this page.',
                },
                {
                  label: 'With Tax ID (page)',
                  value: customers.filter((c) => Boolean(c.taxId)).length,
                  tone: 'info',
                  info: 'Customers on this page with a GSTIN / Tax ID recorded.',
                },
              ]}
            />
            <TableDetailLayout
              open={!!selectedCustomer}
              detail={
                <CustomerDetailsDrawer
                  customer={selectedCustomer}
                  onClose={() => setSelectedCustomer(null)}
                  onEdit={handleOpenEdit}
                  onToggleStatus={handleToggleStatus}
                />
              }
            >
              <Table variant="list" bare tableClassName="table-fixed">
                <THead>
                  <tr>
                    <TH className="w-[92px] whitespace-nowrap">Code</TH>
                    <TH>Customer name</TH>
                    <TH data-detail-secondary>Tax ID</TH>
                    <TH data-detail-secondary>Contact</TH>
                    <TH data-detail-secondary>Phone</TH>
                    <TH className="w-[84px] text-right">Status</TH>
                    <TH className="w-[144px] text-right" aria-label="Actions" />
                  </tr>
                </THead>
                <TBody>
                  {customers.map((c) => (
                    <TR
                      key={c.id}
                      clickable
                      selected={selectedCustomer?.id === c.id}
                      aria-expanded={selectedCustomer?.id === c.id}
                      className="group"
                      onClick={() => setSelectedCustomer(c)}
                    >
                      <TD className="whitespace-nowrap">
                        <span className="text-ref-link">
                          {c.customerCode}
                        </span>
                      </TD>

                      <TD className="font-medium text-ink truncate">
                        <span className="block truncate">{c.name}</span>
                        {(c.territory || c.parentCustomerCode) && (
                          <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground">
                            {[c.territory, c.parentCustomerCode ? `via ${c.parentCustomerCode}` : null]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </TD>

                      <TD data-detail-secondary className="text-ref text-ink-subtle font-normal truncate">
                        {c.taxId || '—'}
                      </TD>

                      <TD data-detail-secondary className="font-normal text-ink truncate">
                        {c.contactPerson || '—'}
                      </TD>

                      <TD data-detail-secondary className="font-normal text-ink-subtle tabular-nums truncate">
                        {c.phone || '—'}
                      </TD>

                      <TD className="whitespace-nowrap text-right">
                        <Badge variant={c.active ? 'success' : 'neutral'} size="sm">
                          {c.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TD>

                      <TD className="w-[1%] whitespace-nowrap text-right">
                        <RowActions>
                          <RowActionButton
                            label="Edit customer"
                            icon={<Pencil />}
                            onClick={() => handleOpenEdit(c)}
                          />
                          <RowActionButton
                            label={c.active ? 'Deactivate customer' : 'Activate customer'}
                            icon={c.active ? <Archive /> : <ArchiveRestore />}
                            tone={c.active ? 'destructive' : 'success'}
                            onClick={() => handleToggleStatus(c)}
                          />
                          <RowActionButton
                            label="Delete customer"
                            icon={<Trash2 />}
                            tone="destructive"
                            onClick={() => handleDelete(c)}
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
                  totalElements={pageData.totalElements}
                  count={customers.length}
                  itemLabel="customers"
                  pageSize={pageSize}
                  onPageSizeChange={(sz) => {
                    setPageSize(sz)
                    setCurrentPage(0)
                  }}
                  onPageChange={loadCustomers}
                />
              )}
            </TableDetailLayout>
          </div>
        )}
      </div>


      {/* Create / Edit Customer Modal */}
      <CreateCustomerModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setCustomerToEdit(null)
        }}
        onSuccess={() => {
          loadCustomers(currentPage)
        }}
        customerToEdit={customerToEdit}
      />
    </div>
  )
}
