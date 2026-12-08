import { useEffect, useState, useMemo, useCallback } from 'react'
import { Activity, Building2, GitBranch, Globe, KeyRound, Mail, Plus, Power } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { SearchInput } from '../../components/ui/Input'
import { Table, THead, TBody, TFoot, TR, TH, TD } from '../../components/ui/Table'
import { KpiCard, KpiCardGrid } from '../../components/ui/KpiCard'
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

      <KpiCardGrid columns={3}>
        <KpiCard label="Total workspaces" value={stats.total} />
        <KpiCard label="Active" value={stats.active} />
        <KpiCard label="Suspended" value={stats.suspended} />
      </KpiCardGrid>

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
      <div className="rounded-lg border border-hairline bg-surface-1">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-ink-subtle">
            Loading workspaces...
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-destructive flex flex-col items-center gap-2">
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={loadData}>
              Retry
            </Button>
          </div>
        ) : filteredOrgs.length === 0 ? (
          <div className="p-12 text-center">
            <Building2 className="mx-auto h-8 w-8 text-ink-subtle opacity-50" />
            <h3 className="mt-3 text-sm font-semibold text-ink">
              No organizations found
            </h3>
            <p className="mt-1 text-xs text-ink-subtle">
              {searchQuery ? 'Try adjusting your search query.' : 'Get started by creating your first customer organization.'}
            </p>
          </div>
        ) : (
          <Table variant="grid" className="border-0 rounded-none shadow-none bg-transparent">
            <THead>
              <tr>
                <TH className="w-10 text-center">#</TH>
                <TH icon={<Building2 />}>Organization</TH>
                <TH icon={<Globe />}>Location &amp; Currency</TH>
                <TH icon={<Mail />}>Admin Contact</TH>
                <TH icon={<Activity />} className="w-px whitespace-nowrap">Status</TH>
                <TH className="w-px whitespace-nowrap text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {filteredOrgs.map((org, idx) => (
                <TR key={org.id}>
                  <TD className="text-center font-mono text-xs text-ink-tertiary">
                    {idx + 1}
                  </TD>

                  <TD className="max-w-[210px]">
                    <div className="truncate">
                      <span className="font-medium text-ink">{org.name}</span>
                      <span className="ml-1.5 text-xs font-mono text-ink-subtle">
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
            {filteredOrgs.length > 0 && (
              <TFoot>
                <tr>
                  <td colSpan={6} className="text-ink-subtle">
                    {filteredOrgs.length} {filteredOrgs.length === 1 ? 'organization' : 'organizations'}
                  </td>
                </tr>
              </TFoot>
            )}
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
