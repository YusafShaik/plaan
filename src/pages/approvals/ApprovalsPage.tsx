import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ClipboardCheck, RefreshCw, XCircle } from 'lucide-react'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeProps } from '../../components/ui/Badge'
import { Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Drawer } from '../../components/ui/Drawer'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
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
import { orgConfigService } from '../../services/orgConfigService'
import { procurementService } from '../../services/procurementService'
import {
  ApprovalTimelineCard,
  formatApprovalTarget,
} from '../procurement/PurchaseOrderDetailsModal'
import { useAuth } from '../../hooks/useAuth'
import { isOrgAdminUser } from '../../lib/moduleAccess'
import { toast } from '../../lib/feedback'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import type { ApprovalRequest, ApprovalStep, OrgUser } from '../../types/config'
import type { PurchaseOrder, PurchaseRequisition } from '../../types/procurement'

const STATUS_BADGE: Record<string, NonNullable<BadgeProps['variant']>> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'destructive',
  CANCELLED: 'neutral',
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
}

function entityTypeLabel(type: string) {
  return type.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
}

function cleanRequestDetail(req: ApprovalRequest) {
  const raw = req.summary?.trim()
  if (!raw) return entityTypeLabel(req.entityType)
  const prefix = `${entityTypeLabel(req.entityType)} ${req.entityCode}`
  if (raw.toLowerCase().startsWith(prefix.toLowerCase())) {
    const rest = raw.slice(prefix.length).replace(/^\s*·\s*/, '').trim()
    return rest || entityTypeLabel(req.entityType)
  }
  return raw
}

