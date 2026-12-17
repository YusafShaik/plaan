import { useEffect, useState, useCallback, useRef } from 'react'
import {
  PackageCheck,
  Download,
  RotateCcw,
  Plus,
  Send,
  Ban,
  Eye,
  MoreHorizontal,
  History,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { PageHeader } from '../../components/ui/PageHeader'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { ActionMenu, PanelError, PanelLoading } from '../../components/ui/Panel'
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
import { CreateGoodsReceiptModal } from './CreateGoodsReceiptModal'
import { GoodsReceiptDetailsModal } from './GoodsReceiptDetailsModal'
import { procurementService } from '../../services/procurementService'
import { confirmAction, toast } from '../../lib/feedback'
import { downloadCsv, fetchAllForExport } from '../../lib/export'
import { formatQuantity, formatShortDate } from '../../lib/format'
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
    <UnderlineTabs
      value={subTab}
      onChange={(id) => {
        const next = id as 'receipts' | 'movements'
        setSubTab(next)
        if (next === 'movements') loadMovements()
      }}
      items={[
        { id: 'receipts', label: 'Receipts' },
        { id: 'movements', label: 'Stock movements' },
      ]}
    />
  )

  return (
    <div className="space-y-6">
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

      {viewSwitcher}

      {/* VIEW 1: GOODS RECEIPTS */}
      {subTab === 'receipts' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search GRN, PO, supplier..."
              />

              <FilterToolbar
                label="Status"
                options={GRN_STATUS_FILTERS}
                value={selectedStatusFilter}
                onChange={setSelectedStatusFilter}
              />

              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearAllFilters}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2 self-start lg:self-auto">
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
              <div className="space-y-5">
                <SummaryStrip
                  items={[
                    {
                      label: 'Total GRNs',
                      value: summary?.totalGrns ?? totalCount,
                      hint: `${receipts.length} shown on page`,
                      info: 'Total goods receipt notes recorded in procurement.',
                    },
                    {
                      label: 'Posted GRNs',
                      value:
                        summary?.postedCount ??
                        receipts.filter((r) => r.status === 'POSTED').length,
                      tone:
                        (summary?.postedCount ??
                          receipts.filter((r) => r.status === 'POSTED').length) > 0
                          ? 'success'
                          : 'default',
                      hint: 'Added to stock',
                      info: summary
                        ? 'Total posted GRNs whose stock has been received into warehouse bins.'
                        : 'Posted GRNs on this page.',
                    },
                    {
                      label: 'Drafts (this page)',
                      value: receipts.filter((r) => r.status === 'DRAFT').length,
                      hint: 'Not yet posted',
                      info: 'Draft GRNs on the current page awaiting QC or posting.',
                    },
                    {
                      label: 'Receipt lines',
                      value:
                        summary?.totalItemsReceived ??
                        receipts.reduce((acc, r) => acc + r.itemsCount, 0),
                      hint: summary ? 'Across all GRNs' : 'Across this page',
                      info: summary
                        ? 'Total item line entries received across all goods receipts.'
                        : 'Item lines across receipts on this page.',
                    },
                  ]}
                />
                <Table variant="list" bare className="overflow-visible" tableClassName="table-fixed">
                  <THead>
                    <tr>
                      <TH className="w-[12%]">GRN number</TH>
                      <TH className="w-[11%]">PO number</TH>
                      <TH className="w-[24%]">Supplier</TH>
                      <TH className="w-[15%]">Warehouse</TH>
                      <TH className="w-[12%]">Receipt date</TH>
                      <TH className="w-[10%]">Delivery note</TH>
                      <TH className="w-[6%] text-right">Items</TH>
                      <TH className="w-[10%]">Status</TH>
                      <TH className="w-[10%] text-right" aria-label="Actions" />
                    </tr>
                  </THead>
                  <TBody>
                    {receipts.length === 0 ? (
                      <TR className="hover:bg-transparent">
                        <TD colSpan={9} className="p-0">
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
                      receipts.map((grn) => {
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
                            <TD className="whitespace-nowrap">
                              <span className="tabular-nums text-ink">{grn.grnNumber}</span>
                            </TD>

                            <TD className="whitespace-nowrap tabular-nums text-ink-subtle">
                              {grn.poNumber}
                            </TD>

                            <TD>
                              <div className="min-w-0">
                                <span className="block font-medium text-ink truncate">
                                  {grn.supplierName}
                                </span>
                                <span className="block text-[12px] text-ink-tertiary truncate">
                                  {grn.supplierCode}
                                </span>
                              </div>
                            </TD>

                            <TD className="truncate text-ink-subtle">{grn.warehouseName}</TD>

                            <TD className="whitespace-nowrap tabular-nums text-ink-subtle">
                              {formatShortDate(grn.receiptDate)}
                            </TD>

                            <TD className="truncate tabular-nums text-ink-subtle">
                              {grn.deliveryNoteNumber || '—'}
                            </TD>

                            <TD className="text-right tabular-nums text-ink-subtle">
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
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handlePostReceipt(grn.id)}
                                    title="Post goods receipt to inventory"
                                  >
                                    <Send className="h-3 w-3" />
                                    Post
                                  </Button>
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
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: STOCK MOVEMENTS */}
      {subTab === 'movements' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchInput
              value={movementSearch}
              onChange={setMovementSearch}
              placeholder="Search reference, item, PO..."
            />
          </div>

          {isLoadingMovements ? (
            <PanelLoading message="Loading stock movements..." />
          ) : (
            <Table variant="list" bare tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-[14%]">Reference</TH>
                  <TH className="w-[12%]">PO no.</TH>
                  <TH className="w-[26%]">Item</TH>
                  <TH className="w-[18%]">Warehouse</TH>
                  <TH className="w-[11%] text-right">Movement</TH>
                  <TH className="w-[10%]">Date</TH>
                  <TH className="w-[9%]">Type</TH>
                </tr>
              </THead>
              <TBody>
                {filteredMovements.length === 0 ? (
                  <TR className="hover:bg-transparent">
                    <TD colSpan={7} className="p-0">
                      <TableEmptyState
                        icon={<History className="h-5 w-5" />}
                        title="No stock movements yet"
                        description="When goods receipts are posted, inbound inventory transactions will appear here."
                      />
                    </TD>
                  </TR>
                ) : (
                  filteredMovements.map((m) => (
                    <TR key={m.id}>
                      <TD className="whitespace-nowrap tabular-nums text-ink">{m.referenceNumber}</TD>
                      <TD className="whitespace-nowrap tabular-nums text-ink-subtle">{m.poNumber}</TD>
                      <TD>
                        <p className="truncate">
                          <span className="font-medium text-ink">{m.itemName}</span>
                          <span className="ml-1.5 text-[12px] text-ink-tertiary">
                            {m.itemCode}
                          </span>
                        </p>
                      </TD>
                      <TD className="truncate text-ink-subtle">
                        {m.warehouseName}
                      </TD>
                      <TD className="whitespace-nowrap text-right tabular-nums text-success">
                        +{formatQuantity(m.quantity)} {m.unitOfMeasure}
                      </TD>
                      <TD className="whitespace-nowrap tabular-nums text-ink-subtle">
                        {formatShortDate(m.createdAt)}
                      </TD>
                      <TD>
                        <Badge variant="success" size="sm">Inbound receipt</Badge>
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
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
