import { useCallback, useEffect, useState } from 'react'
import { Clock, Download, FileCheck2, MoreHorizontal, Pencil } from 'lucide-react'
import { SearchInput, Input } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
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
import { Button } from '../../components/ui/Button'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Alert } from '../../components/ui/Alert'
import { manufacturingService } from '../../services/manufacturingService'
import { confirmAction, toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { CreateSubcontractOrderModal } from './CreateSubcontractOrderModal'
import type { PageResponse } from '../../types/masterData'
import type { SubcontractOrder, SubcontractOrderStatus, VendorStockAgingRow } from '../../types/manufacturing'

const STATUS_FILTERS = [
  { id: '', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'ISSUED', label: 'Issued' },
  { id: 'PARTIALLY_RECEIVED', label: 'Partially received' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

const STATUS_BADGE: Record<SubcontractOrderStatus, { variant: BadgeVariant; label: string }> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  ISSUED: { variant: 'warning', label: 'Issued' },
  PARTIALLY_RECEIVED: { variant: 'info', label: 'Partial' },
  RECEIVED: { variant: 'success', label: 'Received' },
  COMPLETED: { variant: 'success', label: 'Completed' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface SubcontractOrdersPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
}

export function SubcontractOrdersPage({
  isModalOpen: controlledOpen,
  setIsModalOpen: setControlledOpen,
}: SubcontractOrdersPageProps = {}) {
  const [rows, setRows] = useState<SubcontractOrder[]>([])
  const [pageData, setPageData] = useState<PageResponse<SubcontractOrder> | null>(null)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [internalOpen, setInternalOpen] = useState(false)
  const [editing, setEditing] = useState<SubcontractOrder | null>(null)
  const [selected, setSelected] = useState<SubcontractOrder | null>(null)
  const [receiveQty, setReceiveQty] = useState<Record<number, string>>({})
  const [rejectQty, setRejectQty] = useState<Record<number, string>>({})
  const [scrapQty, setScrapQty] = useState<Record<number, string>>({})
  const [receiptLot, setReceiptLot] = useState('')
  const [receiptExpiry, setReceiptExpiry] = useState('')
  const [showAging, setShowAging] = useState(false)
  const [agingRows, setAgingRows] = useState<VendorStockAgingRow[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<number | null>(null)

  const isModalOpen = controlledOpen ?? internalOpen
  const setIsModalOpen = setControlledOpen ?? setInternalOpen

  const load = useCallback(
    async (p = 0) => {
      try {
        const res = await manufacturingService.getSubcontractOrders({
          search: search || undefined,
          status: status || undefined,
          page: p,
          size: 10,
        })
        setRows(res.content)
        setPageData(res)
        setPage(p)
      } catch (err) {
        console.error(err)
        toast.error('Failed to load subcontract jobs')
      }
    },
    [search, status]
  )

  useEffect(() => {
    const t = setTimeout(() => {
      void load(0)
    }, 0)
    return () => clearTimeout(t)
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setIsModalOpen(true)
  }

  const openEdit = (job: SubcontractOrder) => {
    setEditing(job)
    setIsModalOpen(true)
    setMenuId(null)
  }

  const openDetail = (job: SubcontractOrder) => {
    setSelected(job)
    setError(null)
    setReceiveQty(
      Object.fromEntries(
        job.outputs.map((o) => [
          o.id,
          String(o.remainingQuantity ?? o.expectedQuantity),
        ])
      )
    )
    setRejectQty(Object.fromEntries(job.outputs.map((o) => [o.id, '0'])))
    setScrapQty(Object.fromEntries(job.outputs.map((o) => [o.id, '0'])))
    setReceiptLot(job.issuedLotNumber || '')
    setReceiptExpiry('')
  }

  const handleIssue = async () => {
    if (!selected) return
    const ok = await confirmAction({
      title: 'Issue materials?',
      description: `Stock will leave ${selected.issueWarehouseName} for job ${selected.jobNumber}.`,
      confirmLabel: 'Issue',
    })
    if (!ok) return
    setBusy(true)
    setError(null)
    try {
      const updated = await manufacturingService.issueSubcontractOrder(selected.id)
      setSelected(updated)
      toast.success(`Job ${updated.jobNumber} issued`)
      void load(page)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Issue failed')
    } finally {
      setBusy(false)
    }
  }

  const handleReceive = async () => {
    if (!selected) return
    setBusy(true)
    setError(null)
    try {
      const updated = await manufacturingService.receiveSubcontractOrder(selected.id, {
        lotNumber: receiptLot.trim() || undefined,
        expiryDate: receiptExpiry || undefined,
        outputs: selected.outputs.map((o) => ({
          outputLineId: o.id,
          receivedQuantity: Number(receiveQty[o.id] ?? 0),
          rejectedQuantity: Number(rejectQty[o.id] ?? 0),
          scrapQuantity: Number(scrapQty[o.id] ?? 0),
          lotNumber: receiptLot.trim() || undefined,
          expiryDate: receiptExpiry || undefined,
        })),
      })
      openDetail(updated)
      toast.success(
        updated.status === 'PARTIALLY_RECEIVED'
          ? `Partial receipt recorded for ${updated.jobNumber}`
          : `Job ${updated.jobNumber} fully received`
      )
      void load(page)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Receive failed')
    } finally {
      setBusy(false)
    }
  }

  const handleGenerateServicePo = async () => {
    if (!selected) return
    setBusy(true)
    setError(null)
    try {
      const updated = await manufacturingService.generateSubcontractServicePo(selected.id)
      openDetail(updated)
      toast.success(`Linked Draft Service PO generated (#${updated.linkedPurchaseOrderId})`)
      void load(page)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate Service PO')
    } finally {
      setBusy(false)
    }
  }

  const toggleAging = () => {
    const next = !showAging
    setShowAging(next)
    if (next) {
      manufacturingService
        .getVendorStockAgingReport()
        .then(setAgingRows)
        .catch(() => setAgingRows([]))
    }
  }

  const handleCancel = async (job: SubcontractOrder) => {
    const ok = await confirmAction({
      title: 'Cancel job?',
      description: `Cancel draft job ${job.jobNumber}.`,
      confirmLabel: 'Cancel job',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await manufacturingService.cancelSubcontractOrder(job.id)
      toast.success(`Job ${job.jobNumber} cancelled`)
      if (selected?.id === job.id) setSelected(null)
      void load(page)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Cancel failed')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search jobs or suppliers"
            className="w-full max-w-xs"
          />
          <FilterToolbar
            label="Status"
            options={STATUS_FILTERS}
            value={status}
            onChange={setStatus}
          />
        </div>
        <Button variant={showAging ? 'primary' : 'secondary'} size="sm" onClick={toggleAging}>
          <Clock className="h-3.5 w-3.5" />
          Vendor aging (Sec. 143)
        </Button>
      </div>

      {showAging && (
        <div className="rounded-xl border border-hairline bg-surface-1 p-4 space-y-2.5">
          <h3 className="text-[13px] font-medium text-ink">
            Vendor-Held Material Aging Report (GST Sec. 143 Compliance)
          </h3>
          {agingRows.length === 0 ? (
            <p className="text-xs text-ink-subtle">No open vendor-held subcontract materials.</p>
          ) : (
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>Job / Challan</TH>
                  <TH>Supplier</TH>
                  <TH>Material</TH>
                  <TH className="text-right">Held qty</TH>
                  <TH className="text-right">Days</TH>
                  <TH>Bucket</TH>
                </tr>
              </THead>
              <TBody>
                {agingRows.map((r, i) => (
                  <TR key={`${r.subcontractOrderId}-${r.itemId}-${i}`}>
                    <TD className="text-xs tabular-nums">
                      <span className="font-medium text-ink">{r.jobNumber}</span>
                      {r.challanNumber && (
                        <span className="block text-ink-tertiary">{r.challanNumber}</span>
                      )}
                    </TD>
                    <TD className="text-xs text-ink">{r.supplierName}</TD>
                    <TD className="text-xs">
                      <span className="font-medium text-ink">{r.itemName}</span>
                      <span className="block text-ink-tertiary">{r.itemCode}</span>
                    </TD>
                    <TD className="text-right tabular-nums text-xs font-medium">
                      {formatQuantity(r.estimatedMaterialHeldQty)} {r.unitOfMeasure}
                    </TD>
                    <TD className="text-right tabular-nums text-xs">{r.daysHeld}d</TD>
                    <TD>
                      <Badge variant={r.exceedsSec143Limit ? 'destructive' : 'warning'} size="sm">
                        {r.ageBucket}
                      </Badge>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>
      )}

      <Table variant="list" bare>
        <THead>
          <tr>
            <TH className="w-[14%]">Job</TH>
            <TH className="w-[28%]">Supplier</TH>
            <TH className="w-[22%]">Warehouses</TH>
            <TH className="w-[12%]">Date</TH>
            <TH className="w-[12%]">Status</TH>
            <TH className="w-[12%] text-right" aria-label="Actions" />
          </tr>
        </THead>
        <TBody>
          {rows.length === 0 ? (
            <TR>
              <TD colSpan={6} className="p-0">
                <TableEmptyState
                  title="No subcontract jobs"
                  description="Create a job to send materials to a jobber and receive outputs."
                  action={
                    <Button variant="primary" size="sm" onClick={openCreate}>
                      New subcontract job
                    </Button>
                  }
                />
              </TD>
            </TR>
          ) : (
            rows.map((job) => {
              const badge = STATUS_BADGE[job.status]
              return (
                <TR key={job.id} onClick={() => openDetail(job)} className="cursor-pointer">
                  <TD>
                    <span className="text-ref-link tabular-nums">{job.jobNumber}</span>
                  </TD>
                  <TD className="font-medium text-ink truncate">
                    <span className="block truncate">{job.supplierName}</span>
                    <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground tabular-nums">
                      {job.supplierCode}
                    </span>
                  </TD>
                  <TD className="text-sm text-muted-foreground">
                    <span className="block truncate">Out {job.issueWarehouseCode}</span>
                    <span className="block truncate">In {job.receiveWarehouseCode}</span>
                  </TD>
                  <TD className="tabular-nums text-sm">{formatShortDate(job.jobDate)}</TD>
                  <TD>
                    <Badge variant={badge.variant} size="sm">
                      {badge.label}
                    </Badge>
                  </TD>
                  <TD className="text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="relative inline-block">
                      <button
                        type="button"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-surface-2"
                        onClick={() => setMenuId(menuId === job.id ? null : job.id)}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                      {menuId === job.id && (
                        <div className="absolute right-0 z-20 mt-1 w-40 rounded-md border border-hairline bg-surface-1 py-1 shadow-sm">
                          {job.status === 'DRAFT' && (
                            <>
                              <button
                                type="button"
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-surface-2"
                                onClick={() => openEdit(job)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-destructive hover:bg-surface-2"
                                onClick={() => {
                                  setMenuId(null)
                                  void handleCancel(job)
                                }}
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {job.status !== 'DRAFT' && (
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-surface-2"
                              onClick={() => {
                                setMenuId(null)
                                openDetail(job)
                              }}
                            >
                              View
                            </button>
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

      {pageData && pageData.totalPages > 1 && (
        <TablePagination
          page={page}
          pageSize={10}
          totalElements={pageData.totalElements}
          totalPages={pageData.totalPages}
          count={rows.length}
          onPageChange={(p) => void load(p)}
        />
      )}

      <CreateSubcontractOrderModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setEditing(null)
        }}
        onSuccess={() => void load(page)}
        editing={editing}
      />

      <Drawer isOpen={Boolean(selected)} onClose={() => setSelected(null)} width="md">
        {selected && (
          <div className="space-y-6 pb-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-ink-tertiary">Subcontract job</span>
              <DrawerCloseButton onClick={() => setSelected(null)} />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="tabular-nums text-[22px] font-normal tracking-tight text-ink">
                  {selected.jobNumber}
                </h2>
                <Badge variant={STATUS_BADGE[selected.status].variant} size="sm">
                  {STATUS_BADGE[selected.status].label}
                </Badge>
              </div>
              <p className="text-sm text-ink-subtle">{selected.supplierName}</p>
            </div>

            {error && <Alert variant="destructive">{error}</Alert>}

            <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px]">
              <div className="flex items-center justify-between py-2.5 gap-4">
                <span className="text-ink-subtle">Job date</span>
                <span className="tabular-nums text-ink">{formatShortDate(selected.jobDate)}</span>
              </div>
              <div className="flex items-center justify-between py-2.5 gap-4">
                <span className="text-ink-subtle">Expected return</span>
                <span className="tabular-nums text-ink">
                  {selected.expectedReturnDate
                    ? formatShortDate(selected.expectedReturnDate)
                    : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5 gap-4">
                <span className="text-ink-subtle">Issue from</span>
                <span className="text-ink">{selected.issueWarehouseName}</span>
              </div>
              <div className="flex items-center justify-between py-2.5 gap-4">
                <span className="text-ink-subtle">Receive into</span>
                <span className="text-ink">{selected.receiveWarehouseName}</span>
              </div>
              {selected.challanNumber && (
                <div className="flex items-center justify-between py-2.5 gap-4">
                  <span className="text-ink-subtle">Sec. 143 Challan</span>
                  <span className="text-ink tabular-nums">
                    {selected.challanNumber}
                    {selected.challanDate ? ` · ${formatShortDate(selected.challanDate)}` : ''}
                  </span>
                </div>
              )}
              {(selected.serviceChargePerUnit ?? 0) > 0 && (
                <div className="flex items-center justify-between py-2.5 gap-4">
                  <span className="text-ink-subtle">Job-work rate / unit</span>
                  <span className="text-ink tabular-nums">
                    {formatQuantity(selected.serviceChargePerUnit!)}
                    {selected.linkedPurchaseOrderId ? ` (Service PO #${selected.linkedPurchaseOrderId})` : ''}
                  </span>
                </div>
              )}
            </div>

            {selected.status !== 'DRAFT' && selected.status !== 'CANCELLED' && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    void manufacturingService.downloadSec143ChallanPdf(
                      selected.id,
                      selected.challanNumber
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  Sec. 143 Challan PDF
                </Button>
                {(selected.serviceChargePerUnit ?? 0) > 0 && !selected.linkedPurchaseOrderId && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void handleGenerateServicePo()}
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    Generate Service PO
                  </Button>
                )}
              </div>
            )}

            <section className="space-y-2.5">
              <h3 className="text-[12.5px] font-medium text-ink-subtle">Materials</h3>
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Item</TH>
                    <TH className="text-right">Qty</TH>
                  </tr>
                </THead>
                <TBody>
                  {selected.materials.map((m) => (
                    <TR key={m.id}>
                      <TD>
                        <span className="block font-medium text-ink">{m.itemName}</span>
                        <span className="text-xs text-ink-tertiary tabular-nums">
                          {m.itemCode}
                        </span>
                      </TD>
                      <TD className="text-right tabular-nums whitespace-nowrap">
                        {formatQuantity(m.quantity)} {m.unitOfMeasure}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </section>

            <section className="space-y-2.5">
              <h3 className="text-[12.5px] font-medium text-ink-subtle">Outputs</h3>
              {(selected.status === 'ISSUED' || selected.status === 'PARTIALLY_RECEIVED') && (
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    dense
                    label="Receipt batch / lot #"
                    value={receiptLot}
                    onChange={(e) => setReceiptLot(e.target.value)}
                    placeholder="Lot code"
                  />
                  <Input
                    dense
                    label="Expiry date"
                    type="date"
                    value={receiptExpiry}
                    onChange={(e) => setReceiptExpiry(e.target.value)}
                  />
                </div>
              )}
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Item</TH>
                    <TH className="text-right">Expected</TH>
                    <TH className="text-right">Received / Rem</TH>
                    {(selected.status === 'ISSUED' || selected.status === 'PARTIALLY_RECEIVED') && (
                      <>
                        <TH className="text-right">Accept</TH>
                        <TH className="text-right">Reject</TH>
                        <TH className="text-right">Scrap</TH>
                      </>
                    )}
                  </tr>
                </THead>
                <TBody>
                  {selected.outputs.map((o) => {
                    const canRecv =
                      selected.status === 'ISSUED' || selected.status === 'PARTIALLY_RECEIVED'
                    return (
                      <TR key={o.id}>
                        <TD>
                          <span className="block font-medium text-ink">{o.itemName}</span>
                          <span className="text-xs text-ink-tertiary tabular-nums">
                            {o.itemCode}
                          </span>
                        </TD>
                        <TD className="text-right tabular-nums whitespace-nowrap text-xs">
                          {formatQuantity(o.expectedQuantity)} {o.unitOfMeasure}
                        </TD>
                        <TD className="text-right tabular-nums whitespace-nowrap text-xs">
                          <span>{formatQuantity(o.receivedQuantity ?? 0)}</span>
                          <span className="block text-ink-tertiary">
                            Rem: {formatQuantity(o.remainingQuantity ?? o.expectedQuantity)}
                          </span>
                        </TD>
                        {canRecv && (
                          <>
                            <TD>
                              <Input
                                dense
                                type="number"
                                min="0"
                                step="any"
                                value={receiveQty[o.id] ?? ''}
                                onChange={(e) =>
                                  setReceiveQty((prev) => ({ ...prev, [o.id]: e.target.value }))
                                }
                                className="w-20 text-right tabular-nums"
                                disabled={busy}
                              />
                            </TD>
                            <TD>
                              <Input
                                dense
                                type="number"
                                min="0"
                                step="any"
                                value={rejectQty[o.id] ?? '0'}
                                onChange={(e) =>
                                  setRejectQty((prev) => ({ ...prev, [o.id]: e.target.value }))
                                }
                                className="w-16 text-right tabular-nums"
                                disabled={busy}
                              />
                            </TD>
                            <TD>
                              <Input
                                dense
                                type="number"
                                min="0"
                                step="any"
                                value={scrapQty[o.id] ?? '0'}
                                onChange={(e) =>
                                  setScrapQty((prev) => ({ ...prev, [o.id]: e.target.value }))
                                }
                                className="w-16 text-right tabular-nums"
                                disabled={busy}
                              />
                            </TD>
                          </>
                        )}
                      </TR>
                    )
                  })}
                </TBody>
              </Table>
            </section>

            {(selected.receipts?.length ?? 0) > 0 && (
              <section className="space-y-2">
                <h3 className="text-[12.5px] font-medium text-ink-subtle">
                  Partial Receipt History ({selected.receipts!.length})
                </h3>
                <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-xs">
                  {selected.receipts!.map((r) => (
                    <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-medium text-ink tabular-nums">{r.receiptNumber}</span>
                        <span className="ml-2 text-ink-tertiary">{formatShortDate(r.receivedDate)}</span>
                        {r.lotNumber && <span className="ml-2 text-ink-subtle">Lot: {r.lotNumber}</span>}
                      </div>
                      <span className="tabular-nums text-ink">
                        {r.items
                          .map((i) => `+${formatQuantity(i.receivedQuantity)}`)
                          .join(', ')}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {(selected.status === 'DRAFT' ||
              selected.status === 'ISSUED' ||
              selected.status === 'PARTIALLY_RECEIVED') && (
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                {selected.status === 'DRAFT' && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEdit(selected)}
                      disabled={busy}
                    >
                      Edit
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => void handleIssue()} disabled={busy}>
                      Issue materials
                    </Button>
                  </>
                )}
                {(selected.status === 'ISSUED' || selected.status === 'PARTIALLY_RECEIVED') && (
                  <Button variant="primary" size="sm" onClick={() => void handleReceive()} disabled={busy}>
                    Record receipt
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  )
}
