import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Download, FileMinus2, Plus } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input, SearchInput, Textarea } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
} from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatShortDate } from '../../lib/format'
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

  const [selectedIqcId, setSelectedIqcId] = useState<number | null>(null)
  const [supplierId, setSupplierId] = useState<number | null>(null)
  const [warehouseId, setWarehouseId] = useState<number | null>(null)
  const [itemId, setItemId] = useState<number | null>(null)
  const [quantity, setQuantity] = useState('1')
  const [unitPrice, setUnitPrice] = useState('0')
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

  useEffect(() => {
    load()
    qualityService
      .getIncomingInspections({ status: 'COMPLETED', size: 100 })
      .then((r) =>
        setRejectedIqcs(r.content.filter((i) => Number(i.rejectedQuantity ?? 0) > 0))
      )
      .catch(console.error)
    masterDataService.getSuppliers({ active: true, size: 200 }).then((r) => setSuppliers(r.content)).catch(console.error)
    masterDataService.getWarehouses({ active: true, size: 100 }).then((r) => setWarehouses(r.content)).catch(console.error)
    masterDataService.getItems({ active: true, size: 200 }).then((r) => setItems(r.content)).catch(console.error)
  }, [load])

  const handleSelectIqc = (idStr: string) => {
    const id = idStr ? Number(idStr) : null
    setSelectedIqcId(id)
    if (!id) return
    const iqc = rejectedIqcs.find((x) => x.id === id)
    if (!iqc) return
    setSupplierId(iqc.supplierId)
    setWarehouseId(iqc.warehouseId)
    setItemId(iqc.itemId)
    setQuantity(String(iqc.rejectedQuantity ?? 1))
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!supplierId || !warehouseId || !itemId || !reason.trim()) {
      toast.error('Supplier, warehouse, item, and reason are required.')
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
            quantity: Number(quantity || 1),
            unitPrice: Number(unitPrice || 0),
          },
        ],
      })
      toast.success('RTV Debit Note issued & stock deducted')
      setIsModalOpen(false)
      setSelectedIqcId(null)
      setNotes('')
      load()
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
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH>Debit Note #</TH>
              <TH>Date</TH>
              <TH>Supplier</TH>
              <TH>Ref Invoice</TH>
              <TH>Reason</TH>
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
                <TR key={dn.id}>
                  <TD className="font-medium text-ink tabular-nums">{dn.debitNoteNumber}</TD>
                  <TD className="text-ink-subtle tabular-nums">
                    {formatShortDate(dn.debitNoteDate)}
                  </TD>
                  <TD className="text-ink">{dn.supplierName}</TD>
                  <TD className="text-ink-subtle tabular-nums">
                    {dn.purchaseInvoiceNumber || '—'}
                  </TD>
                  <TD className="text-ink-subtle max-w-[240px] truncate">{dn.reason}</TD>
                  <TD className="text-right font-medium text-ink tabular-nums">
                    {formatMoney(dn.totalAmount, currency)}
                  </TD>
                  <TD>
                    <Badge variant="success" size="sm">
                      {dn.status}
                    </Badge>
                  </TD>
                  <TD className="text-right">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void qualityService.downloadDebitNotePdf(dn.id, dn.debitNoteNumber)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      PDF
                    </Button>
                  </TD>
                </TR>
              ))
            )}
          </TBody>
        </Table>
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
          {rejectedIqcs.length > 0 && (
            <Select
              label="Link rejected IQC (optional)"
              searchable
              value={selectedIqcId ?? ''}
              onChange={handleSelectIqc}
              options={rejectedIqcs.map((i) => ({
                value: i.id,
                label: `${i.inspectionNumber} · ${i.itemName}`,
                meta: `${i.supplierName} · Rej ${i.rejectedQuantity}`,
              }))}
              placeholder="Select rejected Incoming Inspection"
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Supplier"
              searchable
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
              step="any"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <Input
              label="Unit price (optional if invoice linked)"
              type="number"
              min="0"
              step="0.01"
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
