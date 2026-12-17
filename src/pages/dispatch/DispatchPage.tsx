import { useState, useEffect, useCallback } from 'react'
import {
  CheckCircle2,
  Download,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Truck,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { ListPageShell } from '../../components/ui/ListPageShell'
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
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { consumeNavIntent } from '../../lib/navigate'
import { useCreateHotkey, useTableCursor } from '../../hooks/useWorkspaceHotkeys'
import { dispatchService } from '../../services/dispatchService'
import { CreateDispatchModal } from './CreateDispatchModal'
import { DispatchDetailsModal } from './DispatchDetailsModal'
import { confirmAction, toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import type { DispatchOrder, DispatchOrderStatus } from '../../types/dispatch'

const STATUS_FILTERS: { id: string; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'POSTED', label: 'Posted' },
]

export function DispatchPage() {
  const [intent] = useState(() => consumeNavIntent('dispatch'))
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<DispatchOrderStatus | ''>('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  const [dispatches, setDispatches] = useState<DispatchOrder[]>([])
  const [totalElements, setTotalElements] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)
  const [processingId, setProcessingId] = useState<number | null>(null)

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(
    () => intent?.action === 'create'
  )
  const [selectedDispatch, setSelectedDispatch] = useState<DispatchOrder | null>(null)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)
  const [editingDispatch, setEditingDispatch] = useState<DispatchOrder | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(0)
    }, 200)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    if (openMenuId === null) return
    const handleOutside = () => setOpenMenuId(null)
    window.addEventListener('click', handleOutside)
    return () => window.removeEventListener('click', handleOutside)
  }, [openMenuId])

  const fetchDispatches = useCallback(async () => {
    setError(null)
    try {
      const res = await dispatchService.getDispatchOrders({
        search: debouncedSearch.trim() || undefined,
        status: statusFilter || undefined,
        page,
        size: pageSize,
        sortBy: 'createdAt',
        direction: 'desc',
      })
      setDispatches(res.content)
      setTotalElements(res.totalElements)
      setTotalPages(res.totalPages)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load dispatch orders.')
    } finally {
      setIsLoading(false)
    }
  }, [debouncedSearch, statusFilter, page, pageSize])

  useEffect(() => {
    Promise.resolve().then(() => {
      fetchDispatches()
    })
  }, [fetchDispatches])

  const handleRowClick = (d: DispatchOrder) => {
    setOpenMenuId(null)
    setSelectedDispatch(d)
    setIsDetailsModalOpen(true)
  }

  const handleEditDispatch = (d: DispatchOrder) => {
    setOpenMenuId(null)
    setEditingDispatch(d)
    setIsCreateModalOpen(true)
  }

  const handlePostDispatch = async (d: DispatchOrder) => {
    setOpenMenuId(null)
    setProcessingId(d.id)
    try {
      await dispatchService.postDispatchOrder(d.id)
      toast.success(`Dispatch ${d.dispatchNumber} posted`)
      fetchDispatches()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to post dispatch.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleDeleteDispatch = async (d: DispatchOrder) => {
    setOpenMenuId(null)
    const ok = await confirmAction({
      title: `Delete draft dispatch ${d.dispatchNumber}?`,
      description: 'This draft dispatch order will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    setProcessingId(d.id)
    try {
      await dispatchService.deleteDispatchOrder(d.id)
      toast.success(`Draft dispatch ${d.dispatchNumber} deleted`)
      fetchDispatches()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete draft dispatch.')
    } finally {
      setProcessingId(null)
    }
  }

  useCreateHotkey(() => {
    setEditingDispatch(null)
    setIsCreateModalOpen(true)
  })

  const { cursorIndex } = useTableCursor(
    dispatches,
    handleRowClick,
    isCreateModalOpen || isDetailsModalOpen
  )

  const hasFilters = Boolean(search || statusFilter)

  const clearFilters = () => {
    setSearch('')
    setDebouncedSearch('')
    setStatusFilter('')
    setPage(0)
  }

  return (
    <ContentCanvas className="pt-1">
      <ListPageShell
        title="Dispatch"
        description="Outbound shipments against sales orders."
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setEditingDispatch(null)
              setIsCreateModalOpen(true)
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            New dispatch
          </Button>
        }
        toolbar={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search dispatch orders..."
              className="w-64 sm:w-72"
            />
            <FilterToolbar
              label="Status"
              options={STATUS_FILTERS}
              value={statusFilter}
              onChange={(id) => {
                setStatusFilter(id as DispatchOrderStatus | '')
                setPage(0)
              }}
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
                  label: 'Total dispatches',
                  value: totalElements,
                  hint: `${dispatches.length} shown on page`,
                  info: 'Total dispatch orders matching your current filters.',
                },
                {
                  label: 'Posted (page)',
                  value: dispatches.filter((d) => d.status === 'POSTED').length,
                  tone: 'success',
                  hint: 'Inventory deducted',
                  info: 'Dispatches on this page that have been posted and deducted from stock.',
                },
                {
                  label: 'Drafts (page)',
                  value: dispatches.filter((d) => d.status === 'DRAFT').length,
                  hint: 'Not yet shipped',
                  info: 'Draft dispatches on this page awaiting posting/release.',
                },
                {
                  label: 'Units dispatched (page)',
                  value: formatQuantity(
                    dispatches.reduce((sum, d) => sum + (d.totalQuantityDispatched ?? 0), 0)
                  ),
                  tone: 'info',
                  hint: 'Sum on this page',
                  info: 'Total dispatched units across dispatch slips visible on this page.',
                },
              ]}
            />
          ) : null
        }
      >
        {error && <Alert variant="destructive">{error}</Alert>}

        <Table variant="list" bare className="overflow-visible">
          <THead>
            <tr>
              <TH className="w-[14%]">Dispatch no.</TH>
              <TH className="w-[13%]">Sales order</TH>
              <TH className="w-[24%]">Customer &amp; store</TH>
              <TH className="w-[16%]">Carrier / vehicle</TH>
              <TH className="w-[11%]">Date</TH>
              <TH className="w-[9%] text-right">Qty</TH>
              <TH className="w-[9%]">Status</TH>
              <TH className="w-[10%] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading && dispatches.length === 0 ? (
              <TR>
                <TD colSpan={8} className="py-16 text-center text-ink-subtle">
                  <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
                  Loading dispatch orders...
                </TD>
              </TR>
            ) : dispatches.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={8} className="p-0">
                  <TableEmptyState
                    icon={<Truck className="h-5 w-5" />}
                    title="No dispatch orders found"
                    description={
                      hasFilters
                        ? 'No dispatch orders match your current search or status filter.'
                        : 'Create an outbound shipment against a confirmed sales order.'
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
                            setEditingDispatch(null)
                            setIsCreateModalOpen(true)
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          New dispatch
                        </Button>
                      )
                    }
                  />
                </TD>
              </TR>
            ) : (
              dispatches.map((d, idx) => {
                const isBusy = processingId === d.id
                const carrierHint = [d.transporterName, d.vehicleNumber].filter(Boolean).join(' · ') || '—'

                return (
                  <TR
                    key={d.id}
                    onClick={() => handleRowClick(d)}
                    clickable
                    className={
                      cursorIndex === idx
                        ? 'bg-surface-2 ring-1 ring-inset ring-primary/40'
                        : undefined
                    }
                  >
                    <TD className="whitespace-nowrap">
                      <span className="text-ref-link">{d.dispatchNumber}</span>
                    </TD>

                    <TD className="whitespace-nowrap">
                      <span className="text-ref text-ink">{d.salesOrderNumber}</span>
                    </TD>

                    <TD>
                      <div className="min-w-0">
                        <span className="block font-medium text-ink truncate">
                          {d.customerName}
                        </span>
                        <span className="block text-xs text-ink-tertiary truncate">
                          {d.dispatchWarehouseName}
                        </span>
                      </div>
                    </TD>

                    <TD className="text-xs text-ink-subtle truncate">{carrierHint}</TD>

                    <TD className="text-ink-subtle tabular-nums">
                      {formatShortDate(d.dispatchDate)}
                    </TD>

                    <TD className="text-right tabular-nums font-medium">
                      {formatQuantity(d.totalQuantityDispatched)}
                    </TD>

                    <TD>
                      {d.status === 'POSTED' ? (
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
                        {d.status === 'DRAFT' ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handlePostDispatch(d)}
                          >
                            {isBusy ? '...' : 'Post'}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => handleRowClick(d)}
                          >
                            View
                          </Button>
                        )}

                        <button
                          type="button"
                          onClick={() => setOpenMenuId(openMenuId === d.id ? null : d.id)}
                          aria-label="Dispatch actions"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-ink-subtle hover:border-hairline hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {openMenuId === d.id && (
                          <div className="absolute right-0 top-9 z-40 w-44 rounded-lg border border-hairline-strong bg-surface-4 shadow-panel py-1 text-left">
                            <button
                              type="button"
                              onClick={() => handleRowClick(d)}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                              View details
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                void dispatchService
                                  .downloadDispatchOrderPdf(d.id, d.dispatchNumber)
                                  .catch((err: unknown) =>
                                    toast.error(
                                      err instanceof Error ? err.message : 'Failed to download PDF.'
                                    )
                                  )
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5 text-ink-subtle" />
                              Download Challan PDF
                            </button>

                            {d.status === 'DRAFT' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleEditDispatch(d)}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5 text-ink-subtle" />
                                  Edit draft
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handlePostDispatch(d)}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-ink-subtle" />
                                  Post dispatch
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteDispatch(d)}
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

        <TablePagination
          page={page}
          totalPages={totalPages}
          totalElements={totalElements}
          count={dispatches.length}
          itemLabel="dispatches"
          pageSize={pageSize}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize)
            setPage(0)
          }}
          onPageChange={setPage}
        />

      <CreateDispatchModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false)
          setEditingDispatch(null)
        }}
        onSuccess={() => {
          fetchDispatches()
        }}
        editingDispatch={editingDispatch}
      />

      <DispatchDetailsModal
        isOpen={isDetailsModalOpen}
        dispatch={selectedDispatch}
        onClose={() => {
          setIsDetailsModalOpen(false)
          setSelectedDispatch(null)
        }}
        onEdit={(d) => {
          setIsDetailsModalOpen(false)
          handleEditDispatch(d)
        }}
        onDispatchUpdated={() => {
          fetchDispatches()
        }}
      />
      </ListPageShell>
    </ContentCanvas>
  )
}
