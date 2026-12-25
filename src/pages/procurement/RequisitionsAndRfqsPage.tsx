import { useCallback, useEffect, useState } from 'react'
import {
  Award,
  Ban,
  CheckCircle2,
  ClipboardList,
  Download,
  FilePlus2,
  GitCompare,
  Pencil,
  Plus,
  Send,
  Trash2,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Modal, ModalFooter, ModalHeader } from '../../components/ui/Modal'
import { Input, SearchInput, Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import {
  Table,
  TableDetailLayout,
  THead,
  TBody,
  TR,
  TH,
  TD,
  EntityMark,
  RowActions,
  RowActionButton,
  TableEmptyState,
} from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { procurementService } from '../../services/procurementService'
import { masterDataService } from '../../services/masterDataService'
import { orgConfigService } from '../../services/orgConfigService'
import { ApprovalTimelineCard, formatApprovalTarget } from './PurchaseOrderDetailsModal'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { confirmAction, toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
import type { ApprovalRequest, OrgUser } from '../../types/config'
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
  CANCELLED: { variant: 'neutral', label: 'Cancelled' },
}

const RFQ_STATUS_BADGE: Record<string, { variant: BadgeVariant; label: string }> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  OPEN: { variant: 'warning', label: 'Open' },
  SENT: { variant: 'warning', label: 'Awaiting quotes' },
  QUOTING: { variant: 'info', label: 'Quoting' },
  AWARDED: { variant: 'success', label: 'Awarded' },
  CLOSED: { variant: 'neutral', label: 'Closed' },
}

const VENDOR_QUOTE_STATUS: Record<string, { variant: BadgeVariant; label: string }> = {
  INVITED: { variant: 'neutral', label: 'Invited' },
  QUOTED: { variant: 'success', label: 'Quoted' },
  DECLINED: { variant: 'destructive', label: 'Declined' },
}

export interface RequisitionsAndRfqsPageProps {
  isPrModalOpen?: boolean
  setIsPrModalOpen?: (open: boolean) => void
}

