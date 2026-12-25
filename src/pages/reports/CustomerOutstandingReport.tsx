import { useCallback, useEffect, useMemo, useState } from 'react'
import { ReportPageLayout, ReportSummaryCards } from './ReportPageLayout'
import { useReportQuery } from './useReportQuery'
import { DateField } from '../../components/ui/DateField'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Table, THead, TBody, TR, TH, TD, RefLink, TablePagination } from '../../components/ui/Table'
import { SalesInvoiceDetailsModal } from '../finance/SalesInvoiceDetailsModal'
import { CreateCustomerReceiptModal } from '../finance/CreateCustomerReceiptModal'
import { masterDataService } from '../../services/masterDataService'
import { financeService } from '../../services/financeService'
import { reportsService } from '../../services/reportsService'
import { useAuth } from '../../hooks/useAuth'
import type { SalesInvoice } from '../../types/finance'
import type {
  DeliveryScheduleStatus,
  OutstandingPaymentStatusFilter,
  CustomerOutstandingRow,
} from '../../types/reports'
import type { Customer } from '../../types/masterData'

export interface CustomerOutstandingReportProps {
  onBack: () => void
}

type DueFilter = 'all' | DeliveryScheduleStatus
type PaymentFilter = '' | OutstandingPaymentStatusFilter

