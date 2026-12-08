import { useEffect, useState, useCallback } from 'react'
import {
  Activity,
  Hash,
  Pencil,
  Phone,
  Plus,
  Power,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  User,
  Users,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TFoot,
  TR,
  TH,
  TD,
  TablePagination,
} from '../../components/ui/Table'
import { NativeSelect } from '../../components/ui/NativeSelect'
import { CreateCustomerModal } from './CreateCustomerModal'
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
      await masterDataService.toggleCustomerStatus(customer.id)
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
      loadCustomers(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete customer.')
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar matching Screenshot 1: Search customers... on Left, + Add Customer on Right */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-2.5">
          {/* Search bar */}
          <div className="relative w-64 sm:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-subtle pointer-events-none" />
            <input
              type="text"
              placeholder="Search customers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex h-10 w-full rounded-md border border-hairline bg-surface-2 pl-10 pr-3.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
            />
          </div>

          {/* Status filter dropdown */}
          <NativeSelect
            dense
            className="w-auto min-w-[9.5rem]"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
            }
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </NativeSelect>

          {(search || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setStatusFilter('all')
              }}
              className="inline-flex items-center gap-1.5 text-xs text-ink-subtle hover:text-ink underline cursor-pointer ml-1"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        {/* Add lives in MasterDataPage header when embedded (showHeader=false) */}
        {showHeader && (
          <div className="flex items-center gap-2.5">
            <Button type="button" variant="primary" onClick={handleOpenAdd}>
              <Plus className="h-4 w-4" />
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
          <div className="py-16 text-center rounded-lg border border-hairline bg-surface-1">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-md border border-hairline bg-surface-2 text-ink-subtle mb-3">
              <Users className="h-5 w-5" />
            </div>
            <p className="text-base font-semibold text-ink">No customers found</p>
            <p className="mt-1 text-xs text-ink-subtle max-w-sm mx-auto">
              Customer Master maintains customer organizations and shipping details for sales and dispatch.
            </p>
            <Button
              size="sm"
              variant="primary"
              className="mt-4"
              onClick={handleOpenAdd}
            >
              <Plus className="h-3.5 w-3.5" />
              Add customer
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <SummaryStrip
              variant="cards"
              items={[
                {
                  label: 'Total customers',
                  value: pageData?.totalElements ?? customers.length,
                  hint: `${customers.length} shown on page`,
                },
                {
                  label: 'Active',
                  value: customers.filter((c) => c.active).length,
                  hint: 'Available for sales',
                  tone: 'success',
                },
                {
                  label: 'Inactive',
                  value: customers.filter((c) => !c.active).length,
                  hint: 'Archived accounts',
                },
                {
                  label: 'With GSTIN / Tax ID',
                  value: customers.filter((c) => Boolean(c.taxId)).length,
                  hint: 'Tax registered',
                  tone: 'info',
                },
              ]}
            />
            <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
              <Table className="border-0 rounded-none overflow-visible" tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-[4%] text-center">#</TH>
                  <TH icon={<Hash />} className="w-[13%]">Code</TH>
                  <TH icon={<Users />} className="w-[27%]">Customer name</TH>
                  <TH icon={<ShieldCheck />} className="w-[15%]">Tax ID</TH>
                  <TH icon={<User />} className="w-[21%]">Contact &amp; phone</TH>
                  <TH icon={<Activity />} className="w-[10%]">Status</TH>
                  <TH className="w-[10%] text-right">Actions</TH>
                </tr>
              </THead>
              <TBody>
                {customers.map((c, idx) => (
                  <TR
                    key={c.id}
                    clickable
                    className="group"
                    onClick={() => handleOpenEdit(c)}
                  >
                    <TD className="text-center font-mono text-xs text-ink-tertiary">
                      {currentPage * pageSize + idx + 1}
                    </TD>

                    <TD>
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

                    <TD className="text-ref text-ink-subtle font-normal truncate">
                      {c.taxId || '—'}
                    </TD>

                    <TD className="text-ink-subtle font-normal">
                      <p className="truncate">
                        <span className="text-ink">{c.contactPerson || '—'}</span>
                        {c.phone && (
                          <span className="ml-1.5 inline-flex items-center gap-1 text-xs text-ink-subtle font-mono">
                            <Phone className="h-3 w-3 inline" />
                            {c.phone}
                          </span>
                        )}
                      </p>
                    </TD>

                    <TD>
                      <Badge variant={c.active ? 'success' : 'neutral'} size="sm">
                        {c.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TD>

                    <TD
                      className="text-right space-x-1 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(c)}
                        className="rounded-md p-1.5 text-ink-subtle hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                        title="Edit Customer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleStatus(c)}
                        className={`rounded-md p-1.5 transition-colors cursor-pointer ${
                          c.active
                            ? 'text-ink-subtle hover:bg-surface-2 hover:text-warning'
                            : 'text-ink-subtle hover:bg-surface-2 hover:text-success'
                        }`}
                        title={c.active ? 'Deactivate Customer' : 'Activate Customer'}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        className="rounded-md p-1.5 text-ink-subtle hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
                        title="Delete Customer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </TD>
                  </TR>
                ))}
              </TBody>
              {customers.length > 0 && (
                <TFoot>
                  <tr>
                    <td colSpan={7} className="text-ink-subtle">
                      Page summary · {customers.length}{' '}
                      {customers.length === 1 ? 'customer' : 'customers'}
                    </td>
                  </tr>
                </TFoot>
              )}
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
            </div>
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