export function RequisitionsAndRfqsPage({
  isPrModalOpen: controlledPrOpen,
  setIsPrModalOpen: setControlledPrOpen,
}: RequisitionsAndRfqsPageProps = {}) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const [requisitions, setRequisitions] = useState<PurchaseRequisition[]>([])
  const [rfqs, setRfqs] = useState<SupplierRfq[]>([])
  const [activeTab, setActiveTab] = useState<'requisitions' | 'rfqs'>('requisitions')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [items, setItems] = useState<Item[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])

  // Create PR Modal
  const [internalPrModalOpen, setInternalPrModalOpen] = useState(false)
  const isPrModalOpen = controlledPrOpen !== undefined ? controlledPrOpen : internalPrModalOpen
  const setIsPrModalOpen = setControlledPrOpen ?? setInternalPrModalOpen
  const [prDept, setPrDept] = useState('')
  const [prReqDate, setPrReqDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [prWhId, setPrWhId] = useState('')
  const [prNotes, setPrNotes] = useState('')
  const [prLines, setPrLines] = useState<Array<{ itemId: string; quantity: string; price: string }>>([
    { itemId: '', quantity: '1', price: '' },
  ])
  const [creatingPr, setCreatingPr] = useState(false)
  const [prToEdit, setPrToEdit] = useState<PurchaseRequisition | null>(null)
  const [selectedPr, setSelectedPr] = useState<PurchaseRequisition | null>(null)
  const [prApprovals, setPrApprovals] = useState<Record<number, ApprovalRequest>>({})
  const [orgUsers, setOrgUsers] = useState<OrgUser[]>([])

  // Create RFQ Modal
  const [rfqTargetPr, setRfqTargetPr] = useState<PurchaseRequisition | null>(null)
  const [rfqTitle, setRfqTitle] = useState('')
  const [rfqDeadline, setRfqDeadline] = useState('')
  const [rfqNotes, setRfqNotes] = useState('')
  const [rfqVendorIds, setRfqVendorIds] = useState<Set<number>>(new Set())
  const [rfqVendorSearch, setRfqVendorSearch] = useState('')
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
  const [inviteVendorOpen, setInviteVendorOpen] = useState(false)
  const [inviteSearch, setInviteSearch] = useState('')
  const [invitingVendorId, setInvitingVendorId] = useState<number | null>(null)

  const loadAll = useCallback(() => {
    setLoading(true)
    Promise.all([
      procurementService.listRequisitions(),
      procurementService.listRfqs(),
      orgConfigService
        .getApprovalRequests({ entityType: 'PURCHASE_REQUISITION' })
        .catch(() => []),
      orgConfigService.getOrgUsers().catch(() => []),
    ])
      .then(([prList, rfqList, approvalList, usersList]) => {
        setRequisitions(prList)
        setSelectedPr((current) =>
          current ? prList.find((p) => p.id === current.id) ?? null : null
        )
        setRfqs(rfqList)
        const byPr: Record<number, ApprovalRequest> = {}
        for (const req of approvalList) {
          const existing = byPr[req.entityId]
          if (!existing || (req.status === 'PENDING' && existing.status !== 'PENDING')) {
            byPr[req.entityId] = req
          }
        }
        setPrApprovals(byPr)
        setOrgUsers(usersList)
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
    if (!isPrModalOpen && !rfqTargetPr && !activeRfq) return
    if ((isPrModalOpen || rfqTargetPr) && items.length === 0) {
      masterDataService.getItems({ active: true, size: 200 }).then((r) => setItems(r.content)).catch(() => {})
    }
    if (isPrModalOpen && warehouses.length === 0) {
      masterDataService.getWarehouses({ active: true, size: 50 }).then((r) => {
        setWarehouses(r.content)
        if (!prWhId && r.content.length > 0) setPrWhId(String(r.content[0].id))
      }).catch(() => {})
    }
    if ((rfqTargetPr || activeRfq) && suppliers.length === 0) {
      masterDataService.getSuppliers({ active: true, size: 100 }).then((r) => setSuppliers(r.content)).catch(() => {})
    }
  }, [isPrModalOpen, rfqTargetPr, activeRfq, items.length, warehouses.length, suppliers.length, prWhId])

  const openRfqDrawer = async (rfq: SupplierRfq) => {
    setActiveRfq(rfq)
    setInviteVendorOpen(false)
    setInviteSearch('')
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

  const resetPrForm = () => {
    setPrToEdit(null)
    setPrDept('')
    setPrNotes('')
    setPrReqDate(new Date().toISOString().slice(0, 10))
    setPrLines([{ itemId: '', quantity: '1', price: '' }])
  }

  const closePrModal = () => {
    setIsPrModalOpen(false)
    if (prToEdit) resetPrForm()
  }

  const handleOpenEditPr = (pr: PurchaseRequisition) => {
    setPrToEdit(pr)
    setPrDept(pr.department ?? '')
    setPrReqDate(pr.requiredByDate ?? '')
    setPrWhId(String(pr.receivingWarehouseId))
    setPrNotes(pr.notes ?? '')
    setPrLines(
      pr.items.map((line) => ({
        itemId: String(line.itemId),
        quantity: String(line.quantity),
        price: line.estimatedUnitPrice != null ? String(line.estimatedUnitPrice) : '',
      }))
    )
    setIsPrModalOpen(true)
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
      const payload = {
        department: prDept.trim() || undefined,
        requiredByDate: prReqDate || undefined,
        receivingWarehouseId: Number(prWhId),
        notes: prNotes.trim() || undefined,
        items: valid.map((l) => ({
          itemId: Number(l.itemId),
          quantity: Number(l.quantity),
          estimatedUnitPrice: l.price !== '' ? Number(l.price) : undefined,
        })),
      }
      if (prToEdit) {
        const updated = await procurementService.updateRequisition(prToEdit.id, payload)
        toast.success(`Updated ${updated.prNumber}`)
      } else {
        await procurementService.createRequisition(payload)
        toast.success('Purchase requisition created')
      }
      setIsPrModalOpen(false)
      resetPrForm()
      loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : prToEdit ? 'Failed to update PR' : 'Failed to create PR')
    } finally {
      setCreatingPr(false)
    }
  }

  const openCreateRfq = (pr: PurchaseRequisition) => {
    setRfqTargetPr(pr)
    setRfqTitle(`RFQ for ${pr.prNumber}`)
    setRfqDeadline(pr.requiredByDate || '')
    setRfqVendorIds(new Set())
    setRfqVendorSearch('')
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

  const handleCancelPr = async (pr: PurchaseRequisition) => {
    const ok = await confirmAction({
      title: `Cancel ${pr.prNumber}?`,
      description:
        pr.status === 'RFQ_SENT'
          ? 'This will cancel the requisition and close its open RFQ.'
          : pr.status === 'PENDING_APPROVAL'
            ? 'This will cancel the requisition and withdraw its pending approval request.'
            : 'This requisition will be marked cancelled and cannot be submitted.',
      confirmLabel: 'Cancel requisition',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await procurementService.cancelRequisition(pr.id)
      toast.success(`${pr.prNumber} cancelled`)
      loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel PR')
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

  const handleInviteVendor = async (supplierId: number) => {
    if (!activeRfq) return
    setInvitingVendorId(supplierId)
    try {
      const updated = await procurementService.inviteRfqVendors(activeRfq.id, [supplierId])
      setActiveRfq(updated)
      setQuoteSupplierId(String(supplierId))
      setInviteVendorOpen(false)
      setInviteSearch('')
      toast.success('Vendor invited to RFQ')
      loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to invite vendor')
    } finally {
      setInvitingVendorId(null)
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
      {controlledPrOpen === undefined && (
        <div className="flex justify-end">
          <Button variant="primary" size="sm" onClick={() => setIsPrModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New requisition
          </Button>
        </div>
      )}

      <UnderlineTabs
        value={activeTab}
        onChange={(id) => setActiveTab(id as 'requisitions' | 'rfqs')}
        items={[
          { id: 'requisitions', label: 'Purchase requisitions', count: requisitions.length },
          { id: 'rfqs', label: 'Supplier RFQs', count: rfqs.length },
        ]}
      />

      {loading && requisitions.length === 0 ? (
        <PanelLoading message="Loading requisitions and RFQs..." />
      ) : error ? (
        <PanelError message={error} onRetry={loadAll} />
      ) : activeTab === 'requisitions' ? (
        <TableDetailLayout
          open={Boolean(selectedPr)}
          detail={
            selectedPr && (
              <Drawer isOpen onClose={() => setSelectedPr(null)} width="lg" recordKey={selectedPr?.id} title={selectedPr ? `Purchase requisition · ${selectedPr.prNumber}` : undefined}>
                <div className="space-y-6 pb-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-[22px] font-normal tracking-tight text-ink tabular-nums">
                      {selectedPr.prNumber}
                    </h2>
                    <Badge variant={PR_STATUS_BADGE[selectedPr.status].variant} size="sm">
                      {PR_STATUS_BADGE[selectedPr.status].label}
                    </Badge>
                  </div>

                  {selectedPr.status !== 'ORDERED' && selectedPr.status !== 'CANCELLED' && (
                    <div className="flex flex-wrap items-center justify-end gap-2 py-2 border-y border-hairline/60">
                      {(selectedPr.status === 'DRAFT' || selectedPr.status === 'REJECTED') && (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setSelectedPr(null)
                              handleOpenEditPr(selectedPr)
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => void handleSubmitPr(selectedPr.id)}
                          >
                            <Send className="h-3.5 w-3.5" />
                            Submit
                          </Button>
                        </>
                      )}
                      {selectedPr.status === 'APPROVED' && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setSelectedPr(null)
                            openCreateRfq(selectedPr)
                          }}
                        >
                          <FilePlus2 className="h-3.5 w-3.5" />
                          Create RFQ
                        </Button>
                      )}
                      {selectedPr.status === 'RFQ_SENT' && (() => {
                        const linkedRfq = rfqs.find(
                          (r) => r.requisitionId === selectedPr.id && r.status !== 'CLOSED'
                        )
                        return linkedRfq ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setSelectedPr(null)
                              void openRfqDrawer(linkedRfq)
                            }}
                          >
                            <GitCompare className="h-3.5 w-3.5" />
                            Open {linkedRfq.rfqNumber}
                          </Button>
                        ) : null
                      })()}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        onClick={() => void handleCancelPr(selectedPr)}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Cancel
                      </Button>
                    </div>
                  )}

                  <ApprovalTimelineCard
                    approvalRequest={prApprovals[selectedPr.id] ?? null}
                    isPendingFallback={selectedPr.status === 'PENDING_APPROVAL'}
                    orgUsers={orgUsers}
                  />

                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-4 border-b border-hairline/70 pb-4 text-xs">
                    <div>
                      <dt className="text-ink-tertiary">Requested by</dt>
                      <dd className="mt-1 font-medium text-ink truncate">{selectedPr.requestedBy}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-tertiary">Department</dt>
                      <dd className="mt-1 text-ink truncate">{selectedPr.department || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-tertiary">Required by</dt>
                      <dd className="mt-1 text-ink tabular-nums">
                        {selectedPr.requiredByDate ? formatShortDate(selectedPr.requiredByDate) : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-tertiary">Est. total</dt>
                      <dd className="mt-1 font-medium text-ink tabular-nums">
                        {formatMoney(selectedPr.estimatedTotal, currency)}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-ink-tertiary">Receiving warehouse</dt>
                      <dd className="mt-1 text-ink truncate">
                        {selectedPr.warehouseName}{' '}
                        <span className="text-ink-tertiary">({selectedPr.warehouseCode})</span>
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-ink-tertiary">Last updated</dt>
                      <dd className="mt-1 text-ink tabular-nums">{formatShortDate(selectedPr.updatedAt)}</dd>
                    </div>
                    {selectedPr.notes && (
                      <div className="col-span-2 sm:col-span-4 border-t border-hairline/60 pt-3">
                        <dt className="text-ink-tertiary">Notes</dt>
                        <dd className="mt-0.5 text-ink whitespace-pre-wrap">{selectedPr.notes}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="space-y-2">
                    <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                      Requested items ({selectedPr.items.length})
                    </h3>
                    <Table variant="list" bare>
                      <THead>
                        <tr>
                          <TH>Item</TH>
                          <TH className="text-right">Qty</TH>
                          <TH className="text-right">Est. price</TH>
                          <TH className="text-right">Line total</TH>
                        </tr>
                      </THead>
                      <TBody>
                        {selectedPr.items.map((line) => (
                          <TR key={line.id}>
                            <TD>
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-ref text-ink-subtle shrink-0">{line.itemCode}</span>
                                <span className="text-ink truncate">{line.itemName}</span>
                              </div>
                            </TD>
                            <TD className="text-right tabular-nums">
                              {formatQuantity(line.quantity)} {line.unitOfMeasure || ''}
                            </TD>
                            <TD className="text-right tabular-nums">
                              {formatMoney(line.estimatedUnitPrice, currency)}
                            </TD>
                            <TD className="text-right tabular-nums font-medium text-ink">
                              {formatMoney(line.quantity * (line.estimatedUnitPrice || 0), currency)}
                            </TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  </div>
                </div>
              </Drawer>
            )
          }
        >
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH className="w-[13%]">PR #</TH>
                <TH className="w-[24%]">Requester &amp; dept</TH>
                <TH data-detail-secondary className="w-[17%]">Warehouse</TH>
                <TH className="w-[13%] text-right pr-6">Est. total</TH>
                <TH data-detail-secondary className="w-[12%]">Required by</TH>
                <TH className="w-[15%] text-right">Status</TH>
                <TH className="w-[6%] text-right" aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {requisitions.length === 0 ? (
                <TR className="hover:bg-transparent">
                  <TD colSpan={7} className="p-0">
                    <TableEmptyState
                      icon={<ClipboardList className="h-5 w-5" />}
                      title="No purchase requisitions yet"
                      description="Create an internal purchase requisition to route for approval and solicit multi-supplier RFQs."
                      action={
                        <Button variant="primary" size="sm" onClick={() => setIsPrModalOpen(true)}>
                          <Plus className="h-3.5 w-3.5" />
                          New requisition
                        </Button>
                      }
                    />
                  </TD>
                </TR>
              ) : (
                requisitions.map((pr) => {
                  const badge = PR_STATUS_BADGE[pr.status]
                  const isEditable = pr.status === 'DRAFT' || pr.status === 'REJECTED'
                  const canCancel = pr.status !== 'ORDERED' && pr.status !== 'CANCELLED'
                  const existingRfq = rfqs.find(
                    (r) => r.requisitionId === pr.id && r.status !== 'CLOSED'
                  )
                  const canCreateRfq = pr.status === 'APPROVED' && !existingRfq
                  const pendingPrReq =
                    pr.status === 'PENDING_APPROVAL' ? prApprovals[pr.id] : undefined
                  const prApproverNames = pendingPrReq
                    ? pendingPrReq.steps
                        .filter(
                          (s) =>
                            s.stepOrder === pendingPrReq.currentStepOrder &&
                            s.status === 'PENDING'
                        )
                        .map((s) => formatApprovalTarget(s, orgUsers))
                    : []
                  return (
                    <TR key={pr.id} clickable selected={selectedPr?.id === pr.id} aria-expanded={selectedPr?.id === pr.id} onClick={() => setSelectedPr(pr)}>
                      <TD className="whitespace-nowrap">
                        <span className="text-ref-link tabular-nums">{pr.prNumber}</span>
                      </TD>
                      <TD>
                        <p className="font-medium text-ink truncate">{pr.requestedBy}</p>
                        {pr.department && (
                          <p className="text-xs text-ink-tertiary truncate">{pr.department}</p>
                        )}
                      </TD>
                      <TD data-detail-secondary className="text-ink-subtle truncate">{pr.warehouseName}</TD>
                      <TD className="text-right pr-6 tabular-nums font-medium text-ink whitespace-nowrap">
                        {formatMoney(pr.estimatedTotal, currency)}
                      </TD>
                      <TD data-detail-secondary className="tabular-nums text-ink-subtle whitespace-nowrap">
                        {pr.requiredByDate ? formatShortDate(pr.requiredByDate) : '—'}
                      </TD>
                      <TD className="whitespace-nowrap text-right">
                        <Badge variant={badge.variant} size="sm">
                          {badge.label}
                        </Badge>
                        {prApproverNames.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-ink-tertiary truncate max-w-[200px] ml-auto">
                            Awaiting {prApproverNames.join(', ')}
                          </p>
                        )}
                      </TD>
                      <TD className="w-[1%] whitespace-nowrap text-right">
                        {(isEditable || canCreateRfq || existingRfq || canCancel) && (
                          <RowActions>
                            {isEditable ? (
                              <>
                                <RowActionButton
                                  label="Edit requisition"
                                  icon={<Pencil />}
                                  onClick={() => handleOpenEditPr(pr)}
                                />
                                <RowActionButton
                                  label="Submit requisition"
                                  icon={<Send />}
                                  tone="primary"
                                  onClick={() => void handleSubmitPr(pr.id)}
                                />
                              </>
                            ) : canCreateRfq ? (
                              <>
                                <RowActionButton
                                  label="Create RFQ"
                                  icon={<FilePlus2 />}
                                  tone="primary"
                                  onClick={() => openCreateRfq(pr)}
                                />
                                {canCancel && (
                                  <RowActionButton
                                    label="Cancel requisition"
                                    icon={<Ban />}
                                    tone="destructive"
                                    onClick={() => void handleCancelPr(pr)}
                                  />
                                )}
                              </>
                            ) : existingRfq ? (
                              <>
                                <RowActionButton
                                  label={`Open ${existingRfq.rfqNumber}`}
                                  icon={<GitCompare />}
                                  tone="primary"
                                  onClick={() => void openRfqDrawer(existingRfq)}
                                />
                                {canCancel && (
                                  <RowActionButton
                                    label="Cancel requisition"
                                    icon={<Ban />}
                                    tone="destructive"
                                    onClick={() => void handleCancelPr(pr)}
                                  />
                                )}
                              </>
                            ) : canCancel ? (
                              <RowActionButton
                                label="Cancel requisition"
                                icon={<Ban />}
                                tone="destructive"
                                onClick={() => void handleCancelPr(pr)}
                              />
                            ) : null}
                          </RowActions>
                        )}
                      </TD>
                    </TR>
                  )
                })
              )}
            </TBody>
          </Table>
        </TableDetailLayout>
      ) : (
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH className="w-[14%]">RFQ #</TH>
              <TH className="w-[34%]">Title</TH>
              <TH className="w-[14%]">PR ref</TH>
              <TH className="w-[20%]">Quotes received</TH>
              <TH className="w-[18%] text-right">Status</TH>
              <TH className="w-[1%] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {rfqs.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={6} className="p-0">
                  <TableEmptyState
                    icon={<GitCompare className="h-5 w-5" />}
                    title="No RFQs issued yet"
                    description="Approve a purchase requisition and click Create RFQ to compare supplier quotes side by side."
                  />
                </TD>
              </TR>
            ) : (
              rfqs.map((rfq) => {
                const statusMeta = RFQ_STATUS_BADGE[rfq.status] || {
                  variant: 'warning' as BadgeVariant,
                  label: rfq.status,
                }
                return (
                  <TR key={rfq.id} clickable onClick={() => void openRfqDrawer(rfq)}>
                    <TD className="whitespace-nowrap">
                      <span className="text-ref-link tabular-nums">{rfq.rfqNumber}</span>
                    </TD>
                    <TD>
                      <p className="font-medium text-ink truncate">{rfq.title}</p>
                    </TD>
                    <TD className="text-ink-subtle tabular-nums whitespace-nowrap">
                      {rfq.prNumber}
                    </TD>
                    <TD className="text-ink-subtle tabular-nums whitespace-nowrap">
                      {rfq.quotes.length} of {rfq.vendors.length} quoted
                    </TD>
                    <TD className="whitespace-nowrap text-right">
                      <Badge variant={statusMeta.variant} size="sm">
                        {statusMeta.label}
                      </Badge>
                    </TD>
                    <TD className="w-[1%] whitespace-nowrap text-right">
                      <RowActions>
                        <RowActionButton
                          label="Compare quotes"
                          icon={<GitCompare />}
                          tone="primary"
                          onClick={() => void openRfqDrawer(rfq)}
                        />
                      </RowActions>
                    </TD>
                  </TR>
                )
              })
            )}
          </TBody>
        </Table>
      )}

      {/* Create PR Modal */}
      <Modal isOpen={isPrModalOpen} onClose={() => !creatingPr && closePrModal()} className="!max-w-[600px]">
        <form onSubmit={handleCreatePr} className="space-y-4">
          <ModalHeader
            title={prToEdit ? `Edit ${prToEdit.prNumber}` : 'New purchase requisition'}
            subtitle={
              prToEdit
                ? 'Review and correct the requisition before submitting it for approval.'
                : 'Raise internal demand; submits through Approvals if rules are active.'
            }
            onClose={() => !creatingPr && closePrModal()}
            disabled={creatingPr}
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
            <Button type="button" variant="secondary" onClick={closePrModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={creatingPr}>
              {creatingPr ? 'Saving...' : prToEdit ? 'Save changes' : 'Create PR'}
            </Button>
          </ModalFooter>
        </form>
      </Modal>


      {/* Create RFQ Modal */}
      <Modal
        isOpen={Boolean(rfqTargetPr)}
        onClose={() => !creatingRfq && setRfqTargetPr(null)}
        className="!max-w-[540px]"
      >
        <form onSubmit={handleCreateRfq} className="space-y-4">
          <ModalHeader
            title={`Create RFQ from ${rfqTargetPr?.prNumber ?? ''}`}
            subtitle="Invite suppliers to compare landed pricing and lead times."
            onClose={() => !creatingRfq && setRfqTargetPr(null)}
            disabled={creatingRfq}
          />
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_184px] gap-3.5">
            <Input
              label="Title *"
              value={rfqTitle}
              onChange={(e) => setRfqTitle(e.target.value)}
              required
            />
            <Input
              label="Response deadline"
              type="date"
              value={rfqDeadline}
              onChange={(e) => setRfqDeadline(e.target.value)}
            />
          </div>
          {(() => {
            const q = rfqVendorSearch.trim().toLowerCase()
            const visibleSuppliers = q
              ? suppliers.filter(
                  (s) =>
                    s.name.toLowerCase().includes(q) ||
                    s.supplierCode.toLowerCase().includes(q)
                )
              : suppliers
            const allVisibleSelected =
              visibleSuppliers.length > 0 &&
              visibleSuppliers.every((s) => rfqVendorIds.has(s.id))

            const toggleSelectAll = () => {
              const next = new Set(rfqVendorIds)
              if (allVisibleSelected) {
                visibleSuppliers.forEach((s) => next.delete(s.id))
              } else {
                visibleSuppliers.forEach((s) => next.add(s.id))
              }
              setRfqVendorIds(next)
            }

            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-normal leading-none text-ink-subtle">
                    Select suppliers *
                  </span>
                  <div className="flex items-center gap-3">
                    {rfqVendorIds.size > 0 && (
                      <span className="text-[11.5px] text-primary font-medium tabular-nums">
                        {rfqVendorIds.size} selected
                      </span>
                    )}
                    {visibleSuppliers.length > 0 && (
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="text-[12px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        {allVisibleSelected ? 'Deselect all' : 'Select all'}
                      </button>
                    )}
                  </div>
                </div>

                <SearchInput
                  placeholder="Search suppliers by name or code..."
                  value={rfqVendorSearch}
                  onChange={setRfqVendorSearch}
                  className="w-full"
                />

                <div className="max-h-48 overflow-y-auto divide-y divide-hairline/65 rounded-md border border-hairline bg-surface-1">
                  {visibleSuppliers.length === 0 ? (
                    <p className="px-3.5 py-4 text-center text-[12.5px] text-ink-tertiary">
                      {q ? `No suppliers match "${rfqVendorSearch}".` : 'No active suppliers found.'}
                    </p>
                  ) : (
                    visibleSuppliers.map((s) => {
                      const checked = rfqVendorIds.has(s.id)
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            const next = new Set(rfqVendorIds)
                            if (checked) next.delete(s.id)
                            else next.add(s.id)
                            setRfqVendorIds(next)
                          }}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer',
                            checked ? 'bg-primary-soft/45' : 'hover:bg-surface-2/50'
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <EntityMark label={s.name} />
                            <div className="min-w-0">
                              <p className="truncate text-[13.5px] font-medium text-ink">{s.name}</p>
                              <p className="text-[11.5px] text-ink-tertiary tabular-nums">
                                {s.supplierCode}
                              </p>
                            </div>
                          </div>
                          <span
                            className={cn(
                              'flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                              checked
                                ? 'border-primary bg-primary text-white'
                                : 'border-hairline-strong bg-surface-1'
                            )}
                            aria-hidden
                          >
                            {checked && (
                              <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 fill-none stroke-current stroke-[2.2]">
                                <path d="M2.5 6.2 5 8.7 9.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )}
                          </span>
                        </button>
                      )
                    })
                  )}
                </div>
              </div>
            )
          })()}
          <Textarea
            label="Notes"
            rows={2}
            value={rfqNotes}
            onChange={(e) => setRfqNotes(e.target.value)}
            placeholder="Delivery terms or special instructions"
          />
          <ModalFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRfqTargetPr(null)}
              disabled={creatingRfq}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={creatingRfq}>
              Send RFQ
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* RFQ Comparison Matrix Drawer */}
      {activeRfq && (() => {
        const rfqStatusMeta = RFQ_STATUS_BADGE[activeRfq.status] || {
          variant: 'warning' as BadgeVariant,
          label: activeRfq.status,
        }
        const isRfqAwarded =
          activeRfq.status === 'AWARDED' ||
          Boolean(
            matrix &&
              matrix.rows.length > 0 &&
              matrix.rows.every((r) => r.cells.some((c) => c.awarded))
          )

        return (
          <Drawer isOpen onClose={() => setActiveRfq(null)} width="lg">
            <div className="space-y-6 pb-4">
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-ink-tertiary">Supplier RFQ comparison</span>
                <DrawerCloseButton onClick={() => setActiveRfq(null)} />
              </div>

              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline/70 pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-[22px] font-normal tracking-tight text-ink tabular-nums">
                      {activeRfq.rfqNumber}
                    </h2>
                    <Badge variant={rfqStatusMeta.variant} size="sm">
                      {rfqStatusMeta.label}
                    </Badge>
                  </div>
                  <p className="text-[13px] text-ink-subtle">
                    {activeRfq.title} · {activeRfq.prNumber}
                  </p>
                </div>

                {!isRfqAwarded && (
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
                )}
              </div>

              {/* Vertical Per-Item Quote Comparison */}
              {matrix && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-[13.5px] font-medium text-ink">
                      Quote comparison
                    </h3>
                    {!isRfqAwarded && matrix.suppliers.length > 0 && (
                      <span className="text-[12px] text-ink-tertiary">
                        Click a vendor quote to select for award
                      </span>
                    )}
                  </div>

                  {matrix.rows.map((row) => (
                    <div
                      key={row.itemId}
                      className="rounded-lg border border-hairline bg-surface-1 overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-3 border-b border-hairline/70 bg-surface-2/40 px-4 py-2.5">
                        <div className="min-w-0">
                          <span className="text-[13.5px] font-medium text-ink">
                            {row.itemName}
                          </span>
                          <span className="ml-2 text-[12px] text-ink-tertiary tabular-nums">
                            {row.itemCode} · {formatQuantity(row.requestedQuantity)} {row.unitOfMeasure}
                          </span>
                        </div>
                        <span className="shrink-0 text-[12px] text-ink-tertiary tabular-nums">
                          {row.cells.length} quote{row.cells.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      {matrix.suppliers.length === 0 ? (
                        <div className="px-4 py-4 text-[13px] text-ink-subtle">
                          No supplier quotes recorded yet.
                        </div>
                      ) : (
                        <div className="divide-y divide-hairline/65">
                          {matrix.suppliers.map((sup) => {
                            const cell = row.cells.find((c) => c.supplierId === sup.supplierId)
                            const isSelected = cell ? selectedAwardIds.has(cell.quoteItemId) : false
                            const clickable = Boolean(cell && !isRfqAwarded && !cell.awarded)
                            return (
                              <div
                                key={sup.supplierId}
                                onClick={() => {
                                  if (!cell || isRfqAwarded || cell.awarded) return
                                  const next = new Set(selectedAwardIds)
                                  if (next.has(cell.quoteItemId)) next.delete(cell.quoteItemId)
                                  else next.add(cell.quoteItemId)
                                  setSelectedAwardIds(next)
                                }}
                                className={cn(
                                  'flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors',
                                  clickable && 'cursor-pointer hover:bg-surface-2/40',
                                  cell?.awarded
                                    ? 'bg-success-soft/45'
                                    : isSelected
                                      ? 'bg-primary-soft/55'
                                      : ''
                                )}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <EntityMark label={sup.supplierName} />
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[13.5px] font-medium text-ink truncate">
                                        {sup.supplierName}
                                      </span>
                                      {cell?.awarded && (
                                        <Badge variant="success" size="sm">Awarded</Badge>
                                      )}
                                      {cell?.lowestCost && (
                                        <Badge variant="neutral" size="sm">Lowest</Badge>
                                      )}
                                      {cell?.fastestLead && (
                                        <Badge variant="info" size="sm">Fastest</Badge>
                                      )}
                                    </div>
                                    <p className="text-[12px] text-ink-tertiary tabular-nums mt-0.5">
                                      {cell
                                        ? `${formatMoney(cell.unitPrice, currency)} + ${cell.gstPercent}% GST · ${cell.leadTimeDays}d lead`
                                        : 'No quote recorded'}
                                    </p>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <div className="text-[14px] font-medium text-ink tabular-nums">
                                    {cell ? formatMoney(cell.landedTotal, currency) : '—'}
                                  </div>
                                  {sup.totalLandedCost > 0 && matrix.rows.length > 1 && (
                                    <div className="text-[11px] text-ink-tertiary tabular-nums">
                                      RFQ total {formatMoney(sup.totalLandedCost, currency)}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Invited Vendors & Quote PDF Downloads */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[13.5px] font-medium text-ink">
                    Invited vendors ({activeRfq.vendors.length})
                  </h3>
                  {!isRfqAwarded && activeRfq.status !== 'CLOSED' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setInviteVendorOpen((v) => !v)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {inviteVendorOpen ? 'Close' : 'Invite vendor'}
                    </Button>
                  )}
                </div>

                {inviteVendorOpen && !isRfqAwarded && activeRfq.status !== 'CLOSED' && (() => {
                  const invitedIds = new Set(activeRfq.vendors.map((v) => v.supplierId))
                  const q = inviteSearch.trim().toLowerCase()
                  const available = suppliers.filter(
                    (s) =>
                      !invitedIds.has(s.id) &&
                      (!q ||
                        s.name.toLowerCase().includes(q) ||
                        s.supplierCode.toLowerCase().includes(q))
                  )
                  return (
                    <div className="rounded-lg border border-hairline bg-surface-2/40 p-3 space-y-2.5">
                      <SearchInput
                        placeholder="Search supplier to invite..."
                        value={inviteSearch}
                        onChange={setInviteSearch}
                        className="w-full"
                      />
                      <div className="max-h-40 overflow-y-auto divide-y divide-hairline/60 rounded-md border border-hairline bg-surface-1">
                        {available.length === 0 ? (
                          <p className="px-3 py-3 text-center text-[12.5px] text-ink-tertiary">
                            {q
                              ? `No matching suppliers left to invite.`
                              : 'All active suppliers are already invited.'}
                          </p>
                        ) : (
                          available.map((s) => (
                            <div
                              key={s.id}
                              className="flex items-center justify-between gap-3 px-3 py-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <EntityMark label={s.name} />
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-medium text-ink">
                                    {s.name}
                                  </p>
                                  <p className="text-[11.5px] text-ink-tertiary tabular-nums">
                                    {s.supplierCode}
                                  </p>
                                </div>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                isLoading={invitingVendorId === s.id}
                                disabled={invitingVendorId !== null}
                                onClick={() => void handleInviteVendor(s.id)}
                              >
                                Invite
                              </Button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )
                })()}
                <div className="divide-y divide-hairline/65 rounded-lg border border-hairline bg-surface-1 overflow-hidden">
                  {activeRfq.vendors.map((v) => {
                    const vStatus = VENDOR_QUOTE_STATUS[v.status] || {
                      variant: 'neutral' as BadgeVariant,
                      label: v.status,
                    }
                    return (
                      <div
                        key={v.supplierId}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface-2/35 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <EntityMark label={v.supplierName} />
                          <span className="truncate text-[13.5px] font-medium text-ink">
                            {v.supplierName}
                          </span>
                          <Badge variant={vStatus.variant} size="sm">
                            {vStatus.label}
                          </Badge>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            void procurementService.downloadRfqVendorPdf(
                              activeRfq.id,
                              v.supplierId,
                              activeRfq.rfqNumber
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </Button>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Record / Update Supplier Quote Form (only while RFQ is open, hidden once awarded) */}
              {isRfqAwarded ? (
                <div className="flex items-center gap-2 rounded-lg border border-hairline bg-surface-2/40 px-4 py-3 text-[13px] text-ink-subtle">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                  <span>
                    This RFQ has been awarded and Purchase Orders have been generated. Quote entry is locked.
                  </span>
                </div>
              ) : (
                <form
                  onSubmit={handleRecordQuote}
                  className="space-y-4 rounded-lg border border-hairline bg-surface-1 p-5"
                >
                  <div>
                    <h4 className="text-[13.5px] font-medium text-ink">Record supplier quote</h4>
                    <p className="text-[12px] text-ink-tertiary mt-0.5">
                      Log pricing, tax, freight, and lead time from an invited supplier.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Select
                      label="Supplier"
                      value={quoteSupplierId}
                      options={activeRfq.vendors.map((v) => ({
                        value: String(v.supplierId),
                        label: v.supplierName,
                      }))}
                      onChange={setQuoteSupplierId}
                    />
                    <Input
                      label="Quote #"
                      value={quoteNum}
                      onChange={(e) => setQuoteNum(e.target.value)}
                      placeholder="SQ-101"
                    />
                    <Input
                      label="Payment terms"
                      value={quoteTerms}
                      onChange={(e) => setQuoteTerms(e.target.value)}
                      placeholder="Net 30"
                    />
                  </div>

                  <div className="space-y-3 border-t border-hairline/65 pt-3">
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
                        <div key={row.itemId} className="space-y-2">
                          <div className="text-[13px] font-medium text-ink">
                            {row.itemName}{' '}
                            <span className="font-normal text-ink-tertiary tabular-nums">
                              ({formatQuantity(row.requestedQuantity)} {row.unitOfMeasure})
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <Input
                              label="Unit price"
                              type="number"
                              min="0"
                              step="0.01"
                              value={inp.unitPrice}
                              onChange={(e) => setField('unitPrice', e.target.value)}
                            />
                            <Input
                              label="GST %"
                              type="number"
                              min="0"
                              step="0.1"
                              value={inp.gstPercent}
                              onChange={(e) => setField('gstPercent', e.target.value)}
                            />
                            <Input
                              label="Freight"
                              type="number"
                              min="0"
                              step="0.01"
                              value={inp.freight}
                              onChange={(e) => setField('freight', e.target.value)}
                            />
                            <Input
                              label="Lead days"
                              type="number"
                              min="0"
                              value={inp.leadDays}
                              onChange={(e) => setField('leadDays', e.target.value)}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="flex justify-end pt-1">
                    <Button type="submit" size="sm" variant="primary" disabled={savingQuote}>
                      {savingQuote ? 'Saving quote...' : 'Save supplier quote'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </Drawer>
        )
      })()}
    </div>
  )
}