function formatMoney(amount: number, currency: string) {
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '₹'
  return `${symbol}${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value + (value.length === 10 ? 'T00:00:00' : ''))
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function dueBadge(status: DeliveryScheduleStatus) {
  if (status === 'OVERDUE') return <Badge variant="destructive">Overdue</Badge>
  if (status === 'DUE_TODAY') return <Badge variant="warning">Due Today</Badge>
  if (status === 'UPCOMING') return <Badge variant="neutral">Upcoming</Badge>
  return <Badge variant="neutral">Not Scheduled</Badge>
}

function paymentBadge(status: CustomerOutstandingRow['paymentStatus']) {
  if (status === 'PARTIALLY_PAID') return <Badge variant="warning">Partially Paid</Badge>
  return <Badge variant="neutral">Unpaid</Badge>
}

export function CustomerOutstandingReport({ onBack }: CustomerOutstandingReportProps) {
  const { organization } = useAuth()
  const [customerId, setCustomerId] = useState<number | ''>('')
  const [invoiceFrom, setInvoiceFrom] = useState('')
  const [invoiceTo, setInvoiceTo] = useState('')
  const [dueFrom, setDueFrom] = useState('')
  const [dueTo, setDueTo] = useState('')
  const [paymentStatus, setPaymentStatus] = useState<PaymentFilter>('')
  const [dueStatus, setDueStatus] = useState<DueFilter>('all')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  const [customers, setCustomers] = useState<Customer[]>([])
  const [isExporting, setIsExporting] = useState(false)

  const [selectedInvoice, setSelectedInvoice] = useState<SalesInvoice | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [receiptInvoiceId, setReceiptInvoiceId] = useState<number | null>(null)
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false)

  useEffect(() => {
    masterDataService
      .getCustomers({ size: 200 })
      .then((pageData) => setCustomers(pageData.content))
      .catch(() => setCustomers([]))
  }, [])

  const filterParams = useMemo(() => ({
    customerId: customerId === '' ? undefined : customerId,
    invoiceFrom: invoiceFrom || undefined,
    invoiceTo: invoiceTo || undefined,
    dueFrom: dueFrom || undefined,
    dueTo: dueTo || undefined,
    paymentStatus: paymentStatus || undefined,
    dueStatus: dueStatus === 'all' ? undefined : dueStatus,
  }), [customerId, invoiceFrom, invoiceTo, dueFrom, dueTo, paymentStatus, dueStatus])

  const query = useCallback(
    () => reportsService.getCustomerOutstanding({
      ...filterParams,
      page,
      size: pageSize,
    }),
    [filterParams, page, pageSize],
  )
  const { report, isLoading, error, setError, load } = useReportQuery(query, 'Failed to load customer outstanding.')

  const currency = report?.currency || organization?.baseCurrency || 'INR'

  const maxCustomerValue = useMemo(() => {
    if (!report?.byCustomer.length) return 0
    return Math.max(...report.byCustomer.map((c) => c.outstandingAmount))
  }, [report])

  const openInvoice = async (row: CustomerOutstandingRow) => {
    try {
      const invoice = await financeService.getSalesInvoiceById(row.salesInvoiceId)
      setSelectedInvoice(invoice)
      setIsDetailsOpen(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to open sales invoice')
    }
  }

  const handleExport = async () => {
    setIsExporting(true)
    setError(null)
    try {
      await reportsService.exportCustomerOutstandingCsv(filterParams)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to export CSV')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <>
      <ReportPageLayout
        recordDetails={{
          open: isDetailsOpen && !!selectedInvoice,
          content: (
              <SalesInvoiceDetailsModal
                isOpen={isDetailsOpen}
                invoice={selectedInvoice}
                onClose={() => {
                  setIsDetailsOpen(false)
                  setSelectedInvoice(null)
                }}
                onRecordReceipt={(inv) => {
                  setIsDetailsOpen(false)
                  setSelectedInvoice(null)
                  setReceiptInvoiceId(inv.id)
                  setIsReceiptModalOpen(true)
                }}
              />
          ),
        }}
        categoryLabel="Finance"
        title="Customer Outstanding"
        description="Unpaid and partially paid sales invoices, with customer balances and collection urgency."
        onBack={onBack}
        onExport={() => void handleExport()}
        exportDisabled={
          isExporting || isLoading || !report || report.summary.outstandingInvoices === 0
        }
        filterCount={[customerId, invoiceFrom, invoiceTo, dueFrom, dueTo, paymentStatus, dueStatus !== 'all'].filter(Boolean).length}
        onClearFilters={() => {
          setCustomerId('')
          setInvoiceFrom('')
          setInvoiceTo('')
          setDueFrom('')
          setDueTo('')
          setPaymentStatus('')
          setDueStatus('all')
          setPage(0)
        }}
        error={error}
        isLoading={isLoading}
        resultCount={report?.invoices.totalElements}
        breakdown={
          report && report.byCustomer.length > 0 && (
            <section className="space-y-3 mb-5">
              <h2 className="text-sm font-semibold text-ink">Customer-wise outstanding</h2>
              <div className="space-y-4 py-1">
                {report.byCustomer.map((customer) => {
                  const pct =
                    maxCustomerValue > 0
                      ? Math.max(
                          4,
                          Math.round((customer.outstandingAmount / maxCustomerValue) * 100)
                        )
                      : 0
                  return (
                    <div key={customer.customerId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium text-ink">
                          {customer.customerName}
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-ink">
                          {formatMoney(customer.outstandingAmount, currency)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        }
        quickFilters={
          <FilterToolbar
            label="Due status"
            options={[
              { id: 'all', label: 'All' },
              { id: 'OVERDUE', label: 'Overdue' },
              { id: 'DUE_TODAY', label: 'Due Today' },
              { id: 'UPCOMING', label: 'Upcoming' },
              { id: 'NOT_SCHEDULED', label: 'Not Scheduled' },
            ]}
            value={dueStatus}
            onChange={(id) => {
              setDueStatus(id as DueFilter)
              setPage(0)
            }}
          />
        }
        filters={
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Select
                label="Customer"
                value={customerId === '' ? '' : customerId}
                onChange={(v) => {
                  setCustomerId(v ? Number(v) : '')
                  setPage(0)
                }}
                options={[
                  { value: '', label: 'All Customers' },
                  ...customers.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
              <Select
                label="Payment Status"
                value={paymentStatus}
                onChange={(v) => {
                  setPaymentStatus(v as PaymentFilter)
                  setPage(0)
                }}
                options={[
                  { value: '', label: 'All Outstanding' },
                  { value: 'UNPAID', label: 'Unpaid' },
                  { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
                ]}
              />
              <DateField
                label="Invoice From"
                value={invoiceFrom}
                onChange={(e) => {
                  setInvoiceFrom(e.target.value)
                  setPage(0)
                }}
              />
              <DateField
                label="Invoice To"
                value={invoiceTo}
                onChange={(e) => {
                  setInvoiceTo(e.target.value)
                  setPage(0)
                }}
              />
              <DateField
                label="Due From"
                value={dueFrom}
                onChange={(e) => {
                  setDueFrom(e.target.value)
                  setPage(0)
                }}
              />
              <DateField
                label="Due To"
                value={dueTo}
                onChange={(e) => {
                  setDueTo(e.target.value)
                  setPage(0)
                }}
              />
            </div>
          </div>
        }
        summary={
          report ? (
            <ReportSummaryCards
              items={[
                {
                  label: 'Total Receivable',
                  value: formatMoney(report.summary.totalReceivable, currency),
                },
                {
                  label: 'Overdue Amount',
                  value: formatMoney(report.summary.overdueAmount, currency),
                },
                {
                  label: 'Outstanding Invoices',
                  value: report.summary.outstandingInvoices,
                },
                {
                  label: 'Customers with Outstanding',
                  value: report.summary.customersWithOutstanding,
                },
              ]}
            />
          ) : null
        }
      >
        <section className="space-y-3">
          <h2 className="text-[15px] font-medium text-ink">Outstanding invoice details</h2>
          <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>Invoice / Customer</TH>
                  <TH data-detail-secondary>Invoice Date</TH>
                  <TH data-detail-secondary>Invoice Amount</TH>
                  <TH data-detail-secondary>Received</TH>
                  <TH>Outstanding</TH>
                  <TH>Due Date</TH>
                  <TH>Payment Status</TH>
                  <TH data-detail-secondary>Days Overdue</TH>
                </tr>
              </THead>
              <TBody>
                {isLoading && !report ? (
                  <TR>
                    <TD colSpan={8} className="py-14 text-center text-ink-subtle">
                      Loading customer outstanding...
                    </TD>
                  </TR>
                ) : !report || report.invoices.content.length === 0 ? (
                  <TR>
                    <TD colSpan={8} className="py-14 text-center text-ink-subtle">
                      No unpaid customer invoices found for this view.
                    </TD>
                  </TR>
                ) : (
                  report.invoices.content.map((row) => (
                    <TR
                      key={row.salesInvoiceId}
                      clickable
                      selected={isDetailsOpen && selectedInvoice?.id === row.salesInvoiceId}
                      aria-expanded={isDetailsOpen && selectedInvoice?.id === row.salesInvoiceId}
                      onClick={() => void openInvoice(row)}
                    >
                      <TD>
                        <div className="flex flex-wrap items-center gap-2">
                          <RefLink>{row.invoiceNumber}</RefLink>
                          {dueBadge(row.dueStatus)}
                        </div>
                        <div className="text-sm text-ink mt-0.5">{row.customerName}</div>
                      </TD>
                      <TD data-detail-secondary className="text-xs text-ink-subtle">
                        {formatDate(row.invoiceDate)}
                      </TD>
                      <TD data-detail-secondary className="tabular-nums text-xs tabular-nums">
                        {formatMoney(row.invoiceAmount, currency)}
                      </TD>
                      <TD data-detail-secondary className="tabular-nums text-xs tabular-nums">
                        {formatMoney(row.receivedAmount, currency)}
                      </TD>
                      <TD className="tabular-nums text-xs tabular-nums font-medium text-ink">
                        {formatMoney(row.outstandingAmount, currency)}
                      </TD>
                      <TD className="text-xs text-ink-subtle">
                        {formatDate(row.dueDate)}
                      </TD>
                      <TD>{paymentBadge(row.paymentStatus)}</TD>
                      <TD data-detail-secondary className="tabular-nums text-xs tabular-nums text-ink-subtle">
                        {row.daysOverdue != null ? row.daysOverdue : '—'}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
          </Table>
          {report && (
            <TablePagination
              page={page}
              totalPages={report.invoices.totalPages}
              totalElements={report.invoices.totalElements}
              count={report.invoices.content.length}
              itemLabel="invoices"
              pageSize={pageSize}
              onPageSizeChange={(sz) => {
                setPageSize(sz)
                setPage(0)
              }}
              onPageChange={setPage}
            />
          )}
        </section>
      </ReportPageLayout>


      <CreateCustomerReceiptModal
        isOpen={isReceiptModalOpen}
        onClose={() => {
          setIsReceiptModalOpen(false)
          setReceiptInvoiceId(null)
        }}
        onSuccess={() => {
          setIsReceiptModalOpen(false)
          setReceiptInvoiceId(null)
          load()
        }}
        preselectedInvoiceId={receiptInvoiceId}
      />
    </>
  )
}
