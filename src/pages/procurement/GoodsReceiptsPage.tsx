import { useEffect, useState, useCallback, useRef } from 'react'
import {
  Activity,
  Building2,
  Calendar,
  FileText,
  Hash,
  Layers,
  PackageCheck,
  Download,
  RotateCcw,
  Plus,
  Send,
  Ban,
  Eye,
  MoreHorizontal,
  History,
  Warehouse,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { PageHeader } from '../../components/ui/PageHeader'
import { FilterChips } from '../../components/ui/FilterChips'
import { ActionMenu, PanelError, PanelLoading } from '../../components/ui/Panel'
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
import { CreateGoodsReceiptModal } from './CreateGoodsReceiptModal'
import { GoodsReceiptDetailsModal } from './GoodsReceiptDetailsModal'
import { procurementService } from '../../services/procurementService'
import { confirmAction, toast } from '../../lib/feedback'
import { downloadCsv, fetchAllForExport } from '../../lib/export'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import type { PageResponse } from '../../types/masterData'
import type {
  GoodsReceipt,
  GoodsReceiptSummary,
  GoodsReceiptStatus,
  StockMovement,
} from '../../types/procurement'

const GRN_STATUS_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'POSTED', label: 'Posted' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

const GRN_STATUS_BADGE: Record<GoodsReceiptStatus, { variant: BadgeVariant; label: string }> = {
  POSTED: { variant: 'success', label: 'Posted' },
  DRAFT: { variant: 'neutral', label: 'Draft' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface GoodsReceiptsPageProps {
  showHeader?: boolean
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  preselectedPoId?: number
}

export function GoodsReceiptsPage({
  showHeader = true,
  isModalOpen,
  setIsModalOpen,
  preselectedPoId,
}: GoodsReceiptsPageProps) {
  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateOpen = isModalOpen !== undefined ? isModalOpen : internalModalOpen
  const setCreateOpen = setIsModalOpen || setInternalModalOpen

  const [selectedReceipt, setSelectedReceipt] = useState<GoodsReceipt | null>(null)
  const [downloadingGrnId, setDownloadingGrnId] = useState<number | null>(null)
  const [openMenuGrnId, setOpenMenuGrnId] = useState<number | null>(null)

  const [subTab, setSubTab] = useState<'receipts' | 'movements'>('receipts')

  const [receipts, setReceipts] = useState<GoodsReceipt[]>([])
  const [summary, setSummary] = useState<GoodsReceiptSummary | null>(null)
  const [pageData, setPageData] = useState<PageResponse<GoodsReceipt> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [isExporting, setIsExporting] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [movements, setMovements] = useState<StockMovement[]>([])
  const [isLoadingMovements, setIsLoadingMovements] = useState(false)
  const [movementSearch, setMovementSearch] = useState('')

  const menuContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuGrnId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const loadSummary = useCallback(() => {
    procurementService
      .getGoodsReceiptSummary()
      .then(setSummary)
      .catch((err) => console.error('Failed to load GRN summary', err))
  }, [])

  const loadReceipts = useCallback(
    (page = 0) => {
      setIsLoading(true)
      setError(null)

      const status: GoodsReceiptStatus | undefined =
        selectedStatusFilter === 'all' ? undefined : (selectedStatusFilter as GoodsReceiptStatus)

      procurementService
        .getGoodsReceipts({
          search: search.trim() || undefined,
          status,
          page,
          size: pageSize,
        })
        .then((res) => {
          setReceipts(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load goods receipts.')
          setIsLoading(false)
        })
    },
    [search, selectedStatusFilter, pageSize]
  )

  const loadMovements = useCallback(() => {
    setIsLoadingMovements(true)
    procurementService
      .getStockMovements()
      .then((data) => {
        setMovements(data.content)
        setIsLoadingMovements(false)
      })
      .catch((err) => {
        console.error('Failed to load stock movements', err)
        setIsLoadingMovements(false)
      })
  }, [])

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadReceipts(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [loadReceipts])

  const handlePostReceipt = async (receiptId: number) => {
    try {
      await procurementService.postGoodsReceipt(receiptId)
      loadSummary()
      loadReceipts(currentPage)
      if (selectedReceipt && selectedReceipt.id === receiptId) {
        setSelectedReceipt(null)
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to post goods receipt')
    }
  }

  const handleCancelReceipt = async (receiptId: number) => {
    const ok = await confirmAction({
      title: 'Cancel goods receipt?',
      description: 'This draft goods receipt will be marked as cancelled.',
      confirmLabel: 'Cancel GRN',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await procurementService.cancelGoodsReceipt(receiptId)
      loadSummary()
      loadReceipts(currentPage)
      if (selectedReceipt && selectedReceipt.id === receiptId) {
        setSelectedReceipt(null)
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel goods receipt')
    }
  }

  const handleDownloadPdf = async (receiptId: number, grnNumber: string) => {
    try {
      setDownloadingGrnId(receiptId)
      await procurementService.downloadGoodsReceiptPdf(receiptId, grnNumber)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to download goods receipt note')
    } finally {
      setDownloadingGrnId(null)
    }
  }

  const handleExportCsv = async () => {
    if (receipts.length === 0 || isExporting) return
    setIsExporting(true)
    try {
      const status: GoodsReceiptStatus | undefined =
        selectedStatusFilter === 'all' ? undefined : (selectedStatusFilter as GoodsReceiptStatus)
      const all = await fetchAllForExport(
        (size) =>
          procurementService.getGoodsReceipts({
            search: search.trim() || undefined,
            status,
            page: 0,
            size,
          }),
        pageData?.totalElements
      )
      downloadCsv(
        `goods_receipts_export_${new Date().toISOString().split('T')[0]}.csv`,
        [
          'GRN Number',
          'PO Number',
          'Supplier',
          'Receiving Warehouse',
          'Receipt Date',
          'Delivery Note',
          'Items Count',
          'Status',
        ],
        all.map((r) => [
          r.grnNumber,
          r.poNumber,
          r.supplierName,
          r.warehouseName,
          r.receiptDate,
          r.deliveryNoteNumber || '',
          r.itemsCount,
          r.status,
        ])
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to export goods receipts')
    } finally {
      setIsExporting(false)
    }
  }

  const hasActiveFilters = selectedStatusFilter !== 'all' || search.trim() !== ''

  const clearAllFilters = () => {
    setSelectedStatusFilter('all')
    setSearch('')
  }

  const filteredMovements = movements.filter((m) => {
    if (!movementSearch.trim()) return true
    const q = movementSearch.toLowerCase()
    return (
      m.referenceNumber.toLowerCase().includes(q) ||
      m.poNumber.toLowerCase().includes(q) ||
      m.itemName.toLowerCase().includes(q) ||
      m.itemCode.toLowerCase().includes(q) ||
      m.warehouseName.toLowerCase().includes(q)
    )
  })

  const totalCount = pageData?.totalElements ?? receipts.length

  const viewSwitcher = (
    <div
      className="inline-flex h-8 items-center rounded-md border border-hairline bg-surface-1 p-0.5"
      role="tablist"
      aria-label="Goods receipt view"
    >
      <button
        type="button"
        role="tab"
        aria-selected={subTab === 'receipts'}
        onClick={() => setSubTab('receipts')}
        className={cn(
          'h-full rounded-sm px-2.5 text-xs font-medium transition-colors cursor-pointer',
          subTab === 'receipts'
            ? 'bg-surface-3 text-ink'
            : 'text-ink-subtle hover:text-ink'
        )}
      >
        Receipts
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={subTab === 'movements'}
        onClick={() => {
          setSubTab('movements')
          loadMovements()
        }}
        className={cn(
          'h-full rounded-sm px-2.5 text-xs font-medium transition-colors cursor-pointer',
          subTab === 'movements'
            ? 'bg-surface-3 text-ink'
            : 'text-ink-subtle hover:text-ink'
        )}
      >
        Stock movements
      </button>
    </div>
  )

  return (
    <div className="space-y-5">
      {showHeader && (
        <PageHeader
          title="Goods receipts (GRN)"
          description="Receive ordered inventory against issued purchase orders and track inbound stock."
          actions={
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Create goods receipt
            </Button>
          }
        />
      )}

      {/* VIEW 1: GOODS RECEIPTS */}
      {subTab === 'receipts' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search GRN, PO, supplier..."
              />

              <FilterChips
                options={GRN_STATUS_FILTERS}
                value={selectedStatusFilter}
                onChange={setSelectedStatusFilter}
                ariaLabel="Filter by status"
              />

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

            <div className="flex items-center gap-2 self-start lg:self-auto">
              {viewSwitcher}
              <Button
                variant="secondary"
                size="sm"
                onClick={handleExportCsv}
                disabled={receipts.length === 0}
                title="Export as CSV"
              >
                <Download className="h-3.5 w-3.5 text-ink-subtle" />
                Export
              </Button>
            </div>
          </div>

          <div className="w-full" ref={menuContainerRef}>
            {isLoading && receipts.length === 0 ? (
              <PanelLoading message="Loading goods receipts..." />
            ) : error ? (
              <PanelError message={error} onRetry={() => loadReceipts(0)} />
            ) : (
              <div className="space-y-4">
                <SummaryStrip
                  variant="cards"
                  items={[
                    {
                      label: 'Total receipts',
                      value: summary?.totalGrns ?? totalCount,
                      hint: `${receipts.length} shown on page`,
                    },
                    {
                      label: 'Posted GRNs',
                      value:
                        summary?.postedCount ??
                        receipts.filter((r) => r.status === 'POSTED').length,
                      tone: 'success',
                      hint: 'Stock received into bins',
                    },
                    {
                      label: 'Drafts',
                      value: receipts.filter((r) => r.status === 'DRAFT').length,
                      hint: 'Pending QC / post',
                    },
                    {
                      label: 'Items received',
                      value:
                        summary?.totalItemsReceived ??
                        receipts.reduce((acc, r) => acc + r.itemsCount, 0),
                      tone: 'info',
                      hint: 'Total receipt lines',
                    },
                  ]}
                />
                <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
                  <Table
                    variant="grid"
                    className="border-0 rounded-none overflow-visible"
                    tableClassName="table-fixed"
                  >
                  <THead>
                    <tr>
                      <TH className="w-10 text-center">#</TH>
                      <TH className="w-[11%]" icon={<Hash />}>GRN number</TH>
                      <TH className="w-[10%]" icon={<FileText />}>PO number</TH>
                      <TH className="w-[21%]" icon={<Building2 />}>Supplier</TH>
                      <TH className="w-[14%]" icon={<Warehouse />}>Warehouse</TH>
                      <TH className="w-[10%]" icon={<Calendar />}>Receipt date</TH>
                      <TH className="w-[10%]" icon={<FileText />}>Delivery note</TH>
                      <TH className="w-[6%] text-right" icon={<Layers />}>Items</TH>
                      <TH className="w-[9%]" icon={<Activity />}>Status</TH>
                      <TH className="w-[10%] text-right">Actions</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {receipts.length === 0 ? (
                      <TR className="hover:bg-transparent">
                        <TD colSpan={10} className="p-0">
                          <TableEmptyState
                            icon={<PackageCheck className="h-5 w-5" />}
                            title="No goods receipts found"
                            description={
                              hasActiveFilters
                                ? 'No goods receipts match your current search or status filter.'
                                : 'Record your first delivery against an issued PO using "+ Create goods receipt" above.'
                            }
                            action={
                              hasActiveFilters ? (
                                <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Reset filters
                                </Button>
                              ) : (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => setCreateOpen(true)}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Create goods receipt
                                </Button>
                              )
                            }
                          />
                        </TD>
                      </TR>
                    ) : (
                      receipts.map((grn, idx) => {
                        const badge = GRN_STATUS_BADGE[grn.status] ?? {
                          variant: 'neutral',
                          label: grn.status,
                        }

                        return (
                          <TR
                            key={grn.id}
                            onClick={() => {
                              setOpenMenuGrnId(null)
                              setSelectedReceipt(grn)
                            }}
                            clickable
                            className="group"
                          >
                            <TD className="text-center font-mono text-[11px] text-ink-tertiary">
                              {currentPage * pageSize + idx + 1}
                            </TD>
                            <TD>
                              <span className="text-ref-link">{grn.grnNumber}</span>
                            </TD>

                            <TD className="text-ref text-ink font-normal">
                              {grn.poNumber}
                            </TD>

                            <TD>
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-medium text-ink truncate">
                                  {grn.supplierName}
                                </span>
                                <span className="text-[11px] font-mono text-ink-tertiary shrink-0">
                                  {grn.supplierCode}
                                </span>
                              </div>
                            </TD>

                            <TD className="truncate text-ink-muted">{grn.warehouseName}</TD>

                            <TD className="tabular-nums text-ink-subtle font-normal">
                              {formatShortDate(grn.receiptDate)}
                            </TD>

                            <TD className="text-ref font-normal truncate">
                              {grn.deliveryNoteNumber || '—'}
                            </TD>

                            <TD className="text-right tabular-nums font-normal">
                              {grn.itemsCount}
                            </TD>

                            <TD>
                              <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                            </TD>

                            <TD className="px-3 text-right whitespace-nowrap">
                              <div
                                className="relative inline-flex items-center justify-end gap-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {grn.status === 'DRAFT' && (
                                  <button
                                    type="button"
                                    onClick={() => handlePostReceipt(grn.id)}
                                    className="inline-flex h-7 items-center gap-1 rounded-md border border-hairline bg-surface-2 px-2 text-xs font-medium text-ink hover:border-hairline-strong hover:bg-surface-3 cursor-pointer transition-colors"
                                    title="Post goods receipt to inventory"
                                  >
                                    <Send className="h-3 w-3 text-ink-subtle" />
                                    Post
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenMenuGrnId((prev) =>
                                      prev === grn.id ? null : grn.id
                                    )
                                  }
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-3 hover:text-ink cursor-pointer transition-colors"
                                  aria-label="More receipt actions"
                                  aria-expanded={openMenuGrnId === grn.id}
                                >
                                  {downloadingGrnId === grn.id ? (
                                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                                  ) : (
                                    <MoreHorizontal className="h-4 w-4" />
                                  )}
                                </button>

                                {openMenuGrnId === grn.id && (
                                  <ActionMenu>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuGrnId(null)
                                        setSelectedReceipt(grn)
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                                    >
                                      <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                                      View details
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuGrnId(null)
                                        handleDownloadPdf(grn.id, grn.grnNumber)
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                                    >
                                      <Download className="h-3.5 w-3.5 text-ink-subtle" />
                                      Download PDF
                                    </button>
                                    {grn.status === 'DRAFT' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuGrnId(null)
                                          handleCancelReceipt(grn.id)
                                        }}
                                        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                      >
                                        <Ban className="h-3.5 w-3.5" />
                                        Cancel draft
                                      </button>
                                    )}
                                  </ActionMenu>
                                )}
                              </div>
                            </TD>
                          </TR>
                        )
                      })
                    )}
                  </TBody>
                  {receipts.length > 0 && (
                    <TFoot>
                      <tr>
                        <TD colSpan={7} className="text-xs text-ink-subtle">
                          Page summary · {receipts.length} receipt{receipts.length === 1 ? '' : 's'}
                        </TD>
                        <TD className="text-right tabular-nums font-semibold text-ink">
                          {receipts.reduce((s, r) => s + (r.itemsCount ?? 0), 0)}
                        </TD>
                        <TD colSpan={2} />
                      </tr>
                    </TFoot>
                  )}
                </Table>

                {pageData && (
                  <TablePagination
                    page={currentPage}
                    totalPages={pageData.totalPages}
                    totalElements={totalCount}
                    count={receipts.length}
                    itemLabel="goods receipts"
                    pageSize={pageSize}
                    onPageSizeChange={(sz) => {
                      setPageSize(sz)
                      setCurrentPage(0)
                    }}
                    onPageChange={loadReceipts}
                  />
                )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: STOCK MOVEMENTS */}
      {subTab === 'movements' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchInput
              value={movementSearch}
              onChange={setMovementSearch}
              placeholder="Search reference, item, PO..."
            />
            {viewSwitcher}
          </div>

          {isLoadingMovements ? (
            <PanelLoading message="Loading stock movements..." />
          ) : (
            <Table tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-[4%] text-center">#</TH>
                  <TH icon={<Hash />} className="w-[13%]">Reference</TH>
                  <TH icon={<FileText />} className="w-[11%]">PO no.</TH>
                  <TH icon={<Layers />} className="w-[24%]">Item</TH>
                  <TH icon={<Warehouse />} className="w-[17%]">Warehouse</TH>
                  <TH icon={<PackageCheck />} className="w-[11%] text-right">Movement</TH>
                  <TH icon={<Calendar />} className="w-[10%]">Date</TH>
                  <TH icon={<Activity />} className="w-[10%]">Type</TH>
                </tr>
              </THead>
              <TBody>
                {filteredMovements.length === 0 ? (
                  <TR className="hover:bg-transparent">
                    <TD colSpan={8} className="p-0">
                      <TableEmptyState
                        icon={<History className="h-5 w-5" />}
                        title="No stock movements yet"
                        description="When goods receipts are posted, inbound inventory transactions will appear here."
                      />
                    </TD>
                  </TR>
                ) : (
                  filteredMovements.map((m, idx) => (
                    <TR key={m.id}>
                      <TD className="text-center font-mono text-xs text-ink-tertiary">
                        {idx + 1}
                      </TD>
                      <TD className="text-ref text-ink">{m.referenceNumber}</TD>
                      <TD className="text-ref font-normal">{m.poNumber}</TD>
                      <TD>
                        <p className="truncate">
                          <span className="font-medium text-ink">{m.itemName}</span>
                          <span className="ml-1.5 text-xs font-mono text-ink-subtle">
                            {m.itemCode}
                          </span>
                        </p>
                      </TD>
                      <TD className="truncate">
                        <span className="text-ref text-ink">{m.warehouseCode}</span>
                        <span className="ml-1.5 text-ink-subtle font-normal">
                          {m.warehouseName}
                        </span>
                      </TD>
                      <TD className="text-right tabular-nums font-medium text-success">
                        +{formatQuantity(m.quantity)} {m.unitOfMeasure}
                      </TD>
                      <TD className="tabular-nums text-ink-subtle font-normal">
                        {formatShortDate(m.createdAt)}
                      </TD>
                      <TD>
                        <Badge variant="success" size="sm">Inbound receipt</Badge>
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
              {filteredMovements.length > 0 && (
                <TFoot>
                  <tr>
                    <td colSpan={5} className="text-ink-subtle">
                      Summary · {filteredMovements.length}{' '}
                      {filteredMovements.length === 1 ? 'movement' : 'movements'}
                    </td>
                    <td className="text-right tabular-nums font-medium text-success">
                      +{formatQuantity(
                        filteredMovements.reduce((s, m) => s + Number(m.quantity || 0), 0)
                      )}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </TFoot>
              )}
            </Table>
          )}
        </div>
      )}

      {/* Create Goods Receipt Modal */}
      <CreateGoodsReceiptModal
        isOpen={isCreateOpen}
        preselectedPoId={preselectedPoId}
        onClose={() => setCreateOpen(false)}
        onSuccess={() => {
          loadSummary()
          loadReceipts(0)
          if (subTab === 'movements') {
            loadMovements()
          }
        }}
      />

      {/* View Details Drawer */}
      <GoodsReceiptDetailsModal
        isOpen={!!selectedReceipt}
        receipt={selectedReceipt}
        onClose={() => setSelectedReceipt(null)}
        onPost={handlePostReceipt}
        onCancel={handleCancelReceipt}
        onDownloadPdf={handleDownloadPdf}
      />
    </div>
  )
}
