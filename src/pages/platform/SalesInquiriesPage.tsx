import { useEffect, useState, useMemo, useCallback } from 'react'
import { Inbox, RefreshCw, UserCheck } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Input, SearchInput } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Drawer } from '../../components/ui/Drawer'
import {
  Table,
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
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { PageHeader } from '../../components/ui/PageHeader'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { platformService } from '../../services/platformService'
import { toast } from '../../lib/feedback'
import type { SalesInquiryItem, SalesInquiryStatus } from '../../types/platform'

const STATUS_META: Record<SalesInquiryStatus, { label: string; variant: BadgeVariant }> = {
  NEW: { label: 'New', variant: 'info' },
  CONTACTED: { label: 'Contacted', variant: 'warning' },
  QUALIFIED: { label: 'Qualified', variant: 'brand' },
  CONVERTED: { label: 'Converted', variant: 'success' },
  CLOSED: { label: 'Closed', variant: 'neutral' },
}

const STATUS_OPTIONS: { value: SalesInquiryStatus; label: string }[] = [
  { value: 'NEW', label: 'New' },
  { value: 'CONTACTED', label: 'Contacted' },
  { value: 'QUALIFIED', label: 'Qualified' },
  { value: 'CONVERTED', label: 'Converted' },
  { value: 'CLOSED', label: 'Closed' },
]

function formatShortDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function SalesInquiriesPage() {
  const [inquiries, setInquiries] = useState<SalesInquiryItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | SalesInquiryStatus>('ALL')
  const [selected, setSelected] = useState<SalesInquiryItem | null>(null)

  const [draftStatus, setDraftStatus] = useState<SalesInquiryStatus>('NEW')
  const [draftOwner, setDraftOwner] = useState('')
  const [draftNotes, setDraftNotes] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const loadInquiries = useCallback(() => {
    setIsLoading(true)
    setError(null)
    platformService
      .getSalesInquiries()
      .then((data) => {
        setInquiries(data)
        setIsLoading(false)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load sales inquiries.')
        setIsLoading(false)
      })
  }, [])

  useEffect(() => {
    let mounted = true
    platformService
      .getSalesInquiries()
      .then((data) => {
        if (mounted) {
          setInquiries(data)
          setIsLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to load sales inquiries.')
          setIsLoading(false)
        }
      })
    return () => {
      mounted = false
    }
  }, [])

  const openDrawer = (item: SalesInquiryItem) => {
    setSelected(item)
    setDraftStatus(item.status)
    setDraftOwner(item.ownerName ?? '')
    setDraftNotes(item.internalNotes ?? '')
  }

  const handleSave = async () => {
    if (!selected || isSaving) return
    setIsSaving(true)
    try {
      const updated = await platformService.updateSalesInquiry(selected.id, {
        status: draftStatus,
        ownerName: draftOwner,
        internalNotes: draftNotes,
      })
      setInquiries((prev) => prev.map((row) => (row.id === updated.id ? updated : row)))
      setSelected(updated)
      toast.success(`Updated inquiry for ${updated.company}`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update inquiry.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleQuickMarkContacted = async (item: SalesInquiryItem) => {
    try {
      const updated = await platformService.updateSalesInquiry(item.id, {
        status: 'CONTACTED',
      })
      setInquiries((prev) => prev.map((row) => (row.id === updated.id ? updated : row)))
      if (selected?.id === updated.id) {
        setSelected(updated)
        setDraftStatus(updated.status)
      }
      toast.success(`Marked ${updated.company} as contacted`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update inquiry.')
    }
  }

  const filtered = useMemo(() => {
    return inquiries.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false
      if (!searchQuery.trim()) return true
      const q = searchQuery.toLowerCase()
      return (
        item.company.toLowerCase().includes(q) ||
        item.fullName.toLowerCase().includes(q) ||
        item.workEmail.toLowerCase().includes(q) ||
        item.workflow?.toLowerCase().includes(q) ||
        (item.ownerName && item.ownerName.toLowerCase().includes(q))
      )
    })
  }, [inquiries, searchQuery, statusFilter])

  const stats = useMemo(() => {
    const total = inquiries.length
    const fresh = inquiries.filter((i) => i.status === 'NEW').length
    const active = inquiries.filter((i) => i.status === 'CONTACTED' || i.status === 'QUALIFIED').length
    const converted = inquiries.filter((i) => i.status === 'CONVERTED').length
    return { total, fresh, active, converted }
  }, [inquiries])

  return (
    <ContentCanvas maxWidth={1280} className="space-y-6">
      <PageHeader
        title="Sales inquiries"
        description="Inbound demo requests from Contact sales for the platform sales team."
        actions={
          <Button variant="outline" size="sm" onClick={loadInquiries} disabled={isLoading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      <SummaryStrip
        items={[
          {
            label: 'Total inquiries',
            value: stats.total,
            onClick: () => setStatusFilter('ALL'),
          },
          {
            label: 'New',
            value: stats.fresh,
            tone: stats.fresh > 0 ? 'info' : 'default',
            onClick: () => setStatusFilter('NEW'),
          },
          {
            label: 'In progress',
            value: stats.active,
            tone: 'warning',
            onClick: () => setStatusFilter('CONTACTED'),
          },
          {
            label: 'Converted',
            value: stats.converted,
            tone: 'success',
            onClick: () => setStatusFilter('CONVERTED'),
          },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Search company, contact, email, or owner..."
          value={searchQuery}
          onChange={setSearchQuery}
          className="w-80"
        />
        <FilterToolbar
          label="Status"
          options={[
            { id: 'ALL', label: 'All statuses' },
            { id: 'NEW', label: 'New' },
            { id: 'CONTACTED', label: 'Contacted' },
            { id: 'QUALIFIED', label: 'Qualified' },
            { id: 'CONVERTED', label: 'Converted' },
            { id: 'CLOSED', label: 'Closed' },
          ]}
          value={statusFilter}
          onChange={(val) => setStatusFilter(val as 'ALL' | SalesInquiryStatus)}
        />
      </div>

      <div className="w-full">
        {isLoading ? (
          <div className="py-12 text-center text-sm text-ink-subtle">
            Loading sales inquiries...
          </div>
        ) : error ? (
          <div className="py-12 text-center text-sm text-destructive flex flex-col items-center gap-2">
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={loadInquiries}>
              Retry
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <TableEmptyState
            icon={<Inbox className="h-5 w-5" />}
            title={searchQuery || statusFilter !== 'ALL' ? 'No matching inquiries' : 'No sales inquiries yet'}
            description={
              searchQuery || statusFilter !== 'ALL'
                ? 'Try clearing your search or status filter.'
                : 'Inbound requests submitted from /contact-sales will appear here.'
            }
          />
        ) : (
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Company</TH>
                <TH>Contact</TH>
                <TH>Workflow &amp; Team</TH>
                <TH>Owner</TH>
                <TH>Status</TH>
                <TH>Submitted</TH>
                <TH className="w-[1%] text-right" aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {filtered.map((item) => {
                const meta = STATUS_META[item.status]
                return (
                  <TR key={item.id} clickable onClick={() => openDrawer(item)}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <EntityMark label={item.company} />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{item.company}</p>
                          <p className="truncate text-xs text-ink-tertiary">Ref #{item.id}</p>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{item.fullName}</p>
                        <p className="truncate text-xs text-ink-subtle">{item.workEmail}</p>
                      </div>
                    </TD>
                    <TD>
                      <div className="min-w-0">
                        <p className="truncate text-ink">{item.workflow ?? '—'}</p>
                        <p className="truncate text-xs text-ink-tertiary">{item.teamSize} people</p>
                      </div>
                    </TD>
                    <TD>
                      <span className={item.ownerName ? 'text-ink' : 'text-ink-tertiary'}>
                        {item.ownerName || 'Unassigned'}
                      </span>
                    </TD>
                    <TD>
                      <Badge variant={meta.variant} size="sm">
                        {meta.label}
                      </Badge>
                    </TD>
                    <TD className="text-ink-subtle tabular-nums">{formatShortDate(item.createdAt)}</TD>
                    <TD className="text-right" onClick={(e) => e.stopPropagation()}>
                      <RowActions>
                        {item.status === 'NEW' && (
                          <RowActionButton
                            label="Mark contacted"
                            icon={<UserCheck className="h-3.5 w-3.5" />}
                            onClick={() => handleQuickMarkContacted(item)}
                          />
                        )}
                      </RowActions>
                    </TD>
                  </TR>
                )
              })}
            </TBody>
          </Table>
        )}
      </div>

      <Drawer
        isOpen={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? selected.company : 'Sales inquiry'}
        width="md"
        recordKey={selected?.id}
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3 border-b border-hairline pb-4">
              <div>
                <p className="text-xs text-ink-tertiary">Inquiry #{selected.id}</p>
                <p className="text-sm font-medium text-ink">{selected.fullName}</p>
                <p className="text-xs text-ink-subtle">
                  {selected.workEmail}
                  {selected.phone ? ` · ${selected.phone}` : ''}
                </p>
              </div>
              <Badge variant={STATUS_META[selected.status].variant}>
                {STATUS_META[selected.status].label}
              </Badge>
            </div>

            <dl className="divide-y divide-hairline rounded-lg border border-hairline bg-surface-2/40 px-4 text-sm">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-ink-tertiary">Workflow</dt>
                <dd className="text-right font-medium text-ink">{selected.workflow ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-ink-tertiary">Team size</dt>
                <dd className="text-right font-medium text-ink">{selected.teamSize ? `${selected.teamSize} people` : '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-ink-tertiary">Submitted</dt>
                <dd className="text-right text-ink tabular-nums">{formatShortDate(selected.createdAt)}</dd>
              </div>
              {selected.contactedAt && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-ink-tertiary">First contacted</dt>
                  <dd className="text-right text-ink tabular-nums">{formatShortDate(selected.contactedAt)}</dd>
                </div>
              )}
              {selected.notes && (
                <div className="py-2.5">
                  <dt className="text-ink-tertiary">Prospect notes</dt>
                  <dd className="mt-1 whitespace-pre-wrap text-ink">{selected.notes}</dd>
                </div>
              )}
            </dl>

            <div className="space-y-4 border-t border-hairline pt-4">
              <Select
                label="Pipeline status"
                value={draftStatus}
                options={STATUS_OPTIONS}
                onChange={(val) => setDraftStatus(val as SalesInquiryStatus)}
              />

              <Input
                label="Assigned owner"
                placeholder="e.g., Ananya Sharma"
                value={draftOwner}
                onChange={(e) => setDraftOwner(e.target.value)}
              />

              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-ink-subtle">
                  Internal sales notes
                </label>
                <textarea
                  rows={4}
                  placeholder="Call summary, next steps, pricing tier discussed..."
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  className="w-full rounded-md border border-hairline bg-surface-1 px-3 py-2 text-sm text-ink placeholder:text-ink-tertiary outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setSelected(null)}>
                  Close
                </Button>
                <Button variant="primary" size="sm" onClick={handleSave} isLoading={isSaving}>
                  Save changes
                </Button>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </ContentCanvas>
  )
}
