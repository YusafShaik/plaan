import { useState, useEffect, type FormEvent } from 'react'
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  CircleDollarSign,
  ExternalLink,
  Mail,
  Pencil,
  Phone,
  RotateCcw,
  UserCheck,
  XCircle,
} from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Alert } from '../../components/ui/Alert'
import { CustomFieldsReadOnly } from '../../components/ui/CustomFieldsSection'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { crmService } from '../../services/crmService'
import { navigatePlaan } from '../../lib/navigate'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { LEAD_STAGE_BADGE, type Lead, type LeadActivityType, type LeadStage } from '../../types/crm'

const ACTIVE_STAGE_OPTIONS: { value: LeadStage; label: string }[] = [
  { value: 'NEW', label: 'New' },
  { value: 'QUALIFIED', label: 'Qualified' },
  { value: 'PROPOSAL', label: 'Proposal' },
  { value: 'NEGOTIATION', label: 'Negotiation' },
]

const ACTIVITY_TYPE_OPTIONS: { value: LeadActivityType; label: string }[] = [
  { value: 'CALL', label: 'Call' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'MEETING', label: 'Meeting' },
  { value: 'QUOTE_SENT', label: 'Quote sent' },
  { value: 'SAMPLE_SENT', label: 'Sample sent' },
  { value: 'NOTE', label: 'Note' },
]

const LOST_REASONS = ['Price', 'Lead time', 'MOQ', 'No response', 'Spec mismatch', 'Competitor', 'Other']

export interface LeadDetailsDrawerProps {
  isOpen: boolean
  lead: Lead | null
  onClose: () => void
  onEdit: (lead: Lead) => void
  onConvert: (lead: Lead) => void
  onLeadUpdated: (lead: Lead) => void
}

