import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Download, FileMinus2, Plus } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Drawer } from '../../components/ui/Drawer'
import { Input, SearchInput, Textarea } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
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
} from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { masterDataService } from '../../services/masterDataService'
import { qualityService } from '../../services/qualityService'
import type { Item, Supplier, Warehouse } from '../../types/masterData'
import type { IncomingInspection, PurchaseDebitNote } from '../../types/quality'

export interface RtvDebitNotesPageProps {
  isModalOpen: boolean
  setIsModalOpen: (open: boolean) => void
}

export function RtvDebitNotesPage({ isModalOpen, setIsModalOpen }: RtvDebitNotesPageProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const [debitNotes, setDebitNotes] = useState<PurchaseDebitNote[]>([])
  const [rejectedIqcs, setRejectedIqcs] = useState<IncomingInspection[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])

  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedDebitNote, setSelectedDebitNote] = useState<PurchaseDebitNote | null>(null)

  const [selectedIqcId, setSelectedIqcId] = useState<number | null>(null)
  const [supplierId, setSupplierId] = useState<number | null>(null)
  const [warehouseId, setWarehouseId] = useState<number | null>(null)
  const [itemId, setItemId] = useState<number | null>(null)
  const [quantity, setQuantity] = useState('1')
  const [unitPrice, setUnitPrice] = useState('')
  const [reason, setReason] = useState('Damaged / rejected on Incoming Inspection')
  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const load = useCallback(() => {
    setError(null)
    qualityService
      .getDebitNotes()
      .then((res) => {
        setDebitNotes(res)
        setIsLoading(false)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load RTV debit notes.')
        setIsLoading(false)
      })
  }, [])

  const refreshRejectedIqcs = useCallback(() => {
    qualityService
      .getIncomingInspections({ status: 'COMPLETED', size: 100 })
      .then((r) =>
        setRejectedIqcs(
          r.content.filter((i) => {
            const rej = Number(i.rejectedQuantity ?? 0)
            const prevRtv = Number(i.rtvReturnedQuantity ?? 0)
            return rej - prevRtv > 0
          })
        )
      )
      .catch(console.error)
  }, [])

  useEffect(() => {
    load()
    refreshRejectedIqcs()
    masterDataService.getSuppliers({ active: true, size: 200 }).then((r) => setSuppliers(r.content)).catch(console.error)
    masterDataService.getWarehouses({ active: true, size: 100 }).then((r) => setWarehouses(r.content)).catch(console.error)
    masterDataService.getItems({ active: true, size: 200 }).then((r) => setItems(r.content)).catch(console.error)
  }, [load, refreshRejectedIqcs])

  const selectedIqc = selectedIqcId
    ? rejectedIqcs.find((x) => x.id === selectedIqcId) ?? null
    : null
  const remainingIqcRejected = selectedIqc
    ? Math.max(
        0,
        Number(selectedIqc.rejectedQuantity ?? 0) -
          Number(selectedIqc.rtvReturnedQuantity ?? 0)
      )
    : null

  const handleSelectIqc = (idStr: string) => {
    const id = idStr ? Number(idStr) : null
    setSelectedIqcId(id)
    if (!id) return
    const iqc = rejectedIqcs.find((x) => x.id === id)
    if (!iqc) return
    const remaining = Math.max(
      0,
      Number(iqc.rejectedQuantity ?? 0) - Number(iqc.rtvReturnedQuantity ?? 0)
    )
    setSupplierId(iqc.supplierId)
    setWarehouseId(iqc.warehouseId)
    setItemId(iqc.itemId)
    setQuantity(String(remaining))
    setUnitPrice('')
    setReason(`Rejected on ${iqc.inspectionNumber} (${iqc.itemName})`)
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!supplierId || !warehouseId || !itemId || !reason.trim()) {
      toast.error('Supplier, warehouse, item, and reason are required.')
      return
    }
    const parsedQty = Number(quantity)
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      toast.error('Return quantity must be greater than zero.')
      return
    }
    if (remainingIqcRejected !== null && parsedQty > remainingIqcRejected) {
      toast.error(
        `Return quantity (${parsedQty}) cannot exceed remaining rejected IQC quantity (${remainingIqcRejected}).`
      )
      return
    }
    const parsedPrice = unitPrice.trim() === '' ? undefined : Number(unitPrice)
    if (parsedPrice !== undefined && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      toast.error('Unit price cannot be negative.')
      return
    }
    setIsSubmitting(true)
    try {
      await qualityService.createDebitNote({
        supplierId,
        warehouseId,
        incomingInspectionId: selectedIqcId ?? undefined,
        reason: reason.trim(),
        notes: notes.trim() || undefined,
        items: [
          {
            itemId,
            quantity: parsedQty,
            unitPrice: parsedPrice,
          },
        ],
      })
      toast.success('RTV Debit Note issued & stock deducted')
      setIsModalOpen(false)
      setSelectedIqcId(null)
      setNotes('')
      load()
      refreshRejectedIqcs()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to issue debit note.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const filtered = debitNotes.filter((dn) => {
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    return (
      dn.debitNoteNumber.toLowerCase().includes(q) ||
      dn.supplierName.toLowerCase().includes(q) ||
      (dn.purchaseInvoiceNumber ?? '').toLowerCase().includes(q)
    )
  })

  const totalDebitValue = debitNotes.reduce((acc, d) => acc + Number(d.totalAmount ?? 0), 0)

  return (
    <>
      <ListPageShell
        stickyContent
        toolbar={
          <SearchInput
            placeholder="Search PDN #, supplier, invoice #"
            value={search}
            onChange={setSearch}
            className="w-64 sm:w-72"
          />
        }
        metrics={
          <SummaryStrip
            items={[
              { label: 'Debit notes issued', value: debitNotes.length },
              { label: 'Total debit value', value: formatMoney(totalDebitValue, currency) },
              { label: 'IQC rejections available', value: rejectedIqcs.length },
            ]}
          />
        }
      >
        {error && (
          <div className="mb-4">
            <Alert variant="destructive">{error}</Alert>
          </div>
        )}
        <TableDetailLayout
          open={Boolean(selectedDebitNote)}
          detail={
            <Drawer
              isOpen={Boolean(selectedDebitNote)}
              onClose={() => setSelectedDebitNote(null)}
              width="md" recordKey={selectedDebitNote?.id} title={selectedDebitNote ? `Debit note · ${selectedDebitNote.debitNoteNumber}` : undefined}
            >
              {selectedDebitNote && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium uppercase tracking-[0.04em] text-ink-tertiary">
                      <FileMinus2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                      RTV Debit Note
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          void qualityService.downloadDebitNotePdf(
                            selectedDebitNote.id,
                            selectedDebitNote.debitNoteNumber
                          )
                        }
                        title="Download PDF"
                        aria-label="Download PDF"
                        className="flex h-7 w-7 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5 stroke-[1.6]" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Badge variant={selectedDebitNote.status === 'POSTED' ? 'success' : 'neutral'}>
                        {selectedDebitNote.status}
                      </Badge>
                      <div className="flex items-baseline justify-between gap-3">
                        <h2 className="tabular-nums text-[26px] leading-[1.2] font-normal tracking-[-0.025em] text-ink">
                          {formatMoney(selectedDebitNote.totalAmount, currency)}
                        </h2>
                        <span className="tabular-nums text-[13px] text-ink-tertiary">
                          {selectedDebitNote.debitNoteNumber}
                        </span>
                      </div>
                      <p className="text-[13.5px] text-ink-subtle">
                        {selectedDebitNote.supplierName}
                        {selectedDebitNote.supplierCode ? ` · ${selectedDebitNote.supplierCode}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          void qualityService.downloadDebitNotePdf(
                            selectedDebitNote.id,
                            selectedDebitNote.debitNoteNumber
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5 text-ink-subtle" />
                        Download PDF
                      </Button>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-b border-hairline/70 pb-4 text-xs">
                    <div>
                      <dt className="text-ink-tertiary">Debit Note #</dt>
                      <dd className="mt-1 font-medium text-ink tabular-nums">
                        {selectedDebitNote.debitNoteNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-tertiary">Date</dt>
                      <dd className="mt-1 text-ink tabular-nums">
                        {formatShortDate(selectedDebitNote.debitNoteDate)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-tertiary">Supplier</dt>
                      <dd className="mt-1 font-medium text-ink truncate">
                        {selectedDebitNote.supplierName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-tertiary">Warehouse</dt>
                      <dd className="mt-1 text-ink truncate">
                        {selectedDebitNote.warehouseName || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-tertiary">Ref Invoice</dt>
                      <dd className="mt-1 text-ink tabular-nums">
                        {selectedDebitNote.purchaseInvoiceNumber || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-tertiary">Tax</dt>
                      <dd className="mt-1 text-ink tabular-nums">
                        {formatMoney(selectedDebitNote.taxAmount, currency)}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-ink-tertiary">Return reason</dt>
                      <dd className="mt-1 text-ink">{selectedDebitNote.reason}</dd>
                    </div>
                    {selectedDebitNote.notes && (
                      <div className="col-span-2 border-t border-hairline/60 pt-3">
                        <dt className="text-ink-tertiary">Remarks</dt>
                        <dd className="mt-0.5 text-ink whitespace-pre-wrap">
                          {selectedDebitNote.notes}
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="space-y-2">
                    <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                      Returned items ({selectedDebitNote.items.length})
                    </h3>
                    <Table variant="list" bare>
                      <THead>
                        <tr>
                          <TH>Item</TH>
                          <TH className="text-right">Qty</TH>
                          <TH className="text-right">Rate</TH>
                          <TH className="text-right">Total</TH>
                        </tr>
                      </THead>
                      <TBody>
                        {selectedDebitNote.items.map((line) => (
                          <TR key={line.id}>
                            <TD>
                              <p className="font-medium text-ink">{line.itemName}</p>
                              <p className="text-[11.5px] text-ink-tertiary">
                                {line.itemCode} · {line.unitOfMeasure}
                              </p>
                            </TD>
                            <TD className="text-right tabular-nums text-ink-subtle">
                              {formatQuantity(line.quantity)}
                            </TD>
                            <TD className="text-right tabular-nums text-ink-subtle">
                              {formatMoney(line.unitPrice, currency)}
                            </TD>
                            <TD className="text-right tabular-nums font-medium text-ink">
                              {formatMoney(line.lineTotal, currency)}
                            </TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  </div>
                </div>
              )}
            </Drawer>
          }
        >
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Debit Note #</TH>
                <TH data-detail-secondary>Date</TH>
                <TH>Supplier</TH>
                <TH data-detail-secondary>Ref Invoice</TH>
                <TH data-detail-secondary>Reason</TH>
                <TH className="text-right">Total</TH>
                <TH>Status</TH>
                <TH aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {isLoading ? (
                <TR>
                  <TD colSpan={8} className="py-10 text-center text-ink-tertiary">
                    Loading purchase debit notes...
                  </TD>
                </TR>
              ) : filtered.length === 0 ? (
                <TR className="hover:bg-transparent">
                  <TD colSpan={8} className="p-0">
                    <TableEmptyState
                      icon={<FileMinus2 className="h-5 w-5" />}
                      title="No Return-to-Vendor debit notes yet"
                      description="Return rejected inbound stock to suppliers and automatically adjust payables."
                      action={
                        <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)}>
                          <Plus className="h-3.5 w-3.5" />
                          Issue debit note
                        </Button>
                      }
                    />
                  </TD>
                </TR>
              ) : (
                filtered.map((dn) => (
                  <TR
                    key={dn.id}
                    clickable selected={selectedDebitNote?.id === dn.id} aria-expanded={selectedDebitNote?.id === dn.id}
                    onClick={() => setSelectedDebitNote(dn)}
                  >
                    <TD className="font-medium text-ink tabular-nums">{dn.debitNoteNumber}</TD>
                    <TD data-detail-secondary className="text-ink-subtle tabular-nums">
                      {formatShortDate(dn.debitNoteDate)}
                    </TD>
                    <TD className="text-ink">{dn.supplierName}</TD>
                    <TD data-detail-secondary className="text-ink-subtle tabular-nums">
                      {dn.purchaseInvoiceNumber || '—'}
                    </TD>
                    <TD data-detail-secondary className="text-ink-subtle max-w-[240px] truncate">{dn.reason}</TD>
                    <TD className="text-right font-medium text-ink tabular-nums">
                      {formatMoney(dn.totalAmount, currency)}
                    </TD>
                    <TD>
                      <Badge variant="success" size="sm">
                        {dn.status}
                      </Badge>
                    </TD>
                    <TD className="w-[1%] whitespace-nowrap text-right">
                      <RowActions>
                        <RowActionButton
                          label="Download PDF"
                          icon={<Download />}
                          onClick={() =>
                            void qualityService.downloadDebitNotePdf(dn.id, dn.debitNoteNumber)
                          }
                        />
                      </RowActions>
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </TableDetailLayout>
      </ListPageShell>

      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          if (!isSubmitting) setIsModalOpen(false)
        }}
        className="!max-w-[520px]"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <ModalHeader
            title="Issue RTV Debit Note"
            subtitle="Deduct rejected inbound stock and offset supplier payable."
            onClose={() => setIsModalOpen(false)}
            disabled={isSubmitting}
          />
          {rejectedIqcs.length > 0 ? (
            <Select
              label="Link rejected IQC (optional)"
              searchable
              value={selectedIqcId ?? ''}
              onChange={handleSelectIqc}
              options={rejectedIqcs.map((i) => {
                const rem = Math.max(
                  0,
                  Number(i.rejectedQuantity ?? 0) - Number(i.rtvReturnedQuantity ?? 0)
                )
                return {
                  value: i.id,
                  label: `${i.inspectionNumber} · ${i.itemName}`,
                  meta: `${i.supplierName} · Rem ${rem} of ${i.rejectedQuantity}`,
                }
              })}
              placeholder="Select rejected Incoming Inspection"
            />
          ) : (
            <p className="rounded-md border border-hairline bg-surface-2/60 px-3 py-2 text-[12px] text-ink-subtle">
              All rejected incoming inspections have already been returned. You can still issue a manual supplier return below.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Supplier"
              searchable
              disabled={Boolean(selectedIqc) || isSubmitting}
              value={supplierId ?? ''}
              onChange={(v) => setSupplierId(v ? Number(v) : null)}
              options={suppliers.map((s) => ({
                value: s.id,
                label: s.name,
                meta: s.supplierCode,
              }))}
              placeholder="Select supplier"
            />
            <Select
              label="Return warehouse"
              disabled={Boolean(selectedIqc) || isSubmitting}
              value={warehouseId ?? ''}
              onChange={(v) => setWarehouseId(v ? Number(v) : null)}
              options={warehouses.map((w) => ({
                value: w.id,
                label: w.name,
                meta: w.warehouseCode,
              }))}
              placeholder="Select warehouse"
            />
          </div>
          <Select
            label="Item returned"
            searchable
            disabled={Boolean(selectedIqc) || isSubmitting}
            value={itemId ?? ''}
            onChange={(v) => setItemId(v ? Number(v) : null)}
            options={items.map((i) => ({
              value: i.id,
              label: i.name,
              meta: i.itemCode,
            }))}
            placeholder="Select item"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Return quantity"
              type="number"
              min="0.001"
              max={remainingIqcRejected ?? undefined}
              step="any"
              value={quantity}
              hint={
                remainingIqcRejected !== null
                  ? `Max returnable: ${remainingIqcRejected}`
                  : undefined
              }
              onChange={(e) => setQuantity(e.target.value)}
            />
            <Input
              label="Unit price (optional)"
              type="number"
              min="0"
              step="0.01"
              placeholder="Auto from PO / Invoice"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
            />
          </div>
          <Input
            label="Return reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Textarea
            label="Remarks (optional)"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              Issue Debit Note
            </Button>
          </div>
        </form>
      </Modal>

    </>
  )
}
