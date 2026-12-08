import { useState, useEffect, useCallback } from 'react'
import {
  Activity,
  Calendar,
  CheckCircle2,
  CircleDollarSign,
  CreditCard,
  Edit,
  Eye,
  Hash,
  MoreHorizontal,
  Receipt,
  RefreshCw,
  RotateCcw,
  Trash2,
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
import { NativeSelect } from '../../components/ui/NativeSelect'
import { Alert } from '../../components/ui/Alert'
import { CreateExpenseModal } from './CreateExpenseModal'
import { ExpenseDetailsModal } from './ExpenseDetailsModal'
import { ManageExpenseCategoriesModal } from './ManageExpenseCategoriesModal'
import { financeService } from '../../services/financeService'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
import { confirmAction, toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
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

          <div className="flex flex-wrap items-center gap-1.5">
            {POST_STATUS_FILTERS.map((pill) => {
              const active = statusFilter === pill.value
              return (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => setStatusFilter(pill.value)}
                  className={cn(
                    'h-8 px-3 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-surface-3 text-ink border-hairline-strong'
                      : 'bg-surface-1 text-ink-subtle border-hairline hover:text-ink hover:bg-surface-2'
                  )}
                >
                  {pill.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-hairline bg-surface-1 px-2.5 text-xs text-ink-subtle">
            <span>From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="border-0 bg-transparent text-xs font-medium text-ink tabular-nums focus:outline-none"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-hairline bg-surface-1 px-2.5 text-xs text-ink-subtle">
            <span>To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="border-0 bg-transparent text-xs font-medium text-ink tabular-nums focus:outline-none"
            />
          </label>
          <NativeSelect
            dense
            className="w-auto min-w-[8.5rem]"
            value={categoryFilter === '' ? '' : String(categoryFilter)}
            onChange={(e) =>
              setCategoryFilter(e.target.value ? Number(e.target.value) : '')
            }
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            dense
            className="w-auto min-w-[7.5rem]"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as PaymentMethod | '')}
          >
            <option value="">All methods</option>
            {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
          </NativeSelect>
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
        variant="cards"
        items={[
          {
            label: 'Posted this month',
            value: formatMoney(overview?.totalPostedThisMonth, currency, 2),
            tone: 'info',
            hint: 'Period operating spend',
          },
          {
            label: 'Total entries',
            value: pageData?.totalElements ?? expenses.length,
            hint: `${expenses.length} shown on page`,
          },
          {
            label: 'Categories with spend',
            value: overview?.byCategory?.length ?? 0,
            hint: 'Active expense buckets',
          },
          {
            label: 'Page spend',
            value: formatMoney(
              expenses.reduce((s, e) => s + (e.amount ?? 0), 0),
              currency,
              2
            ),
            hint: 'Current view total',
          },
        ]}
      />

      <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
        <Table
          variant="grid"
          className="border-0 rounded-none shadow-none bg-transparent overflow-visible"
          tableClassName="table-fixed"
        >
          <THead>
            <tr>
              <TH className="w-10 text-center">#</TH>
              <TH className="w-[12%]" icon={<Hash />}>Reference</TH>
              <TH className="w-[27%]" icon={<Receipt />}>Category &amp; description</TH>
              <TH className="w-[10%]" icon={<Calendar />}>Date</TH>
              <TH className="w-[12%]" icon={<CreditCard />}>Method</TH>
              <TH className="w-[12%] text-right" icon={<CircleDollarSign />}>Amount</TH>
              <TH className="w-[10%]" icon={<Activity />}>Status</TH>
              <TH className="w-[12%] text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {isLoading && expenses.length === 0 ? (
              <TR>
                <TD colSpan={8} className="py-16 text-center text-ink-subtle">
                  <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
                  Loading expenses...
                </TD>
              </TR>
            ) : expenses.length === 0 ? (
              <TR>
                <TD colSpan={8} className="p-0">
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
              expenses.map((expense, idx) => {
                const isPosted = expense.status === 'POSTED'
                const isBusy = processingId === expense.id

                return (
                  <TR key={expense.id} clickable onClick={() => handleOpenDetails(expense)}>
                    <TD className="text-center font-mono text-[11px] text-ink-tertiary">
                      {currentPage * 10 + idx + 1}
                    </TD>
                    <TD>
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
          {expenses.length > 0 && (
            <TFoot>
              <tr>
                <TD colSpan={5} className="text-xs text-ink-subtle">
                  Page summary · {expenses.length} expense{expenses.length === 1 ? '' : 's'}
                </TD>
                <TD className="text-right tabular-nums font-semibold text-ink">
                  {formatMoney(
                    expenses.reduce((s, e) => s + (e.amount ?? 0), 0),
                    currency,
                    2
                  )}
                </TD>
                <TD colSpan={2} />
              </tr>
            </TFoot>
          )}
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
      </div>

      {overview && overview.byCategory.length > 0 && (
        <section className="rounded-lg border border-hairline bg-surface-1 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Expenses by category</h3>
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