export function LeadDetailsDrawer({
  isOpen,
  lead,
  onClose,
  onEdit,
  onConvert,
  onLeadUpdated,
}: LeadDetailsDrawerProps) {
  const { organization } = useAuth()
  const baseCurrency = organization?.baseCurrency || 'INR'

  const [currentLead, setCurrentLead] = useState<Lead | null>(lead)
  const [actionError, setActionError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  // Inline mark-lost form
  const [showLostForm, setShowLostForm] = useState(false)
  const [lostReason, setLostReason] = useState('Price')
  const [lostNotes, setLostNotes] = useState('')

  // Inline quick activity logger
  const [activityType, setActivityType] = useState<LeadActivityType>('CALL')
  const [activitySummary, setActivitySummary] = useState('')
  const [activityFollowUp, setActivityFollowUp] = useState('')
  const [isLogging, setIsLogging] = useState(false)

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setCurrentLead(lead)
      setActionError(null)
      setShowLostForm(false)
      setLostNotes('')
      setActivitySummary('')
      setActivityFollowUp('')
    })
    return () => {
      active = false
    }
  }, [lead])

  if (!isOpen || !currentLead) return null

  const badge = LEAD_STAGE_BADGE[currentLead.stage] ?? {
    variant: 'neutral',
    label: currentLead.stage,
  }
  const isClosed = currentLead.stage === 'WON' || currentLead.stage === 'LOST'
  const currency = currentLead.currency || baseCurrency

  const handleStageChange = async (nextStage: LeadStage) => {
    if (nextStage === currentLead.stage) return
    setActionError(null)
    setIsBusy(true)
    try {
      const updated = await crmService.updateStage(currentLead.id, {
        stage: nextStage,
        version: currentLead.version,
      })
      setCurrentLead(updated)
      onLeadUpdated(updated)
      toast.success(`Moved ${updated.leadCode} to ${LEAD_STAGE_BADGE[nextStage].label}`)
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to update stage.')
    } finally {
      setIsBusy(false)
    }
  }

  const handleMarkLost = async (e: FormEvent) => {
    e.preventDefault()
    setActionError(null)
    setIsBusy(true)
    try {
      const updated = await crmService.updateStage(currentLead.id, {
        stage: 'LOST',
        lostReason,
        lostNotes: lostNotes.trim() || undefined,
        version: currentLead.version,
      })
      setCurrentLead(updated)
      setShowLostForm(false)
      onLeadUpdated(updated)
      toast.success(`Marked ${updated.leadCode} as Lost`)
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to mark lead lost.')
    } finally {
      setIsBusy(false)
    }
  }

  const handleReopen = async () => {
    setActionError(null)
    setIsBusy(true)
    try {
      const updated = await crmService.reopenLead(currentLead.id)
      setCurrentLead(updated)
      onLeadUpdated(updated)
      toast.success(`Reopened ${updated.leadCode} to Qualified`)
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to reopen lead.')
    } finally {
      setIsBusy(false)
    }
  }

  const handleLogActivity = async (e: FormEvent) => {
    e.preventDefault()
    if (!activitySummary.trim()) {
      setActionError('Enter a short summary for the activity.')
      return
    }
    setActionError(null)
    setIsLogging(true)
    try {
      const updated = await crmService.addActivity(currentLead.id, {
        type: activityType,
        summary: activitySummary.trim(),
        nextFollowUpDate: activityFollowUp || undefined,
      })
      setCurrentLead(updated)
      setActivitySummary('')
      setActivityFollowUp('')
      onLeadUpdated(updated)
      toast.success('Activity logged')
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to log activity.')
    } finally {
      setIsLogging(false)
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="lg">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-ref text-ink-subtle">{currentLead.leadCode}</span>
              <Badge variant={badge.variant}>{badge.label}</Badge>
              {currentLead.source && (
                <span className="text-xs text-ink-subtle">{currentLead.source.replace('_', ' ')}</span>
              )}
            </div>
            <h2 className="text-xl font-semibold tracking-[-0.4px] text-ink truncate">
              {currentLead.companyName}
            </h2>
            {currentLead.contactPerson && (
              <p className="text-xs text-ink-subtle">Contact: {currentLead.contactPerson}</p>
            )}
          </div>
          <DrawerCloseButton onClick={onClose} />
        </div>

        {actionError && <Alert variant="destructive">{actionError}</Alert>}

        {/* Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-2 p-3">
          {!isClosed ? (
            <>
              <div className="w-44">
                <Select
                  dense
                  value={currentLead.stage}
                  options={ACTIVE_STAGE_OPTIONS}
                  onChange={(val) => void handleStageChange(val as LeadStage)}
                  disabled={isBusy}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onEdit(currentLead)}
                  disabled={isBusy}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowLostForm((v) => !v)}
                  disabled={isBusy}
                >
                  <XCircle className="h-3.5 w-3.5 text-destructive" />
                  Mark lost
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => onConvert(currentLead)}
                  disabled={isBusy}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Convert lead
                </Button>
              </div>
            </>
          ) : currentLead.stage === 'LOST' ? (
            <div className="flex w-full items-center justify-between gap-3">
              <div className="text-xs text-ink-subtle">
                <span className="font-medium text-destructive">Lost reason:</span>{' '}
                {currentLead.lostReason || '—'}
                {currentLead.lostNotes ? ` · ${currentLead.lostNotes}` : ''}
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleReopen()}
                disabled={isBusy}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reopen to Qualified
              </Button>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-success font-medium">
                Converted {currentLead.convertedAt ? formatShortDate(currentLead.convertedAt) : ''}
              </span>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {currentLead.convertedCustomerCode && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      navigatePlaan({ tab: 'master-data', section: 'customers' })
                    }}
                    className="inline-flex items-center gap-1 text-ref-link hover:underline cursor-pointer"
                  >
                    <Building2 className="h-3.5 w-3.5" />
                    <span>
                      {currentLead.convertedCustomerCode} · {currentLead.convertedCustomerName}
                    </span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
                {currentLead.convertedSalesOrderId && currentLead.convertedSalesOrderNumber && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      navigatePlaan({ tab: 'sales', openId: currentLead.convertedSalesOrderId })
                    }}
                    className="inline-flex items-center gap-1 text-ref-link hover:underline cursor-pointer"
                  >
                    <CircleDollarSign className="h-3.5 w-3.5" />
                    <span>{currentLead.convertedSalesOrderNumber}</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Inline Mark Lost Form */}
        {showLostForm && !isClosed && (
          <form
            onSubmit={handleMarkLost}
            className="rounded-lg border border-destructive/30 bg-surface-2 p-4 space-y-3"
          >
            <p className="text-xs font-medium text-ink">Close lead as Lost</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Lost reason *"
                value={lostReason}
                options={LOST_REASONS.map((r) => ({ value: r, label: r }))}
                onChange={setLostReason}
              />
              <Input
                label="Notes"
                value={lostNotes}
                onChange={(e) => setLostNotes(e.target.value)}
                placeholder="Optional competitor or timing context"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowLostForm(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" size="sm" disabled={isBusy}>
                Confirm lost
              </Button>
            </div>
          </form>
        )}

        {/* Key Details */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-hairline bg-surface-2/60 p-4 text-xs">
          <div>
            <p className="text-ink-subtle">Owner</p>
            <p className="mt-1 font-medium text-ink flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-ink-subtle" />
              <span className="truncate">{currentLead.ownerName}</span>
            </p>
          </div>
          <div>
            <p className="text-ink-subtle">Est. value</p>
            <p className="mt-1 font-medium text-ink tabular-nums">
              {currentLead.estimatedValue != null
                ? formatMoney(currentLead.estimatedValue, currency)
                : '—'}
            </p>
          </div>
          <div>
            <p className="text-ink-subtle">Next follow-up</p>
            <p className="mt-1 font-medium text-ink tabular-nums flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-ink-subtle" />
              <span>
                {currentLead.nextFollowUpDate ? formatShortDate(currentLead.nextFollowUpDate) : '—'}
              </span>
            </p>
          </div>
          <div>
            <p className="text-ink-subtle">Expected close</p>
            <p className="mt-1 font-medium text-ink tabular-nums">
              {currentLead.expectedCloseDate ? formatShortDate(currentLead.expectedCloseDate) : '—'}
            </p>
          </div>
          {currentLead.phone && (
            <div className="col-span-2">
              <p className="text-ink-subtle">Phone</p>
              <p className="mt-1 text-ink flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-ink-subtle" />
                <span>{currentLead.phone}</span>
              </p>
            </div>
          )}
          {currentLead.email && (
            <div className="col-span-2">
              <p className="text-ink-subtle">Email</p>
              <p className="mt-1 text-ink flex items-center gap-1.5 truncate">
                <Mail className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                <span className="truncate">{currentLead.email}</span>
              </p>
            </div>
          )}
          {currentLead.nextActionNote && (
            <div className="col-span-2 sm:col-span-4 border-t border-hairline pt-2.5">
              <p className="text-ink-subtle">Next action</p>
              <p className="mt-0.5 text-ink">{currentLead.nextActionNote}</p>
            </div>
          )}
          {currentLead.notes && (
            <div className="col-span-2 sm:col-span-4 border-t border-hairline pt-2.5">
              <p className="text-ink-subtle">Requirement notes</p>
              <p className="mt-0.5 text-ink whitespace-pre-wrap">{currentLead.notes}</p>
            </div>
          )}
        </div>

        <CustomFieldsReadOnly entityType="LEAD" values={currentLead.customFields} />

        {/* Interested Items */}
        {currentLead.items && currentLead.items.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
              Interested items ({currentLead.items.length})
            </h3>
            <Table variant="grid">
              <THead>
                <tr>
                  <TH>Item</TH>
                  <TH className="text-right">Est. qty</TH>
                  <TH className="text-right">Target price</TH>
                </tr>
              </THead>
              <TBody>
                {currentLead.items.map((item) => (
                  <TR key={item.id}>
                    <TD>
                      <div className="flex items-center gap-2 min-w-0">
                        {item.itemCode && (
                          <span className="text-ref text-ink-subtle shrink-0">{item.itemCode}</span>
                        )}
                        <span className="text-ink truncate">{item.itemDescription}</span>
                      </div>
                    </TD>
                    <TD className="text-right tabular-nums">
                      {formatQuantity(item.estimatedQuantity)} {item.unitOfMeasure || ''}
                    </TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(item.targetUnitPrice, currency)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}

        {/* Follow-up & Activity Timeline */}
        <div className="space-y-3">
          <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
            Activity &amp; follow-ups
          </h3>

          <form
            onSubmit={handleLogActivity}
            className="rounded-lg border border-hairline bg-surface-2 p-3 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-3">
                <Select
                  dense
                  value={activityType}
                  options={ACTIVITY_TYPE_OPTIONS}
                  onChange={(val) => setActivityType(val as LeadActivityType)}
                />
              </div>
              <div className="sm:col-span-6">
                <Input
                  dense
                  value={activitySummary}
                  onChange={(e) => setActivitySummary(e.target.value)}
                  placeholder="Log call outcome, quote sent, or next step..."
                />
              </div>
              <div className="sm:col-span-3">
                <Input
                  dense
                  type="date"
                  value={activityFollowUp}
                  onChange={(e) => setActivityFollowUp(e.target.value)}
                  title="Update next follow-up date"
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-ink-tertiary">
                Setting a date here updates the lead&apos;s next follow-up.
              </span>
              <Button type="submit" variant="secondary" size="sm" disabled={isLogging}>
                <ArrowRight className="h-3.5 w-3.5" />
                {isLogging ? 'Saving...' : 'Log activity'}
              </Button>
            </div>
          </form>

          <div className="divide-y divide-hairline rounded-lg border border-hairline bg-surface-1">
            {(!currentLead.activities || currentLead.activities.length === 0) ? (
              <p className="p-4 text-xs text-ink-subtle text-center">No activities recorded yet.</p>
            ) : (
              currentLead.activities.map((act) => (
                <div key={act.id} className="p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="neutral" size="sm" dot={false}>
                        {act.type.replace('_', ' ')}
                      </Badge>
                      <span className="text-xs font-medium text-ink">
                        {act.createdByName || 'System'}
                      </span>
                    </div>
                    <span className="text-[11px] text-ink-tertiary tabular-nums">
                      {formatShortDate(act.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-ink-muted">{act.summary}</p>
                  {act.nextFollowUpDate && (
                    <p className="text-[11px] text-ink-subtle tabular-nums">
                      Next follow-up: {formatShortDate(act.nextFollowUpDate)}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </Drawer>
  )
}
