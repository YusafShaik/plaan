import { useState, useEffect, useCallback } from 'react'
import {
  CheckCircle2,
  Plus,
  RotateCcw,
  Target,
} from 'lucide-react'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { Badge } from '../../components/ui/Badge'
import {
  Table,
  TableDetailLayout,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { useCreateHotkey, useTableCursor } from '../../hooks/useWorkspaceHotkeys'
import { consumeNavIntent, onNavIntent } from '../../lib/navigate'
import { crmService } from '../../services/crmService'
import { formatMoney, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import type { PageResponse } from '../../types/masterData'
import { LEAD_STAGE_BADGE, type Lead, type LeadOwner, type LeadStage, type LeadSummary } from '../../types/crm'
import { CreateLeadModal } from './CreateLeadModal'
import { LeadDetailsDrawer } from './LeadDetailsDrawer'
import { ConvertLeadModal } from './ConvertLeadModal'

const CRM_TABS = [
  { id: 'my-followups', label: 'My Follow-ups' },
  { id: 'all', label: 'All Leads' },
]

const STAGE_FILTERS: { id: string; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'NEW', label: 'New' },
  { id: 'QUALIFIED', label: 'Qualified' },
  { id: 'PROPOSAL', label: 'Proposal' },
  { id: 'NEGOTIATION', label: 'Negotiation' },
  { id: 'WON', label: 'Won' },
  { id: 'LOST', label: 'Lost' },
]

type FollowUpScope = 'ALL' | 'OPEN' | 'DUE_TODAY' | 'OVERDUE' | 'DUE_OR_OVERDUE'

export interface LeadsPageProps {
  initialSection?: string | null
  onInitialSectionConsumed?: () => void
}

export function LeadsPage({
  initialSection,
  onInitialSectionConsumed,
}: LeadsPageProps = {}) {
  const { user, organization } = useAuth()
  const baseCurrency = organization?.baseCurrency || 'INR'

  const [initialIntent] = useState(() => consumeNavIntent('crm'))
  const [activeTab, setActiveTab] = useState<string>(() => {
    const sec = initialSection || initialIntent?.section
    return sec === 'all' ? 'all' : 'my-followups'
  })

  const [leads, setLeads] = useState<Lead[]>([])
  const [pageData, setPageData] = useState<PageResponse<Lead> | null>(null)
  const [summary, setSummary] = useState<LeadSummary | null>(null)
  const [owners, setOwners] = useState<LeadOwner[]>([])

  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState<LeadStage | ''>(
    () => (initialIntent?.filter?.stage as LeadStage) || ''
  )
  const [ownerFilter, setOwnerFilter] = useState<string>('')
  const [followUpScope, setFollowUpScope] = useState<FollowUpScope>(
    () => (initialIntent?.filter?.followUpScope as FollowUpScope) || 'OPEN'
  )

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [isCreateOpen, setIsCreateOpen] = useState(() => initialIntent?.action === 'create')
  const [leadToEdit, setLeadToEdit] = useState<Lead | null>(null)
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [leadToConvert, setLeadToConvert] = useState<Lead | null>(null)
  const [isConvertOpen, setIsConvertOpen] = useState(false)

  useEffect(() => {
    if (initialSection) {
      onInitialSectionConsumed?.()
    }
  }, [initialSection, onInitialSectionConsumed])

  useEffect(() => {
    return onNavIntent('crm', (detail) => {
      if (detail.section === 'all' || detail.section === 'my-followups') {
        setActiveTab(detail.section)
      }
      if (detail.filter?.followUpScope) {
        setFollowUpScope(detail.filter.followUpScope as FollowUpScope)
      }
      if (detail.filter?.stage !== undefined) {
        setStageFilter((detail.filter.stage as LeadStage) || '')
      }
      if (detail.action === 'create') {
        setLeadToEdit(null)
        setIsCreateOpen(true)
      }
      if (detail.openId) {
        crmService
          .getLeadById(detail.openId)
          .then((detailed) => {
            setSelectedLead(detailed)
            setIsDetailsOpen(true)
          })
          .catch(() => {})
      }
    })
  }, [])

  useEffect(() => {
    if (!initialIntent?.openId) return
    crmService
      .getLeadById(initialIntent.openId)
      .then((detailed) => {
        setSelectedLead(detailed)
        setIsDetailsOpen(true)
      })
      .catch(() => {})
  }, [initialIntent?.openId])

  useEffect(() => {
    crmService
      .getOwners()
      .then(setOwners)
      .catch(() => {})
  }, [])

  const effectiveOwnerId =
    activeTab === 'my-followups'
      ? user?.id
      : ownerFilter
        ? Number(ownerFilter)
        : undefined

  const loadLeads = useCallback(
    (page = 0) => {
      setError(null)
      const effectiveScope = stageFilter ? 'ALL' : followUpScope
      Promise.all([
        crmService.getLeads({
          search: search.trim() || undefined,
          stage: stageFilter || undefined,
          ownerId: effectiveOwnerId,
          followUpScope: effectiveScope,
          page,
          size: pageSize,
          sortBy: 'nextFollowUpDate',
          direction: 'asc',
        }),
        crmService.getSummary(effectiveOwnerId),
      ])
        .then(([pageRes, sumRes]) => {
          setLeads(pageRes.content)
          setPageData(pageRes)
          setCurrentPage(pageRes.page)
          setSummary(sumRes)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load leads.')
          setIsLoading(false)
        })
    },
    [search, stageFilter, effectiveOwnerId, followUpScope, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLeads(0)
    }, 180)
    return () => clearTimeout(timer)
  }, [loadLeads])

  useCreateHotkey(() => {
    setLeadToEdit(null)
    setIsCreateOpen(true)
  })

  const handleOpenDetails = async (lead: Lead) => {
    setSelectedLead(lead)
    setIsDetailsOpen(true)
    try {
      const detailed = await crmService.getLeadById(lead.id)
      setSelectedLead(detailed)
    } catch {
      // Keep list row visible if detail fetch fails
    }
  }

  const handleOpenConvert = async (lead: Lead) => {
    setLeadToConvert(lead)
    setIsConvertOpen(true)
    try {
      const detailed = await crmService.getLeadById(lead.id)
      setLeadToConvert(detailed)
    } catch {
      // Keep summary row
    }
  }

  const { cursorIndex } = useTableCursor(
    leads,
    (l) => void handleOpenDetails(l),
    isCreateOpen || isDetailsOpen || isConvertOpen
  )

  const todayIso = new Date().toISOString().split('T')[0]
  const hasFilters = Boolean(
    search || stageFilter || ownerFilter || followUpScope !== 'OPEN'
  )

  const clearFilters = () => {
    setSearch('')
    setStageFilter('')
    setOwnerFilter('')
    setFollowUpScope('OPEN')
  }

  return (
    <ContentCanvas className="space-y-5">
      <PageHeader
        title="Leads & CRM"
        description="Pipeline, follow-ups, and customer conversion."
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setLeadToEdit(null)
              setIsCreateOpen(true)
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            New lead
          </Button>
        }
      />

      <UnderlineTabs
        items={CRM_TABS}
        value={activeTab}
        onChange={(tabId) => {
          setActiveTab(tabId)
          if (tabId === 'my-followups') {
            setFollowUpScope('OPEN')
          }
        }}
      />

      <ListPageShell
        stickyContent
        toolbar={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search leads..."
              className="w-64 sm:w-72"
            />
            <FilterToolbar
              label="Stage"
              options={STAGE_FILTERS}
              value={stageFilter}
              onChange={(id) => setStageFilter(id as LeadStage | '')}
            />
            {activeTab === 'all' && (
              <FilterToolbar
                label="Owner"
                options={[
                  { id: '', label: 'All owners' },
                  ...owners.map((o) => ({ id: String(o.id), label: o.fullName })),
                ]}
                value={ownerFilter}
                onChange={setOwnerFilter}
              />
            )}
            <FilterToolbar
              label="Pipeline"
              options={[
                { id: 'OPEN', label: 'Open pipeline' },
                { id: 'DUE_OR_OVERDUE', label: 'Due & overdue' },
                { id: 'OVERDUE', label: 'Overdue only' },
                { id: 'DUE_TODAY', label: 'Due today' },
                { id: 'ALL', label: 'All (incl. closed)' },
              ]}
              value={followUpScope}
              onChange={(id) => setFollowUpScope(id as FollowUpScope)}
            />
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </>
        }
        metrics={
          !isLoading && !error ? (
            <SummaryStrip
              items={[
                {
                  label: 'Open leads',
                  value: summary?.openLeads ?? 0,
                  hint: activeTab === 'my-followups' ? 'Assigned to you' : 'Click to filter',
                  info: 'Leads in open pipeline stages (excluding Won and Lost). Click to filter.',
                  onClick: () => {
                    setStageFilter('')
                    setFollowUpScope('OPEN')
                  },
                },
                {
                  label: 'Follow-ups due',
                  value: summary?.dueTodayOrOverdue ?? 0,
                  tone: (summary?.dueTodayOrOverdue ?? 0) > 0 ? 'warning' : 'default',
                  hint: 'Due today or earlier',
                  info: 'Open leads with a next follow-up date on or before today. Click to filter.',
                  onClick: () => {
                    setStageFilter('')
                    setFollowUpScope('DUE_OR_OVERDUE')
                  },
                },
                {
                  label: 'Overdue',
                  value: summary?.overdueFollowUps ?? 0,
                  tone: (summary?.overdueFollowUps ?? 0) > 0 ? 'destructive' : 'default',
                  hint: 'Past follow-up date',
                  info: 'Open leads whose scheduled follow-up date is earlier than today. Click to filter.',
                  onClick: () => {
                    setStageFilter('')
                    setFollowUpScope('OVERDUE')
                  },
                },
                {
                  label: 'Pipeline value',
                  value: formatMoney(summary?.openPipelineValue ?? 0, baseCurrency),
                  hint: 'Open deal estimates',
                  info: 'Sum of estimated deal values across all currently open leads.',
                },
              ]}
            />
          ) : null
        }
      >
        {isLoading && leads.length === 0 ? (
          <PanelLoading message="Loading leads..." />
        ) : error ? (
          <PanelError
            message={error}
            onRetry={() => {
              setIsLoading(true)
              loadLeads(0)
            }}
          />
        ) : (
          <>
            <TableDetailLayout
              open={isDetailsOpen && !!selectedLead}
              detail={
                <LeadDetailsDrawer
                  isOpen={isDetailsOpen}
                  lead={selectedLead}
                  onClose={() => {
                    setIsDetailsOpen(false)
                    setSelectedLead(null)
                  }}
                  onEdit={(lead) => {
                    setLeadToEdit(lead)
                    setIsCreateOpen(true)
                  }}
                  onConvert={(lead) => {
                    void handleOpenConvert(lead)
                  }}
                  onLeadUpdated={(updated) => {
                    setSelectedLead(updated)
                    loadLeads(currentPage)
                  }}
                />
              }
            >
              <Table variant="list" bare className="overflow-visible">
                <THead>
                  <tr>
                    <TH className="w-[11%]">Code</TH>
                    <TH className="w-[26%]">Company &amp; contact</TH>
                    <TH className="w-[13%]">Stage</TH>
                    <TH data-detail-secondary className="w-[14%]">Owner</TH>
                    <TH data-detail-secondary className="w-[19%]">Follow-up</TH>
                    <TH data-detail-secondary className="w-[12%] text-right">Est. value</TH>
                    <TH className="w-[11%] text-right" aria-label="Actions" />
                  </tr>
                </THead>
                <TBody>
                  {leads.length === 0 ? (
                    <TR className="hover:bg-transparent">
                      <TD colSpan={7} className="p-0">
                        <TableEmptyState
                          icon={<Target className="h-5 w-5" />}
                          title="No leads found"
                          description={
                            hasFilters
                              ? 'No leads match your current filters.'
                              : 'Capture incoming inquiries, log follow-ups, and convert won deals to customers.'
                          }
                          action={
                            hasFilters ? (
                              <Button variant="secondary" size="sm" onClick={clearFilters}>
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reset filters
                              </Button>
                            ) : (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => {
                                  setLeadToEdit(null)
                                  setIsCreateOpen(true)
                                }}
                              >
                                <Plus className="h-3.5 w-3.5" />
                                New lead
                              </Button>
                            )
                          }
                        />
                      </TD>
                    </TR>
                  ) : (
                    leads.map((lead, idx) => {
                      const badge = LEAD_STAGE_BADGE[lead.stage] ?? {
                        variant: 'neutral',
                        label: lead.stage,
                      }
                      const isClosed = lead.stage === 'WON' || lead.stage === 'LOST'
                      const isOverdue =
                        !isClosed && Boolean(lead.nextFollowUpDate && lead.nextFollowUpDate < todayIso)
                      const isDueToday =
                        !isClosed && Boolean(lead.nextFollowUpDate && lead.nextFollowUpDate === todayIso)

                      return (
                        <TR
                          key={lead.id}
                          clickable
                          selected={isDetailsOpen && selectedLead?.id === lead.id}
                          aria-expanded={isDetailsOpen && selectedLead?.id === lead.id}
                          onClick={() => void handleOpenDetails(lead)}
                          className={
                            cursorIndex === idx
                              ? 'bg-surface-2 ring-1 ring-inset ring-primary/40'
                              : undefined
                          }
                        >
                          <TD className="whitespace-nowrap">
                            <span className="text-ref-link">{lead.leadCode}</span>
                          </TD>
                          <TD>
                            <div className="min-w-0">
                              <p className="font-medium text-ink truncate">{lead.companyName}</p>
                              {lead.contactPerson && (
                                <p className="text-xs text-ink-subtle truncate">{lead.contactPerson}</p>
                              )}
                            </div>
                          </TD>
                          <TD>
                            <Badge variant={badge.variant} size="sm">
                              {badge.label}
                            </Badge>
                          </TD>
                          <TD data-detail-secondary className="truncate text-ink-muted">{lead.ownerName}</TD>
                          <TD data-detail-secondary>
                            <div className="min-w-0">
                              <span
                                className={cn(
                                  'text-xs tabular-nums font-medium',
                                  isOverdue
                                    ? 'text-destructive'
                                    : isDueToday
                                      ? 'text-warning'
                                      : 'text-ink-subtle'
                                )}
                              >
                                {lead.nextFollowUpDate ? formatShortDate(lead.nextFollowUpDate) : '—'}
                              </span>
                              {lead.nextActionNote && (
                                <p className="text-[11px] text-ink-tertiary truncate">
                                  {lead.nextActionNote}
                                </p>
                              )}
                            </div>
                          </TD>
                          <TD data-detail-secondary className="text-right tabular-nums font-medium">
                            {lead.estimatedValue != null
                              ? formatMoney(lead.estimatedValue, lead.currency || baseCurrency)
                              : '—'}
                          </TD>
                          <TD className="text-right">
                            <div
                              className="inline-flex items-center justify-end gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {!isClosed ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => void handleOpenConvert(lead)}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Convert
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => void handleOpenDetails(lead)}
                                >
                                  View
                                </Button>
                              )}
                            </div>
                          </TD>
                        </TR>
                      )
                    })
                  )}
                </TBody>
              </Table>

              {pageData && (
                <TablePagination
                  page={currentPage}
                  totalPages={pageData.totalPages}
                  totalElements={pageData.totalElements}
                  count={leads.length}
                  itemLabel="leads"
                  pageSize={pageSize}
                  onPageSizeChange={setPageSize}
                  onPageChange={(nextPage) => loadLeads(nextPage)}
                />
              )}
            </TableDetailLayout>
          </>
        )}
      </ListPageShell>

      <CreateLeadModal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false)
          setLeadToEdit(null)
        }}
        onSuccess={(saved) => {
          if (selectedLead?.id === saved.id) setSelectedLead(saved)
          loadLeads(currentPage)
        }}
        leadToEdit={leadToEdit}
      />


      <ConvertLeadModal
        isOpen={isConvertOpen}
        lead={leadToConvert}
        onClose={() => {
          setIsConvertOpen(false)
          setLeadToConvert(null)
        }}
        onConverted={(updated) => {
          if (selectedLead?.id === updated.id) setSelectedLead(updated)
          loadLeads(currentPage)
        }}
      />
    </ContentCanvas>
  )
}
