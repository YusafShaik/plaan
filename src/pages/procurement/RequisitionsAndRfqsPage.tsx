import { useCallback, useEffect, useState } from 'react'
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Download,
  FilePlus2,
  GitCompare,
  Plus,
  Send,
  Trash2,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Modal, ModalFooter, ModalHeader } from '../../components/ui/Modal'
import { Input, Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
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
import { procurementService } from '../../services/procurementService'
import { masterDataService } from '../../services/masterDataService'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
import type { Item, Supplier, Warehouse } from '../../types/masterData'
import type {
  PurchaseRequisition,
  PurchaseRequisitionStatus,
  RfqComparisonMatrix,
  SupplierRfq,
} from '../../types/procurement'

const PR_STATUS_BADGE: Record<PurchaseRequisitionStatus, { variant: BadgeVariant; label: string }> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  PENDING_APPROVAL: { variant: 'warning', label: 'Pending approval' },
  APPROVED: { variant: 'info', label: 'Approved' },
  RFQ_SENT: { variant: 'info', label: 'RFQ sent' },
  ORDERED: { variant: 'success', label: 'Ordered' },
  REJECTED: { variant: 'destructive', label: 'Rejected' },
}

export function RequisitionsAndRfqsPage() {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const [requisitions, setRequisitions] = useState<PurchaseRequisition[]>([])
  const [rfqs, setRfqs] = useState<SupplierRfq[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [items, setItems] = useState<Item[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])

  // Create PR Modal
  const [isPrModalOpen, setIsPrModalOpen] = useState(false)
  const [prDept, setPrDept] = useState('')
  const [prReqDate, setPrReqDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [prWhId, setPrWhId] = useState('')
  const [prNotes, setPrNotes] = useState('')
  const [prLines, setPrLines] = useState<Array<{ itemId: string; quantity: string; price: string }>>([
    { itemId: '', quantity: '1', price: '' },
  ])
  const [creatingPr, setCreatingPr] = useState(false)

  // Create RFQ Modal
  const [rfqTargetPr, setRfqTargetPr] = useState<PurchaseRequisition | null>(null)
  const [rfqTitle, setRfqTitle] = useState('')
  const [rfqDeadline, setRfqDeadline] = useState('')
  const [rfqNotes, setRfqNotes] = useState('')
  const [rfqVendorIds, setRfqVendorIds] = useState<Set<number>>(new Set())
  const [creatingRfq, setCreatingRfq] = useState(false)

  // RFQ Comparison Matrix Drawer + Quote Entry
  const [activeRfq, setActiveRfq] = useState<SupplierRfq | null>(null)
  const [matrix, setMatrix] = useState<RfqComparisonMatrix | null>(null)
  const [selectedAwardIds, setSelectedAwardIds] = useState<Set<number>>(new Set())
  const [quoteSupplierId, setQuoteSupplierId] = useState('')
  const [quoteNum, setQuoteNum] = useState('')
  const [quoteTerms, setQuoteTerms] = useState('')
  const [quoteInputs, setQuoteInputs] = useState<
    Record<number, { unitPrice: string; gstPercent: string; freight: string; leadDays: string }>
  >({})
  const [savingQuote, setSavingQuote] = useState(false)
  const [awarding, setAwarding] = useState(false)

  const loadAll = useCallback(() => {
    setLoading(true)
    Promise.all([procurementService.listRequisitions(), procurementService.listRfqs()])
      .then(([prList, rfqList]) => {
        setRequisitions(prList)
        setRfqs(rfqList)
        setError(null)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load PRs & RFQs')
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  useEffect(() => {
    if (!isPrModalOpen && !rfqTargetPr) return
    if (items.length === 0) {
      masterDataService.getItems({ active: true, size: 200 }).then((r) => setItems(r.content)).catch(() => {})
    }
    if (warehouses.length === 0) {
      masterDataService.getWarehouses({ active: true, size: 50 }).then((r) => {
        setWarehouses(r.content)
        if (!prWhId && r.content.length > 0) setPrWhId(String(r.content[0].id))
      }).catch(() => {})
    }
    if (suppliers.length === 0) {
      masterDataService.getSuppliers({ active: true, size: 100 }).then((r) => setSuppliers(r.content)).catch(() => {})
    }
  }, [isPrModalOpen, rfqTargetPr, items.length, warehouses.length, suppliers.length, prWhId])

  const openRfqDrawer = async (rfq: SupplierRfq) => {
    setActiveRfq(rfq)
    setSelectedAwardIds(new Set())
    try {
      const m = await procurementService.getRfqMatrix(rfq.id)
      setMatrix(m)
      const pr = requisitions.find((p) => p.id === rfq.requisitionId)
      if (pr) {
        const defaults: typeof quoteInputs = {}
        pr.items.forEach((line) => {
          defaults[line.itemId] = {
            unitPrice: String(line.estimatedUnitPrice || 0),
            gstPercent: '18',
            freight: '0',
            leadDays: '7',
          }
        })
        setQuoteInputs(defaults)
      }
      if (rfq.vendors.length > 0) {
        setQuoteSupplierId(String(rfq.vendors[0].supplierId))
      }
    } catch {
      setMatrix(null)
    }
  }

  const handleCreatePr = async (e: React.FormEvent) => {
    e.preventDefault()
    const valid = prLines.filter((l) => l.itemId && Number(l.quantity) > 0)
    if (!prWhId || valid.length === 0) {
      toast.error('Select a warehouse and at least one item.')
      return
    }
    setCreatingPr(true)
    try {
      await procurementService.createRequisition({
        department: prDept.trim() || undefined,
        requiredByDate: prReqDate || undefined,
        receivingWarehouseId: Number(prWhId),
        notes: prNotes.trim() || undefined,
        items: valid.map((l) => ({
          itemId: Number(l.itemId),
          quantity: Number(l.quantity),
          estimatedUnitPrice: l.price !== '' ? Number(l.price) : undefined,
        })),
      })
      toast.success('Purchase requisition created')
      setIsPrModalOpen(false)
      setPrDept('')
      setPrNotes('')
      setPrLines([{ itemId: '', quantity: '1', price: '' }])
      loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create PR')
    } finally {
      setCreatingPr(false)
    }
  }

  const handleSubmitPr = async (id: number) => {
    try {
      const updated = await procurementService.submitRequisition(id)
      toast.success(
        updated.status === 'PENDING_APPROVAL'
          ? `${updated.prNumber} submitted for approval`
          : `${updated.prNumber} approved`
      )
      loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit PR')
    }
  }

  const handleCreateRfq = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rfqTargetPr || rfqVendorIds.size === 0 || !rfqTitle.trim()) {
      toast.error('Title and at least one supplier are required.')
      return
    }
    setCreatingRfq(true)
    try {
      const created = await procurementService.createRfq({
        requisitionId: rfqTargetPr.id,
        title: rfqTitle.trim(),
        responseDeadline: rfqDeadline || undefined,
        notes: rfqNotes.trim() || undefined,
        supplierIds: Array.from(rfqVendorIds),
      })
      toast.success(`Created ${created.rfqNumber}`)
      setRfqTargetPr(null)
      loadAll()
      void openRfqDrawer(created)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create RFQ')
    } finally {
      setCreatingRfq(false)
    }
  }

  const handleRecordQuote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeRfq || !quoteSupplierId) return
    const pr = requisitions.find((p) => p.id === activeRfq.requisitionId)
    if (!pr) return
    setSavingQuote(true)
    try {
      const updated = await procurementService.recordRfqQuote(activeRfq.id, {
        supplierId: Number(quoteSupplierId),
        quoteNumber: quoteNum.trim() || undefined,
        paymentTerms: quoteTerms.trim() || undefined,
        items: pr.items.map((line) => {
          const inp = quoteInputs[line.itemId]
          return {
            itemId: line.itemId,
            requisitionItemId: line.id,
            quantity: line.quantity,
            unitPrice: Number(inp?.unitPrice || 0),
            gstPercent: Number(inp?.gstPercent || 0),
            freightOrOtherCharges: Number(inp?.freight || 0),
            leadTimeDays: Number(inp?.leadDays || 0),
          }
        }),
      })
      toast.success('Supplier quote recorded')
      setActiveRfq(updated)
      const m = await procurementService.getRfqMatrix(updated.id)
      setMatrix(m)
      loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save quote')
    } finally {
      setSavingQuote(false)
    }
  }

  const handleAwardSelected = async (idsToAward?: number[]) => {
    if (!activeRfq) return
    const ids = idsToAward ?? Array.from(selectedAwardIds)
    if (ids.length === 0) {
      toast.error('Select at least one quote cell to award.')
      return
    }
    setAwarding(true)
    try {
      const pos = await procurementService.awardRfqLines(activeRfq.id, ids)
      toast.success(`Generated ${pos.length} Draft Purchase Order(s): ${pos.map((p) => p.poNumber).join(', ')}`)
      setSelectedAwardIds(new Set())
      const [m, updatedRfq] = await Promise.all([
        procurementService.getRfqMatrix(activeRfq.id),
        procurementService.listRfqs(),
      ])
      setMatrix(m)
      setActiveRfq(updatedRfq.find((r) => r.id === activeRfq.id) ?? activeRfq)
      loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to award quote lines')
    } finally {
      setAwarding(false)
    }
  }

  const awardLowestAll = () => {
    if (!matrix) return
    const ids = matrix.rows
      .map((r) => r.lowestCostQuoteItemId)
      .filter((id): id is number => id != null)
    if (ids.length === 0) {
      toast.error('Record at least one supplier quote before awarding.')
      return
    }
    void handleAwardSelected(ids)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SummaryStrip
          items={[
            { label: 'Requisitions', value: requisitions.length, hint: 'Internal requests' },
            {
              label: 'Ready for RFQ',
              value: requisitions.filter((r) => r.status === 'APPROVED').length,
              hint: 'Approved PRs',
              tone: 'info',
            },
            {
              label: 'Active RFQs',
              value: rfqs.filter((r) => r.status !== 'CLOSED' && r.status !== 'AWARDED').length,
              hint: 'Awaiting quotes/award',
              tone: 'warning',
            },
            {
              label: 'Awarded RFQs',
              value: rfqs.filter((r) => r.status === 'AWARDED').length,
              hint: 'Converted to PO',
              tone: 'success',
            },
          ]}
        />
        <Button variant="primary" size="sm" onClick={() => setIsPrModalOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          New requisition
        </Button>
      </div>

      {loading && requisitions.length === 0 ? (
        <PanelLoading message="Loading requisitions and RFQs..." />
      ) : error ? (
        <PanelError message={error} onRetry={loadAll} />
      ) : (
        <div className="space-y-6">
          {/* Purchase Requisitions Table */}
          <div className="space-y-2">
            <h3 className="text-[13px] font-medium text-ink">Purchase Requisitions</h3>
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>PR #</TH>
                  <TH>Requester &amp; Dept</TH>
                  <TH>Warehouse</TH>
                  <TH className="text-right">Est. total</TH>
                  <TH>Required by</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Actions</TH>
                </tr>
              </THead>
              <TBody>
                {requisitions.length === 0 ? (
                  <TR>
                    <TD colSpan={7} className="p-0">
                      <TableEmptyState
                        icon={<ClipboardList className="h-5 w-5" />}
                        title="No purchase requisitions yet"
                        description="Create an internal purchase requisition to route for approval and solicit multi-supplier RFQs."
                      />
                    </TD>
                  </TR>
                ) : (
                  requisitions.map((pr) => {
                    const badge = PR_STATUS_BADGE[pr.status]
                    return (
                      <TR key={pr.id}>
                        <TD className="font-medium text-ink tabular-nums">{pr.prNumber}</TD>
                        <TD>
                          <p className="text-ink truncate">{pr.requestedBy}</p>
                          {pr.department && (
                            <p className="text-xs text-ink-tertiary">{pr.department}</p>
                          )}
                        </TD>
                        <TD className="text-xs text-ink-subtle">{pr.warehouseName}</TD>
                        <TD className="text-right tabular-nums text-xs font-medium text-ink">
                          {formatMoney(pr.estimatedTotal, currency)}
                        </TD>
                        <TD className="text-xs tabular-nums text-ink-subtle">
                          {pr.requiredByDate ? formatShortDate(pr.requiredByDate) : '—'}
                        </TD>
                        <TD>
                          <Badge variant={badge.variant} size="sm">
                            {badge.label}
                          </Badge>
                        </TD>
                        <TD className="text-right whitespace-nowrap">
                          {pr.status === 'DRAFT' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => void handleSubmitPr(pr.id)}
                            >
                              <Send className="h-3.5 w-3.5" />
                              Submit
                            </Button>
                          )}
                          {(pr.status === 'APPROVED' || pr.status === 'RFQ_SENT') && (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                setRfqTargetPr(pr)
                                setRfqTitle(`RFQ for ${pr.prNumber}`)
                                setRfqDeadline(pr.requiredByDate || '')
                                setRfqVendorIds(new Set())
                              }}
                            >
                              <FilePlus2 className="h-3.5 w-3.5" />
                              Create RFQ
                            </Button>
                          )}
                        </TD>
                      </TR>
                    )
                  })
                )}
              </TBody>
            </Table>
          </div>

          {/* Supplier RFQs Table */}
          <div className="space-y-2">
            <h3 className="text-[13px] font-medium text-ink">Supplier RFQs &amp; Quote Matrix</h3>
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>RFQ #</TH>
                  <TH>Title</TH>
                  <TH>PR Ref</TH>
                  <TH>Vendors / Quotes</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Compare &amp; Award</TH>
                </tr>
              </THead>
              <TBody>
                {rfqs.length === 0 ? (
                  <TR>
                    <TD colSpan={6} className="text-xs text-ink-subtle py-4 text-center">
                      No RFQs issued yet. Approve a Purchase Requisition and click &ldquo;Create RFQ&rdquo;.
                    </TD>
                  </TR>
                ) : (
                  rfqs.map((rfq) => (
                    <TR key={rfq.id} clickable onClick={() => void openRfqDrawer(rfq)}>
                      <TD className="text-ref-link tabular-nums">{rfq.rfqNumber}</TD>
                      <TD className="font-medium text-ink">{rfq.title}</TD>
                      <TD className="text-xs text-ink-subtle tabular-nums">{rfq.prNumber}</TD>
                      <TD className="text-xs text-ink-subtle tabular-nums">
                        {rfq.quotes.length} / {rfq.vendors.length} quoted
                      </TD>
                      <TD>
                        <Badge
                          variant={
                            rfq.status === 'AWARDED'
                              ? 'success'
                              : rfq.status === 'QUOTING'
                              ? 'info'
                              : 'warning'
                          }
                          size="sm"
                        >
                          {rfq.status}
                        </Badge>
                      </TD>
                      <TD className="text-right">
                        <Button size="sm" variant="secondary">
                          <GitCompare className="h-3.5 w-3.5" />
                          Matrix
                        </Button>
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </div>
        </div>
      )}

      {/* Create PR Modal */}
      <Modal isOpen={isPrModalOpen} onClose={() => !creatingPr && setIsPrModalOpen(false)} className="max-w-xl">
        <form onSubmit={handleCreatePr} className="space-y-4">
          <ModalHeader
            title="New Purchase Requisition"
            subtitle="Raise internal demand; submits through Approvals if rules are active."
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Department"
              value={prDept}
              onChange={(e) => setPrDept(e.target.value)}
              placeholder="e.g. Assembly"
            />
            <Input
              label="Required by"
              type="date"
              value={prReqDate}
              onChange={(e) => setPrReqDate(e.target.value)}
            />
            <Select
              label="Receiving warehouse *"
              value={prWhId}
              options={warehouses.map((w) => ({ value: String(w.id), label: w.name }))}
              onChange={setPrWhId}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-subtle">Requested items</span>
              <button
                type="button"
                onClick={() => setPrLines((p) => [...p, { itemId: '', quantity: '1', price: '' }])}
                className="text-xs font-medium text-primary cursor-pointer"
              >
                + Add line
              </button>
            </div>
            {prLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_90px_110px_28px] gap-2 items-center">
                <Select
                  dense
                  searchable
                  value={line.itemId}
                  options={items.map((i) => ({ value: String(i.id), label: `${i.name} (${i.itemCode})` }))}
                  onChange={(val) =>
                    setPrLines((prev) => prev.map((r, i) => (i === idx ? { ...r, itemId: val } : r)))
                  }
                  placeholder="Select item"
                />
                <Input
                  dense
                  type="number"
                  min="0.001"
                  step="any"
                  value={line.quantity}
                  onChange={(e) =>
                    setPrLines((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))
                  }
                  placeholder="Qty"
                />
                <Input
                  dense
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.price}
                  onChange={(e) =>
                    setPrLines((prev) => prev.map((r, i) => (i === idx ? { ...r, price: e.target.value } : r)))
                  }
                  placeholder="Est price"
                />
                {prLines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPrLines((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-ink-tertiary hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <Textarea
            label="Notes"
            rows={2}
            value={prNotes}
            onChange={(e) => setPrNotes(e.target.value)}
            placeholder="Specification or delivery instructions"
          />

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => setIsPrModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={creatingPr}>
              {creatingPr ? 'Saving...' : 'Create PR'}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* Create RFQ Modal */}
      <Modal isOpen={Boolean(rfqTargetPr)} onClose={() => !creatingRfq && setRfqTargetPr(null)}>
        <form onSubmit={handleCreateRfq} className="space-y-4">
          <ModalHeader
            title={`Create RFQ from ${rfqTargetPr?.prNumber ?? ''}`}
            subtitle="Invite 3+ suppliers to compare landed pricing and lead times."
          />
          <Input label="RFQ Title *" value={rfqTitle} onChange={(e) => setRfqTitle(e.target.value)} required />
          <Input
            label="Response deadline"
            type="date"
            value={rfqDeadline}
            onChange={(e) => setRfqDeadline(e.target.value)}
          />
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-ink-subtle">Select suppliers *</span>
            <div className="max-h-44 overflow-y-auto rounded-lg border border-hairline p-2 space-y-1">
              {suppliers.map((s) => (
                <label key={s.id} className="flex items-center gap-2 text-[13px] text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rfqVendorIds.has(s.id)}
                    onChange={(e) => {
                      const next = new Set(rfqVendorIds)
                      if (e.target.checked) next.add(s.id)
                      else next.delete(s.id)
                      setRfqVendorIds(next)
                    }}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  <span>{s.name}</span>
                  <span className="text-xs text-ink-tertiary">{s.supplierCode}</span>
                </label>
              ))}
            </div>
          </div>
          <Textarea label="Notes" rows={2} value={rfqNotes} onChange={(e) => setRfqNotes(e.target.value)} />
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => setRfqTargetPr(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={creatingRfq}>
              {creatingRfq ? 'Generating...' : 'Send RFQ'}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* RFQ Comparison Matrix Drawer */}
      {activeRfq && (
        <Drawer isOpen={Boolean(activeRfq)} onClose={() => setActiveRfq(null)} width="lg">
          <div className="space-y-6 pb-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-ink-tertiary">Supplier RFQ Comparison Matrix</span>
              <DrawerCloseButton onClick={() => setActiveRfq(null)} />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[22px] font-normal text-ink tabular-nums">
                  {activeRfq.rfqNumber}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={awarding}
                    onClick={awardLowestAll}
                  >
                    <Award className="h-3.5 w-3.5" />
                    Award lowest all
                  </Button>
                  {selectedAwardIds.size > 0 && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={awarding}
                      onClick={() => void handleAwardSelected()}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Award selected ({selectedAwardIds.size})
                    </Button>
                  )}
                </div>
              </div>
              <p className="text-sm text-ink-subtle">
                {activeRfq.title} · PR {activeRfq.prNumber}
              </p>

              {/* Vendor RFQ PDF downloads */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {activeRfq.vendors.map((v) => (
                  <Button
                    key={v.supplierId}
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void procurementService.downloadRfqVendorPdf(
                        activeRfq.id,
                        v.supplierId,
                        activeRfq.rfqNumber
                      )
                    }
                  >
                    <Download className="h-3 w-3" />
                    {v.supplierName} ({v.status})
                  </Button>
                ))}
              </div>
            </div>

            {/* Matrix Table */}
            {matrix && (
              <div className="space-y-2">
                <h3 className="text-[12.5px] font-medium text-ink-subtle">
                  Side-by-Side Comparison (Click quote cell to select for split PO award)
                </h3>
                <Table variant="list" bare>
                  <THead>
                    <tr>
                      <TH>Item &amp; Qty</TH>
                      {matrix.suppliers.length === 0 ? (
                        <TH>Quotes</TH>
                      ) : (
                        matrix.suppliers.map((sup) => (
                          <TH key={sup.supplierId}>
                            <div>{sup.supplierName}</div>
                            <div className="text-[11px] font-normal text-ink-tertiary">
                              Total: {formatMoney(sup.totalLandedCost, currency)}
                            </div>
                          </TH>
                        ))
                      )}
                    </tr>
                  </THead>
                  <TBody>
                    {matrix.rows.map((row) => (
                      <TR key={row.itemId}>
                        <TD>
                          <p className="font-medium text-ink">{row.itemName}</p>
                          <p className="text-xs text-ink-tertiary tabular-nums">
                            {row.itemCode} · {formatQuantity(row.requestedQuantity)} {row.unitOfMeasure}
                          </p>
                        </TD>
                        {matrix.suppliers.length === 0 ? (
                          <TD className="text-xs text-ink-subtle">No supplier quotes logged yet below.</TD>
                        ) : (
                          matrix.suppliers.map((sup) => {
                            const cell = row.cells.find((c) => c.supplierId === sup.supplierId)
                            if (!cell) {
                              return (
                                <TD key={sup.supplierId} className="text-xs text-ink-tertiary">
                                  No quote
                                </TD>
                              )
                            }
                            const isSelected = selectedAwardIds.has(cell.quoteItemId)
                            return (
                              <TD
                                key={sup.supplierId}
                                className={cn(
                                  'text-xs cursor-pointer transition-colors',
                                  cell.awarded
                                    ? 'bg-emerald-50/70'
                                    : isSelected
                                    ? 'bg-primary/10'
                                    : cell.lowestCost
                                    ? 'bg-emerald-50/40'
                                    : ''
                                )}
                                onClick={() => {
                                  if (cell.awarded) return
                                  const next = new Set(selectedAwardIds)
                                  if (next.has(cell.quoteItemId)) next.delete(cell.quoteItemId)
                                  else next.add(cell.quoteItemId)
                                  setSelectedAwardIds(next)
                                }}
                              >
                                <div className="font-medium text-ink tabular-nums">
                                  {formatMoney(cell.landedTotal, currency)}
                                </div>
                                <div className="text-[11px] text-ink-subtle tabular-nums">
                                  {formatMoney(cell.unitPrice, currency)} + {cell.gstPercent}% GST · {cell.leadTimeDays}d
                                </div>
                                <div className="flex flex-wrap gap-1 mt-0.5">
                                  {cell.lowestCost && <Badge variant="success" size="sm">Lowest</Badge>}
                                  {cell.fastestLead && <Badge variant="info" size="sm">Fastest</Badge>}
                                  {cell.awarded && <Badge variant="success" size="sm">Awarded</Badge>}
                                </div>
                              </TD>
                            )
                          })
                        )}
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            )}

            {/* Record / Update Supplier Quote Form */}
            <form onSubmit={handleRecordQuote} className="space-y-3 rounded-lg border border-hairline bg-surface-2/50 p-3.5">
              <h4 className="text-[12.5px] font-medium text-ink">Record Supplier Quote</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Select
                  dense
                  label="Supplier"
                  value={quoteSupplierId}
                  options={activeRfq.vendors.map((v) => ({
                    value: String(v.supplierId),
                    label: v.supplierName,
                  }))}
                  onChange={setQuoteSupplierId}
                />
                <Input
                  dense
                  label="Quote #"
                  value={quoteNum}
                  onChange={(e) => setQuoteNum(e.target.value)}
                  placeholder="SQ-101"
                />
                <Input
                  dense
                  label="Payment terms"
                  value={quoteTerms}
                  onChange={(e) => setQuoteTerms(e.target.value)}
                  placeholder="Net 30"
                />
              </div>

              {matrix?.rows.map((row) => {
                const inp = quoteInputs[row.itemId] ?? {
                  unitPrice: '0',
                  gstPercent: '18',
                  freight: '0',
                  leadDays: '7',
                }
                const setField = (k: keyof typeof inp, v: string) =>
                  setQuoteInputs((prev) => ({ ...prev, [row.itemId]: { ...inp, [k]: v } }))
                return (
                  <div key={row.itemId} className="grid grid-cols-[1.2fr_90px_70px_80px_70px] gap-2 items-end">
                    <div className="text-xs font-medium text-ink truncate pb-1">
                      {row.itemName} ({formatQuantity(row.requestedQuantity)})
                    </div>
                    <Input
                      dense
                      label="Unit price"
                      type="number"
                      min="0"
                      step="0.01"
                      value={inp.unitPrice}
                      onChange={(e) => setField('unitPrice', e.target.value)}
                    />
                    <Input
                      dense
                      label="GST %"
                      type="number"
                      min="0"
                      step="0.1"
                      value={inp.gstPercent}
                      onChange={(e) => setField('gstPercent', e.target.value)}
                    />
                    <Input
                      dense
                      label="Freight"
                      type="number"
                      min="0"
                      step="0.01"
                      value={inp.freight}
                      onChange={(e) => setField('freight', e.target.value)}
                    />
                    <Input
                      dense
                      label="Lead (d)"
                      type="number"
                      min="0"
                      value={inp.leadDays}
                      onChange={(e) => setField('leadDays', e.target.value)}
                    />
                  </div>
                )
              })}

              <div className="flex justify-end">
                <Button type="submit" size="sm" variant="primary" disabled={savingQuote}>
                  {savingQuote ? 'Saving quote...' : 'Save supplier quote'}
                </Button>
              </div>
            </form>
          </div>
        </Drawer>
      )}
    </div>
  )
}
