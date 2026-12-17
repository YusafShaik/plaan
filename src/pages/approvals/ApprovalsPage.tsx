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
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
} from '../../components/ui/Table'
import { orgConfigService } from '../../services/orgConfigService'
import { useAuth } from '../../hooks/useAuth'
import { isOrgAdminUser } from '../../lib/moduleAccess'
import { toast } from '../../lib/feedback'
import { formatMoney, formatShortDate } from '../../lib/format'
import type { ApprovalRequest, ApprovalStep } from '../../types/config'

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
  const [isLoading, setIsLoading] = useState(true)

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
    ])
      .then(([inboxRes, allRes]) => {
        setInbox(inboxRes)
        setAllRequests(allRes)
      })
      .catch(() => {})
      .finally(() => setIsLoading(false))
  }, [])

  useEffect(() => {
    const t = window.setTimeout(load, 0)
    return () => window.clearTimeout(t)
  }, [load])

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

  const hasActionableRows = rows.some(
    (r) => r.status === 'PENDING' && inbox.some((i) => i.id === r.id)
  )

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
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH className="w-[13%]">Requested</TH>
              <TH className="w-[35%]">Request</TH>
              <TH className="w-[19%]">Step</TH>
              <TH className="w-[11%]">Status</TH>
              <TH className="w-[10%]">By</TH>
              <TH className="w-[12%] text-right">Amount</TH>
              {hasActionableRows && <TH className="text-right" aria-label="Actions" />}
            </tr>
          </THead>
          <TBody>
            {rows.length === 0 ? (
              <TR>
                <TD colSpan={hasActionableRows ? 7 : 6} className="p-0">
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
                  ? `${currentStep.stepName}${
                      currentStep.approverOrgRoleName
                        ? ` · ${currentStep.approverOrgRoleName}`
                        : ''
                    }`
                  : '—'
                const detail = cleanRequestDetail(req)

                return (
                  <TR key={req.id}>
                    <TD className="whitespace-nowrap text-[13px] text-ink-subtle tabular-nums">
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
                    <TD>
                      <span className="text-[13px] text-ink-subtle truncate block max-w-[200px]">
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
                    <TD className="whitespace-nowrap text-[13px] text-ink-subtle">
                      {req.requestedByName || '—'}
                    </TD>
                    <TD className="text-right tabular-nums text-[13.5px] font-normal text-ink whitespace-nowrap">
                      {req.amount != null ? formatMoney(req.amount, baseCurrency) : '—'}
                    </TD>
                    {hasActionableRows && (
                      <TD className="text-right whitespace-nowrap">
                        {req.status === 'PENDING' && isActionable ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                setComments('')
                                setSelectedStepId(
                                  actionableSteps[0] ? String(actionableSteps[0].id) : ''
                                )
                                setDecisionTarget({
                                  req,
                                  action: 'approve',
                                  actionableSteps,
                                })
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setComments('')
                                setSelectedStepId(
                                  actionableSteps[0] ? String(actionableSteps[0].id) : ''
                                )
                                setDecisionTarget({
                                  req,
                                  action: 'reject',
                                  actionableSteps,
                                })
                              }}
                            >
                              <XCircle className="h-3.5 w-3.5 text-destructive" />
                              Reject
                            </Button>
                          </div>
                        ) : null}
                      </TD>
                    )}
                  </TR>
                )
              })
            )}
          </TBody>
        </Table>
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
