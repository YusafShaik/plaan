import { useState, useEffect, useCallback } from 'react'
import {
  ArrowRight,
  PackageCheck,
  Pencil,
  RotateCcw,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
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
import { inventoryService } from '../../services/inventoryService'
import { confirmAction, toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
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

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateModalOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateModalOpen = setControlledModalOpen || setInternalModalOpen
  const [editingDraft, setEditingDraft] = useState<StockTransfer | null>(null)
  const [selectedTransfer, setSelectedTransfer] = useState<StockTransfer | null>(null)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)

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
          className="w-64 sm:w-72"
        />

        <FilterToolbar
          label="Status"
          options={TRANSFER_STATUS_FILTERS}
          value={statusFilter}
          onChange={(id) => setStatusFilter(id as StockTransferStatus | '')}
        />

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearAllFilters}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      <div className="w-full">
        {isLoading && transfers.length === 0 ? (
          <PanelLoading message="Loading stock transfers..." />
        ) : error ? (
          <PanelError message={error} onRetry={() => loadTransfers(0)} />
        ) : (
          <div className="space-y-5">
            <SummaryStrip
              items={[
                {
                  label: 'Total transfers',
                  value: pageData?.totalElements ?? transfers.length,
                  hint: `${transfers.length} shown on page`,
                  info: 'Total inter-warehouse transfers matching your current filters.',
                },
                {
                  label: 'Posted (page)',
                  value: transfers.filter((t) => t.status === 'POSTED').length,
                  hint: 'Stock moved',
                  info: 'Posted transfers on this page where inventory moved between warehouses.',
                  tone: 'success',
                },
                {
                  label: 'Drafts (page)',
                  value: transfers.filter((t) => t.status === 'DRAFT').length,
                  hint: 'Not yet posted',
                  info: 'Draft transfers on this page awaiting posting.',
                  tone: transfers.some((t) => t.status === 'DRAFT') ? 'warning' : 'default',
                },
                {
                  label: 'Units moved (page)',
                  value: formatQuantity(
                    transfers.reduce((s, t) => s + Number(t.totalQuantity || 0), 0)
                  ),
                  hint: 'Sum on this page',
                  info: 'Total units transferred across records visible on this page.',
                  tone: 'info',
                },
              ]}
            />
            <TableDetailLayout
              open={isDetailsModalOpen && !!selectedTransfer}
              detail={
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
              }
            >
              <Table variant="list" bare tableClassName="table-fixed md:table-auto">
                <THead>
                  <tr>
                    <TH className="max-md:px-2 md:w-[15%]">
                      <span className="md:hidden">Transfer</span>
                      <span className="hidden md:inline">Reference</span>
                    </TH>
                    <TH className="hidden w-[23%] md:table-cell">From</TH>
                    <TH className="hidden w-[23%] md:table-cell">To</TH>
                    <TH data-detail-secondary className="hidden w-[13%] md:table-cell">Date</TH>
                    <TH data-detail-secondary className="hidden w-[11%] text-right md:table-cell">Items</TH>
                    <TH className="w-[34%] text-right max-md:px-1 md:w-[15%]">
                      <span className="md:hidden">Quantity and status</span>
                      <span className="hidden md:inline">Status</span>
                    </TH>
                    <TH className="w-11 text-right md:w-[1%]" aria-label="Actions" />
                  </tr>
                </THead>
                <TBody>
                  {transfers.length === 0 ? (
                    <TR className="hover:bg-transparent">
                      <TD colSpan={7} className="p-0">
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
                    transfers.map((t) => {
                      const badge = STATUS_BADGE[t.status] ?? {
                        variant: 'neutral',
                        label: t.status,
                      }

                      return (
                        <TR
                          key={t.id}
                          clickable
                          selected={isDetailsModalOpen && selectedTransfer?.id === t.id}
                          aria-expanded={isDetailsModalOpen && selectedTransfer?.id === t.id}
                          onClick={() => {
                            if (t.status === 'DRAFT') {
                              setEditingDraft(t)
                              setIsCreateModalOpen(true)
                            } else {
                              setSelectedTransfer(t)
                              setIsDetailsModalOpen(true)
                            }
                          }}
                        >
                          <TD className="max-md:px-2 md:whitespace-nowrap">
                            <span className="text-ref-link">{t.transferNumber}</span>
                            <div className="mt-1 space-y-0.5 text-xs leading-snug wrap-anywhere md:hidden">
                              <p className="text-ink-subtle">From {t.fromWarehouseName}</p>
                              <p className="font-medium text-ink">To {t.toWarehouseName}</p>
                            </div>
                          </TD>

                          <TD className="hidden md:table-cell">
                            <p className="truncate">
                              <span className="font-medium text-ink">{t.fromWarehouseName}</span>
                              <span className="ml-1.5 text-xs tabular-nums text-ink-tertiary">
                                {t.fromWarehouseCode}
                              </span>
                            </p>
                          </TD>

                          <TD className="hidden md:table-cell">
                            <p className="truncate">
                              <span className="font-medium text-ink">{t.toWarehouseName}</span>
                              <span className="ml-1.5 text-xs tabular-nums text-ink-tertiary">
                                {t.toWarehouseCode}
                              </span>
                            </p>
                          </TD>

                          <TD data-detail-secondary className="hidden tabular-nums text-ink-subtle font-normal whitespace-nowrap md:table-cell">
                            {formatShortDate(t.transferDate)}
                          </TD>

                          <TD data-detail-secondary className="hidden text-right tabular-nums whitespace-nowrap md:table-cell">
                            <span className="font-medium text-ink">{t.totalItems}</span>
                            <span className="text-xs text-ink-subtle ml-1">
                              ({formatQuantity(t.totalQuantity)})
                            </span>
                          </TD>

                          <TD className="text-right max-md:px-1 md:whitespace-nowrap">
                            <p className="mb-1 font-medium tabular-nums wrap-anywhere md:hidden">
                              {formatQuantity(t.totalQuantity)} {t.totalQuantity === 1 ? 'unit' : 'units'}
                            </p>
                            <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                          </TD>

                          <TD className="whitespace-nowrap text-right max-md:px-0 md:w-[1%]">
                            <RowActions className="max-md:flex-col max-md:opacity-100!">
                              {t.status === 'DRAFT' && (
                                <>
                                  <RowActionButton
                                    label="Post transfer"
                                    icon={<PackageCheck />}
                                    tone="primary"
                                    onClick={() => handlePostTransfer(t.id)}
                                  />
                                  <RowActionButton
                                    label="Edit draft"
                                    icon={<Pencil />}
                                    onClick={() => {
                                      setEditingDraft(t)
                                      setIsCreateModalOpen(true)
                                    }}
                                  />
                                </>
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
            </TableDetailLayout>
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

    </div>
  )
}
