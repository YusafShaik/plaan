import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Activity,
  ArrowRight,
  Ban,
  Calendar,
  Eye,
  Hash,
  Layers,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  RotateCcw,
  Warehouse,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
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
import { inventoryService } from '../../services/inventoryService'
import { confirmAction, toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import { CreateStockTransferModal } from './CreateStockTransferModal'
import { StockTransferDetailsModal } from './StockTransferDetailsModal'
import type { StockTransfer, StockTransferStatus } from '../../types/inventory'
import type { PageResponse } from '../../types/masterData'

const TRANSFER_STATUS_FILTERS: Array<{ id: StockTransferStatus | ''; label: string }> = [
  { id: '', label: 'All' },
  { id: 'POSTED', label: 'Posted' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

const STATUS_BADGE: Record<StockTransferStatus, { variant: BadgeVariant; label: string }> = {
  POSTED: { variant: 'success', label: 'Posted' },
  DRAFT: { variant: 'warning', label: 'Draft' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface StockTransfersPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  preselect?: { itemId?: number; warehouseId?: number } | null
}

export function StockTransfersPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  preselect = null,
}: StockTransfersPageProps = {}) {
  const [transfers, setTransfers] = useState<StockTransfer[]>([])
  const [pageData, setPageData] = useState<PageResponse<StockTransfer> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StockTransferStatus | ''>('')
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateModalOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateModalOpen = setControlledModalOpen || setInternalModalOpen
  const [editingDraft, setEditingDraft] = useState<StockTransfer | null>(null)
  const [selectedTransfer, setSelectedTransfer] = useState<StockTransfer | null>(null)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)

  const menuContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const loadTransfers = useCallback(
    (page = 0) => {
      inventoryService
        .getStockTransfers({
          search: search.trim() || undefined,
          status: statusFilter ? statusFilter : undefined,
          page,
          size: pageSize,
          sortBy: 'createdAt',
          direction: 'desc',
        })
        .then((res) => {
          setError(null)
          setTransfers(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load stock transfers.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      loadTransfers(0)
    }, 0)
    return () => clearTimeout(timer)
  }, [loadTransfers])

  const handlePostTransfer = async (id: number) => {
    try {
      await inventoryService.postStockTransfer(id)
      loadTransfers(currentPage)
      setIsDetailsModalOpen(false)
      setSelectedTransfer(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to post transfer')
    }
  }

  const handleCancelTransfer = async (id: number) => {
    const ok = await confirmAction({
      title: 'Cancel draft stock transfer?',
      description: 'This draft stock transfer will be marked as cancelled.',
      confirmLabel: 'Cancel transfer',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await inventoryService.cancelStockTransfer(id)
      loadTransfers(currentPage)
      setIsDetailsModalOpen(false)
      setSelectedTransfer(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel transfer')
    }
  }

  const hasActiveFilters = Boolean(search.trim() || statusFilter)
  const clearAllFilters = () => {
    setSearch('')
    setStatusFilter('')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search transfers..."
        />

        <div
          className="inline-flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Filter by status"
        >
          {TRANSFER_STATUS_FILTERS.map((opt) => {
            const active = statusFilter === opt.id
            return (
              <button
                key={opt.id || 'all'}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={cn(
                  'h-8 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border',
                  active
                    ? 'bg-surface-3 border-hairline-strong text-ink'
                    : 'border-hairline bg-surface-1 text-ink-subtle hover:text-ink hover:bg-surface-2'
                )}
              >
                {opt.label}
              </button>
            )
          })}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="inline-flex items-center gap-1 text-xs text-ink-subtle hover:text-ink underline underline-offset-4 cursor-pointer px-1"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      <div className="w-full" ref={menuContainerRef}>
        {isLoading && transfers.length === 0 ? (
          <div className="py-20 text-center rounded-lg border border-hairline bg-surface-1">
            <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="mt-3 text-xs text-ink-subtle">Loading stock transfers...</p>
          </div>
        ) : error ? (
          <div className="py-16 text-center rounded-lg border border-hairline bg-surface-1">
            <p className="text-sm font-medium text-destructive">{error}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => loadTransfers(0)}
              className="mt-3"
            >
              Retry
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <SummaryStrip
              variant="cards"
              items={[
                {
                  label: 'Total transfers',
                  value: pageData?.totalElements ?? transfers.length,
                  hint: `${transfers.length} shown on page`,
                },
                {
                  label: 'Posted',
                  value: transfers.filter((t) => t.status === 'POSTED').length,
                  hint: 'Stock moved',
                  tone: 'success',
                },
                {
                  label: 'Drafts',
                  value: transfers.filter((t) => t.status === 'DRAFT').length,
                  hint: 'Awaiting posting',
                  tone: transfers.some((t) => t.status === 'DRAFT') ? 'warning' : 'default',
                },
                {
                  label: 'Units moved',
                  value: formatQuantity(
                    transfers.reduce((s, t) => s + Number(t.totalQuantity || 0), 0)
                  ),
                  hint: 'Current page total',
                  tone: 'info',
                },
              ]}
            />
            <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
              <Table className="border-0 rounded-none overflow-visible" tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-[4%] text-center">#</TH>
                  <TH icon={<Hash />} className="w-[12%]">Reference</TH>
                  <TH icon={<Warehouse />} className="w-[18%]">From</TH>
                  <TH icon={<Warehouse />} className="w-[18%]">To</TH>
                  <TH icon={<Calendar />} className="w-[11%]">Date</TH>
                  <TH icon={<Layers />} className="w-[11%] text-right">Items / Qty</TH>
                  <TH icon={<Activity />} className="w-[12%] pl-6">Status</TH>
                  <TH className="w-[14%] px-3 text-right">Actions</TH>
                </tr>
              </THead>
              <TBody>
                {transfers.length === 0 ? (
                  <TR>
                    <TD colSpan={8} className="p-0">
                      <TableEmptyState
                        icon={<ArrowRight className="h-5 w-5" />}
                        title="No stock transfers found"
                        description={
                          hasActiveFilters
                            ? 'No stock transfers match your current search or status filter.'
                            : 'Move inventory between warehouses using "+ New transfer" above. Organization stock totals stay unchanged.'
                        }
                        action={
                          hasActiveFilters ? (
                            <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reset filters
                            </Button>
                          ) : undefined
                        }
                      />
                    </TD>
                  </TR>
                ) : (
                  transfers.map((t, idx) => {
                    const badge = STATUS_BADGE[t.status] ?? {
                      variant: 'neutral',
                      label: t.status,
                    }

                    return (
                      <TR
                        key={t.id}
                        clickable
                        onClick={() => {
                          setOpenMenuId(null)
                          if (t.status === 'DRAFT') {
                            setEditingDraft(t)
                            setIsCreateModalOpen(true)
                          } else {
                            setSelectedTransfer(t)
                            setIsDetailsModalOpen(true)
                          }
                        }}
                      >
                        <TD className="text-center font-mono text-xs text-ink-tertiary">
                          {currentPage * pageSize + idx + 1}
                        </TD>

                        <TD>
                          <span className="text-ref-link">{t.transferNumber}</span>
                        </TD>

                        <TD>
                          <p className="truncate">
                            <span className="font-medium text-ink">{t.fromWarehouseName}</span>
                            <span className="ml-1.5 text-xs font-mono text-ink-subtle">
                              {t.fromWarehouseCode}
                            </span>
                          </p>
                        </TD>

                        <TD>
                          <p className="truncate">
                            <span className="font-medium text-ink">{t.toWarehouseName}</span>
                            <span className="ml-1.5 text-xs font-mono text-ink-subtle">
                              {t.toWarehouseCode}
                            </span>
                          </p>
                        </TD>

                        <TD className="tabular-nums text-ink-subtle font-normal whitespace-nowrap">
                          {formatShortDate(t.transferDate)}
                        </TD>

                        <TD className="text-right tabular-nums whitespace-nowrap">
                          <span className="font-medium text-ink">{t.totalItems}</span>
                          <span className="text-xs text-ink-subtle ml-1">
                            ({formatQuantity(t.totalQuantity)})
                          </span>
                        </TD>

                        <TD className="pl-6">
                          <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                        </TD>

                        <TD className="px-3 text-right whitespace-nowrap">
                          <div
                            className="relative inline-flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {t.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => handlePostTransfer(t.id)}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-hairline bg-surface-1 px-2 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                                title="Post transfer"
                              >
                                <PackageCheck className="h-3 w-3 text-ink-subtle" />
                                Post
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuId((prev) => (prev === t.id ? null : t.id))
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer transition-colors"
                              aria-label="More transfer actions"
                              aria-expanded={openMenuId === t.id}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>

                            {openMenuId === t.id && (
                              <div className="absolute right-0 top-full z-40 mt-1 w-40 rounded-lg border border-hairline-strong bg-surface-4 py-1 shadow-panel text-left">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    setSelectedTransfer(t)
                                    setIsDetailsModalOpen(true)
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                                  View details
                                </button>
                                {t.status === 'DRAFT' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null)
                                        setEditingDraft(t)
                                        setIsCreateModalOpen(true)
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                    >
                                      <Pencil className="h-3.5 w-3.5 text-ink-subtle" />
                                      Edit draft
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null)
                                        handleCancelTransfer(t.id)
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                    >
                                      <Ban className="h-3.5 w-3.5" />
                                      Cancel draft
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
              {transfers.length > 0 && (
                <TFoot>
                  <tr>
                    <td colSpan={5} className="text-ink-subtle">
                      Page summary · {transfers.length} {transfers.length === 1 ? 'transfer' : 'transfers'}
                    </td>
                    <td className="text-right tabular-nums font-medium text-ink">
                      {formatQuantity(
                        transfers.reduce((s, t) => s + Number(t.totalQuantity || 0), 0)
                      )}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </TFoot>
              )}
            </Table>

            {pageData && (
              <TablePagination
                page={currentPage}
                totalPages={pageData.totalPages}
                totalElements={pageData.totalElements}
                count={transfers.length}
                itemLabel="transfers"
                pageSize={pageSize}
                onPageSizeChange={(sz) => {
                  setPageSize(sz)
                  setCurrentPage(0)
                }}
                onPageChange={loadTransfers}
              />
            )}
            </div>
          </div>
        )}
      </div>

      <CreateStockTransferModal
        isOpen={isCreateModalOpen}
        initialDraft={editingDraft}
        initialPreselect={preselect}
        onClose={() => {
          setIsCreateModalOpen(false)
          setEditingDraft(null)
        }}
        onSuccess={() => {
          loadTransfers(currentPage)
        }}
      />

      <StockTransferDetailsModal
        isOpen={isDetailsModalOpen}
        transfer={selectedTransfer}
        onClose={() => {
          setIsDetailsModalOpen(false)
          setSelectedTransfer(null)
        }}
        onPost={handlePostTransfer}
        onCancel={handleCancelTransfer}
      />
    </div>
  )
}
