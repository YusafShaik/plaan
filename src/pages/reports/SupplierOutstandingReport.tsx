import { useCallback, useEffect, useMemo, useState } from 'react'
import { ReportPageLayout, ReportSummaryCards } from './ReportPageLayout'
import { useReportQuery } from './useReportQuery'
import { DateField } from '../../components/ui/DateField'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Table, THead, TBody, TR, TH, TD, RefLink, TablePagination } from '../../components/ui/Table'
import { PurchaseInvoiceDetailsModal } from '../finance/PurchaseInvoiceDetailsModal'
import { CreateSupplierPaymentModal } from '../finance/CreateSupplierPaymentModal'
import { masterDataService } from '../../services/masterDataService'
import { financeService } from '../../services/financeService'
import { reportsService } from '../../services/reportsService'
import { useAuth } from '../../hooks/useAuth'
import type { PurchaseInvoice } from '../../types/finance'
import type {
  DeliveryScheduleStatus,
  OutstandingPaymentStatusFilter,
  SupplierOutstandingRow,
} from '../../types/reports'
import type { Supplier } from '../../types/masterData'

export interface SupplierOutstandingReportProps {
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

function paymentBadge(status: SupplierOutstandingRow['paymentStatus']) {
  if (status === 'PARTIALLY_PAID') return <Badge variant="warning">Partially Paid</Badge>
  return <Badge variant="neutral">Unpaid</Badge>
}

export function SupplierOutstandingReport({ onBack }: SupplierOutstandingReportProps) {
  const { organization } = useAuth()
  const [supplierId, setSupplierId] = useState<number | ''>('')
  const [invoiceFrom, setInvoiceFrom] = useState('')
  const [invoiceTo, setInvoiceTo] = useState('')
  const [dueFrom, setDueFrom] = useState('')
  const [dueTo, setDueTo] = useState('')
  const [paymentStatus, setPaymentStatus] = useState<PaymentFilter>('')
  const [dueStatus, setDueStatus] = useState<DueFilter>('all')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [isExporting, setIsExporting] = useState(false)

  const [selectedInvoice, setSelectedInvoice] = useState<PurchaseInvoice | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [paymentInvoiceId, setPaymentInvoiceId] = useState<number | null>(null)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)

  useEffect(() => {
    masterDataService
      .getSuppliers({ size: 200 })
      .then((pageData) => setSuppliers(pageData.content))
      .catch(() => setSuppliers([]))
  }, [])

  const filterParams = useMemo(() => ({
    supplierId: supplierId === '' ? undefined : supplierId,
    invoiceFrom: invoiceFrom || undefined,
    invoiceTo: invoiceTo || undefined,
    dueFrom: dueFrom || undefined,
    dueTo: dueTo || undefined,
    paymentStatus: paymentStatus || undefined,
    dueStatus: dueStatus === 'all' ? undefined : dueStatus,
  }), [supplierId, invoiceFrom, invoiceTo, dueFrom, dueTo, paymentStatus, dueStatus])

  const query = useCallback(
    () => reportsService.getSupplierOutstanding({
      ...filterParams,
      page,
      size: pageSize,
    }),
    [filterParams, page, pageSize],
  )
  const { report, isLoading, error, setError, load } = useReportQuery(query, 'Failed to load supplier outstanding.')

  const currency = report?.currency || organization?.baseCurrency || 'INR'

  const maxSupplierValue = useMemo(() => {
    if (!report?.bySupplier.length) return 0
    return Math.max(...report.bySupplier.map((s) => s.outstandingAmount))
  }, [report])

