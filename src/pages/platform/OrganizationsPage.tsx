import { useEffect, useState, useMemo, useCallback } from 'react'
import { Building2, GitBranch, KeyRound, Plus, Power } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { SearchInput } from '../../components/ui/Input'
import { Table, THead, TBody, TR, TH, TD, TableEmptyState } from '../../components/ui/Table'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { PageHeader } from '../../components/ui/PageHeader'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { CreateOrganizationModal } from './CreateOrganizationModal'
import { ResetOrgUserPasswordModal } from './ResetOrgUserPasswordModal'
import { FlowStudioPage } from './FlowStudioPage'
import { platformService } from '../../services/platformService'
import { toast } from '../../lib/feedback'
import type { OrganizationItem, CreateOrganizationPayload } from '../../types/platform'

export function OrganizationsPage() {
  const [organizations, setOrganizations] = useState<OrganizationItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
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
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update organization status.')
    } finally {
      setTogglingId(null)
    }
  }

  const filteredOrgs = useMemo(() => {
    if (!searchQuery.trim()) return organizations
    const query = searchQuery.toLowerCase()
    return organizations.filter(
      (org) =>
        org.name.toLowerCase().includes(query) ||
        org.slug.toLowerCase().includes(query) ||
        org.adminEmail.toLowerCase().includes(query) ||
        (org.country && org.country.toLowerCase().includes(query))
    )
  }, [organizations, searchQuery])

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
    <ContentCanvas className="space-y-5 pt-1">
      <PageHeader
        title="Organizations"
        description="Tenant workspaces and access."
        actions={
          <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Create Organization
          </Button>
        }
      />

      <SummaryStrip
        items={[
          { label: 'Total workspaces', value: stats.total },
          { label: 'Active', value: stats.active, tone: stats.active > 0 ? 'success' : 'default' },
          { label: 'Suspended', value: stats.suspended },
        ]}
      />

      {/* 3. Search Bar */}
      <div className="flex items-center gap-3">
        <SearchInput
          placeholder="Search organizations or admin..."
          value={searchQuery}
          onChange={setSearchQuery}
          className="max-w-sm"
        />
      </div>

      {/* 4. Organizations Table */}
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
            description={searchQuery ? 'Try adjusting your search query.' : 'Get started by creating your first customer organization.'}
          />
        ) : (
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Organization</TH>
                <TH>Location &amp; Currency</TH>
                <TH>Admin Contact</TH>
                <TH className="w-px whitespace-nowrap">Status</TH>
                <TH className="w-px whitespace-nowrap text-right" aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {filteredOrgs.map((org) => (
                <TR key={org.id}>
                  <TD className="max-w-[210px]">
                    <div className="truncate">
                      <span className="font-medium text-ink">{org.name}</span>
                      <span className="ml-1.5 text-xs text-ink-subtle tabular-nums">
                        {org.slug}
                      </span>
                    </div>
                  </TD>

                  <TD className="max-w-[190px]">
                    <div className="truncate text-ink-subtle">
                      <span className="font-medium text-ink">{org.country || 'Global'}</span>
                      <span className="ml-1.5 text-xs">
                        · {org.baseCurrency || 'USD'} · {org.timeZone || 'UTC'}
                      </span>
                    </div>
                  </TD>

                  <TD className="max-w-[210px]">
                    <div className="truncate text-ink-subtle">
                      <span className="font-medium text-ink">{org.adminName}</span>
                      <span className="ml-1.5 text-xs">{org.adminEmail}</span>
                    </div>
                  </TD>

                  <TD className="whitespace-nowrap">
                    {org.active ? (
                      <Badge variant="brand" size="sm">Active</Badge>
                    ) : (
                      <Badge variant="destructive" size="sm">Suspended</Badge>
                    )}
                  </TD>

                  <TD className="whitespace-nowrap text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfiguringOrgId(org.id)}
                        className="h-7 text-xs gap-1.5"
                      >
                        <GitBranch className="h-3 w-3" />
                        <span>Configure flow</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPasswordOrg(org)}
                        className="h-7 text-xs gap-1.5"
                      >
                        <KeyRound className="h-3 w-3" />
                        <span>Reset password</span>
                      </Button>
                      <Button
                        variant={org.active ? 'outline' : 'secondary'}
                        size="sm"
                        disabled={togglingId === org.id}
                        onClick={() => handleToggleStatus(org)}
                        className={`h-7 text-xs gap-1.5 ${
                          org.active ? 'hover:text-destructive' : 'text-primary-hover hover:opacity-90'
                        }`}
                      >
                        <Power className="h-3 w-3" />
                        <span>{org.active ? 'Suspend' : 'Activate'}</span>
                      </Button>
                    </div>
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
          onSuccess={() => toast.success('Password updated')}
        />
      )}
    </ContentCanvas>
  )
}
