import { useState, useEffect, useCallback, type ReactNode } from 'react'
import {
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Wallet,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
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
import { Alert } from '../../components/ui/Alert'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { PAYMENT_METHOD_LABELS, POST_STATUS_FILTERS } from './financeHelpers'
import type { PaymentMethod } from '../../types/finance'
import type { PageResponse } from '../../types/masterData'

export interface SettlementRecord {
  id: number
  number: string
  date: string
  invoiceNumber: string
  partyName: string
  paymentMethod?: PaymentMethod
  amount: number
  status: 'DRAFT' | 'POSTED'
}

export interface SettlementListPageProps<T> {
  initialInvoiceId?: number | null
  onConsumedInitialInvoice?: () => void
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  searchPlaceholder: string
  numberHeader: string
  partyHeader: string
  itemLabel: string
  emptyTitle: string
  emptyDescription: string
  deleteTitle: string
  deleteDescription: string
  postVerb: string
  /** Show Method column (receipts/payments). Default true. */
  showPaymentColumn?: boolean
  fetchList: (params: {
    search?: string
    status?: 'DRAFT' | 'POSTED'
    page: number
    size: number
  }) => Promise<PageResponse<T>>
  postItem: (id: number) => Promise<unknown>
  deleteItem: (id: number) => Promise<void>
  toRow: (raw: T) => SettlementRecord
  renderModals: (ctx: {
    isCreateOpen: boolean
    closeCreate: () => void
    itemToEdit: T | null
    preselectedInvoiceId: number | null
    selectedItem: T | null
    isDetailsOpen: boolean
    closeDetails: () => void
    openEditFromDetails: (raw: T) => void
    reload: () => void
  }) => ReactNode
}

export function SettlementListPage<T>({
  initialInvoiceId,
  onConsumedInitialInvoice,
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  searchPlaceholder,
  numberHeader,
  partyHeader,
  itemLabel,
  emptyTitle,
  emptyDescription,
  deleteTitle: _deleteTitle,
  deleteDescription: _deleteDescription,
  postVerb,
  showPaymentColumn = true,
  fetchList,
  postItem,
  deleteItem: _deleteItem,
  toRow,
  renderModals,
}: SettlementListPageProps<T>) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency

  const [rows, setRows] = useState<T[]>([])
  const [pageData, setPageData] = useState<PageResponse<T> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | 'DRAFT' | 'POSTED'>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [processingId, setProcessingId] = useState<number | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateOpen = setControlledModalOpen || setInternalModalOpen
  const [itemToEdit, setItemToEdit] = useState<T | null>(null)
  const [preselectedInvoiceId, setPreselectedInvoiceId] = useState<number | null>(null)
  const [selectedItem, setSelectedItem] = useState<T | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  const loadRows = useCallback(
    (page = 0) => {
      setError(null)
      fetchList({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        page,
        size: pageSize,
      })
        .then((res) => {
          setRows(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : `Failed to load ${itemLabel}.`)
          setIsLoading(false)
        })
    },
    [fetchList, search, statusFilter, pageSize, itemLabel]
  )

  useEffect(() => {
    const timer = setTimeout(() => loadRows(0), 200)
    return () => clearTimeout(timer)
  }, [loadRows])

  useEffect(() => {
    if (!initialInvoiceId) return
    Promise.resolve().then(() => {
      setItemToEdit(null)
      setPreselectedInvoiceId(initialInvoiceId)
      setIsCreateOpen(true)
      onConsumedInitialInvoice?.()
    })
  }, [initialInvoiceId, onConsumedInitialInvoice, setIsCreateOpen])

  const openDetails = (raw: T) => {
    setSelectedItem(raw)
    setIsDetailsOpen(true)
  }

  const openEdit = (raw: T) => {
    setItemToEdit(raw)
    setPreselectedInvoiceId(null)
    setIsCreateOpen(true)
  }

  const handlePost = async (row: SettlementRecord) => {
    setProcessingId(row.id)
    try {
      await postItem(row.id)
      toast.success(`${row.number} posted`)
      loadRows(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : `Failed to ${postVerb.toLowerCase()}.`)
    } finally {
      setProcessingId(null)
    }
  }

  const hasFilters = Boolean(search || statusFilter)

  const clearFilters = () => {
    setSearch('')
    setStatusFilter('')
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={searchPlaceholder}
        />

        <FilterToolbar
          label="Status"
          options={POST_STATUS_FILTERS.map((p) => ({ id: p.value, label: p.label }))}
          value={statusFilter}
          onChange={(id) => setStatusFilter(id as '' | 'POSTED' | 'DRAFT')}
        />

        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <SummaryStrip
        items={[
          {
            label: 'Total records',
            value: pageData?.totalElements ?? rows.length,
            hint: `${rows.length} shown on page`,
            info: 'Total settlement records matching your active search and filters.',
          },
          {
            label: 'Posted (page)',
            value: rows.filter((r) => toRow(r).status === 'POSTED').length,
            tone: 'success',
            hint: 'Applied to invoices',
            info: 'Posted settlements on this page whose amounts have reduced invoice balances.',
          },
          {
            label: 'Drafts (page)',
            value: rows.filter((r) => toRow(r).status === 'DRAFT').length,
            hint: 'Pending post',
            info: 'Draft entries on this page not yet applied to invoice balances.',
          },
          {
            label: 'Total settled (page)',
            value: formatMoney(
              rows.reduce((sum, r) => sum + (toRow(r).amount ?? 0), 0),
              currency
            ),
            tone: 'info',
            hint: 'Sum on this page',
            info: 'Combined settlement value across the records visible on this page.',
          },
        ]}
      />

      <TableDetailLayout
        open={isDetailsOpen && !!selectedItem}
        detail={
          renderModals({
            isCreateOpen,
            closeCreate: () => {
              setIsCreateOpen(false)
              setItemToEdit(null)
              setPreselectedInvoiceId(null)
            },
            itemToEdit,
            preselectedInvoiceId,
            selectedItem,
            isDetailsOpen,
            closeDetails: () => setIsDetailsOpen(false),
            openEditFromDetails: (raw) => openEdit(raw),
            reload: () => loadRows(currentPage),
          })
        }
      >
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH className="w-[14%]">{numberHeader}</TH>
              <TH data-detail-secondary className="w-[14%]">Invoice</TH>
              <TH className="w-[24%]">{partyHeader}</TH>
              <TH data-detail-secondary className="w-[11%]">Date</TH>
              {showPaymentColumn && <TH data-detail-secondary className="w-[12%]">Method</TH>}
              <TH className="w-[13%] text-right">Amount</TH>
              <TH className="w-[12%] text-right">Status</TH>
              <TH className="w-[1%] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading && rows.length === 0 ? (
              <TR>
                <TD colSpan={showPaymentColumn ? 8 : 7} className="py-16 text-center text-ink-subtle">
                  <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
                  Loading {itemLabel}...
                </TD>
              </TR>
            ) : rows.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={showPaymentColumn ? 8 : 7} className="p-0">
                  <TableEmptyState
                    icon={<Wallet className="h-5 w-5" />}
                    title={emptyTitle}
                    description={
                      hasFilters
                        ? `No ${itemLabel} match your current search or status filter.`
                        : emptyDescription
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
              rows.map((raw) => {
                const row = toRow(raw)
                const isPosted = row.status === 'POSTED'
                const isBusy = processingId === row.id

                return (
                  <TR key={row.id} clickable selected={isDetailsOpen && selectedItem != null && toRow(selectedItem).id === row.id} aria-expanded={isDetailsOpen && selectedItem != null && toRow(selectedItem).id === row.id} onClick={() => openDetails(raw)}>
                    <TD className="whitespace-nowrap">
                      <span className="text-ref-link">{row.number}</span>
                    </TD>
                      <TD data-detail-secondary>
                        <span className="text-ref text-ink">{row.invoiceNumber}</span>
                      </TD>
                      <TD>
                        <p className="font-medium text-ink truncate">{row.partyName}</p>
                      </TD>
                      <TD data-detail-secondary className="text-ink-subtle tabular-nums">
                        {formatShortDate(row.date)}
                      </TD>
                      {showPaymentColumn && (
                        <TD data-detail-secondary className="text-ink-subtle">
                          {row.paymentMethod
                            ? PAYMENT_METHOD_LABELS[row.paymentMethod]
                            : '—'}
                        </TD>
                      )}
                      <TD className="text-right tabular-nums font-medium">
                        {formatMoney(row.amount, currency, 2)}
                      </TD>
                      <TD className="whitespace-nowrap text-right">
                        {isPosted ? (
                          <Badge variant="success" size="sm">Posted</Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">Draft</Badge>
                        )}
                      </TD>

                      <TD className="w-[1%] whitespace-nowrap text-right">
                        <RowActions>
                          {!isPosted && (
                            <RowActionButton
                              label={postVerb}
                              icon={<CheckCircle2 />}
                              tone="primary"
                              disabled={isBusy}
                              onClick={() => void handlePost(row)}
                            />
                          )}
                        </RowActions>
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
              count={rows.length}
              itemLabel={itemLabel}
              pageSize={pageSize}
              onPageSizeChange={(sz) => {
                setPageSize(sz)
                setCurrentPage(0)
              }}
              onPageChange={(nextPage) => loadRows(nextPage)}
            />
          )}
      </TableDetailLayout>

    </div>
  )
}
