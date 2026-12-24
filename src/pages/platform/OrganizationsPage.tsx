import { useEffect, useState, useMemo, useCallback } from 'react'
import { Ban, Building2, CheckCircle2, GitBranch, KeyRound, Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SearchInput } from '../../components/ui/Input'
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
import { CreateOrganizationModal } from './CreateOrganizationModal'
import { ResetOrgUserPasswordModal } from './ResetOrgUserPasswordModal'
import { FlowStudioPage } from './FlowStudioPage'
import { platformService } from '../../services/platformService'
import { toast } from '../../lib/feedback'
import type { OrganizationItem, CreateOrganizationPayload } from '../../types/platform'

function shortCurrency(value?: string | null): string {
  if (!value) return 'USD'
  return value.split(/[—–-]/)[0]?.trim() || value
}

export function OrganizationsPage() {
  const [organizations, setOrganizations] = useState<OrganizationItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [passwordOrg, setPasswordOrg] = useState<OrganizationItem | null>(null)
  const [configuringOrgId, setConfiguringOrgId] = useState<number | null>(null)
  const [togglingId, setTogglingId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(() => {
    setIsLoading(true)
    setError(null)
    platformService
      .getOrganizations()
      .then((data) => {
        setOrganizations(data)
        setIsLoading(false)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load organizations.')
        setIsLoading(false)
      })
  }, [])

  useEffect(() => {
    let isMounted = true
    platformService
      .getOrganizations()
      .then((data) => {
        if (isMounted) {
          setOrganizations(data)
          setIsLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load organizations.')
          setIsLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  const handleCreate = async (payload: CreateOrganizationPayload) => {
    const created = await platformService.createOrganization(payload)
    setOrganizations((prev) => [created, ...prev])
  }

  const handleToggleStatus = async (org: OrganizationItem) => {
    setTogglingId(org.id)
    try {
      const updated = await platformService.updateStatus(org.id, !org.active)
      setOrganizations((prev) =>
        prev.map((item) => (item.id === org.id ? updated : item))
      )
      toast.success(updated.active ? `${updated.name} activated` : `${updated.name} suspended`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update organization status.')
    } finally {
      setTogglingId(null)
    }
  }

  const filteredOrgs = useMemo(() => {
    return organizations.filter((org) => {
      if (statusFilter === 'active' && !org.active) return false
      if (statusFilter === 'suspended' && org.active) return false
      if (!searchQuery.trim()) return true
      const query = searchQuery.toLowerCase()
      return (
        org.name.toLowerCase().includes(query) ||
        org.slug.toLowerCase().includes(query) ||
        org.adminEmail.toLowerCase().includes(query) ||
        (org.country && org.country.toLowerCase().includes(query))
      )
    })
  }, [organizations, searchQuery, statusFilter])

  const stats = useMemo(() => {
    const total = organizations.length
    const active = organizations.filter((o) => o.active).length
    const suspended = total - active
    return { total, active, suspended }
  }, [organizations])

  if (configuringOrgId !== null) {
    return (
      <FlowStudioPage
        organizationId={configuringOrgId}
        isPlatformAdmin
        onBack={() => setConfiguringOrgId(null)}
      />
    )
  }

  return (
    <ContentCanvas maxWidth={1280} className="space-y-6">
      <PageHeader
        title="Organizations"
        description="Manage tenant workspaces, flows, and access."
        actions={
          <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Create organization
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Search organizations or admin..."
          value={searchQuery}
          onChange={setSearchQuery}
          className="w-72"
        />
        <FilterToolbar
          label="Status"
          options={[
            { id: 'all', label: 'All statuses' },
            { id: 'active', label: 'Active' },
            { id: 'suspended', label: 'Suspended' },
          ]}
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as 'all' | 'active' | 'suspended')}
        />
      </div>

      <SummaryStrip
        items={[
          { label: 'Total workspaces', value: stats.total },
          { label: 'Active', value: stats.active, tone: stats.active > 0 ? 'success' : 'default' },
          {
            label: 'Suspended',
            value: stats.suspended,
            tone: stats.suspended > 0 ? 'destructive' : 'default',
          },
        ]}
      />

      <div className="w-full">
        {isLoading ? (
          <div className="py-12 text-center text-sm text-ink-subtle">
            Loading workspaces...
          </div>
        ) : error ? (
          <div className="py-12 text-center text-sm text-destructive flex flex-col items-center gap-2">
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={loadData}>
              Retry
            </Button>
          </div>
        ) : filteredOrgs.length === 0 ? (
          <TableEmptyState
            icon={<Building2 className="h-5 w-5" />}
            title="No organizations found"
            description={
              searchQuery
                ? 'Try adjusting your search query.'
                : 'Get started by creating your first customer organization.'
            }
          />
        ) : (
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH className="w-[34%]">Organization</TH>
                <TH className="w-[24%]">Location</TH>
                <TH className="w-[28%]">Admin</TH>
                <TH className="w-[14%] text-right">Status</TH>
                <TH className="w-[1%] text-right" aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {filteredOrgs.map((org) => (
                <TR
                  key={org.id}
                  clickable
                  onClick={() => setConfiguringOrgId(org.id)}
                >
                  <TD>
                    <div className="flex items-center gap-3 min-w-0">
                      <EntityMark label={org.name} />
                      <div className="min-w-0">
                        <p className="font-medium text-ink truncate">{org.name}</p>
                        <p className="text-xs text-ink-tertiary truncate tabular-nums">
                          {org.slug}
                        </p>
                      </div>
                    </div>
                  </TD>

                  <TD>
                    <p className="text-ink truncate">{org.country || 'Global'}</p>
                    <p className="text-xs text-ink-tertiary truncate">
                      {shortCurrency(org.baseCurrency)} · {org.timeZone || 'UTC'}
                    </p>
                  </TD>

                  <TD>
                    <p className="text-ink truncate">{org.adminName || 'Unassigned'}</p>
                    <p className="text-xs text-ink-tertiary truncate">
                      {org.adminEmail && org.adminEmail !== 'N/A' ? org.adminEmail : '—'}
                    </p>
                  </TD>

                  <TD className="whitespace-nowrap text-right">
                    {org.active ? (
                      <Badge variant="success" size="sm">Active</Badge>
                    ) : (
                      <Badge variant="destructive" size="sm">Suspended</Badge>
                    )}
                  </TD>

                  <TD className="w-[1%] whitespace-nowrap text-right">
                    <RowActions>
                      <RowActionButton
                        label="Configure flow"
                        icon={<GitBranch />}
                        tone="primary"
                        onClick={() => setConfiguringOrgId(org.id)}
                      />
                      <RowActionButton
                        label="Reset password"
                        icon={<KeyRound />}
                        onClick={() => setPasswordOrg(org)}
                      />
                      <RowActionButton
                        label={org.active ? 'Suspend organization' : 'Reactivate organization'}
                        icon={org.active ? <Ban /> : <CheckCircle2 />}
                        tone={org.active ? 'destructive' : 'success'}
                        disabled={togglingId === org.id}
                        onClick={() => void handleToggleStatus(org)}
                      />
                    </RowActions>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </div>

      <CreateOrganizationModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreate}
      />

      {passwordOrg && (
        <ResetOrgUserPasswordModal
          isOpen
          organizationId={passwordOrg.id}
          organizationName={passwordOrg.name}
          onClose={() => setPasswordOrg(null)}
        />
      )}
    </ContentCanvas>
  )
}