export function ApprovalsPage() {
  const { organization, user } = useAuth()
  const baseCurrency = organization?.baseCurrency || 'INR'

  const [tab, setTab] = useState<'inbox' | 'all'>('inbox')
  const [inbox, setInbox] = useState<ApprovalRequest[]>([])
  const [allRequests, setAllRequests] = useState<ApprovalRequest[]>([])
  const [orgUsers, setOrgUsers] = useState<OrgUser[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [selectedRequest, setSelectedRequest] = useState<ApprovalRequest | null>(null)
  const [entityDetail, setEntityDetail] = useState<{
    requestId: number
    po?: PurchaseOrder | null
    pr?: PurchaseRequisition | null
  } | null>(null)
  const [loadingEntity, setLoadingEntity] = useState(false)

  const [decisionTarget, setDecisionTarget] = useState<{
    req: ApprovalRequest
    action: 'approve' | 'reject'
    actionableSteps: ApprovalStep[]
  } | null>(null)
  const [selectedStepId, setSelectedStepId] = useState<string>('')
  const [comments, setComments] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const getActionableSteps = useCallback(
    (req: ApprovalRequest): ApprovalStep[] => {
      const pending = req.steps.filter(
        (s) => s.stepOrder === req.currentStepOrder && s.status === 'PENDING'
      )
      if (isOrgAdminUser(user)) return pending
      return pending.filter((s) => {
        if (s.approverType === 'ORG_ROLE') {
          return user?.orgRoleId != null && user.orgRoleId === s.approverOrgRoleId
        }
        if (s.approverType === 'USER') {
          return user?.id != null && user.id === s.approverUserId
        }
        return user?.role != null && user.role === s.approverRole
      })
    },
    [user]
  )

  const load = useCallback(() => {
    setIsLoading(true)
    Promise.all([
      orgConfigService.getApprovalInbox(),
      orgConfigService.getApprovalRequests(),
      orgConfigService.getOrgUsers().catch(() => []),
    ])
      .then(([inboxRes, allRes, usersRes]) => {
        setInbox(inboxRes)
        setAllRequests(allRes)
        setOrgUsers(usersRes)
        setSelectedRequest((curr) =>
          curr ? allRes.find((r) => r.id === curr.id) ?? null : null
        )
      })
      .catch(() => {})
      .finally(() => setIsLoading(false))
  }, [])

  useEffect(() => {
    const t = window.setTimeout(load, 0)
    return () => window.clearTimeout(t)
  }, [load])

  useEffect(() => {
    if (!selectedRequest) return
    const req = selectedRequest
    if (req.entityType !== 'PURCHASE_ORDER' && req.entityType !== 'PURCHASE_REQUISITION') {
      return
    }
    let cancelled = false
    Promise.resolve().then(() => setLoadingEntity(true))
    const promise =
      req.entityType === 'PURCHASE_ORDER'
        ? procurementService
            .getPurchaseOrderById(req.entityId)
            .then((po) => ({ requestId: req.id, po }))
        : procurementService
            .listRequisitions()
            .then((list) => ({
              requestId: req.id,
              pr: list.find((item) => item.id === req.entityId) ?? null,
            }))
    promise
      .then((res) => {
        if (!cancelled) setEntityDetail(res)
      })
      .catch(() => {
        if (!cancelled) setEntityDetail({ requestId: req.id })
      })
      .finally(() => {
        if (!cancelled) setLoadingEntity(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedRequest])

  const openDecision = (
    req: ApprovalRequest,
    action: 'approve' | 'reject',
    actionableSteps: ApprovalStep[]
  ) => {
    setComments('')
    setSelectedStepId(actionableSteps[0] ? String(actionableSteps[0].id) : '')
    setDecisionTarget({ req, action, actionableSteps })
  }

  const rows = tab === 'inbox' ? inbox : allRequests

  const handleConfirmDecision = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!decisionTarget) return
    const stepId = selectedStepId ? Number(selectedStepId) : undefined
    setIsSubmitting(true)
    try {
      if (decisionTarget.action === 'approve') {
        await orgConfigService.approveRequest(
          decisionTarget.req.id,
          comments.trim() || undefined,
          stepId
        )
        toast.success(`Approved ${decisionTarget.req.entityCode}`)
      } else {
        await orgConfigService.rejectRequest(
          decisionTarget.req.id,
          comments.trim() || undefined,
          stepId
        )
        toast.success(`Rejected ${decisionTarget.req.entityCode}`)
      }
      setDecisionTarget(null)
      setSelectedStepId('')
      setComments('')
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to process approval.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const pendingCount = allRequests.filter((r) => r.status === 'PENDING').length
  const approvedCount = allRequests.filter((r) => r.status === 'APPROVED').length
  const rejectedCount = allRequests.filter((r) => r.status === 'REJECTED').length

  const tabItems = [
    { id: 'inbox', label: 'My Inbox', count: inbox.length },
    { id: 'all', label: 'All Requests', count: allRequests.length },
  ]

  return (
    <ContentCanvas className="space-y-6 pt-1">
      {/*
        Mercury Cards Manage (Mobbin 3213d96d) + Bills/Transactions rows (36f606b5 / 868560a8):
        title → open metrics → underline tabs flush on hairline → compact single-line rows.
      */}
      <PageHeader
        title="Tasks"
        actions={
          <Button variant="secondary" size="sm" onClick={load}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      <SummaryStrip
        items={[
          {
            label: 'Actionable for you',
            value: inbox.length,
            tone: inbox.length > 0 ? 'warning' : 'default',
            info: 'Pending approval steps assigned to your account or role.',
          },
          {
            label: 'Pending org-wide',
            value: pendingCount,
            info: 'All requests in the organization still waiting for sign-off.',
          },
          {
            label: 'Approved',
            value: approvedCount,
            tone: approvedCount > 0 ? 'success' : 'default',
            info: 'Total approval requests marked Approved.',
          },
          {
            label: 'Rejected',
            value: rejectedCount,
            tone: rejectedCount > 0 ? 'destructive' : 'default',
            info: 'Total approval requests marked Rejected.',
          },
        ]}
      />

      <UnderlineTabs
        items={tabItems}
        value={tab}
        onChange={(id) => setTab(id as 'inbox' | 'all')}
      />

      {isLoading && rows.length === 0 ? (
        <div className="py-16 text-center">
          <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink-tertiary" />
          <p className="text-[13px] text-ink-tertiary">Loading…</p>
        </div>
      ) : (
        <TableDetailLayout
          open={Boolean(selectedRequest)}
          detail={
            <Drawer
              isOpen={Boolean(selectedRequest)}
              onClose={() => setSelectedRequest(null)}
              width="md" recordKey={selectedRequest?.id} title={selectedRequest ? `Approval request · ${selectedRequest.entityCode}` : undefined}
            >
              {selectedRequest && (() => {
                const isDrawerActionable =
                  selectedRequest.status === 'PENDING' &&
                  inbox.some((i) => i.id === selectedRequest.id)
                const drawerActionableSteps = getActionableSteps(selectedRequest)
                const activeDetail =
                  entityDetail?.requestId === selectedRequest.id ? entityDetail : null
                const po = activeDetail?.po ?? null
                const pr = activeDetail?.pr ?? null

                return (
                  <div className="space-y-6">
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Badge variant={STATUS_BADGE[selectedRequest.status] || 'neutral'}>
                          {STATUS_LABEL[selectedRequest.status] || selectedRequest.status}
                        </Badge>
                        <div className="flex items-baseline justify-between gap-3">
                          <h2 className="tabular-nums text-[26px] leading-[1.2] font-normal tracking-[-0.025em] text-ink">
                            {selectedRequest.amount != null
                              ? formatMoney(selectedRequest.amount, baseCurrency)
                              : selectedRequest.entityCode}
                          </h2>
                          <span className="tabular-nums text-[13px] text-ink-tertiary">
                            {selectedRequest.entityCode}
                          </span>
                        </div>
                        <p className="text-[13.5px] text-ink-subtle">
                          {cleanRequestDetail(selectedRequest)}
                          {selectedRequest.requestedByName
                            ? ` · Requested by ${selectedRequest.requestedByName}`
                            : ''}
                        </p>
                      </div>

                      {isDrawerActionable && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() =>
                              openDecision(selectedRequest, 'approve', drawerActionableSteps)
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onClick={() =>
                              openDecision(selectedRequest, 'reject', drawerActionableSteps)
                            }
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>

                    <ApprovalTimelineCard
                      approvalRequest={selectedRequest}
                      orgUsers={orgUsers}
                    />

                    <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-b border-hairline/70 pb-4 text-xs">
                      <div>
                        <dt className="text-ink-tertiary">Requested on</dt>
                        <dd className="mt-1 text-ink tabular-nums">
                          {formatShortDate(selectedRequest.createdAt)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-tertiary">Requested by</dt>
                        <dd className="mt-1 font-medium text-ink">
                          {selectedRequest.requestedByName || '—'}
                        </dd>
                      </div>
                      {po && (
                        <>
                          <div>
                            <dt className="text-ink-tertiary">Supplier</dt>
                            <dd className="mt-1 font-medium text-ink truncate">
                              {po.supplierName}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-ink-tertiary">Receiving warehouse</dt>
                            <dd className="mt-1 text-ink truncate">{po.warehouseName}</dd>
                          </div>
                          <div>
                            <dt className="text-ink-tertiary">Order date</dt>
                            <dd className="mt-1 text-ink tabular-nums">
                              {formatShortDate(po.orderDate)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-ink-tertiary">Expected delivery</dt>
                            <dd className="mt-1 text-ink tabular-nums">
                              {po.expectedDeliveryDate
                                ? formatShortDate(po.expectedDeliveryDate)
                                : '—'}
                            </dd>
                          </div>
                        </>
                      )}
                      {pr && (
                        <>
                          <div>
                            <dt className="text-ink-tertiary">Department</dt>
                            <dd className="mt-1 text-ink truncate">{pr.department || '—'}</dd>
                          </div>
                          <div>
                            <dt className="text-ink-tertiary">Receiving warehouse</dt>
                            <dd className="mt-1 text-ink truncate">{pr.warehouseName}</dd>
                          </div>
                          <div>
                            <dt className="text-ink-tertiary">Required by</dt>
                            <dd className="mt-1 text-ink tabular-nums">
                              {pr.requiredByDate ? formatShortDate(pr.requiredByDate) : '—'}
                            </dd>
                          </div>
                        </>
                      )}
                      {(po?.notes || pr?.notes || selectedRequest.summary) && (
                        <div className="col-span-2 border-t border-hairline/60 pt-3">
                          <dt className="text-ink-tertiary">Summary & notes</dt>
                          <dd className="mt-0.5 text-ink whitespace-pre-wrap">
                            {po?.notes || pr?.notes || selectedRequest.summary}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {loadingEntity && (
                      <p className="text-[12.5px] text-ink-tertiary">Loading item details…</p>
                    )}

                    {po && po.items && po.items.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                          Order items ({po.items.length})
                        </h3>
                        <Table variant="list" bare>
                          <THead>
                            <tr>
                              <TH>Item</TH>
                              <TH className="text-right">Qty</TH>
                              <TH className="text-right">Rate</TH>
                              <TH className="text-right">Amount</TH>
                            </tr>
                          </THead>
                          <TBody>
                            {po.items.map((line) => (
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
                                  {formatMoney(line.unitPrice, po.currency || baseCurrency)}
                                </TD>
                                <TD className="text-right tabular-nums font-medium text-ink">
                                  {formatMoney(line.lineAmount, po.currency || baseCurrency)}
                                </TD>
                              </TR>
                            ))}
                          </TBody>
                        </Table>
                      </div>
                    )}

                    {pr && pr.items && pr.items.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
                          Requested items ({pr.items.length})
                        </h3>
                        <Table variant="list" bare>
                          <THead>
                            <tr>
                              <TH>Item</TH>
                              <TH className="text-right">Qty</TH>
                              <TH className="text-right">Est. rate</TH>
                            </tr>
                          </THead>
                          <TBody>
                            {pr.items.map((line) => (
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
                                  {line.estimatedUnitPrice != null
                                    ? formatMoney(line.estimatedUnitPrice, baseCurrency)
                                    : '—'}
                                </TD>
                              </TR>
                            ))}
                          </TBody>
                        </Table>
                      </div>
                    )}
                  </div>
                )
              })()}
            </Drawer>
          }
        >
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH data-detail-secondary className="w-[12%]">Requested</TH>
                <TH className="w-[31%]">Request</TH>
                <TH data-detail-secondary className="w-[21%]">Step</TH>
                <TH className="w-[11%]">Status</TH>
                <TH data-detail-secondary className="w-[10%]">By</TH>
                <TH className="w-[11%] text-right">Amount</TH>
                <TH className="w-[4%] text-right" aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {rows.length === 0 ? (
                <TR>
                  <TD colSpan={7} className="p-0">
                    <TableEmptyState
                      icon={<ClipboardCheck className="h-5 w-5" />}
                      title={tab === 'inbox' ? 'No pending approvals' : 'No approval history'}
                      description="Approval requests appear here when matching rules trigger."
                    />
                  </TD>
                </TR>
              ) : (
                rows.map((req) => {
                  const isActionable = inbox.some((i) => i.id === req.id)
                  const actionableSteps = getActionableSteps(req)
                  const currentStep =
                    req.steps.find(
                      (s) => s.stepOrder === req.currentStepOrder && s.status === 'PENDING'
                    ) ?? req.steps[req.steps.length - 1]
                  const stepLabel = currentStep
                    ? `${currentStep.stepName} · ${formatApprovalTarget(currentStep, orgUsers)}`
                    : '—'
                  const detail = cleanRequestDetail(req)

                  return (
                    <TR key={req.id} clickable selected={selectedRequest?.id === req.id} aria-expanded={selectedRequest?.id === req.id} onClick={() => setSelectedRequest(req)}>
                      <TD data-detail-secondary className="whitespace-nowrap text-[13px] text-ink-subtle tabular-nums">
                        {formatShortDate(req.createdAt)}
                      </TD>
                      <TD>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium text-ink tabular-nums shrink-0">
                            {req.entityCode}
                          </span>
                          <span className="text-ink-tertiary shrink-0">·</span>
                          <span className="text-[13.5px] text-ink truncate" title={req.summary || detail}>
                            {detail}
                          </span>
                        </div>
                      </TD>
                      <TD data-detail-secondary>
                        <span
                          className="text-[13px] text-ink-subtle truncate block max-w-[240px]"
                          title={stepLabel}
                        >
                          {stepLabel}
                        </span>
                      </TD>
                      <TD>
                        <Badge
                          variant={STATUS_BADGE[req.status] || 'neutral'}
                          size="sm"
                        >
                          {STATUS_LABEL[req.status] || req.status}
                        </Badge>
                      </TD>
                      <TD data-detail-secondary className="whitespace-nowrap text-[13px] text-ink-subtle">
                        {req.requestedByName || '—'}
                      </TD>
                      <TD className="text-right tabular-nums text-[13.5px] font-normal text-ink whitespace-nowrap">
                        {req.amount != null ? formatMoney(req.amount, baseCurrency) : '—'}
                      </TD>
                      <TD className="w-[1%] whitespace-nowrap text-right">
                        {req.status === 'PENDING' && isActionable && (
                          <RowActions>
                            <RowActionButton
                              label="Approve request"
                              tone="success"
                              icon={<CheckCircle2 />}
                              onClick={() => openDecision(req, 'approve', actionableSteps)}
                            />
                            <RowActionButton
                              label="Reject request"
                              tone="destructive"
                              icon={<XCircle />}
                              onClick={() => openDecision(req, 'reject', actionableSteps)}
                            />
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
      )}



      <Modal
        isOpen={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        className="!max-w-[460px]"
      >
        {decisionTarget && (
          <form onSubmit={handleConfirmDecision} className="space-y-4">
            <ModalHeader
              title={
                decisionTarget.action === 'approve'
                  ? `Approve ${decisionTarget.req.entityCode}`
                  : `Reject ${decisionTarget.req.entityCode}`
              }
              subtitle={decisionTarget.req.summary}
              onClose={() => setDecisionTarget(null)}
              disabled={isSubmitting}
            />
            {decisionTarget.actionableSteps.length > 1 && (
              <Select
                label="Which parallel sign-off branch?"
                value={selectedStepId}
                searchable={false}
                options={decisionTarget.actionableSteps.map((st) => ({
                  value: String(st.id),
                  label: `${st.stepName}${st.approverOrgRoleName ? ` (${st.approverOrgRoleName})` : ''}`,
                }))}
                onChange={setSelectedStepId}
                disabled={isSubmitting}
              />
            )}
            <Textarea
              label="Comments (optional)"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Reason or signoff note..."
              autoFocus
            />
            <ModalFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDecisionTarget(null)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={decisionTarget.action === 'approve' ? 'primary' : 'destructive'}
                disabled={isSubmitting}
              >
                {isSubmitting
                  ? 'Saving...'
                  : decisionTarget.action === 'approve'
                    ? 'Confirm approve'
                    : 'Confirm reject'}
              </Button>
            </ModalFooter>
          </form>
        )}
      </Modal>
    </ContentCanvas>
  )
}
