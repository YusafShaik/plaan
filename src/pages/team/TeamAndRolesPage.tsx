import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Edit2, History, MoreHorizontal, Plus, Power, Shield, Trash2, UserPlus, Users } from 'lucide-react'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { ActionMenu } from '../../components/ui/Panel'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { Input, SearchInput } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Checkbox } from '../../components/ui/Checkbox'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Table, THead, TBody, TR, TH, TD, TableEmptyState } from '../../components/ui/Table'
import { orgConfigService } from '../../services/orgConfigService'
import { authService } from '../../services/authService'
import { useAuth } from '../../hooks/useAuth'
import { ROLE_COLOR_STYLES, WORKSPACE_MODULES } from '../../lib/moduleAccess'
import { toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
import type { MfaEnrollmentResponse, OrgSubscription } from '../../types/auth'
import type { AuditEventRecord, OrgRole, OrgUser } from '../../types/config'

const TEAM_TABS = [
  { id: 'users', label: 'Team members' },
  { id: 'roles', label: 'Roles & access' },
  { id: 'audit', label: 'Audit log' },
]

const PERMISSION_MATRIX: Array<{
  group: string
  actions: Array<{ code: string; label: string }>
}> = [
  {
    group: 'Manufacturing',
    actions: [
      { code: 'MO_VIEW', label: 'View MO' },
      { code: 'MO_CREATE', label: 'Create MO' },
      { code: 'MO_RELEASE', label: 'Release' },
      { code: 'MO_CLOSE', label: 'Close' },
      { code: 'MO_CANCEL', label: 'Cancel' },
      { code: 'BOM_EDIT', label: 'Edit BOM' },
    ],
  },
  {
    group: 'Procurement & Inventory',
    actions: [
      { code: 'PO_VIEW', label: 'View PO' },
      { code: 'PO_CREATE', label: 'Create PO' },
      { code: 'PO_APPROVE', label: 'Approve PO' },
      { code: 'GRN_POST', label: 'Post GRN' },
      { code: 'INVENTORY_VIEW', label: 'View stock' },
      { code: 'STOCK_ADJUST', label: 'Adjust stock' },
      { code: 'STOCK_TRANSFER', label: 'Transfer' },
      { code: 'OPENING_STOCK_POST', label: 'Opening stock' },
    ],
  },
  {
    group: 'Sales & Dispatch',
    actions: [
      { code: 'SO_VIEW', label: 'View SO' },
      { code: 'SO_CREATE', label: 'Create SO' },
      { code: 'SO_CONFIRM', label: 'Confirm' },
      { code: 'SO_CANCEL', label: 'Cancel' },
      { code: 'DISPATCH_POST', label: 'Post dispatch' },
    ],
  },
  {
    group: 'Finance & Compliance',
    actions: [
      { code: 'FINANCE_VIEW', label: 'View finance' },
      { code: 'INVOICE_CREATE', label: 'Draft invoice' },
      { code: 'INVOICE_POST', label: 'Post invoice' },
      { code: 'PAYMENT_POST', label: 'Post payment' },
      { code: 'CREDIT_NOTE_POST', label: 'Credit note' },
      { code: 'EXPENSE_POST', label: 'Post expense' },
    ],
  },
  {
    group: 'Quality, Maintenance & Governance',
    actions: [
      { code: 'MASTER_VIEW', label: 'View masters' },
      { code: 'MASTER_EDIT', label: 'Edit masters' },
      { code: 'QUALITY_INSPECT', label: 'Inspect QC' },
      { code: 'MAINTENANCE_MANAGE', label: 'Maintenance' },
      { code: 'RECORD_DELETE', label: 'Delete drafts' },
      { code: 'AUDIT_VIEW', label: 'View audit' },
    ],
  },
]

const ALL_PERMISSION_CODES = PERMISSION_MATRIX.flatMap((g) => g.actions.map((a) => a.code))

const COLOR_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'brand', label: 'Indigo (Default)' },
  { value: 'emerald', label: 'Green' },
  { value: 'sky', label: 'Blue' },
  { value: 'amber', label: 'Amber' },
  { value: 'rose', label: 'Red' },
]

const MODULE_LABEL_MAP = new Map<string, string>(
  WORKSPACE_MODULES.map((m) => [m.key, m.label])
)

const AVATAR_TONES = [
  'bg-brand-soft text-brand',
  'bg-success-soft text-success',
  'bg-info-soft text-info',
  'bg-warning-soft text-warning',
  'bg-surface-3 text-ink',
]

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'TM'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function getAvatarTone(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length]
}

function formatModuleLabel(key: string): string {
  return (
    MODULE_LABEL_MAP.get(key) ??
    key
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  )
}

