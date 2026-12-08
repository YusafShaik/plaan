import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Edit2, Plus, RefreshCw, Shield, Trash2, UserPlus, Users } from 'lucide-react'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Table, THead, TBody, TR, TH, TD, TableEmptyState } from '../../components/ui/Table'
import { orgConfigService } from '../../services/orgConfigService'
import { ROLE_COLOR_STYLES, WORKSPACE_MODULES } from '../../lib/moduleAccess'
import { toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
import type { OrgRole, OrgUser } from '../../types/config'

const TEAM_TABS = [
  { id: 'users', label: 'Team members' },
  { id: 'roles', label: 'Roles & module access' },
]

const COLOR_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'brand', label: 'Indigo (Default)' },
  { value: 'emerald', label: 'Green' },
  { value: 'sky', label: 'Blue' },
  { value: 'amber', label: 'Amber' },
  { value: 'rose', label: 'Red' },
]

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
  const [tab, setTab] = useState<'users' | 'roles'>('users')
  const [users, setUsers] = useState<OrgUser[]>([])
  const [roles, setRoles] = useState<OrgRole[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
  const [savingRole, setSavingRole] = useState(false)

  const loadData = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [uRes, rRes] = await Promise.all([
        orgConfigService.getOrgUsers(organizationId),
        orgConfigService.getOrgRoles(organizationId),
      ])
      setUsers(uRes)
      setRoles(rRes)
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
    setSystemRole(u.role === 'ROLE_ORG_ADMIN' || u.role === 'ROLE_ADMIN' ? 'ROLE_ORG_ADMIN' : 'ROLE_USER')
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
        toast.success(`Added ${payload.fullName} — ready to log in`)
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

  const openCreateRole = () => {
    setEditingRole(null)
    setRoleName('')
    setRoleDesc('')
    setRoleColor('brand')
    setRoleModules(['DASHBOARD', 'PROCUREMENT', 'INVENTORY'])
    setRoleModalOpen(true)
  }

  const openEditRole = (r: OrgRole) => {
    setEditingRole(r)
    setRoleName(r.name)
    setRoleDesc(r.description || '')
    setRoleColor(r.color || 'brand')
    setRoleModules(r.allowedModules || [])
    setRoleModalOpen(true)
  }

  const toggleRoleModule = (key: string) => {
    setRoleModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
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

  const body = (
    <div className="space-y-5">
      {!embedded && (
        <PageHeader
          title="Team & Access"
          description="Add team members, define company roles like Manager or Sales Team, and assign module access."
          actions={
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={loadData}>
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
              <Button variant="secondary" size="sm" onClick={openCreateRole}>
                <Shield className="h-3.5 w-3.5" />
                New Role
              </Button>
              <Button variant="primary" size="sm" onClick={openCreateUser}>
                <UserPlus className="h-3.5 w-3.5" />
                Add User
              </Button>
            </div>
          }
        />
      )}

      {embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink">Team &amp; Custom Roles</h2>
            <p className="text-xs text-ink-subtle">
              Create company roles (e.g. Purchase Manager, Sales Team) and assign users so approval flows can target them.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={openCreateRole}>
              <Shield className="h-3.5 w-3.5" />
              New Role
            </Button>
            <Button variant="primary" size="sm" onClick={openCreateUser}>
              <UserPlus className="h-3.5 w-3.5" />
              Add User
            </Button>
          </div>
        </div>
      )}

      {error && <Alert variant="destructive">{error}</Alert>}

      <SummaryStrip
        variant="cards"
        items={[
          {
            label: 'Total team members',
            value: users.length,
            hint: `${users.filter((u) => u.active).length} active accounts`,
          },
          {
            label: 'Custom company roles',
            value: roles.length,
            hint: 'Reusable in PO & SO approvals',
          },
          {
            label: 'Workspace admins',
            value: users.filter((u) => u.role === 'ROLE_ORG_ADMIN' || u.role === 'ROLE_ADMIN').length,
            hint: 'Full workspace control',
          },
        ]}
      />

      <UnderlineTabs
        items={TEAM_TABS}
        value={tab}
        onChange={(id) => setTab(id as 'users' | 'roles')}
      />

      {isLoading && users.length === 0 && roles.length === 0 ? (
        <div className="py-14 text-center rounded-lg border border-hairline bg-surface-1">
          <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
          <p className="text-xs text-ink-subtle">Loading team directory...</p>
        </div>
      ) : tab === 'users' ? (
        <div className="rounded-lg border border-hairline bg-surface-1 overflow-hidden">
          <Table variant="grid" className="border-0 rounded-none">
            <THead>
              <tr>
                <TH>Member</TH>
                <TH>Email</TH>
                <TH>Company role</TH>
                <TH>Access scope</TH>
                <TH>Status</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {users.length === 0 ? (
                <TR>
                  <TD colSpan={6} className="p-0">
                    <TableEmptyState
                      icon={<Users className="h-5 w-5" />}
                      title="No users found"
                      description="Add team members and assign their roles and module permissions."
                    />
                  </TD>
                </TR>
              ) : (
                users.map((u) => {
                  const isAdmin = u.role === 'ROLE_ORG_ADMIN' || u.role === 'ROLE_ADMIN'
                  const colorStyle = ROLE_COLOR_STYLES[u.orgRoleColor || 'brand'] || ROLE_COLOR_STYLES.brand
                  return (
                    <TR key={u.id}>
                      <TD className="font-medium text-ink">{u.fullName}</TD>
                      <TD className="text-xs text-ink-subtle font-mono">{u.email}</TD>
                      <TD>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {u.orgRoleName ? (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-medium',
                                colorStyle.chip
                              )}
                            >
                              <span className={cn('h-1.5 w-1.5 rounded-full', colorStyle.dot)} />
                              {u.orgRoleName}
                            </span>
                          ) : (
                            <span className="text-xs text-ink-subtle">—</span>
                          )}
                          {isAdmin && <Badge variant="brand">Org Admin</Badge>}
                        </div>
                      </TD>
                      <TD className="text-xs text-ink-subtle">
                        {isAdmin
                          ? 'All enabled modules'
                          : u.allowedModules && u.allowedModules.length > 0
                            ? `${u.allowedModules.length} module(s)`
                            : 'Default workspace access'}
                      </TD>
                      <TD>
                        <Badge variant={u.active ? 'success' : 'neutral'}>
                          {u.active ? 'Active' : 'Disabled'}
                        </Badge>
                      </TD>
                      <TD className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => openEditUser(u)}>
                          <Edit2 className="h-3 w-3" />
                          Edit
                        </Button>
                      </TD>
                    </TR>
                  )
                })
              )}
            </TBody>
          </Table>
        </div>
      ) : (
        <div className="space-y-3">
          {roles.length === 0 ? (
            <div className="rounded-lg border border-dashed border-hairline-strong bg-surface-1 p-8 text-center space-y-3">
              <Shield className="h-6 w-6 mx-auto text-ink-subtle" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">No custom company roles yet</p>
                <p className="text-xs text-ink-subtle max-w-md mx-auto">
                  Create roles like Purchase Manager, Sales Team, or Finance Lead to control which modules users see and assign them as approval steps in Flow Studio.
                </p>
              </div>
              <Button variant="primary" size="sm" onClick={openCreateRole}>
                <Plus className="h-3.5 w-3.5" />
                Create your first role
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {roles.map((r) => {
                const colorStyle = ROLE_COLOR_STYLES[r.color] || ROLE_COLOR_STYLES.brand
                return (
                  <div
                    key={r.id}
                    className="rounded-lg border border-hairline bg-surface-1 p-4 flex flex-col justify-between gap-3 hover:border-hairline-strong transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={cn(
                              'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-xs font-semibold',
                              colorStyle.iconBg
                            )}
                          >
                            {r.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{r.name}</p>
                            <p className="text-[11px] text-ink-subtle">
                              {r.memberCount} member{r.memberCount === 1 ? '' : 's'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button variant="ghost" size="sm" onClick={() => openEditRole(r)}>
                            <Edit2 className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            onClick={() => handleDeleteRole(r)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>

                      {r.description && (
                        <p className="text-xs text-ink-subtle">{r.description}</p>
                      )}

                      <div className="flex flex-wrap gap-1 pt-1">
                        {r.allowedModules.length === 0 ? (
                          <span className="text-[11px] text-ink-tertiary">No modules granted</span>
                        ) : (
                          r.allowedModules.map((mod) => (
                            <Badge key={mod} variant="neutral">
                              {mod}
                            </Badge>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit User Modal */}
      <Modal isOpen={userModalOpen} onClose={() => setUserModalOpen(false)} className="!max-w-[560px]">
        <form onSubmit={handleSaveUser} className="space-y-4">
          <ModalHeader
            title={editingUser ? 'Edit Team Member' : 'Add Team Member'}
            subtitle="Set credentials directly so the team member can sign in right away."
            onClose={() => setUserModalOpen(false)}
          />
          <Input
            label="Full name *"
            placeholder="e.g. Priya Sharma"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <Input
            label="Work email *"
            type="email"
            placeholder="priya@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label={editingUser ? 'Reset password (optional)' : 'Initial password *'}
            type="password"
            placeholder={editingUser ? 'Leave blank to keep existing' : 'Min 6 characters'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required={!editingUser}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Workspace permission"
              value={systemRole}
              options={[
                { value: 'ROLE_USER', label: 'Team Member (Role-scoped)' },
                { value: 'ROLE_ORG_ADMIN', label: 'Org Admin (Full access)' },
              ]}
              onChange={(val) => setSystemRole(val as 'ROLE_USER' | 'ROLE_ORG_ADMIN')}
              searchable={false}
            />

            <Select
              label="Company role"
              value={selectedOrgRoleId}
              placeholder="No custom role assigned"
              options={[
                { value: '', label: 'No custom role assigned' },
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
            <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={userActive}
                onChange={(e) => setUserActive(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Account active (user can sign in)</span>
            </label>
          )}

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setUserModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={savingUser}>
              {editingUser ? 'Save Changes' : 'Create User'}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* Add / Edit Custom Role Modal */}
      <Modal isOpen={roleModalOpen} onClose={() => setRoleModalOpen(false)} className="!max-w-[560px]">
        <form onSubmit={handleSaveRole} className="space-y-4">
          <ModalHeader
            title={editingRole ? 'Edit Company Role' : 'Create Company Role'}
            subtitle="Name the role (e.g. Purchase Manager, Sales Team) and pick which modules it can open."
            onClose={() => setRoleModalOpen(false)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <Input
                label="Role name *"
                placeholder="e.g. Sales Team, Finance Lead"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                required
              />
            </div>
            <Select
              label="Badge color"
              value={roleColor}
              options={COLOR_OPTIONS}
              onChange={setRoleColor}
              searchable={false}
            />
          </div>

          <Input
            label="Description"
            placeholder="What does this role handle or approve?"
            value={roleDesc}
            onChange={(e) => setRoleDesc(e.target.value)}
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-ink">Module access</label>
              <button
                type="button"
                onClick={() =>
                  setRoleModules(
                    roleModules.length === WORKSPACE_MODULES.length
                      ? ['DASHBOARD']
                      : WORKSPACE_MODULES.map((m) => m.key)
                  )
                }
                className="text-[11px] text-primary hover:underline cursor-pointer"
              >
                {roleModules.length === WORKSPACE_MODULES.length ? 'Minimal' : 'Select all'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-md border border-hairline bg-surface-2 p-3 max-h-56 overflow-y-auto">
              {WORKSPACE_MODULES.map((mod) => {
                const checked = roleModules.includes(mod.key)
                return (
                  <label
                    key={mod.key}
                    className="flex items-center gap-2 text-xs text-ink cursor-pointer py-0.5"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRoleModule(mod.key)}
                      className="h-3.5 w-3.5 accent-primary"
                    />
                    <span className="truncate">{mod.label}</span>
                  </label>
                )
              })}
            </div>
            <p className="text-[11px] text-ink-subtle">
              Team members with this role also automatically see their Approvals inbox when assigned to a flow step.
            </p>
          </div>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setRoleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={savingRole}>
              {editingRole ? 'Update Role' : 'Create Role'}
            </Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  )

  return embedded ? body : <ContentCanvas className="pt-1">{body}</ContentCanvas>
}
