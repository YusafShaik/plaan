import { useState, useEffect, useCallback } from 'react'
import {
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
  RotateCcw,
  Wallet,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { Badge } from '../../components/ui/Badge'
import {
  Table,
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
import { CreateSalesInvoiceModal } from './CreateSalesInvoiceModal'
import { CreateCustomerReceiptModal } from './CreateCustomerReceiptModal'
import { CreateSalesCreditNoteModal } from './CreateSalesCreditNoteModal'
import { SalesInvoiceDetailsModal } from './SalesInvoiceDetailsModal'
import { financeService } from '../../services/financeService'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
import { confirmAction, toast } from '../../lib/feedback'
import { POST_STATUS_FILTERS } from './financeHelpers'

const INVOICE_STATUS_FILTER_OPTIONS = POST_STATUS_FILTERS.map((pill) => ({
  id: pill.value,
  label: pill.label,
}))
import type { SalesInvoice, SalesInvoiceStatus } from '../../types/finance'
import type { PageResponse } from '../../types/masterData'

export interface SalesInvoicesPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
}

export function SalesInvoicesPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
}: SalesInvoicesPageProps = {}) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency

  const [invoices, setInvoices] = useState<SalesInvoice[]>([])
  const [pageData, setPageData] = useState<PageResponse<SalesInvoice> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<SalesInvoiceStatus | ''>('')

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [processingId, setProcessingId] = useState<number | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateModalOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateModalOpen = setControlledModalOpen || setInternalModalOpen
  const [invoiceToEdit, setInvoiceToEdit] = useState<SalesInvoice | null>(null)
  const [selectedInvoice, setSelectedInvoice] = useState<SalesInvoice | null>(null)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false)
  const [receiptInvoiceId, setReceiptInvoiceId] = useState<number | null>(null)
  const [isCreditNoteModalOpen, setIsCreditNoteModalOpen] = useState(false)
  const [creditNoteInvoiceId, setCreditNoteInvoiceId] = useState<number | null>(null)

  const loadInvoices = useCallback(
    (page = 0) => {
      setError(null)
      financeService
        .getSalesInvoices({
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
          setError(err instanceof Error ? err.message : 'Failed to load sales invoices.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => loadInvoices(0), 200)
    return () => clearTimeout(timer)
  }, [loadInvoices])

  const handleOpenEdit = (inv: SalesInvoice) => {
    setInvoiceToEdit(inv)
    setIsCreateModalOpen(true)
  }

  const handleOpenDetails = (inv: SalesInvoice) => {
    setSelectedInvoice(inv)
    setIsDetailsModalOpen(true)
  }

  const handlePostInvoice = async (invoiceId: number) => {
    setProcessingId(invoiceId)
    try {
      const updated = await financeService.postSalesInvoice(invoiceId)
      setSelectedInvoice(updated)
      toast.success(`Invoice ${updated.invoiceNumber} posted`)
      loadInvoices(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to post sales invoice.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleDeleteInvoice = async (inv: SalesInvoice) => {
    const ok = await confirmAction({
      title: `Delete draft invoice ${inv.invoiceNumber}?`,
      description: 'This draft sales invoice will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    setProcessingId(inv.id)
    try {
      await financeService.deleteSalesInvoice(inv.id)
      toast.success(`Draft invoice ${inv.invoiceNumber} deleted`)
      setIsDetailsModalOpen(false)
      loadInvoices(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete sales invoice.')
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
    <ListPageShell
      toolbar={
        <>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search invoices..."
            className="w-64 sm:w-72"
          />
          <FilterToolbar
            label="Status"
            options={INVOICE_STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(id) => setStatusFilter(id as SalesInvoiceStatus | '')}
          />
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </>
      }
      metrics={
        !isLoading && !error ? (
          <SummaryStrip
            items={[
              {
                label: 'Total invoices',
                value: pageData?.totalElements ?? invoices.length,
                hint: `${invoices.length} shown on page`,
                info: 'Total customer sales invoices matching your active search and filters.',
              },
              {
                label: 'Posted (page)',
                value: invoices.filter((i) => i.status === 'POSTED').length,
                tone: 'success',
                hint: 'Recorded in receivables',
                info: 'Posted sales invoices on this page that update customer receivables.',
              },
              {
                label: 'Billed (page)',
                value: formatMoney(
                  invoices.reduce((sum, i) => sum + (i.totalAmount ?? 0), 0),
                  currency
                ),
                hint: 'Gross total on page',
                info: 'Gross total amount across all sales invoices shown on this page.',
              },
              {
                label: 'Balance due (page)',
                value: formatMoney(
                  invoices.reduce((sum, i) => sum + (i.outstandingAmount ?? 0), 0),
                  currency
                ),
                tone:
                  invoices.some((i) => (i.outstandingAmount ?? 0) > 0) ? 'info' : 'default',
                hint: 'Open collections',
                info: 'Remaining uncollected customer balance across invoices shown on this page.',
              },
            ]}
          />
        ) : null
      }
    >
      {error && <Alert variant="destructive">{error}</Alert>}

      <Table variant="list" bare>
          <THead>
            <tr>
              <TH className="w-[14%]">Invoice no.</TH>
              <TH className="w-[26%]">Customer &amp; ref</TH>
              <TH className="w-[11%]">Date</TH>
              <TH className="w-[13%] text-right">Amount</TH>
              <TH className="w-[13%] text-right">Outstanding</TH>
              <TH className="w-[11%]">Collected</TH>
              <TH className="w-[12%] text-right">Status</TH>
              <TH className="w-[1%] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading && invoices.length === 0 ? (
              <TR>
                <TD colSpan={8} className="py-16 text-center text-ink-subtle">
                  <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
                  Loading invoices...
                </TD>
              </TR>
            ) : invoices.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={8} className="p-0">
                  <TableEmptyState
                    icon={<FileText className="h-5 w-5" />}
                    title="No sales invoices found"
                    description={
                      hasFilters
                        ? 'No sales invoices match your current search or status filter.'
                        : 'Click "+ New invoice" above to bill a customer from a posted dispatch.'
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
              invoices.map((inv) => {
                const isPosted = inv.status === 'POSTED'
                const isBusy = processingId === inv.id
                const hasBalance = isPosted && inv.outstandingAmount > 0
                const collectedPct =
                  inv.totalAmount > 0
                    ? Math.round(((inv.receivedAmount ?? 0) / inv.totalAmount) * 100)
                    : 0

                return (
                  <TR key={inv.id} clickable onClick={() => handleOpenDetails(inv)}>
                    <TD className="whitespace-nowrap">
                      <span className="text-ref-link">{inv.invoiceNumber}</span>
                    </TD>

                    <TD>
                      <div className="min-w-0">
                        <span className="block font-medium text-ink truncate">
                          {inv.customerName}
                        </span>
                        <span className="block text-[11px] text-ink-tertiary truncate tabular-nums">
                          {inv.salesOrderNumber ?? 'Project milestone'}
                        </span>
                      </div>
                    </TD>

                    <TD className="text-ink-subtle tabular-nums">
                      {formatShortDate(inv.invoiceDate)}
                    </TD>

                    <TD className="text-right tabular-nums font-medium">
                      {formatMoney(inv.totalAmount, currency, 2)}
                    </TD>

                    <TD className="text-right tabular-nums">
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

                    <TD>
                      <InlineProgress
                        value={isPosted ? collectedPct : 0}
                        tone={collectedPct >= 100 ? 'success' : 'brand'}
                      />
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
                        {hasBalance && (
                          <RowActionButton
                            label="Record receipt"
                            icon={<Wallet />}
                            tone="primary"
                            onClick={() => {
                              setReceiptInvoiceId(inv.id)
                              setIsReceiptModalOpen(true)
                            }}
                          />
                        )}
                        <RowActionButton
                          label="Download PDF"
                          icon={<Download />}
                          onClick={() =>
                            void financeService.downloadSalesInvoicePdf(inv.id, inv.invoiceNumber)
                          }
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

      <CreateSalesInvoiceModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false)
          setInvoiceToEdit(null)
        }}
        onSuccess={() => loadInvoices(currentPage)}
        invoiceToEdit={invoiceToEdit}
      />

      <SalesInvoiceDetailsModal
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
        onRecordReceipt={(inv) => {
          setIsDetailsModalOpen(false)
          setReceiptInvoiceId(inv.id)
          setIsReceiptModalOpen(true)
        }}
        onIssueCreditNote={(inv) => {
          setIsDetailsModalOpen(false)
          setCreditNoteInvoiceId(inv.id)
          setIsCreditNoteModalOpen(true)
        }}
      />

      <CreateCustomerReceiptModal
        isOpen={isReceiptModalOpen}
        onClose={() => {
          setIsReceiptModalOpen(false)
          setReceiptInvoiceId(null)
        }}
        onSuccess={() => loadInvoices(currentPage)}
        preselectedInvoiceId={receiptInvoiceId}
      />

      <CreateSalesCreditNoteModal
        isOpen={isCreditNoteModalOpen}
        onClose={() => {
          setIsCreditNoteModalOpen(false)
          setCreditNoteInvoiceId(null)
        }}
        onSuccess={() => loadInvoices(currentPage)}
        preselectedInvoiceId={creditNoteInvoiceId}
      />
    </ListPageShell>
  )
}
