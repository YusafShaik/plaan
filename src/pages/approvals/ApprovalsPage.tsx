import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ClipboardCheck, RefreshCw, XCircle } from 'lucide-react'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeProps } from '../../components/ui/Badge'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Table, THead, TBody, TR, TH, TD, TableEmptyState } from '../../components/ui/Table'
import { orgConfigService } from '../../services/orgConfigService'
import { useAuth } from '../../hooks/useAuth'
import { isOrgAdminUser } from '../../lib/moduleAccess'
import { toast } from '../../lib/feedback'
import { formatMoney, formatShortDate } from '../../lib/format'
import type { ApprovalRequest, ApprovalStep } from '../../types/config'

const TABS = [
  { id: 'inbox', label: 'My Inbox' },
  { id: 'all', label: 'All Requests' },
]

const STATUS_BADGE: Record<string, NonNullable<BadgeProps['variant']>> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'destructive',
  CANCELLED: 'neutral',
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

  return (
    <ContentCanvas className="space-y-5 pt-1">
      <PageHeader
        title="Approvals"
        description="Multi-level signoffs across purchase orders, sales orders, items, and expenses."
        actions={
          <Button variant="secondary" size="sm" onClick={load}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      <UnderlineTabs
        items={TABS}
        value={tab}
        onChange={(id) => setTab(id as 'inbox' | 'all')}
      />

      <SummaryStrip
        variant="cards"
        items={[
          {
            label: 'Actionable for you',
            value: inbox.length,
            tone: inbox.length > 0 ? 'warning' : 'default',
            hint: 'Waiting on your signoff',
          },
          {
            label: 'Pending org-wide',
            value: allRequests.filter((r) => r.status === 'PENDING').length,
            hint: 'In approval pipeline',
          },
          {
            label: 'Approved',
            value: allRequests.filter((r) => r.status === 'APPROVED').length,
            tone: 'success',
            hint: 'Completed signoffs',
          },
          {
            label: 'Rejected',
            value: allRequests.filter((r) => r.status === 'REJECTED').length,
            tone: 'destructive',
            hint: 'Returned for revision',
          },
        ]}
      />

      {isLoading && rows.length === 0 ? (
        <div className="py-16 text-center rounded-lg border border-hairline bg-surface-1">
          <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
          <p className="text-xs text-ink-subtle">Loading approvals...</p>
        </div>
      ) : (
        <div className="rounded-lg border border-hairline bg-surface-1">
          <Table variant="grid" className="border-0 rounded-none">
            <THead>
              <tr>
                <TH>Record</TH>
                <TH>Type</TH>
                <TH>Summary</TH>
                <TH className="text-right">Amount</TH>
                <TH>Workflow steps</TH>
                <TH>Status</TH>
                <TH>Requested</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {rows.length === 0 ? (
                <TR>
                  <TD colSpan={8} className="p-0">
                    <TableEmptyState
                      icon={<ClipboardCheck className="h-5 w-5" />}
                      title={tab === 'inbox' ? 'No pending approvals' : 'No approval history'}
                      description="Approval requests appear here automatically when matching rules trigger."
                    />
                  </TD>
                </TR>
              ) : (
                rows.map((req) => {
                  const isActionable = inbox.some((i) => i.id === req.id)
                  const actionableSteps = getActionableSteps(req)
                  return (
                    <TR key={req.id}>
                      <TD className="text-ref text-ink">{req.entityCode}</TD>
                      <TD className="text-xs text-ink-subtle">
                        {req.entityType.replace('_', ' ')}
                      </TD>
                      <TD className="max-w-[260px] truncate">{req.summary || '—'}</TD>
                      <TD className="text-right tabular-nums">
                        {req.amount != null ? formatMoney(req.amount, baseCurrency) : '—'}
                      </TD>
                      <TD>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {req.steps.map((s) => (
                            <Badge
                              key={s.id}
                              size="sm"
                              variant={
                                s.status === 'APPROVED'
                                  ? 'success'
                                  : s.status === 'REJECTED'
                                    ? 'destructive'
                                    : s.status === 'PENDING'
                                      ? 'warning'
                                      : 'neutral'
                              }
                            >
                              {s.stepOrder}. {s.stepName}
                              {s.approverOrgRoleName ? ` · ${s.approverOrgRoleName}` : ''}
                            </Badge>
                          ))}
                        </div>
                      </TD>
                      <TD>
                        <Badge variant={STATUS_BADGE[req.status] || 'neutral'} size="sm">
                          {req.status}
                        </Badge>
                      </TD>
                      <TD className="text-xs text-ink-subtle tabular-nums">
                        {formatShortDate(req.createdAt)}
                        {req.requestedByName ? ` · ${req.requestedByName}` : ''}
                      </TD>
                      <TD className="text-right">
                        {req.status === 'PENDING' && isActionable ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                setComments('')
                                setSelectedStepId(actionableSteps[0] ? String(actionableSteps[0].id) : '')
                                setDecisionTarget({ req, action: 'approve', actionableSteps })
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setComments('')
                                setSelectedStepId(actionableSteps[0] ? String(actionableSteps[0].id) : '')
                                setDecisionTarget({ req, action: 'reject', actionableSteps })
                              }}
                            >
                              <XCircle className="h-3.5 w-3.5 text-destructive" />
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-ink-tertiary">—</span>
                        )}
                      </TD>
                    </TR>
                  )
                })
              )}
            </TBody>
          </Table>
        </div>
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
            <Input
              label="Comments (optional)"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Reason or signoff note..."
              autoFocus
            />
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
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
