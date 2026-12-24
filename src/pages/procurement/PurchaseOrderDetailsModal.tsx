import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Download,
  Send,
  Ban,
  FileText,
  PackageCheck,
  Pencil,
  Copy,
  Truck,
  XCircle,
} from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentAttachmentsPanel } from '../../components/ui/DocumentAttachmentsPanel'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { procurementService } from '../../services/procurementService'
import { orgConfigService } from '../../services/orgConfigService'
import { confirmAction, toast } from '../../lib/feedback'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import type { ApprovalRequest, ApprovalStep, ApproverPerson, OrgUser } from '../../types/config'
import type { PurchaseOrder, PurchaseOrderStatus, StockMovement } from '../../types/procurement'

const STATUS_BADGE: Record<PurchaseOrderStatus, { variant: BadgeVariant; label: string }> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  ISSUED: { variant: 'info', label: 'Issued' },
  PARTIALLY_RECEIVED: { variant: 'warning', label: 'Partially received' },
  COMPLETED: { variant: 'success', label: 'Completed' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export function resolveStepApprovers(step: ApprovalStep, users?: OrgUser[]): ApproverPerson[] {
  if (step.approvers && step.approvers.length > 0) {
    return step.approvers
  }
  if (!users || users.length === 0) return []
  if (step.approverType === 'USER') {
    const matched = users.find((u) => u.id === step.approverUserId)
    return matched ? [{ id: matched.id, fullName: matched.fullName, email: matched.email }] : []
  }
  if (step.approverType === 'ORG_ROLE') {
    if (step.approverOrgRoleId == null) return []
    return users
      .filter((u) => u.active && u.orgRoleId === step.approverOrgRoleId)
      .map((u) => ({ id: u.id, fullName: u.fullName, email: u.email }))
  }
  return users
    .filter((u) => {
      if (!u.active) return false
      if (step.approverRole === 'ROLE_ORG_ADMIN') return u.role === 'ROLE_ORG_ADMIN'
      if (step.approverRole === 'ROLE_ADMIN') {
        return u.role === 'ROLE_ADMIN' || u.role === 'ROLE_ORG_ADMIN'
      }
      return u.role === step.approverRole
    })
    .map((u) => ({ id: u.id, fullName: u.fullName, email: u.email }))
}

export function formatApprovalTarget(step: ApprovalStep, users?: OrgUser[]): string {
  const members = resolveStepApprovers(step, users)
  if (step.approverType === 'USER') {
    return members[0]?.fullName || step.stepName
  }
  const baseLabel =
    step.approverType === 'ORG_ROLE'
      ? step.approverOrgRoleName || step.stepName
      : step.approverRole === 'ROLE_ORG_ADMIN'
        ? 'Org Admin'
        : step.approverRole === 'ROLE_ADMIN'
          ? 'Admin'
          : 'Team member'
  if (members.length > 0) {
    return `${baseLabel} (${members.map((m) => m.fullName).join(', ')})`
  }
  return baseLabel
}

export function ApprovalTimelineCard({
  approvalRequest,
  isPendingFallback = false,
  orgUsers,
}: {
  approvalRequest: ApprovalRequest | null
  isPendingFallback?: boolean
  orgUsers?: OrgUser[]
}) {
  if (!isPendingFallback && !approvalRequest) return null

  const pendingSteps = approvalRequest
    ? approvalRequest.steps.filter(
        (s) => s.stepOrder === approvalRequest.currentStepOrder && s.status === 'PENDING'
      )
    : []
  const totalStages = approvalRequest
    ? new Set(approvalRequest.steps.map((s) => s.stepOrder)).size
    : 0

  return (
    <div className="rounded-lg border border-hairline bg-surface-2/40 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[12.5px] font-medium text-ink min-w-0">
          <Clock className="h-3.5 w-3.5 shrink-0 text-warning" />
          <span className="truncate">
            {pendingSteps.length > 0
              ? `Awaiting approval from ${pendingSteps
                  .map((s) => formatApprovalTarget(s, orgUsers))
                  .join(' or ')}`
              : isPendingFallback
                ? 'Pending approval'
                : `Approval ${approvalRequest?.status.toLowerCase() ?? 'status'}`}
          </span>
        </div>
        {approvalRequest && (
          <span className="shrink-0 text-[11.5px] text-ink-tertiary tabular-nums">
            Step {approvalRequest.currentStepOrder}
            {totalStages > 1 ? ` of ${totalStages}` : ''}
          </span>
        )}
      </div>
      {approvalRequest && approvalRequest.steps.length > 0 && (
        <div className="divide-y divide-hairline/60 border-t border-hairline/60 pt-1">
          {approvalRequest.steps.map((st) => {
            const members = resolveStepApprovers(st, orgUsers)
            const roleLabel =
              st.approverType === 'ORG_ROLE'
                ? st.approverOrgRoleName || st.stepName
                : st.approverType === 'ROLE'
                  ? st.approverRole === 'ROLE_ORG_ADMIN'
                    ? 'Org Admin'
                    : st.approverRole === 'ROLE_ADMIN'
                      ? 'Admin'
                      : 'Team member'
                  : 'Assigned user'

            return (
              <div key={st.id} className="py-2 text-[12px] space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {st.status === 'APPROVED' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                    ) : st.status === 'REJECTED' ? (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                    ) : (
                      <span
                        className={cn(
                          'h-1.5 w-1.5 shrink-0 rounded-full',
                          st.status === 'PENDING' ? 'bg-warning' : 'bg-ink-tertiary/50'
                        )}
                      />
                    )}
                    <span className="shrink-0 text-ink-tertiary tabular-nums">
                      Step {st.stepOrder}
                    </span>
                    <span className="truncate font-medium text-ink">{st.stepName}</span>
                    <span className="truncate text-ink-tertiary">· {roleLabel}</span>
                  </div>
                  <span className="shrink-0 text-ink-subtle">
                    {st.status === 'APPROVED' && st.actedByName
                      ? `Approved by ${st.actedByName}`
                      : st.status === 'PENDING'
                        ? 'Awaiting'
                        : st.status === 'SKIPPED'
                          ? 'Skipped'
                          : st.status === 'REJECTED'
                            ? st.actedByName
                              ? `Rejected by ${st.actedByName}`
                              : 'Rejected'
                            : 'Waiting'}
                  </span>
                </div>
                {members.length > 0 && (
                  <div className="pl-5 flex flex-wrap gap-1.5">
                    {members.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1 rounded-md border border-hairline bg-surface-1 px-2 py-0.5 text-[11px] text-ink-subtle"
                      >
                        <span className="font-medium text-ink">{m.fullName}</span>
                        {m.email && (
                          <span className="text-ink-tertiary">· {m.email}</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function resolvePoBadge(po: PurchaseOrder): { variant: BadgeVariant; label: string } {
  if (po.status === 'DRAFT' && po.approvalState === 'PENDING_APPROVAL') {
    return { variant: 'warning', label: 'Pending approval' }
  }
  if (po.status === 'DRAFT' && po.approvalState === 'REJECTED') {
    return { variant: 'destructive', label: 'Rejected' }
  }
  return STATUS_BADGE[po.status] ?? { variant: 'neutral', label: po.status }
}

export interface PurchaseOrderDetailsModalProps {
  isOpen: boolean
  order: PurchaseOrder | null
  approvalRequest?: ApprovalRequest | null
  orgUsers?: OrgUser[]
  onClose: () => void
  onStatusChange?: (orderId: number, status: PurchaseOrderStatus) => Promise<void>
  onDownloadPdf?: (orderId: number, poNumber: string) => Promise<void>
  onReceiveGoods?: (orderId: number) => void
  onEditDraft?: (order: PurchaseOrder) => void
  onDuplicate?: (order: PurchaseOrder) => void
}

/**
 * Mercury floating detail drawer for Purchase Orders.
 * @see https://mobbin.com/screens/ab396cd3-c0ba-4e77-8120-021479762645
 */
export function PurchaseOrderDetailsModal({
  isOpen,
  order,
  approvalRequest: passedApprovalRequest,
  orgUsers: passedOrgUsers,
  onClose,
  onStatusChange,
  onDownloadPdf,
  onReceiveGoods,
  onEditDraft,
  onDuplicate,
}: PurchaseOrderDetailsModalProps) {
  const { organization } = useAuth()
  const [activeTab, setActiveTab] = useState<'details' | 'receipts'>('details')
  const [isProcessing, setIsProcessing] = useState(false)
  const [fetchedUsers, setFetchedUsers] = useState<OrgUser[]>([])
  const [fetchedApproval, setFetchedApproval] = useState<{
    orderId: number
    request: ApprovalRequest | null
  } | null>(null)
  const [movementsState, setMovementsState] = useState<{
    orderId: number
    items: StockMovement[]
  } | null>(null)

  useEffect(() => {
    if (!isOpen || passedOrgUsers !== undefined) return
    let cancelled = false
    orgConfigService
      .getOrgUsers()
      .then((list) => {
        if (!cancelled) setFetchedUsers(list)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [isOpen, passedOrgUsers])

  useEffect(() => {
    if (!isOpen || !order) return
    const targetId = order.id
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) setActiveTab('details')
    })
    procurementService
      .getStockMovementsForPo(targetId)
      .then((res) => {
        if (!cancelled) setMovementsState({ orderId: targetId, items: res })
      })
      .catch(() => {
        if (!cancelled) setMovementsState({ orderId: targetId, items: [] })
      })
    if (
      passedApprovalRequest === undefined &&
      (order.approvalState === 'PENDING_APPROVAL' || order.approvalState === 'REJECTED')
    ) {
      orgConfigService
        .getApprovalRequests({ entityType: 'PURCHASE_ORDER' })
        .then((list) => {
          if (!cancelled) {
            const match = list.find((r) => r.entityId === targetId) ?? null
            setFetchedApproval({ orderId: targetId, request: match })
          }
        })
        .catch(() => {
          if (!cancelled) setFetchedApproval({ orderId: targetId, request: null })
        })
    }
    return () => {
      cancelled = true
    }
  }, [isOpen, order, passedApprovalRequest])

  if (!isOpen || !order) return null

  const orgUsers = passedOrgUsers ?? fetchedUsers
  const approvalRequest =
    passedApprovalRequest !== undefined
      ? passedApprovalRequest
      : fetchedApproval?.orderId === order.id
        ? fetchedApproval.request
        : null
  const movements = movementsState?.orderId === order.id ? movementsState.items : []
  const currency = order.currency || organization?.baseCurrency || 'INR'
  const badge = resolvePoBadge(order)
  const isPendingApproval = order.status === 'DRAFT' && order.approvalState === 'PENDING_APPROVAL'
  const canReceive = order.status === 'ISSUED' || order.status === 'PARTIALLY_RECEIVED'

  const handleStatus = async (status: PurchaseOrderStatus) => {
    if (!onStatusChange) return
    if (status === 'CANCELLED') {
      const confirmed = await confirmAction({
        title: `Cancel ${order.poNumber}?`,
        description: 'This purchase order will be marked cancelled and excluded from open pipeline.',
        confirmLabel: 'Cancel order',
        variant: 'destructive',
      })
      if (!confirmed) return
    }
    setIsProcessing(true)
    try {
      await onStatusChange(order.id, status)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDownloadPdf = async () => {
    setIsProcessing(true)
    try {
      if (onDownloadPdf) {
        await onDownloadPdf(order.id, order.poNumber)
      } else {
        await procurementService.downloadPurchaseOrderPdf(order.id, order.poNumber)
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to download PDF')
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="md">
      <div className="space-y-6">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium uppercase tracking-[0.04em] text-ink-tertiary">
            <FileText className="h-3.5 w-3.5" strokeWidth={1.6} />
            Purchase order
          </span>
          <div className="flex items-center gap-1">
            {order.status === 'DRAFT' && onEditDraft && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onEditDraft(order)
                }}
                disabled={isProcessing}
                title="Edit draft"
                aria-label="Edit draft"
                className="flex h-7 w-7 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5 stroke-[1.6]" />
              </button>
            )}
            {onDuplicate && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onDuplicate(order)
                }}
                disabled={isProcessing}
                title="Duplicate PO"
                aria-label="Duplicate PO"
                className="flex h-7 w-7 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5 stroke-[1.6]" />
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isProcessing}
              title="Download PDF"
              aria-label="Download PDF"
              className="flex h-7 w-7 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 stroke-[1.6]" />
            </button>
            <DrawerCloseButton onClick={onClose} />
          </div>
        </div>

        {/* Hero block */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Badge variant={badge.variant}>{badge.label}</Badge>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="tabular-nums text-[26px] leading-[1.2] font-normal tracking-[-0.025em] text-ink">
                {formatMoney(order.totalAmount, currency)}
              </h2>
              <span className="tabular-nums text-[13px] text-ink-tertiary">
                {order.poNumber}
              </span>
            </div>
            <p className="text-[13.5px] text-ink-subtle">
              {order.supplierName}
              {order.supplierCode ? ` · ${order.supplierCode}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {order.status === 'DRAFT' && !isPendingApproval && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleStatus('ISSUED')}
                disabled={isProcessing}
              >
                <Send className="h-3.5 w-3.5" />
                Issue order
              </Button>
            )}

            {canReceive && onReceiveGoods && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  onClose()
                  onReceiveGoods(order.id)
                }}
                disabled={isProcessing}
              >
                <PackageCheck className="h-3.5 w-3.5" />
                Receive goods
              </Button>
            )}

            {order.status === 'DRAFT' && onEditDraft && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onClose()
                  onEditDraft(order)
                }}
                disabled={isProcessing}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit draft
              </Button>
            )}

            {onDuplicate && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onClose()
                  onDuplicate(order)
                }}
                disabled={isProcessing}
              >
                <Copy className="h-3.5 w-3.5" />
                Duplicate
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownloadPdf}
              disabled={isProcessing}
            >
              <Download className="h-3.5 w-3.5 text-ink-subtle" />
              PDF
            </Button>

            {order.status !== 'CANCELLED' && order.status !== 'COMPLETED' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleStatus('CANCELLED')}
                disabled={isProcessing}
                className="text-destructive hover:text-destructive"
              >
                <Ban className="h-3.5 w-3.5" />
                Cancel
              </Button>
            )}
          </div>
        </div>

        {/* Approval status & approvers block when pending or rejected */}
        <ApprovalTimelineCard
          approvalRequest={approvalRequest}
          isPendingFallback={isPendingApproval}
          orgUsers={orgUsers}
        />

        <UnderlineTabs
          value={activeTab}
          onChange={(id) => setActiveTab(id as 'details' | 'receipts')}
          items={[
            { id: 'details', label: 'Details' },
            {
              id: 'receipts',
              label: 'Linked receipts',
              count: movements.length > 0 ? movements.length : undefined,
            },
          ]}
        />

        {activeTab === 'details' ? (
          <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-[13px]">
              <div>
                <dt className="text-[12px] text-ink-tertiary">PO number</dt>
                <dd className="mt-1 tabular-nums text-ink">{order.poNumber}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Status</dt>
                <dd className="mt-1">
                  <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Supplier</dt>
                <dd className="mt-1 text-ink truncate">{order.supplierName}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Receiving warehouse</dt>
                <dd className="mt-1 text-ink truncate">{order.warehouseName}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Order date</dt>
                <dd className="mt-1 tabular-nums text-ink">
                  {formatShortDate(order.orderDate)}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-tertiary">Expected delivery</dt>
                <dd className="mt-1 tabular-nums text-ink">
                  {order.expectedDeliveryDate
                    ? formatShortDate(order.expectedDeliveryDate)
                    : '—'}
                </dd>
              </div>
            </dl>

            <section className="space-y-2">
              <h3 className="text-[12px] text-ink-tertiary">
                Order items ({order.itemsCount})
              </h3>
              <Table variant="list" bare tableClassName="table-fixed">
                <THead>
                  <tr>
                    <TH className="w-[44%]">Item</TH>
                    <TH className="w-[14%] text-right">Qty</TH>
                    <TH className="w-[20%] text-right">Rate</TH>
                    <TH className="w-[22%] text-right">Amount</TH>
                  </tr>
                </THead>
                <TBody>
                  {order.items && order.items.length > 0 ? (
                    order.items.map((item) => (
                      <TR key={item.id}>
                        <TD className="py-2.5">
                          <p className="text-[13px] text-ink truncate">{item.itemName}</p>
                          <p className="text-[11.5px] text-ink-tertiary">
                            {item.itemCode} · {item.unitOfMeasure}
                          </p>
                        </TD>
                        <TD className="py-2.5 text-right text-[13px] tabular-nums text-ink-subtle">
                          {formatQuantity(item.quantity)}
                        </TD>
                        <TD className="py-2.5 text-right text-[13px] tabular-nums text-ink-subtle">
                          {formatMoney(item.unitPrice, currency)}
                        </TD>
                        <TD className="py-2.5 text-right text-[13px] tabular-nums text-ink">
                          {formatMoney(item.lineAmount, currency)}
                        </TD>
                      </TR>
                    ))
                  ) : (
                    <TR className="hover:bg-transparent">
                      <TD colSpan={4} className="py-5 text-center text-[13px] text-ink-tertiary">
                        {order.itemsCount} line items recorded
                      </TD>
                    </TR>
                  )}
                </TBody>
              </Table>
              <div className="flex items-center justify-between border-t border-hairline/70 pt-3 text-[13px]">
                <span className="font-medium text-ink">Total</span>
                <span className="font-medium tabular-nums text-ink">
                  {formatMoney(order.totalAmount, currency)}
                </span>
              </div>
            </section>

            {order.notes && (
              <dl className="border-t border-hairline/70 pt-4 text-[13px]">
                <dt className="text-[12px] text-ink-tertiary">Notes &amp; instructions</dt>
                <dd className="mt-1 text-ink-subtle whitespace-pre-wrap">{order.notes}</dd>
              </dl>
            )}

            <DocumentAttachmentsPanel
              entityType="PURCHASE_ORDER"
              entityId={order.id}
              title="Order attachments & drawings"
            />
          </div>
        ) : (
          <div className="space-y-3">
            {movements.length === 0 ? (
              <p className="py-6 text-[13px] text-ink-tertiary">
                No goods receipts linked to this purchase order yet.
              </p>
            ) : (
              <div className="divide-y divide-hairline/70 border-y border-hairline/70">
                {movements.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 py-3 text-[13px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-subtle">
                        <Truck className="h-3.5 w-3.5" strokeWidth={1.6} />
                      </span>
                      <div className="min-w-0">
                        <p className="tabular-nums text-ink truncate">{m.grnNumber}</p>
                        <p className="text-[12px] text-ink-tertiary truncate">{m.itemName}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-success">
                        +{formatQuantity(m.quantity)} {m.unitOfMeasure}
                      </p>
                      <p className="text-[12px] text-ink-tertiary">
                        {formatShortDate(m.movementDate || m.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Drawer>
  )
}