  const openInvoice = async (row: SupplierOutstandingRow) => {
    try {
      const invoice = await financeService.getPurchaseInvoiceById(row.purchaseInvoiceId)
      setSelectedInvoice(invoice)
      setIsDetailsOpen(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to open purchase invoice')
    }
  }

  const handleExport = async () => {
    setIsExporting(true)
    setError(null)
    try {
      await reportsService.exportSupplierOutstandingCsv(filterParams)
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
              <PurchaseInvoiceDetailsModal
                isOpen={isDetailsOpen}
                invoice={selectedInvoice}
                onClose={() => {
                  setIsDetailsOpen(false)
                  setSelectedInvoice(null)
                }}
                onRecordPayment={(inv) => {
                  setIsDetailsOpen(false)
                  setSelectedInvoice(null)
                  setPaymentInvoiceId(inv.id)
                  setIsPaymentModalOpen(true)
                }}
              />
          ),
        }}
        categoryLabel="Finance"
        title="Supplier Outstanding"
        description="Unpaid and partially paid purchase invoices, with supplier balances and payment urgency."
        onBack={onBack}
        onExport={() => void handleExport()}
        exportDisabled={
          isExporting || isLoading || !report || report.summary.outstandingInvoices === 0
        }
        filterCount={[supplierId, invoiceFrom, invoiceTo, dueFrom, dueTo, paymentStatus, dueStatus !== 'all'].filter(Boolean).length}
        onClearFilters={() => {
          setSupplierId('')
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
          report && report.bySupplier.length > 0 && (
            <section className="space-y-3 mb-5">
              <h2 className="text-sm font-semibold text-ink">Supplier-wise outstanding</h2>
              <div className="space-y-4 py-1">
                {report.bySupplier.map((supplier) => {
                  const pct =
                    maxSupplierValue > 0
                      ? Math.max(4, Math.round((supplier.outstandingAmount / maxSupplierValue) * 100))
                      : 0
                  return (
                    <div key={supplier.supplierId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium text-ink">
                          {supplier.supplierName}
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-ink">
                          {formatMoney(supplier.outstandingAmount, currency)}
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
                label="Supplier"
                value={supplierId === '' ? '' : supplierId}
                onChange={(v) => {
                  setSupplierId(v ? Number(v) : '')
                  setPage(0)
                }}
                options={[
                  { value: '', label: 'All Suppliers' },
                  ...suppliers.map((s) => ({ value: s.id, label: s.name })),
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
                  label: 'Total Outstanding',
                  value: formatMoney(report.summary.totalOutstanding, currency),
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
                  label: 'Suppliers to Pay',
                  value: report.summary.suppliersToPay,
                },
              ]}
            />
          ) : null
        }
      >
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-ink">Outstanding invoice details</h2>
          <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>Invoice / Supplier</TH>
                  <TH data-detail-secondary>Invoice Date</TH>
                  <TH data-detail-secondary>Invoice Amount</TH>
                  <TH data-detail-secondary>Paid</TH>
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
                      Loading supplier outstanding...
                    </TD>
                  </TR>
                ) : !report || report.invoices.content.length === 0 ? (
                  <TR>
                    <TD colSpan={8} className="py-14 text-center text-ink-subtle">
                      No unpaid supplier invoices found for this view.
                    </TD>
                  </TR>
                ) : (
                  report.invoices.content.map((row) => (
                    <TR
                      key={row.purchaseInvoiceId}
                      clickable
                      selected={isDetailsOpen && selectedInvoice?.id === row.purchaseInvoiceId}
                      aria-expanded={isDetailsOpen && selectedInvoice?.id === row.purchaseInvoiceId}
                      onClick={() => void openInvoice(row)}
                    >
                      <TD>
                        <div className="flex flex-wrap items-center gap-2">
                          <RefLink>{row.invoiceNumber}</RefLink>
                          {dueBadge(row.dueStatus)}
                        </div>
                        <div className="text-sm text-ink mt-0.5">{row.supplierName}</div>
                        <div className="text-xs text-ref text-ink-subtle mt-0.5">
                          {row.supplierInvoiceNumber}
                        </div>
                      </TD>
                      <TD data-detail-secondary className="text-xs text-ink-subtle">
                        {formatDate(row.invoiceDate)}
                      </TD>
                      <TD data-detail-secondary className="tabular-nums text-xs tabular-nums">
                        {formatMoney(row.invoiceAmount, currency)}
                      </TD>
                      <TD data-detail-secondary className="tabular-nums text-xs tabular-nums">
                        {formatMoney(row.paidAmount, currency)}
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


      <CreateSupplierPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false)
          setPaymentInvoiceId(null)
        }}
        onSuccess={() => {
          setIsPaymentModalOpen(false)
          setPaymentInvoiceId(null)
          load()
        }}
        preselectedInvoiceId={paymentInvoiceId}
      />
    </>
  )
}
