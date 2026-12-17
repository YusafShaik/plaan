import { useState, useEffect, useCallback } from 'react'
import {
  CheckCircle2,
  Download,
  Edit,
  Eye,
  MoreHorizontal,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Trash2,
  Wallet,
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
import { POST_STATUS_FILTERS } from './financeHelpers'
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
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)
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
    const timer = setTimeout(() => loadInvoices(0), 200)
    return () => clearTimeout(timer)
  }, [loadInvoices])

  useEffect(() => {
    if (openMenuId === null) return
    const handleOutside = () => setOpenMenuId(null)
    window.addEventListener('click', handleOutside)
    return () => window.removeEventListener('click', handleOutside)
  }, [openMenuId])

  const handleOpenEdit = (inv: PurchaseInvoice) => {
    setOpenMenuId(null)
    setInvoiceToEdit(inv)
    setIsCreateModalOpen(true)
  }

  const handleOpenDetails = (inv: PurchaseInvoice) => {
    setOpenMenuId(null)
    setSelectedInvoice(inv)
    setIsDetailsModalOpen(true)
  }

  const handlePostInvoice = async (invoiceId: number) => {
    setOpenMenuId(null)
    setProcessingId(invoiceId)
    try {
      const updated = await financeService.postPurchaseInvoice(invoiceId)
      setSelectedInvoice(updated)
      toast.success(`Invoice ${updated.invoiceNumber} posted`)
      loadInvoices(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to post purchase invoice.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleDeleteInvoice = async (inv: PurchaseInvoice) => {
    setOpenMenuId(null)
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
          label="Status"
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

      <Table variant="list" bare className="overflow-visible">
        <THead>
          <tr>
            <TH className="w-[13%]">Invoice no.</TH>
            <TH className="w-[24%]">Supplier &amp; bill #</TH>
            <TH className="w-[10%]">Date</TH>
            <TH className="w-[12%] text-right">Amount</TH>
            <TH className="w-[12%] text-right">Outstanding</TH>
            <TH className="w-[11%]">Settled</TH>
            <TH className="w-[9%]">Status</TH>
            <TH className="w-[11%] text-right" aria-label="Actions" />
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
              const isBusy = processingId === inv.id
              const hasBalance = isPosted && inv.outstandingAmount > 0
              const settledPct =
                inv.totalAmount > 0
                  ? Math.round(((inv.paidAmount ?? 0) / inv.totalAmount) * 100)
                  : 0

              return (
                <TR key={inv.id} clickable onClick={() => handleOpenDetails(inv)}>
                  <TD className="whitespace-nowrap">
                    <span className="text-ref-link">{inv.invoiceNumber}</span>
                  </TD>

                    <TD>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-ink truncate">{inv.supplierName}</span>
                        <span className="text-[11px] text-ink-tertiary truncate shrink-0 tabular-nums">
                          {inv.supplierInvoiceNumber}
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
                        value={isPosted ? settledPct : 0}
                        tone={settledPct >= 100 ? 'success' : 'brand'}
                      />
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
                            onClick={() => void handlePostInvoice(inv.id)}
                          >
                            {isBusy ? '...' : 'Post'}
                          </Button>
                        ) : hasBalance ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setOpenMenuId(null)
                              setPaymentInvoiceId(inv.id)
                              setIsPaymentModalOpen(true)
                            }}
                          >
                            Pay
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleOpenDetails(inv)}
                          >
                            View
                          </Button>
                        )}

                        <button
                          type="button"
                          onClick={() => setOpenMenuId(openMenuId === inv.id ? null : inv.id)}
                          aria-label="Invoice actions"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-ink-subtle hover:border-hairline hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {openMenuId === inv.id && (
                          <div className="absolute right-0 top-9 z-40 w-44 rounded-lg border border-hairline-strong bg-surface-4 shadow-panel py-1 text-left">
                            <button
                              type="button"
                              onClick={() => handleOpenDetails(inv)}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                              View details
                            </button>

                            {hasBalance && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null)
                                  setPaymentInvoiceId(inv.id)
                                  setIsPaymentModalOpen(true)
                                }}
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                              >
                                <Wallet className="h-3.5 w-3.5 text-ink-subtle" />
                                Record payment
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                void financeService.downloadPdf(inv.id, inv.invoiceNumber)
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5 text-ink-subtle" />
                              Download PDF
                            </button>

                            {!isPosted && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(inv)}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <Edit className="h-3.5 w-3.5 text-ink-subtle" />
                                  Edit draft
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handlePostInvoice(inv.id)}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-ink-subtle" />
                                  Post invoice
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteInvoice(inv)}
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

      <CreatePurchaseInvoiceModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false)
          setInvoiceToEdit(null)
        }}
        onSuccess={() => loadInvoices(currentPage)}
        invoiceToEdit={invoiceToEdit}
      />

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
