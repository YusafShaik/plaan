import { useState, useEffect, useCallback } from 'react'
import {
  CheckCircle2,
  Edit,
  Eye,
  MoreHorizontal,
  Receipt,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Badge } from '../../components/ui/Badge'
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
import { Alert } from '../../components/ui/Alert'
import { CreateExpenseModal } from './CreateExpenseModal'
import { ExpenseDetailsModal } from './ExpenseDetailsModal'
import { ManageExpenseCategoriesModal } from './ManageExpenseCategoriesModal'
import { financeService } from '../../services/financeService'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
import { confirmAction, toast } from '../../lib/feedback'
import { PAYMENT_METHOD_LABELS, POST_STATUS_FILTERS } from './financeHelpers'
import type {
  Expense,
  ExpenseStatus,
  ExpenseCategory,
  ExpenseOverview,
  PaymentMethod,
} from '../../types/finance'
import type { PageResponse } from '../../types/masterData'

function monthBounds() {
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth(), 1)
  const fmt = (d: Date) => d.toISOString().split('T')[0]
  return { from: fmt(from), to: fmt(now) }
}

export interface ExpensesPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  isManageOpen?: boolean
  setIsManageOpen?: (open: boolean) => void
}

export function ExpensesPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  isManageOpen: controlledManageOpen,
  setIsManageOpen: setControlledManageOpen,
}: ExpensesPageProps = {}) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency
  const defaults = monthBounds()

  const [expenses, setExpenses] = useState<Expense[]>([])
  const [pageData, setPageData] = useState<PageResponse<Expense> | null>(null)
  const [overview, setOverview] = useState<ExpenseOverview | null>(null)
  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ExpenseStatus | ''>('')
  const [categoryFilter, setCategoryFilter] = useState<number | ''>('')
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | ''>('')
  const [fromDate, setFromDate] = useState(defaults.from)
  const [toDate, setToDate] = useState(defaults.to)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)
  const [processingId, setProcessingId] = useState<number | null>(null)

  const [internalCreateOpen, setInternalCreateOpen] = useState(false)
  const isCreateOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalCreateOpen
  const setIsCreateOpen = setControlledModalOpen || setInternalCreateOpen
  const [expenseToEdit, setExpenseToEdit] = useState<Expense | null>(null)
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [internalManageOpen, setInternalManageOpen] = useState(false)
  const isManageOpen =
    controlledManageOpen !== undefined ? controlledManageOpen : internalManageOpen
  const setIsManageOpen = setControlledManageOpen || setInternalManageOpen

  const loadOverview = useCallback(() => {
    financeService
      .getExpenseOverview({
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      })
      .then(setOverview)
      .catch(() => setOverview(null))
  }, [fromDate, toDate])

  const loadExpenses = useCallback(
    (page = 0) => {
      setError(null)
      financeService
        .getExpenses({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          categoryId: categoryFilter === '' ? undefined : categoryFilter,
          paymentMethod: methodFilter || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          page,
          size: pageSize,
        })
        .then((res) => {
          setExpenses(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load expenses.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, categoryFilter, methodFilter, fromDate, toDate, pageSize]
  )

  useEffect(() => {
    financeService.getExpenseCategories().then(setCategories).catch(() => setCategories([]))
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadExpenses(0)
      loadOverview()
    }, 200)
    return () => clearTimeout(timer)
  }, [loadExpenses, loadOverview])

  useEffect(() => {
    if (openMenuId === null) return
    const handleOutside = () => setOpenMenuId(null)
    window.addEventListener('click', handleOutside)
    return () => window.removeEventListener('click', handleOutside)
  }, [openMenuId])

  const handleRefresh = () => {
    loadExpenses(currentPage)
    loadOverview()
  }

  const handlePost = async (expense: Expense) => {
    setOpenMenuId(null)
    setProcessingId(expense.id)
    try {
      await financeService.postExpense(expense.id)
      toast.success(`Expense ${expense.expenseNumber} posted`)
      handleRefresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to post expense.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleDelete = async (expense: Expense) => {
    setOpenMenuId(null)
    const ok = await confirmAction({
      title: `Delete draft expense ${expense.expenseNumber}?`,
      description: 'This draft expense will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    setProcessingId(expense.id)
    try {
      await financeService.deleteExpense(expense.id)
      toast.success(`Draft expense ${expense.expenseNumber} deleted`)
      handleRefresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete expense.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleOpenDetails = (expense: Expense) => {
    setOpenMenuId(null)
    setSelectedExpense(expense)
    setIsDetailsOpen(true)
  }

  const hasFilters = Boolean(
    search ||
      statusFilter ||
      categoryFilter !== '' ||
      methodFilter ||
      fromDate !== defaults.from ||
      toDate !== defaults.to
  )

  const clearFilters = () => {
    setSearch('')
    setStatusFilter('')
    setCategoryFilter('')
    setMethodFilter('')
    const bounds = monthBounds()
    setFromDate(bounds.from)
    setToDate(bounds.to)
  }

  const totalByCategories =
    overview?.byCategory.reduce((sum, c) => sum + (Number(c.amount) || 0), 0) || 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search expenses..."
            className="w-56"
          />

          <FilterToolbar
            label="Status"
            options={POST_STATUS_FILTERS.map((p) => ({ id: p.value, label: p.label }))}
            value={statusFilter}
            onChange={(id) => setStatusFilter(id as ExpenseStatus | '')}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 h-8 rounded-md border border-hairline bg-surface-1 px-2.5 text-xs text-ink-subtle">
            <span>From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="border-0 bg-transparent text-xs font-medium text-ink tabular-nums focus:outline-none [color-scheme:light]"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 h-8 rounded-md border border-hairline bg-surface-1 px-2.5 text-xs text-ink-subtle">
            <span>To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="border-0 bg-transparent text-xs font-medium text-ink tabular-nums focus:outline-none [color-scheme:light]"
            />
          </label>
          <FilterToolbar
            label="Category"
            options={[
              { id: '', label: 'All categories' },
              ...categories.map((c) => ({ id: String(c.id), label: c.name })),
            ]}
            value={categoryFilter === '' ? '' : String(categoryFilter)}
            onChange={(id) => setCategoryFilter(id ? Number(id) : '')}
          />
          <FilterToolbar
            label="Method"
            options={[
              { id: '', label: 'All methods' },
              ...(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => ({
                id: m,
                label: PAYMENT_METHOD_LABELS[m],
              })),
            ]}
            value={methodFilter}
            onChange={(id) => setMethodFilter(id as PaymentMethod | '')}
          />
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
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
            label: 'Posted this month',
            value: formatMoney(overview?.totalPostedThisMonth, currency, 2),
            tone: 'info',
            hint: 'Current month total',
            info: 'Sum of all posted operating expenses dated in the current calendar month.',
          },
          {
            label: 'Total entries',
            value: pageData?.totalElements ?? expenses.length,
            hint: `${expenses.length} shown on page`,
            info: 'Total expense records matching your active filters.',
          },
          {
            label: 'Active categories',
            value: overview?.byCategory?.length ?? 0,
            hint: 'Categories with spend',
            info: 'Number of expense categories with posted spend this month.',
          },
          {
            label: 'Page total',
            value: formatMoney(
              expenses.reduce((s, e) => s + (e.amount ?? 0), 0),
              currency,
              2
            ),
            hint: 'Sum on this page',
            info: 'Combined expense amount across the rows visible on the current page.',
          },
        ]}
      />

      <Table variant="list" bare className="overflow-visible">
        <THead>
          <tr>
            <TH className="w-[13%]">Reference</TH>
            <TH className="w-[29%]">Category &amp; description</TH>
            <TH className="w-[10%]">Date</TH>
            <TH className="w-[12%]">Method</TH>
            <TH className="w-[12%] text-right">Amount</TH>
            <TH className="w-[10%]">Status</TH>
            <TH className="w-[12%] text-right" aria-label="Actions" />
          </tr>
        </THead>
        <TBody>
          {isLoading && expenses.length === 0 ? (
            <TR>
              <TD colSpan={7} className="py-16 text-center text-ink-subtle">
                <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
                Loading expenses...
              </TD>
            </TR>
          ) : expenses.length === 0 ? (
            <TR className="hover:bg-transparent">
              <TD colSpan={7} className="p-0">
                <TableEmptyState
                  icon={<Receipt className="h-5 w-5" />}
                  title="No expenses found"
                  description={
                    hasFilters
                      ? 'No expenses match your current search, date range, or filters.'
                      : 'Record paid operating costs like rent, utilities, and repairs.'
                  }
                  action={
                    hasFilters ? (
                      <Button variant="secondary" size="sm" onClick={clearFilters}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset filters
                      </Button>
                    ) : undefined
                  }
                />
              </TD>
            </TR>
          ) : (
            expenses.map((expense) => {
              const isPosted = expense.status === 'POSTED'
              const isBusy = processingId === expense.id

              return (
                <TR key={expense.id} clickable onClick={() => handleOpenDetails(expense)}>
                  <TD className="whitespace-nowrap">
                    <span className="text-ref-link">{expense.expenseNumber}</span>
                  </TD>
                    <TD>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-ink truncate shrink-0">
                          {expense.categoryName}
                        </span>
                        <span className="text-xs text-ink-tertiary truncate">
                          · {expense.description}
                        </span>
                      </div>
                    </TD>
                    <TD className="text-ink-subtle tabular-nums">
                      {formatShortDate(expense.expenseDate)}
                    </TD>
                    <TD className="text-ink-subtle">
                      {PAYMENT_METHOD_LABELS[expense.paymentMethod]}
                    </TD>
                    <TD className="text-right tabular-nums font-medium text-ink">
                      {formatMoney(expense.amount, currency, 2)}
                    </TD>
                    <TD>
                      {isPosted ? (
                        <Badge variant="success" size="sm">Posted</Badge>
                      ) : (
                        <Badge variant="neutral" size="sm">Draft</Badge>
                      )}
                    </TD>
                    <TD className="px-3 text-right">
                      <div
                        className="relative inline-flex items-center justify-end gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!isPosted ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handlePost(expense)}
                          >
                            {isBusy ? '...' : 'Post'}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleOpenDetails(expense)}
                          >
                            View
                          </Button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuId(openMenuId === expense.id ? null : expense.id)
                          }
                          aria-label="Expense actions"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-ink-subtle hover:border-hairline hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {openMenuId === expense.id && (
                          <div className="absolute right-0 top-9 z-40 w-44 rounded-lg border border-hairline-strong bg-surface-4 shadow-panel py-1 text-left">
                            <button
                              type="button"
                              onClick={() => handleOpenDetails(expense)}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                              View details
                            </button>

                            {!isPosted && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    setExpenseToEdit(expense)
                                    setIsCreateOpen(true)
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <Edit className="h-3.5 w-3.5 text-ink-subtle" />
                                  Edit draft
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handlePost(expense)}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-ink-subtle" />
                                  Post expense
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDelete(expense)}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete draft
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </TD>
                  </TR>
                )
              })
            )}
          </TBody>
        </Table>

        {pageData && (
          <TablePagination
            page={currentPage}
            totalPages={pageData.totalPages}
            totalElements={pageData.totalElements}
            count={expenses.length}
            itemLabel="expenses"
            pageSize={pageSize}
            onPageSizeChange={(sz) => {
              setPageSize(sz)
              setCurrentPage(0)
            }}
            onPageChange={(nextPage) => loadExpenses(nextPage)}
          />
        )}

      {overview && overview.byCategory.length > 0 && (
        <section className="border-t border-hairline pt-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-medium text-ink">Expenses by category</h3>
            <span className="text-xs font-medium text-ink-subtle tabular-nums">
              Total {formatMoney(totalByCategories, currency, 2)}
            </span>
          </div>
          <div className="space-y-3">
            {overview.byCategory.map((row) => {
              const amount = Number(row.amount) || 0
              const share = totalByCategories > 0 ? Math.round((amount / totalByCategories) * 100) : 0
              return (
                <div key={row.categoryName} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink">{row.categoryName}</span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="text-ink-subtle">{share}%</span>
                      <span className="font-semibold text-ink w-24 text-right">
                        {formatMoney(amount, currency, 2)}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-md bg-surface-2 overflow-hidden">
                    <div
                      className="h-full rounded-md bg-primary transition-[width] duration-300"
                      style={{ width: `${Math.max(share, amount > 0 ? 3 : 0)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <CreateExpenseModal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false)
          setExpenseToEdit(null)
        }}
        onSuccess={handleRefresh}
        expenseToEdit={expenseToEdit}
      />

      <ExpenseDetailsModal
        isOpen={isDetailsOpen}
        expense={selectedExpense}
        onClose={() => {
          setIsDetailsOpen(false)
          setSelectedExpense(null)
        }}
        onEdit={(exp) => {
          setExpenseToEdit(exp)
          setIsCreateOpen(true)
        }}
        onDeleted={handleRefresh}
        onPosted={handleRefresh}
      />

      <ManageExpenseCategoriesModal
        isOpen={isManageOpen}
        onClose={() => setIsManageOpen(false)}
        onChanged={() => {
          financeService.getExpenseCategories().then(setCategories).catch(() => {})
          loadOverview()
        }}
      />
    </div>
  )
}
