import { useCallback, useEffect, useState } from 'react'
import { Download, FileSpreadsheet, Plus, RotateCcw } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SearchInput } from '../../components/ui/Input'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  TableDetailLayout,
  TBody,
  TD,
  TH,
  THead,
  TR,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
import { salesService } from '../../services/salesService'
import type { PageResponse } from '../../types/masterData'
import type { Quotation, QuotationStatus, QuotationSummary } from '../../types/sales'
import { CreateQuotationModal } from './CreateQuotationModal'
import { QuotationDetailsModal } from './QuotationDetailsModal'

const STATUS_OPTIONS = [
  { id: '', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'SENT', label: 'Sent' },
  { id: 'ACCEPTED', label: 'Accepted' },
  { id: 'REVISED', label: 'Revised' },
  { id: 'CONVERTED', label: 'Converted' },
  { id: 'REJECTED', label: 'Rejected' },
]

const STATUS_VARIANT: Record<
  QuotationStatus,
  'neutral' | 'info' | 'warning' | 'success' | 'destructive'
> = {
  DRAFT: 'neutral',
  SENT: 'info',
  REVISED: 'warning',
  ACCEPTED: 'success',
  REJECTED: 'destructive',
  EXPIRED: 'neutral',
  CONVERTED: 'success',
}

export interface QuotationsPageProps {
  isModalOpen: boolean
  setIsModalOpen: (open: boolean) => void
  onOpenConvertedOrder?: (salesOrderId: number) => void
}

export function QuotationsPage({
  isModalOpen,
  setIsModalOpen,
  onOpenConvertedOrder,
}: QuotationsPageProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const [quotes, setQuotes] = useState<Quotation[]>([])
  const [summary, setSummary] = useState<QuotationSummary | null>(null)
  const [pageData, setPageData] = useState<PageResponse<Quotation> | null>(null)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<QuotationStatus | ''>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [quoteToEdit, setQuoteToEdit] = useState<Quotation | null>(null)
  const [selectedQuote, setSelectedQuote] = useState<Quotation | null>(null)

  const loadData = useCallback(
    async (p = page) => {
      setIsLoading(true)
      setError(null)
      try {
        const [res, sum] = await Promise.all([
          salesService.getQuotations({
            search: search.trim() || undefined,
            status: statusFilter || undefined,
            page: p,
            size: pageSize,
          }),
          salesService.getQuotationSummary(),
        ])
        setQuotes(res.content)
        setPageData(res)
        setPage(res.page)
        setSummary(sum)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load quotations.')
      } finally {
        setIsLoading(false)
      }
    },
    [search, statusFilter, page, pageSize]
  )

  useEffect(() => {
    const t = setTimeout(() => void loadData(0), search.trim() ? 200 : 0)
    return () => clearTimeout(t)
  }, [search, statusFilter, pageSize]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search quotations..."
            className="w-64 sm:w-72"
          />
          <FilterToolbar
            label="Status"
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as QuotationStatus | '')}
          />
          {(search || statusFilter) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('')
                setStatusFilter('')
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {summary && (
        <SummaryStrip
          items={[
            { label: 'Total quotations', value: summary.totalQuotations },
            { label: 'Open / sent', value: summary.draftCount + summary.sentCount },
            { label: 'Accepted', value: summary.acceptedCount, tone: 'success' },
            { label: 'Pipeline value', value: formatMoney(summary.openPipelineValue, currency) },
          ]}
        />
      )}

      {isLoading && quotes.length === 0 ? (
        <PanelLoading message="Loading quotations..." />
      ) : error ? (
        <PanelError message={error} onRetry={() => void loadData(0)} />
      ) : (
        <div>
          <TableDetailLayout
            open={selectedQuote != null}
            detail={
              <QuotationDetailsModal
                isOpen={selectedQuote != null}
                quotation={selectedQuote}
                onClose={() => setSelectedQuote(null)}
                onEdit={(q) => setQuoteToEdit(q)}
                onUpdated={(next) => {
                  void loadData(page)
                  setSelectedQuote(next ?? null)
                }}
                onConverted={onOpenConvertedOrder}
              />
            }
          >
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>Quote #</TH>
                  <TH>Customer</TH>
                  <TH data-detail-secondary>Quote date</TH>
                  <TH data-detail-secondary>Valid until</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Total</TH>
                  <TH className="text-right" aria-label="Actions" />
                </tr>
              </THead>
              <TBody>
                {quotes.length === 0 ? (
                  <TR className="hover:bg-transparent">
                    <TD colSpan={7} className="p-0">
                      <TableEmptyState
                        icon={<FileSpreadsheet className="h-5 w-5" />}
                        title="No quotations yet"
                        description="Create multi-revision commercial quotes with line-level GST and convert accepted offers into Sales Orders."
                        action={
                          <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)}>
                            <Plus className="h-3.5 w-3.5" />
                            New quotation
                          </Button>
                        }
                      />
                    </TD>
                  </TR>
                ) : (
                  quotes.map((q) => (
                    <TR key={q.id} clickable selected={selectedQuote?.id === q.id} aria-expanded={selectedQuote?.id === q.id} onClick={() => setSelectedQuote(q)}>
                      <TD className="whitespace-nowrap">
                        <span className="font-medium text-ref-link tabular-nums">
                          {q.quoteNumber}
                        </span>
                        <Badge variant="neutral" size="sm" className="ml-2">
                          Rev {q.revisionNumber}
                        </Badge>
                      </TD>
                      <TD>
                        <p className="font-medium text-ink truncate">{q.customerName}</p>
                        <p className="text-xs text-ink-tertiary">{q.customerCode}</p>
                      </TD>
                      <TD data-detail-secondary className="tabular-nums text-ink-subtle">
                        {formatShortDate(q.quoteDate)}
                      </TD>
                      <TD data-detail-secondary className="tabular-nums text-ink-subtle">
                        {q.validUntil ? formatShortDate(q.validUntil) : '—'}
                      </TD>
                      <TD>
                        <Badge variant={STATUS_VARIANT[q.status]} size="sm">
                          {q.status}
                        </Badge>
                      </TD>
                      <TD className="text-right tabular-nums font-medium text-ink">
                        {formatMoney(q.totalAmount, q.currency || currency)}
                      </TD>
                      <TD className="text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() =>
                            void salesService.downloadQuotationPdf(
                              q.id,
                              q.quoteNumber,
                              q.revisionNumber
                            )
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-tertiary hover:bg-surface-2 hover:text-ink cursor-pointer"
                          title="Download PDF"
                          aria-label="Download PDF"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
            {pageData && (
              <TablePagination
                page={page}
                totalPages={pageData.totalPages}
                totalElements={pageData.totalElements}
                count={quotes.length}
                itemLabel="quotations"
                pageSize={pageSize}
                onPageSizeChange={setPageSize}
                onPageChange={(p) => void loadData(p)}
              />
            )}
          </TableDetailLayout>
        </div>
      )}

      <CreateQuotationModal
        isOpen={isModalOpen || quoteToEdit != null}
        quoteToEdit={quoteToEdit}
        onClose={() => {
          setIsModalOpen(false)
          setQuoteToEdit(null)
        }}
        onSuccess={() => void loadData(0)}
      />

    </div>
  )
}