function summarizeModules(modules?: string[], limit = 2): { summary: string; full: string } {
  if (!modules || modules.length === 0) {
    return { summary: 'No modules granted', full: 'No modules granted' }
  }
  const labels = modules.map(formatModuleLabel)
  const full = labels.join(', ')
  if (modules.length >= WORKSPACE_MODULES.length) {
    return { summary: `All ${modules.length} modules`, full }
  }
  if (labels.length <= limit) {
    return { summary: full, full }
  }
  return {
    summary: `${labels.slice(0, limit).join(', ')} +${labels.length - limit} more`,
    full,
  }
}

export interface TeamAndRolesPageProps {
  organizationId?: number
  embedded?: boolean
  onRolesChanged?: () => void
}

export function TeamAndRolesPage({
  organizationId,
  embedded = false,
  onRolesChanged,
}: TeamAndRolesPageProps) {
  const [tab, setTab] = useState<'users' | 'roles' | 'audit'>('users')
  const [users, setUsers] = useState<OrgUser[]>([])
  const [roles, setRoles] = useState<OrgRole[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditEventRecord[]>([])
  const [auditTotal, setAuditTotal] = useState(0)
  const [auditModuleFilter, setAuditModuleFilter] = useState('ALL')
  const [auditEntityFilter, setAuditEntityFilter] = useState('')
  const [auditFromDate, setAuditFromDate] = useState('')
  const [auditToDate, setAuditToDate] = useState('')
  const [auditLoading, setAuditLoading] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters & row menu
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null)

  // User modal state
  const [userModalOpen, setUserModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<OrgUser | null>(null)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [systemRole, setSystemRole] = useState<'ROLE_USER' | 'ROLE_ORG_ADMIN'>('ROLE_USER')
  const [selectedOrgRoleId, setSelectedOrgRoleId] = useState<string>('')
  const [userActive, setUserActive] = useState(true)
  const [savingUser, setSavingUser] = useState(false)

  const { user, refreshCurrentUser } = useAuth()
  const [subscription, setSubscription] = useState<OrgSubscription | null>(null)
  const [planModalOpen, setPlanModalOpen] = useState(false)
  const [changingPlan, setChangingPlan] = useState(false)
  const [mfaModalOpen, setMfaModalOpen] = useState(false)
  const [mfaEnrollment, setMfaEnrollment] = useState<MfaEnrollmentResponse | null>(null)
  const [mfaCode, setMfaCode] = useState('')
  const [savingMfa, setSavingMfa] = useState(false)

  // Role modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false)
  const [editingRole, setEditingRole] = useState<OrgRole | null>(null)
  const [roleName, setRoleName] = useState('')
  const [roleDesc, setRoleDesc] = useState('')
  const [roleColor, setRoleColor] = useState('brand')
  const [roleModules, setRoleModules] = useState<string[]>([
    'DASHBOARD',
    'PROCUREMENT',
    'INVENTORY',
  ])
  const [rolePermissions, setRolePermissions] = useState<string[]>([
    'MASTER_VIEW',
    'PO_VIEW',
    'INVENTORY_VIEW',
  ])
  const [savingRole, setSavingRole] = useState(false)

  const loadData = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [uRes, rRes, subRes] = await Promise.all([
        orgConfigService.getOrgUsers(organizationId),
        orgConfigService.getOrgRoles(organizationId),
        authService.getSubscription().catch(() => null),
      ])
      setUsers(uRes)
      setRoles(rRes)
      if (subRes) setSubscription(subRes)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load team and roles.')
    } finally {
      setIsLoading(false)
    }
  }, [organizationId])

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadData()
    }, 0)
    return () => window.clearTimeout(t)
  }, [loadData])

  const loadAuditLogs = useCallback(async () => {
    if (tab !== 'audit') return
    setAuditLoading(true)
    try {
      const res = await orgConfigService.getAuditLogs({
        module: auditModuleFilter !== 'ALL' ? auditModuleFilter : undefined,
        entityType: auditEntityFilter.trim() || undefined,
        fromDate: auditFromDate || undefined,
        toDate: auditToDate || undefined,
        page: 0,
        size: 50,
      })
      setAuditLogs(res.content || [])
      setAuditTotal(res.totalElements || 0)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load audit log.')
    } finally {
      setAuditLoading(false)
    }
  }, [tab, auditModuleFilter, auditEntityFilter, auditFromDate, auditToDate])

  useEffect(() => {
    void loadAuditLogs()
  }, [loadAuditLogs])

  useEffect(() => {
    if (!openMenuKey) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuKey(null)
    }
    const onMouseDown = () => setOpenMenuKey(null)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mousedown', onMouseDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mousedown', onMouseDown)
    }
  }, [openMenuKey])

  const openCreateUser = () => {
    setEditingUser(null)
    setFullName('')
    setEmail('')
    setPassword('')
    setSystemRole('ROLE_USER')
    setSelectedOrgRoleId(roles[0] ? String(roles[0].id) : '')
    setUserActive(true)
    setUserModalOpen(true)
  }

  const openEditUser = (u: OrgUser) => {
    setEditingUser(u)
    setFullName(u.fullName)
    setEmail(u.email)
    setPassword('')
    setSystemRole(
      u.role === 'ROLE_ORG_ADMIN' || u.role === 'ROLE_ADMIN' ? 'ROLE_ORG_ADMIN' : 'ROLE_USER'
    )
    setSelectedOrgRoleId(u.orgRoleId ? String(u.orgRoleId) : '')
    setUserActive(u.active)
    setUserModalOpen(true)
  }

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault()
    if (!fullName.trim() || !email.trim()) {
      toast.error('Name and email are required.')
      return
    }
    if (!editingUser && (!password.trim() || password.trim().length < 6)) {
      toast.error('Initial password must be at least 6 characters.')
      return
    }
    setSavingUser(true)
    try {
      const payload = {
        fullName: fullName.trim(),
        email: email.trim(),
        password: password.trim() ? password.trim() : undefined,
        role: systemRole,
        orgRoleId: selectedOrgRoleId ? Number(selectedOrgRoleId) : null,
        active: userActive,
      }
      if (editingUser) {
        await orgConfigService.updateOrgUser(editingUser.id, payload, organizationId)
        toast.success(`Updated ${payload.fullName}`)
      } else {
        await orgConfigService.createOrgUser(payload, organizationId)
        toast.success(`Added ${payload.fullName} — ready to sign in`)
      }
      setUserModalOpen(false)
      await loadData()
      onRolesChanged?.()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save user.')
    } finally {
      setSavingUser(false)
    }
  }

  const handleToggleUserStatus = async (u: OrgUser) => {
    const isAdmin = u.role === 'ROLE_ORG_ADMIN' || u.role === 'ROLE_ADMIN'
    try {
      await orgConfigService.updateOrgUser(
        u.id,
        {
          fullName: u.fullName,
          email: u.email,
          role: isAdmin ? 'ROLE_ORG_ADMIN' : 'ROLE_USER',
          orgRoleId: u.orgRoleId ?? null,
          active: !u.active,
        },
        organizationId
      )
      toast.success(u.active ? `Disabled ${u.fullName}` : `Activated ${u.fullName}`)
      await loadData()
      onRolesChanged?.()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update member status.')
    }
  }

  const openCreateRole = () => {
    setEditingRole(null)
    setRoleName('')
    setRoleDesc('')
    setRoleColor('brand')
    setRoleModules(['DASHBOARD', 'PROCUREMENT', 'INVENTORY'])
    setRolePermissions(['MASTER_VIEW', 'PO_VIEW', 'INVENTORY_VIEW'])
    setRoleModalOpen(true)
  }

  const openEditRole = (r: OrgRole) => {
    setEditingRole(r)
    setRoleName(r.name)
    setRoleDesc(r.description || '')
    setRoleColor(r.color || 'brand')
    setRoleModules(r.allowedModules || [])
    setRolePermissions(r.permissions || [])
    setRoleModalOpen(true)
  }

  const toggleRoleModule = (key: string) => {
    setRoleModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
  }

  const toggleRolePermission = (code: string) => {
    setRolePermissions((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    )
  }

  const handleSaveRole = async (e: FormEvent) => {
    e.preventDefault()
    if (!roleName.trim()) {
      toast.error('Role name is required.')
      return
    }
    setSavingRole(true)
    try {
      const payload = {
        name: roleName.trim(),
        description: roleDesc.trim() || undefined,
        color: roleColor,
        allowedModules: roleModules,
        permissions: rolePermissions,
        active: true,
      }
      if (editingRole) {
        await orgConfigService.updateOrgRole(editingRole.id, payload, organizationId)
        toast.success(`Updated role "${payload.name}"`)
      } else {
        await orgConfigService.createOrgRole(payload, organizationId)
        toast.success(`Created role "${payload.name}"`)
      }
      setRoleModalOpen(false)
      await loadData()
      onRolesChanged?.()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save role.')
    } finally {
      setSavingRole(false)
    }
  }

  const handleDeleteRole = async (r: OrgRole) => {
    try {
      await orgConfigService.deleteOrgRole(r.id, organizationId)
      toast.success(`Deleted role "${r.name}"`)
      await loadData()
      onRolesChanged?.()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not delete role.')
    }
  }

  const roleFilterOptions = useMemo(
    () => [
      { id: 'ALL', label: 'All roles' },
      { id: 'ORG_ADMIN', label: 'Org Admin' },
      ...roles.map((r) => ({ id: String(r.id), label: r.name })),
    ],
    [roles]
  )

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return users.filter((u) => {
      const isAdmin = u.role === 'ROLE_ORG_ADMIN' || u.role === 'ROLE_ADMIN'
      if (roleFilter === 'ORG_ADMIN' && !isAdmin) return false
      if (roleFilter !== 'ALL' && roleFilter !== 'ORG_ADMIN' && String(u.orgRoleId ?? '') !== roleFilter) {
        return false
      }
      if (statusFilter === 'ACTIVE' && !u.active) return false
      if (statusFilter === 'DISABLED' && u.active) return false
      if (!q) return true
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.orgRoleName || '').toLowerCase().includes(q)
      )
    })
  }, [users, searchQuery, roleFilter, statusFilter])

  const filteredRoles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return roles
    return roles.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        r.allowedModules.some((m) => formatModuleLabel(m).toLowerCase().includes(q))
    )
  }, [roles, searchQuery])

  const hasUserFilters = Boolean(searchQuery.trim()) || roleFilter !== 'ALL' || statusFilter !== 'ALL'

  const primaryAction =
    tab === 'users' ? (
      <Button variant="primary" size="sm" onClick={openCreateUser}>
        <UserPlus className="h-3.5 w-3.5" />
        Add member
      </Button>
    ) : tab === 'roles' ? (
      <Button variant="primary" size="sm" onClick={openCreateRole}>
        <Plus className="h-3.5 w-3.5" />
        New role
      </Button>
    ) : undefined

  const body = (
    <div className="space-y-5">
      {!embedded ? (
        <PageHeader
          title="Team & access"
          description="Add team members, define company roles, and assign module access."
          actions={primaryAction}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium text-ink">Team &amp; custom roles</h2>
            <p className="text-xs text-ink-subtle">
              Create company roles and assign members so approval flows can target them.
            </p>
          </div>
          {primaryAction}
        </div>
      )}

      {error && <Alert variant="destructive">{error}</Alert>}

      <SummaryStrip
        items={[
          {
            label: 'Team members',
            value: users.length,
          },
          {
            label: 'Company roles',
            value: roles.length,
          },
          {
            label: 'Workspace admins',
            value: users.filter((u) => u.role === 'ROLE_ORG_ADMIN' || u.role === 'ROLE_ADMIN').length,
          },
          ...(subscription
            ? [
                {
                  label: `Plan · ${subscription.planName}`,
                  value: `${subscription.usedUsers}/${subscription.maxUsers} seats · ${subscription.usedWarehouses}/${subscription.maxWarehouses} WH`,
                },
              ]
            : []),
        ]}
      />

      {!embedded && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {subscription && (
            <Button variant="secondary" size="sm" onClick={() => setPlanModalOpen(true)}>
              Plan &amp; limits ({subscription.planCode})
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              setMfaModalOpen(true)
              setMfaCode('')
              if (!user?.mfaEnabled) {
                try {
                  const res = await authService.enrollMfa()
                  setMfaEnrollment(res)
                } catch (err: unknown) {
                  toast.error(err instanceof Error ? err.message : 'Failed to initialize 2FA')
                }
              }
            }}
          >
            <Shield className="h-3.5 w-3.5" />
            {user?.mfaEnabled ? '2FA Enabled' : 'Enable 2FA'}
          </Button>
        </div>
      )}

      <UnderlineTabs
        items={TEAM_TABS}
        value={tab}
        onChange={(id) => {
          setTab(id as 'users' | 'roles' | 'audit')
          setOpenMenuKey(null)
        }}
      />

      {tab === 'audit' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <FilterToolbar
                label="Module"
                options={[
                  { id: 'ALL', label: 'All modules' },
                  { id: 'MANUFACTURING', label: 'Manufacturing' },
                  { id: 'PROCUREMENT', label: 'Procurement' },
                  { id: 'INVENTORY', label: 'Inventory' },
                  { id: 'FINANCE', label: 'Finance' },
                  { id: 'SALES', label: 'Sales' },
                  { id: 'ADMIN', label: 'Admin' },
                ]}
                value={auditModuleFilter}
                onChange={setAuditModuleFilter}
              />
              <Input
                dense
                placeholder="Entity (e.g. SALES_INVOICE)"
                value={auditEntityFilter}
                onChange={(e) => setAuditEntityFilter(e.target.value)}
                className="w-44"
              />
              <Input
                dense
                type="date"
                aria-label="From date"
                value={auditFromDate}
                onChange={(e) => setAuditFromDate(e.target.value)}
                className="w-36"
              />
              <Input
                dense
                type="date"
                aria-label="To date"
                value={auditToDate}
                onChange={(e) => setAuditToDate(e.target.value)}
                className="w-36"
              />
            </div>
            <span className="text-xs text-ink-tertiary tabular-nums">
              {auditTotal} event{auditTotal === 1 ? '' : 's'}
            </span>
          </div>

          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Timestamp</TH>
                <TH>Actor</TH>
                <TH>Module / Entity</TH>
                <TH>Action</TH>
                <TH>Summary</TH>
              </tr>
            </THead>
            <TBody>
              {auditLoading ? (
                <TR>
                  <TD colSpan={5} className="py-10 text-center text-xs text-ink-subtle">
                    Loading audit events...
                  </TD>
                </TR>
              ) : auditLogs.length === 0 ? (
                <TR>
                  <TD colSpan={5} className="p-0">
                    <TableEmptyState
                      icon={<History className="h-5 w-5" />}
                      title="No audit events found"
                      description="Immutable compliance events appear here on state transitions, postings, adjustments, and role changes."
                    />
                  </TD>
                </TR>
              ) : (
                auditLogs.map((ev) => (
                  <TR key={ev.id}>
                    <TD className="text-xs text-ink-subtle tabular-nums whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleString()}
                    </TD>
                    <TD className="text-xs font-medium text-ink">
                      {ev.actorEmail || 'system'}
                    </TD>
                    <TD className="text-xs text-ink-subtle">
                      <span className="font-medium text-ink">{ev.module}</span>
                      {' · '}
                      <span>{ev.entityType}</span>
                      {ev.entityCode ? ` (${ev.entityCode})` : ''}
                    </TD>
                    <TD>
                      <Badge variant="neutral">{ev.action}</Badge>
                    </TD>
                    <TD className="text-xs text-ink">{ev.summary || '—'}</TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder={tab === 'users' ? 'Search members or emails...' : 'Search roles or modules...'}
              />
              {tab === 'users' && (
                <>
                  <FilterToolbar
                    label="Role"
                    options={roleFilterOptions}
                    value={roleFilter}
                    onChange={setRoleFilter}
                  />
                  <FilterToolbar
                    label="Status"
                    options={[
                      { id: 'ALL', label: 'All statuses' },
                      { id: 'ACTIVE', label: 'Active' },
                      { id: 'DISABLED', label: 'Disabled' },
                    ]}
                    value={statusFilter}
                    onChange={setStatusFilter}
                  />
                  {hasUserFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('')
                        setRoleFilter('ALL')
                        setStatusFilter('ALL')
                      }}
                      className="text-xs font-medium text-ink-subtle hover:text-ink cursor-pointer px-1.5"
                    >
                      Clear filters
                    </button>
                  )}
                </>
              )}
            </div>
            <span className="text-xs text-ink-tertiary tabular-nums">
              {tab === 'users'
                ? `${filteredUsers.length} member${filteredUsers.length === 1 ? '' : 's'}`
                : `${filteredRoles.length} role${filteredRoles.length === 1 ? '' : 's'}`}
            </span>
          </div>

      {isLoading && users.length === 0 && roles.length === 0 ? (
        <div className="py-14 text-center text-xs text-ink-subtle">Loading team directory...</div>
      ) : tab === 'users' ? (
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH>Member</TH>
              <TH>Role</TH>
              <TH>Module access</TH>
              <TH>Status</TH>
              <TH className="w-[48px] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {filteredUsers.length === 0 ? (
              <TR>
                <TD colSpan={5} className="p-0">
                  <TableEmptyState
                    icon={<Users className="h-5 w-5" />}
                    title={hasUserFilters ? 'No matching members' : 'No team members yet'}
                    description={
                      hasUserFilters
                        ? 'Try adjusting your search or filter criteria.'
                        : 'Add team members and assign their roles and module permissions.'
                    }
                    action={
                      !hasUserFilters ? (
                        <Button variant="primary" size="sm" onClick={openCreateUser}>
                          <UserPlus className="h-3.5 w-3.5" />
                          Add member
                        </Button>
                      ) : undefined
                    }
                  />
                </TD>
              </TR>
            ) : (
              filteredUsers.map((u, index) => {
                const isAdmin = u.role === 'ROLE_ORG_ADMIN' || u.role === 'ROLE_ADMIN'
                const menuKey = `user-${u.id}`
                const openUp = index >= filteredUsers.length - 2 && filteredUsers.length > 3
                const accessSummary = isAdmin
                  ? { summary: 'All workspace modules', full: 'Full access to all enabled modules' }
                  : u.allowedModules && u.allowedModules.length > 0
                    ? summarizeModules(u.allowedModules, 2)
                    : { summary: 'Default workspace access', full: 'Default workspace access' }

                return (
                  <TR
                    key={u.id}
                    onClick={() => openEditUser(u)}
                    className="cursor-pointer"
                  >
                    <TD>
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-medium',
                            getAvatarTone(u.fullName || u.email)
                          )}
                        >
                          {getInitials(u.fullName)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-ink">
                            {u.fullName}
                          </div>
                          <div className="truncate text-xs text-ink-subtle">{u.email}</div>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {u.orgRoleName && (
                          <span className="inline-flex items-center rounded-md border border-hairline bg-surface-1 px-2 py-0.5 text-xs font-medium text-ink">
                            {u.orgRoleName}
                          </span>
                        )}
                        {isAdmin && (
                          <Badge variant="brand">Org Admin</Badge>
                        )}
                        {!u.orgRoleName && !isAdmin && (
                          <span className="inline-flex items-center rounded-md border border-hairline bg-surface-1 px-2 py-0.5 text-xs font-medium text-ink-subtle">
                            Member
                          </span>
                        )}
                      </div>
                    </TD>
                    <TD>
                      <span
                        className="text-xs text-ink-subtle"
                        title={accessSummary.full}
                      >
                        {accessSummary.summary}
                      </span>
                    </TD>
                    <TD>
                      <Badge variant={u.active ? 'success' : 'neutral'}>
                        {u.active ? 'Active' : 'Disabled'}
                      </Badge>
                    </TD>
                    <TD className="text-right">
                      <div
                        className="relative inline-flex justify-end"
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuKey((prev) => (prev === menuKey ? null : menuKey))
                          }
                          aria-label={`Actions for ${u.fullName}`}
                          aria-expanded={openMenuKey === menuKey}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                        {openMenuKey === menuKey && (
                          <ActionMenu className={openUp ? 'top-auto bottom-full mt-0 mb-1' : ''}>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuKey(null)
                                openEditUser(u)
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                            >
                              <Edit2 className="h-3.5 w-3.5 text-ink-subtle" />
                              Edit member
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuKey(null)
                                void handleToggleUserStatus(u)
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                            >
                              <Power className="h-3.5 w-3.5 text-ink-subtle" />
                              {u.active ? 'Disable account' : 'Activate account'}
                            </button>
                          </ActionMenu>
                        )}
                      </div>
                    </TD>
                  </TR>
                )
              })
            )}
          </TBody>
        </Table>
      ) : (
        <Table variant="list" bare>
          <THead>
            <tr>
              <TH>Role</TH>
              <TH>Members</TH>
              <TH>Module access</TH>
              <TH className="w-[48px] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {filteredRoles.length === 0 ? (
              <TR>
                <TD colSpan={4} className="p-0">
                  <TableEmptyState
                    icon={<Shield className="h-5 w-5" />}
                    title={searchQuery.trim() ? 'No matching roles' : 'No custom company roles yet'}
                    description={
                      searchQuery.trim()
                        ? 'Try searching by role name or module label.'
                        : 'Create roles like Purchase Manager or Sales Team to control module access and assign flow approvals.'
                    }
                    action={
                      !searchQuery.trim() ? (
                        <Button variant="primary" size="sm" onClick={openCreateRole}>
                          <Plus className="h-3.5 w-3.5" />
                          Create your first role
                        </Button>
                      ) : undefined
                    }
                  />
                </TD>
              </TR>
            ) : (
              filteredRoles.map((r, index) => {
                const colorStyle = ROLE_COLOR_STYLES[r.color] || ROLE_COLOR_STYLES.brand
                const menuKey = `role-${r.id}`
                const openUp = index >= filteredRoles.length - 2 && filteredRoles.length > 3
                const { summary, full } = summarizeModules(r.allowedModules, 3)

                return (
                  <TR
                    key={r.id}
                    onClick={() => openEditRole(r)}
                    className="cursor-pointer"
                  >
                    <TD>
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-medium',
                            colorStyle.iconBg
                          )}
                        >
                          {r.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-ink">{r.name}</div>
                          {r.description && (
                            <div className="truncate text-xs text-ink-subtle max-w-xs">
                              {r.description}
                            </div>
                          )}
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <span className="text-[13px] text-ink tabular-nums">{r.memberCount}</span>
                      <span className="ml-1 text-xs text-ink-subtle">
                        member{r.memberCount === 1 ? '' : 's'}
                      </span>
                    </TD>
                    <TD>
                      <div className="min-w-0 max-w-md" title={full}>
                        <div className="text-[13px] text-ink tabular-nums">
                          {r.allowedModules.length} module{r.allowedModules.length === 1 ? '' : 's'} · {(r.permissions?.length ?? 0)} action{(r.permissions?.length ?? 0) === 1 ? '' : 's'}
                        </div>
                        <div className="truncate text-xs text-ink-subtle">{summary}</div>
                      </div>
                    </TD>
                    <TD className="text-right">
                      <div
                        className="relative inline-flex justify-end"
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuKey((prev) => (prev === menuKey ? null : menuKey))
                          }
                          aria-label={`Actions for ${r.name}`}
                          aria-expanded={openMenuKey === menuKey}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                        {openMenuKey === menuKey && (
                          <ActionMenu className={openUp ? 'top-auto bottom-full mt-0 mb-1' : ''}>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuKey(null)
                                openEditRole(r)
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 cursor-pointer"
                            >
                              <Edit2 className="h-3.5 w-3.5 text-ink-subtle" />
                              Edit role
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuKey(null)
                                void handleDeleteRole(r)
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-surface-3 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete role
                            </button>
                          </ActionMenu>
                        )}
                      </div>
                    </TD>
                  </TR>
                )
              })
            )}
          </TBody>
        </Table>
      )}
        </>
      )}

      {/* Add / Edit User Modal */}
      <Modal isOpen={userModalOpen} onClose={() => setUserModalOpen(false)}>
        <form onSubmit={handleSaveUser} className="space-y-4">
          <ModalHeader
            title={editingUser ? 'Edit team member' : 'Add team member'}
          />
          <Input
            label="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label={editingUser ? 'Reset password (optional)' : 'Initial password'}
            type="password"
            placeholder={editingUser ? 'Unchanged if blank' : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required={!editingUser}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Workspace permission"
              value={systemRole}
              options={[
                { value: 'ROLE_USER', label: 'Team member' },
                { value: 'ROLE_ORG_ADMIN', label: 'Org admin' },
              ]}
              onChange={(val) => setSystemRole(val as 'ROLE_USER' | 'ROLE_ORG_ADMIN')}
              searchable={false}
            />

            <Select
              label="Company role"
              value={selectedOrgRoleId}
              placeholder="None"
              options={[
                { value: '', label: 'None' },
                ...roles.map((r) => ({
                  value: String(r.id),
                  label: r.name,
                  meta: `${r.memberCount}`,
                })),
              ]}
              onChange={setSelectedOrgRoleId}
            />
          </div>

          {editingUser && (
            <Checkbox
              label="Account active (user can sign in)"
              checked={userActive}
              onChange={(e) => setUserActive(e.target.checked)}
            />
          )}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => setUserModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={savingUser}>
              {editingUser ? 'Save changes' : 'Add member'}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* Add / Edit Custom Role Modal */}
      <Modal isOpen={roleModalOpen} onClose={() => setRoleModalOpen(false)}>
        <form onSubmit={handleSaveRole} className="space-y-4">
          <ModalHeader
            title={editingRole ? 'Edit company role' : 'New company role'}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <Input
                label="Role name"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                required
              />
            </div>
            <Select
              label="Accent color"
              value={roleColor}
              options={COLOR_OPTIONS}
              onChange={setRoleColor}
              searchable={false}
            />
          </div>

          <Input
            label="Description"
            value={roleDesc}
            onChange={(e) => setRoleDesc(e.target.value)}
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-ink-subtle">Module access</label>
              <button
                type="button"
                onClick={() =>
                  setRoleModules(
                    roleModules.length === WORKSPACE_MODULES.length
                      ? ['DASHBOARD']
                      : WORKSPACE_MODULES.map((m) => m.key)
                  )
                }
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                {roleModules.length === WORKSPACE_MODULES.length ? 'Minimal' : 'Select all'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-hairline bg-surface-1 p-3 max-h-56 overflow-y-auto">
              {WORKSPACE_MODULES.map((mod) => {
                const checked = roleModules.includes(mod.key)
                return (
                  <Checkbox
                    key={mod.key}
                    size="sm"
                    label={mod.label}
                    checked={checked}
                    onChange={() => toggleRoleModule(mod.key)}
                    className="py-0.5 [&_span]:text-xs [&_span]:truncate"
                  />
                )
              })}
            </div>
            <p className="text-xs text-ink-tertiary">
              Members with this role automatically see their Approvals inbox when assigned to a flow step.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-ink-subtle">
                Action permissions ({rolePermissions.length})
              </label>
              <button
                type="button"
                onClick={() =>
                  setRolePermissions(
                    rolePermissions.length === ALL_PERMISSION_CODES.length
                      ? ['MASTER_VIEW', 'MO_VIEW', 'PO_VIEW', 'INVENTORY_VIEW', 'SO_VIEW', 'FINANCE_VIEW']
                      : ALL_PERMISSION_CODES
                  )
                }
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                {rolePermissions.length === ALL_PERMISSION_CODES.length ? 'View-only' : 'Select all'}
              </button>
            </div>
            <div className="space-y-3 rounded-lg border border-hairline bg-surface-1 p-3 max-h-56 overflow-y-auto">
              {PERMISSION_MATRIX.map((grp) => (
                <div key={grp.group} className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink-tertiary">
                    {grp.group}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {grp.actions.map((act) => (
                      <Checkbox
                        key={act.code}
                        size="sm"
                        label={act.label}
                        checked={rolePermissions.includes(act.code)}
                        onChange={() => toggleRolePermission(act.code)}
                        className="py-0.5 [&_span]:text-xs [&_span]:truncate"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => setRoleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={savingRole}>
              {editingRole ? 'Save changes' : 'Create role'}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      <Modal
        isOpen={planModalOpen}
        onClose={() => !changingPlan && setPlanModalOpen(false)}
        className="!max-w-[540px]"
      >
        <div className="space-y-4">
          <ModalHeader
            title="Subscription Plan & Quotas"
            subtitle={
              subscription
                ? `${subscription.usedUsers}/${subscription.maxUsers} seats used · ${subscription.usedWarehouses}/${subscription.maxWarehouses} warehouses`
                : undefined
            }
            onClose={() => setPlanModalOpen(false)}
            disabled={changingPlan}
          />
          <div className="space-y-2">
            {subscription?.availablePlans.map((p) => {
              const current = p.code === subscription.planCode
              return (
                <div
                  key={p.code}
                  className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-1 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm text-ink">{p.name}</span>
                      {current && (
                        <Badge variant="success" size="sm">
                          Current
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-ink-tertiary mt-0.5">{p.featuresSummary}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={current ? 'secondary' : 'primary'}
                    disabled={current || changingPlan}
                    onClick={async () => {
                      setChangingPlan(true)
                      try {
                        const updated = await authService.changePlan(p.code)
                        setSubscription(updated)
                        toast.success(`Switched to ${p.name}`)
                      } catch (err: unknown) {
                        toast.error(err instanceof Error ? err.message : 'Failed to change plan')
                      } finally {
                        setChangingPlan(false)
                      }
                    }}
                  >
                    {current ? 'Active' : 'Select'}
                  </Button>
                </div>
              )
            })}
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={mfaModalOpen}
        onClose={() => !savingMfa && setMfaModalOpen(false)}
        className="!max-w-[440px]"
      >
        <div className="space-y-4">
          <ModalHeader
            title="Two-Factor Authentication (TOTP)"
            subtitle="Protect your login with Google Authenticator or Authy."
            onClose={() => setMfaModalOpen(false)}
            disabled={savingMfa}
          />
          {user?.mfaEnabled ? (
            <div className="space-y-4">
              <Alert variant="success">2FA is active on {user.email}.</Alert>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setMfaModalOpen(false)}>
                  Close
                </Button>
                <Button
                  variant="destructive"
                  isLoading={savingMfa}
                  onClick={async () => {
                    setSavingMfa(true)
                    try {
                      await authService.disableMfa()
                      await refreshCurrentUser()
                      toast.success('2FA disabled')
                      setMfaModalOpen(false)
                    } catch (err: unknown) {
                      toast.error(err instanceof Error ? err.message : 'Failed to disable 2FA')
                    } finally {
                      setSavingMfa(false)
                    }
                  }}
                >
                  Disable 2FA
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {mfaEnrollment && (
                <div className="rounded-lg border border-hairline bg-surface-2/60 p-3 space-y-1 text-xs">
                  <p className="font-medium text-ink">Authenticator setup key</p>
                  <p className="select-all break-all text-ink-subtle font-medium">
                    {mfaEnrollment.secret}
                  </p>
                </div>
              )}
              <Input
                label="Verification code (6 digits)"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456"
              />
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="secondary" onClick={() => setMfaModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  isLoading={savingMfa}
                  onClick={async () => {
                    if (!mfaEnrollment) return
                    setSavingMfa(true)
                    try {
                      await authService.confirmMfa(mfaEnrollment.secret, mfaCode)
                      await refreshCurrentUser()
                      toast.success('2FA enabled on your account')
                      setMfaModalOpen(false)
                    } catch (err: unknown) {
                      toast.error(err instanceof Error ? err.message : 'Invalid authenticator code')
                    } finally {
                      setSavingMfa(false)
                    }
                  }}
                >
                  Confirm &amp; enable
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  )

  return embedded ? body : <ContentCanvas className="pt-1">{body}</ContentCanvas>
}
