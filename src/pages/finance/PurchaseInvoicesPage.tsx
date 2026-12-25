import { useState, useEffect, useCallback } from 'react'
import {
  CheckCircle2,
  Download,
  Plus,
  Receipt,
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
  TableLoadingRows,
  TableDetailLayout,
  THead,
  TBody,
  TR,
  TH,
  TD,
  RowActions,
  RowActionButton,
  InlineProgress,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { Alert } from '../../components/ui/Alert'
import { CreatePurchaseInvoiceModal } from './CreatePurchaseInvoiceModal'
import { CreateSupplierPaymentModal } from './CreateSupplierPaymentModal'
import { PurchaseInvoiceDetailsModal } from './PurchaseInvoiceDetailsModal'
import { financeService } from '../../services/financeService'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
import { confirmAction, toast } from '../../lib/feedback'
import { getPaymentStatusMeta, POST_STATUS_FILTERS } from './financeHelpers'
import type { PurchaseInvoice, PurchaseInvoiceStatus } from '../../types/finance'
import type { PageResponse } from '../../types/masterData'

export interface PurchaseInvoicesPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
}

export function PurchaseInvoicesPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
}: PurchaseInvoicesPageProps = {}) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency

  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([])
  const [pageData, setPageData] = useState<PageResponse<PurchaseInvoice> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<PurchaseInvoiceStatus | ''>('')

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [processingId, setProcessingId] = useState<number | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateModalOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateModalOpen = setControlledModalOpen || setInternalModalOpen
  const [invoiceToEdit, setInvoiceToEdit] = useState<PurchaseInvoice | null>(null)
  const [selectedInvoice, setSelectedInvoice] = useState<PurchaseInvoice | null>(null)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
  const [paymentInvoiceId, setPaymentInvoiceId] = useState<number | null>(null)

  const loadInvoices = useCallback(
    (page = 0) => {
      setError(null)
      financeService
        .getPurchaseInvoices({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          page,
          size: pageSize,
        })
        .then((res) => {
          setInvoices(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load purchase invoices.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => loadInvoices(0), search.trim() ? 200 : 0)
    return () => clearTimeout(timer)
  }, [loadInvoices, search])

  const handleOpenEdit = (inv: PurchaseInvoice) => {
    setInvoiceToEdit(inv)
    setIsCreateModalOpen(true)
  }

  const handleOpenDetails = (inv: PurchaseInvoice) => {
    setSelectedInvoice(inv)
    setIsDetailsModalOpen(true)
  }

  const handlePostInvoice = async (invoiceId: number) => {
    setProcessingId(invoiceId)
    try {
      const updated = await financeService.postPurchaseInvoice(invoiceId)
      setSelectedInvoice((current) => current?.id === invoiceId ? updated : current)
      toast.success(`Invoice ${updated.invoiceNumber} posted`)
      loadInvoices(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to post purchase invoice.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleDeleteInvoice = async (inv: PurchaseInvoice) => {
    const ok = await confirmAction({
      title: `Delete draft invoice ${inv.invoiceNumber}?`,
      description: 'This draft purchase invoice will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    setProcessingId(inv.id)
    try {
      await financeService.deletePurchaseInvoice(inv.id)
      toast.success(`Draft invoice ${inv.invoiceNumber} deleted`)
      setIsDetailsModalOpen(false)
      loadInvoices(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete purchase invoice.')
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
          placeholder="Search invoices..."
        />

        <FilterToolbar
          label="Posting status"
          options={POST_STATUS_FILTERS.map((p) => ({ id: p.value, label: p.label }))}
          value={statusFilter}
          onChange={(id) => setStatusFilter(id as PurchaseInvoiceStatus | '')}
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
        loading={isLoading && invoices.length === 0}
        items={[
          {
            label: 'Total bills',
            value: pageData?.totalElements ?? invoices.length,
            hint: `${invoices.length} shown on page`,
            info: 'Total supplier purchase invoices matching your current filters.',
          },
          {
            label: 'Posted (page)',
            value: invoices.filter((i) => i.status === 'POSTED').length,
            tone: 'success',
            hint: 'Recorded in payables',
            info: 'Posted bills on this page that count toward supplier payables.',
          },
          {
            label: 'Billed (page)',
            value: formatMoney(
              invoices.reduce((sum, i) => sum + (i.totalAmount ?? 0), 0),
              currency
            ),
            hint: 'Gross total on page',
            info: 'Gross total amount across all purchase invoices shown on this page.',
          },
          {
            label: 'Outstanding (page)',
            value: formatMoney(
              invoices.reduce((sum, i) => sum + (i.outstandingAmount ?? 0), 0),
              currency
            ),
            tone:
              invoices.some((i) => (i.outstandingAmount ?? 0) > 0) ? 'warning' : 'default',
            hint: 'Unpaid balance',
            info: 'Remaining unpaid supplier balance across invoices shown on this page.',
          },
        ]}
      />

      <TableDetailLayout
        open={isDetailsModalOpen}
        detail={
          <PurchaseInvoiceDetailsModal
            isOpen={isDetailsModalOpen}
            invoice={selectedInvoice}
            onClose={() => setIsDetailsModalOpen(false)}
            onEdit={(inv) => {
              setIsDetailsModalOpen(false)
              handleOpenEdit(inv)
            }}
            onPost={handlePostInvoice}
            onDelete={async (invoiceId) => {
              const match = invoices.find((i) => i.id === invoiceId) || selectedInvoice
              if (match) await handleDeleteInvoice(match)
            }}
            onRecordPayment={(inv) => {
              setIsDetailsModalOpen(false)
              setPaymentInvoiceId(inv.id)
              setIsPaymentModalOpen(true)
            }}
          />
        }
      >
        <Table variant="list" bare tableClassName="max-sm:table-fixed max-sm:[&_:is(th,td)]:px-2">
          <THead>
            <tr>
              <TH className="w-[21%] whitespace-nowrap sm:w-[14%]">Invoice no.</TH>
              <TH className="w-[34%] sm:w-[24%]">Supplier &amp; bill #</TH>
              <TH className="table-detail-optional hidden w-[12%] sm:table-cell">Date</TH>
              <TH className="w-[26%] text-right sm:w-[13%]">Amount</TH>
              <TH className="table-detail-optional hidden w-[13%] text-right sm:table-cell">Outstanding</TH>
              <TH className="table-detail-optional hidden w-[11%] sm:table-cell">Settled</TH>
              <TH className="w-[19%] text-right sm:w-[12%]">Status</TH>
              <TH className="table-detail-optional hidden w-[1%] text-right sm:table-cell" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading && invoices.length === 0 ? (
              <TableLoadingRows columns={8} message="Loading invoices..." />
            ) : invoices.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={8} className="p-0">
                    <TableEmptyState
                      icon={<Receipt className="h-5 w-5" />}
                      title="No purchase invoices found"
                      description={
                        hasFilters
                          ? 'No purchase invoices match your current search or status filter.'
                          : 'Record a supplier invoice to track accounts payable and settlements.'
                      }
                      action={
                        hasFilters ? (
                          <Button variant="secondary" size="sm" onClick={clearFilters}>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset filters
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setInvoiceToEdit(null)
                              setIsCreateModalOpen(true)
                            }}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            New invoice
                          </Button>
                        )
                      }
                    />
                  </TD>
                </TR>
              ) : (
              invoices.map((inv) => {
                const isPosted = inv.status === 'POSTED'
                const isCurrentInvoice = isDetailsModalOpen && selectedInvoice?.id === inv.id
                const payment = getPaymentStatusMeta(inv.paymentStatus)
                const isBusy = processingId === inv.id
                const hasBalance = isPosted && inv.outstandingAmount > 0
                const settledPct =
                  inv.totalAmount > 0
                    ? Math.round(((inv.paidAmount ?? 0) / inv.totalAmount) * 100)
                    : 0

                return (
                  <TR
                    key={inv.id}
                    clickable
                    selected={isCurrentInvoice}
                    aria-expanded={isCurrentInvoice}
                    onClick={() => handleOpenDetails(inv)}
                  >
                    <TD className="whitespace-nowrap">
                      <span className="font-medium tabular-nums text-ink">{inv.invoiceNumber}</span>
                    </TD>

                      <TD>
                        <div className="min-w-0">
                          <span className="block truncate font-medium text-ink">{inv.supplierName}</span>
                          <span className="block truncate text-[11px] tabular-nums text-ink-tertiary">
                            {inv.supplierInvoiceNumber}
                          </span>
                        </div>
                      </TD>

                      <TD className="table-detail-optional hidden whitespace-nowrap tabular-nums text-ink-subtle sm:table-cell">
                        {formatShortDate(inv.invoiceDate)}
                      </TD>

                      <TD className="text-right font-medium tabular-nums">
                        <span className="block truncate whitespace-nowrap max-sm:text-xs" title={formatMoney(inv.totalAmount, currency, 2)}>
                          {formatMoney(inv.totalAmount, currency, 2)}
                        </span>
                      </TD>

                      <TD className="table-detail-optional hidden whitespace-nowrap text-right tabular-nums sm:table-cell">
                        {!isPosted ? (
                          <span className="text-ink-subtle">—</span>
                        ) : inv.outstandingAmount <= 0 ? (
                          <span className="text-xs font-medium text-success">Settled</span>
                        ) : (
                          <span className="font-medium text-ink">
                            {formatMoney(inv.outstandingAmount, currency, 2)}
                          </span>
                        )}
                      </TD>

                      <TD className="table-detail-optional hidden sm:table-cell">
                        <InlineProgress
                          value={isPosted ? settledPct : 0}
                          tone={settledPct >= 100 ? 'success' : 'brand'}
                        />
                      </TD>

                      <TD className="whitespace-nowrap text-right">
                          <Badge
                            variant={isPosted ? payment.variant : 'neutral'}
                            size="sm"
                            className="max-sm:h-auto max-sm:whitespace-normal max-sm:py-1"
                          >
                            {isPosted ? payment.label : 'Draft'}
                          </Badge>
                      </TD>

                      <TD className="table-detail-optional hidden w-[1%] whitespace-nowrap text-right sm:table-cell">
                        <RowActions>
                          {hasBalance && (
                            <RowActionButton
                              label="Record payment"
                              icon={<Wallet />}
                              tone="primary"
                              onClick={() => {
                                setPaymentInvoiceId(inv.id)
                                setIsPaymentModalOpen(true)
                              }}
                            />
                          )}
                          <RowActionButton
                            label="Download PDF"
                            icon={<Download />}
                            onClick={() => void financeService.downloadPdf(inv.id, inv.invoiceNumber)}
                          />
                          {!isPosted && (
                            <RowActionButton
                              label="Post invoice"
                              icon={<CheckCircle2 />}
                              tone="primary"
                              disabled={isBusy}
                              onClick={() => void handlePostInvoice(inv.id)}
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
              count={invoices.length}
              itemLabel="invoices"
              pageSize={pageSize}
              onPageSizeChange={(sz) => {
                setPageSize(sz)
                setCurrentPage(0)
              }}
              onPageChange={(nextPage) => loadInvoices(nextPage)}
            />
          )}
      </TableDetailLayout>

      <CreatePurchaseInvoiceModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false)
          setInvoiceToEdit(null)
        }}
        onSuccess={() => loadInvoices(currentPage)}
        invoiceToEdit={invoiceToEdit}
      />

      <CreateSupplierPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false)
          setPaymentInvoiceId(null)
        }}
        onSuccess={() => loadInvoices(currentPage)}
        preselectedInvoiceId={paymentInvoiceId}
      />
    </div>
  )
}
