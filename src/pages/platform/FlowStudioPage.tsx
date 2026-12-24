import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BarChart3,
  Boxes,
  Database,
  GitBranch,
  Info,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Users,
} from 'lucide-react'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Checkbox } from '../../components/ui/Checkbox'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
  RowActions,
  RowActionButton,
} from '../../components/ui/Table'
import { FlowPlayground } from './FlowPlayground'
import { TeamAndRolesPage } from '../team/TeamAndRolesPage'
import { orgConfigService } from '../../services/orgConfigService'
import { useAuth } from '../../hooks/useAuth'
import { WORKSPACE_MODULES } from '../../lib/moduleAccess'
import { toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
import type {
  ApprovalRule,
  CustomFieldDefinition,
  CustomFieldEntityType,
  CustomFieldType,
  CustomMetricDefinition,
  FlowPolicies,
  OrgConfig,
  OrgRole,
  OrgUser,
  SaveCustomFieldPayload,
  SaveCustomMetricPayload,
} from '../../types/config'

const FIELD_ENTITY_OPTIONS: { value: CustomFieldEntityType; label: string }[] = [
  { value: 'ITEM', label: 'Item' },
  { value: 'CUSTOMER', label: 'Customer' },
  { value: 'LEAD', label: 'CRM Lead' },
  { value: 'PURCHASE_ORDER', label: 'Purchase Order' },
  { value: 'SALES_ORDER', label: 'Sales Order' },
]

const FIELD_TYPE_OPTIONS: { value: CustomFieldType; label: string }[] = [
  { value: 'TEXT', label: 'Text' },
  { value: 'NUMBER', label: 'Number' },
  { value: 'DATE', label: 'Date' },
  { value: 'SELECT', label: 'Dropdown options' },
  { value: 'BOOLEAN', label: 'Checkbox (Yes/No)' },
]

function MercurySwitch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean
  disabled?: boolean
  onChange: () => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        'relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-45 disabled:cursor-not-allowed',
        checked ? 'bg-primary' : 'bg-surface-3'
      )}
    >
      <span
        className={cn(
          'inline-block h-[18px] w-[18px] rounded-full bg-surface-1 shadow-[0_1px_2px_rgba(15,23,42,0.18)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          checked ? 'translate-x-[18px]' : 'translate-x-[2px]'
        )}
      />
    </button>
  )
}

function SectionHeading({
  title,
  description,
  actions,
}: {
  title: string
  description: string
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-4 border-b border-hairline/70 pb-4">
      <div className="min-w-0">
        <h2 className="text-[17px] font-medium tracking-[-0.015em] text-ink">{title}</h2>
        <p className="mt-1 text-[13px] text-ink-subtle max-w-2xl">{description}</p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0 whitespace-nowrap">
          {actions}
        </div>
      )}
    </div>
  )
}

function humanizeEntity(value: string) {
  return value
    .toLowerCase()
    .split('_')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ')
}

export interface FlowStudioPageProps {
  organizationId?: number
  isPlatformAdmin?: boolean
  onBack?: () => void
}

export function FlowStudioPage({
  organizationId,
  isPlatformAdmin = false,
  onBack,
}: FlowStudioPageProps) {
  const { refreshOrgConfig } = useAuth()
  const scopedOrgId = isPlatformAdmin ? organizationId : undefined

  const [activeTab, setActiveTab] = useState<
    'playground' | 'team' | 'modules' | 'fields' | 'metrics'
  >('playground')
  const [config, setConfig] = useState<OrgConfig | null>(null)
  const [rules, setRules] = useState<ApprovalRule[]>([])
  const [roles, setRoles] = useState<OrgRole[]>([])
  const [users, setUsers] = useState<OrgUser[]>([])
  const [fields, setFields] = useState<CustomFieldDefinition[]>([])
  const [metrics, setMetrics] = useState<CustomMetricDefinition[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSavingModules, setIsSavingModules] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [flowPreset, setFlowPreset] = useState('CUSTOM')
  const [allowOrgAdmin, setAllowOrgAdmin] = useState(false)
  const [enabledModules, setEnabledModules] = useState<Set<string>>(new Set())
  const [policies, setPolicies] = useState<FlowPolicies>({
    incomingQcRequired: true,
    finishedGoodsQcRequired: true,
    dispatchRequired: true,
    creditCheckMode: 'WARN',
    lotTracking: 'NONE',
  })

  // Custom Field Modal
  const [isFieldModalOpen, setIsFieldModalOpen] = useState(false)
  const [editingField, setEditingField] = useState<CustomFieldDefinition | null>(null)
  const [cfEntity, setCfEntity] = useState<CustomFieldEntityType>('CUSTOMER')
  const [cfKey, setCfKey] = useState('')
  const [cfLabel, setCfLabel] = useState('')
  const [cfType, setCfType] = useState<CustomFieldType>('TEXT')
  const [cfOptions, setCfOptions] = useState('')
  const [cfRequired, setCfRequired] = useState(false)
  const [cfShowInTable, setCfShowInTable] = useState(false)
  const [cfActive, setCfActive] = useState(true)
  const [isBulkTogglingFields, setIsBulkTogglingFields] = useState(false)

  // Custom Metric Modal
  const [isMetricModalOpen, setIsMetricModalOpen] = useState(false)
  const [editingMetric, setEditingMetric] = useState<CustomMetricDefinition | null>(null)
  const [cmName, setCmName] = useState('')
  const [cmEntity, setCmEntity] = useState<CustomMetricDefinition['entityType']>('SALES_ORDER')
  const [cmAgg, setCmAgg] = useState<CustomMetricDefinition['aggregation']>('SUM')
  const [cmTarget, setCmTarget] = useState('totalAmount')
  const [cmFilterField, setCmFilterField] = useState('')
  const [cmFilterOp, setCmFilterOp] = useState('EQ')
  const [cmFilterVal, setCmFilterVal] = useState('')
  const [cmFormat, setCmFormat] = useState<'NUMBER' | 'CURRENCY'>('CURRENCY')
  const [cmActive, setCmActive] = useState(true)
  const [isBulkTogglingMetrics, setIsBulkTogglingMetrics] = useState(false)

  const loadAll = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [cfg, ruleList, roleList, userList, fieldList, metricList] = await Promise.all([
        isPlatformAdmin && scopedOrgId !== undefined
          ? orgConfigService.getPlatformOrgConfig(scopedOrgId)
          : orgConfigService.getOwnConfig(),
        orgConfigService.getApprovalRules(scopedOrgId),
        orgConfigService.getOrgRoles(scopedOrgId).catch(() => [] as OrgRole[]),
        orgConfigService.getOrgUsers(scopedOrgId).catch(() => [] as OrgUser[]),
        orgConfigService.getCustomFields(undefined, scopedOrgId),
        orgConfigService.getCustomMetrics(scopedOrgId),
      ])
      setConfig(cfg)
      setFlowPreset(cfg.flowPreset)
      setAllowOrgAdmin(cfg.allowOrgAdminCustomization)
      setEnabledModules(new Set(cfg.enabledModules))
      setPolicies({
        ...cfg.flowPolicies,
        lotTracking: cfg.flowPolicies.lotTracking ?? 'NONE',
      })
      setRules(ruleList)
      setRoles(roleList)
      setUsers(userList)
      setFields(fieldList)
      setMetrics(metricList)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace studio.')
    } finally {
      setIsLoading(false)
    }
  }, [isPlatformAdmin, scopedOrgId])

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadAll()
    }, 0)
    return () => window.clearTimeout(t)
  }, [loadAll])

  const canEdit = isPlatformAdmin || Boolean(config?.allowOrgAdminCustomization)

  const toggleModule = (mod: string) => {
    if (!canEdit) return
    setFlowPreset('CUSTOM')
    setEnabledModules((prev) => {
      const next = new Set(prev)
      if (next.has(mod)) {
        next.delete(mod)
        if (mod === 'INVENTORY') {
          next.delete('MANUFACTURING')
          next.delete('DISPATCH')
          next.delete('QUALITY')
        }
        if (mod === 'SALES') {
          next.delete('DISPATCH')
        }
        if (mod === 'QUALITY') {
          setPolicies((p) => ({
            ...p,
            incomingQcRequired: false,
            finishedGoodsQcRequired: false,
          }))
        }
      } else {
        next.add(mod)
        if (mod === 'MANUFACTURING' || mod === 'QUALITY') next.add('INVENTORY')
        if (mod === 'DISPATCH') {
          next.add('INVENTORY')
          next.add('SALES')
        }
      }
      return next
    })
  }

  const handleSaveModules = async () => {
    setIsSavingModules(true)
    try {
      const payload = {
        flowPreset,
        allowOrgAdminCustomization: isPlatformAdmin ? allowOrgAdmin : undefined,
        enabledModules: Array.from(enabledModules),
        flowPolicies: policies,
      }
      const updated =
        isPlatformAdmin && scopedOrgId !== undefined
          ? await orgConfigService.updatePlatformOrgConfig(scopedOrgId, payload)
          : await orgConfigService.updateOwnConfig(payload)
      setConfig(updated)
      setEnabledModules(new Set(updated.enabledModules))
      setPolicies(updated.flowPolicies)
      if (!isPlatformAdmin) {
        await refreshOrgConfig()
      }
      toast.success('Modules & workspace rules saved')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings.')
    } finally {
      setIsSavingModules(false)
    }
  }

  const openAddField = () => {
    setEditingField(null)
    setCfEntity('CUSTOMER')
    setCfKey('')
    setCfLabel('')
    setCfType('TEXT')
    setCfOptions('')
    setCfRequired(false)
    setCfShowInTable(false)
    setCfActive(true)
    setIsFieldModalOpen(true)
  }

  const openEditField = (f: CustomFieldDefinition) => {
    setEditingField(f)
    setCfEntity(f.entityType)
    setCfKey(f.fieldKey)
    setCfLabel(f.label)
    setCfType(f.fieldType)
    setCfOptions((f.options || []).join(', '))
    setCfRequired(f.required)
    setCfShowInTable(f.showInTable)
    setCfActive(f.active)
    setIsFieldModalOpen(true)
  }

  const handleSaveField = async (e: FormEvent) => {
    e.preventDefault()
    const payload: SaveCustomFieldPayload = {
      entityType: cfEntity,
      fieldKey: cfKey.trim(),
      label: cfLabel.trim(),
      fieldType: cfType,
      options:
        cfType === 'SELECT'
          ? cfOptions.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
      required: cfRequired,
      showInTable: cfShowInTable,
      active: cfActive,
      displayOrder: editingField?.displayOrder ?? 0,
    }
    try {
      if (editingField) {
        await orgConfigService.updateCustomField(editingField.id, payload, scopedOrgId)
        toast.success('Custom field updated')
      } else {
        await orgConfigService.createCustomField(payload, scopedOrgId)
        toast.success('Custom field added')
      }
      setIsFieldModalOpen(false)
      setEditingField(null)
      void loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save custom field.')
    }
  }

  const handleToggleFieldActive = async (f: CustomFieldDefinition) => {
    try {
      await orgConfigService.updateCustomField(
        f.id,
        {
          entityType: f.entityType,
          fieldKey: f.fieldKey,
          label: f.label,
          fieldType: f.fieldType,
          options: f.options || [],
          required: f.required,
          showInTable: f.showInTable,
          active: !f.active,
          displayOrder: f.displayOrder,
        },
        scopedOrgId
      )
      toast.success(!f.active ? `"${f.label}" enabled` : `"${f.label}" disabled`)
      void loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update field status.')
    }
  }

  const handleBulkToggleFields = async (targetActive: boolean) => {
    const toUpdate = fields.filter((f) => f.active !== targetActive)
    if (toUpdate.length === 0) return
    setIsBulkTogglingFields(true)
    try {
      await Promise.all(
        toUpdate.map((f) =>
          orgConfigService.updateCustomField(
            f.id,
            {
              entityType: f.entityType,
              fieldKey: f.fieldKey,
              label: f.label,
              fieldType: f.fieldType,
              options: f.options || [],
              required: f.required,
              showInTable: f.showInTable,
              active: targetActive,
              displayOrder: f.displayOrder,
            },
            scopedOrgId
          )
        )
      )
      toast.success(targetActive ? 'All custom fields enabled' : 'All custom fields disabled')
      void loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update custom fields.')
    } finally {
      setIsBulkTogglingFields(false)
    }
  }

  const openAddMetric = () => {
    setEditingMetric(null)
    setCmName('')
    setCmEntity('SALES_ORDER')
    setCmAgg('SUM')
    setCmTarget('totalAmount')
    setCmFilterField('')
    setCmFilterOp('EQ')
    setCmFilterVal('')
    setCmFormat('CURRENCY')
    setCmActive(true)
    setIsMetricModalOpen(true)
  }

  const openEditMetric = (m: CustomMetricDefinition) => {
    setEditingMetric(m)
    setCmName(m.name)
    setCmEntity(m.entityType)
    setCmAgg(m.aggregation)
    setCmTarget(m.targetField || 'totalAmount')
    setCmFilterField(m.filterField || '')
    setCmFilterOp(m.filterOperator || 'EQ')
    setCmFilterVal(m.filterValue || '')
    setCmFormat(m.format)
    setCmActive(m.active)
    setIsMetricModalOpen(true)
  }

  const handleSaveMetric = async (e: FormEvent) => {
    e.preventDefault()
    const payload: SaveCustomMetricPayload = {
      name: cmName.trim(),
      module: editingMetric?.module,
      entityType: cmEntity,
      aggregation: cmAgg,
      targetField: cmAgg === 'COUNT' ? undefined : cmTarget.trim(),
      filterField: cmFilterField.trim() || undefined,
      filterOperator: cmFilterField.trim() ? cmFilterOp : undefined,
      filterValue: cmFilterField.trim() ? cmFilterVal.trim() : undefined,
      format: cmFormat,
      active: cmActive,
    }
    try {
      if (editingMetric) {
        await orgConfigService.updateCustomMetric(editingMetric.id, payload, scopedOrgId)
        toast.success('Custom metric updated')
      } else {
        await orgConfigService.createCustomMetric(payload, scopedOrgId)
        toast.success('Custom metric created')
      }
      setIsMetricModalOpen(false)
      setEditingMetric(null)
      void loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save metric.')
    }
  }

  const handleToggleMetricActive = async (m: CustomMetricDefinition) => {
    try {
      await orgConfigService.updateCustomMetric(
        m.id,
        {
          name: m.name,
          module: m.module,
          entityType: m.entityType,
          aggregation: m.aggregation,
          targetField: m.targetField,
          filterField: m.filterField,
          filterOperator: m.filterOperator,
          filterValue: m.filterValue,
          format: m.format,
          active: !m.active,
        },
        scopedOrgId
      )
      toast.success(!m.active ? `"${m.name}" enabled` : `"${m.name}" hidden from dashboard`)
      void loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update metric status.')
    }
  }

  const handleBulkToggleMetrics = async (targetActive: boolean) => {
    const toUpdate = metrics.filter((m) => m.active !== targetActive)
    if (toUpdate.length === 0) return
    setIsBulkTogglingMetrics(true)
    try {
      await Promise.all(
        toUpdate.map((m) =>
          orgConfigService.updateCustomMetric(
            m.id,
            {
              name: m.name,
              module: m.module,
              entityType: m.entityType,
              aggregation: m.aggregation,
              targetField: m.targetField,
              filterField: m.filterField,
              filterOperator: m.filterOperator,
              filterValue: m.filterValue,
              format: m.format,
              active: targetActive,
            },
            scopedOrgId
          )
        )
      )
      toast.success(
        targetActive ? 'All custom metrics shown on dashboard' : 'All custom metrics hidden from dashboard'
      )
      void loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update custom metrics.')
    } finally {
      setIsBulkTogglingMetrics(false)
    }
  }

  const navGroups: Array<{
    title: string
    items: Array<{
      id: 'playground' | 'team' | 'modules' | 'fields' | 'metrics'
      label: string
      icon: typeof GitBranch
      count?: number
    }>
  }> = [
    {
      title: 'Approvals',
      items: [
        { id: 'playground', label: 'Approval rules', icon: GitBranch, count: rules.length },
      ],
    },
    {
      title: 'Workspace',
      items: [
        { id: 'modules', label: 'Modules & rules', icon: Boxes, count: enabledModules.size },
        { id: 'team', label: 'Team & roles', icon: Users, count: roles.length || users.length },
      ],
    },
    {
      title: 'Data & KPIs',
      items: [
        {
          id: 'fields',
          label: 'Custom fields',
          icon: Database,
          count: fields.filter((f) => f.active).length,
        },
        {
          id: 'metrics',
          label: 'Custom metrics',
          icon: BarChart3,
          count: metrics.filter((m) => m.active).length,
        },
      ],
    },
  ]

  return (
    <ContentCanvas maxWidth={1440} className="space-y-6">
      <div className="space-y-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-subtle hover:text-ink transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to organizations</span>
          </button>
        )}
        <PageHeader
          title={
            isPlatformAdmin
              ? config?.organizationName || 'Organization Studio'
              : 'Flow Studio'
          }
          description="Set up approval rules, enabled modules, team access, and custom data for this workspace."
          actions={
            <Button variant="secondary" size="sm" onClick={() => void loadAll()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          }
        />
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {!canEdit && (
        <Alert variant="info">
          This workspace&apos;s configuration is currently read-only for Org Admins. A Platform Admin can enable self-customization in Modules &amp; rules.
        </Alert>
      )}

      {/* Mercury vertical left-and-right Studio layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[204px_minmax(0,1fr)] gap-6 items-start pt-1 min-w-0">
        {/* Left Vertical Studio Navigation */}
        <aside className="lg:sticky lg:top-6 space-y-5">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-[0.04em] text-ink-tertiary">
                {group.title}
              </p>
              <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const isActive = activeTab === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={cn(
                        'group flex shrink-0 lg:w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors cursor-pointer whitespace-nowrap',
                        isActive
                          ? 'bg-surface-2 font-medium text-ink'
                          : 'font-normal text-ink-subtle hover:bg-surface-2/60 hover:text-ink'
                      )}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 stroke-[1.7]',
                            isActive ? 'text-primary' : 'text-ink-tertiary group-hover:text-ink-subtle'
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.count === 'number' && (
                        <span
                          className={cn(
                            'rounded-md px-1.5 py-0.5 text-[11px] tabular-nums leading-none',
                            isActive
                              ? 'bg-surface-1 text-ink shadow-[0_1px_1px_rgba(15,23,42,0.05)]'
                              : 'bg-surface-2/80 text-ink-tertiary'
                          )}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  )
                })}
              </nav>
            </div>
          ))}
        </aside>

        {/* Right Workspace Pane */}
        <div className="min-w-0 w-full">
          {isLoading && !config ? (
            <div className="py-20 text-center">
              <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="mt-3 text-xs text-ink-subtle">Loading workspace studio...</p>
            </div>
          ) : activeTab === 'playground' ? (
            <FlowPlayground
              organizationId={scopedOrgId}
              canEdit={canEdit}
              rules={rules}
              roles={roles}
              users={users}
              onSaved={loadAll}
              onOpenTeamTab={() => setActiveTab('team')}
            />
          ) : activeTab === 'team' ? (
            <TeamAndRolesPage
              organizationId={scopedOrgId}
              embedded
              onRolesChanged={() => void loadAll()}
            />
          ) : activeTab === 'modules' ? (
            <div className="max-w-[920px] space-y-6">
              <SectionHeading
                title="Modules & rules"
                description="Choose which ERP sections appear in the sidebar and enforce quality, dispatch, and credit controls across this workspace."
                actions={
                  canEdit && (
                    <Button variant="primary" size="sm" onClick={handleSaveModules} isLoading={isSavingModules}>
                      <Save className="h-3.5 w-3.5" />
                      Save changes
                    </Button>
                  )
                }
              />

              {/* Subtle info callout matching Mercury Approvals (b3cbc8b5) */}
              <div className="flex items-start gap-2.5 rounded-xl bg-primary-soft/55 px-4 py-3 text-[12.5px] leading-relaxed text-ink">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>
                  Core modules (<strong className="font-medium">Dashboard</strong> and{' '}
                  <strong className="font-medium">Master Data</strong>) stay enabled. Turning off Inventory automatically hides Manufacturing, Dispatch, and Quality.
                </span>
              </div>

              {/* Active Modules — compact 2-col Mercury toggle cards */}
              <section className="space-y-2.5">
                <h3 className="text-[13px] font-medium text-ink">Workspace modules</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {WORKSPACE_MODULES.map((mod) => {
                    const active = enabledModules.has(mod.key)
                    const locked = mod.key === 'DASHBOARD' || mod.key === 'MASTER_DATA'
                    return (
                      <div
                        key={mod.key}
                        className="flex items-center justify-between gap-4 rounded-xl border border-hairline bg-surface-1 px-4 py-3 hover:border-hairline-strong transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-[13.5px] font-medium text-ink truncate">{mod.label}</p>
                            {locked && (
                              <Badge variant="neutral" size="sm">Core</Badge>
                            )}
                          </div>
                          <p className="text-[12px] text-ink-tertiary">{mod.category}</p>
                        </div>
                        <MercurySwitch
                          checked={active}
                          disabled={!canEdit || locked}
                          label={`Toggle ${mod.label}`}
                          onChange={() => toggleModule(mod.key)}
                        />
                      </div>
                    )
                  })}
                </div>
              </section>

              {/* Operational guardrails — crisp white Mercury settings card */}
              <section className="space-y-2.5">
                <h3 className="text-[13px] font-medium text-ink">Operational rules</h3>
                <div className="divide-y divide-hairline/65 rounded-xl border border-hairline bg-surface-1 px-5">
                  <div className="flex items-center justify-between gap-6 py-4">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-ink">Hold received goods for Incoming QC</p>
                      <p className="mt-0.5 text-[12.5px] text-ink-subtle">
                        Newly posted GRN stock waits in inspection before becoming available.
                      </p>
                    </div>
                    <MercurySwitch
                      checked={policies.incomingQcRequired}
                      disabled={!canEdit || !enabledModules.has('QUALITY')}
                      label="Hold received goods for Incoming QC"
                      onChange={() =>
                        setPolicies((p) => ({ ...p, incomingQcRequired: !p.incomingQcRequired }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-6 py-4">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-ink">Hold finished production for QC release</p>
                      <p className="mt-0.5 text-[12.5px] text-ink-subtle">
                        Completed production batches require finished-goods sign-off before dispatch.
                      </p>
                    </div>
                    <MercurySwitch
                      checked={policies.finishedGoodsQcRequired}
                      disabled={!canEdit || !enabledModules.has('QUALITY') || !enabledModules.has('MANUFACTURING')}
                      label="Hold finished production for QC release"
                      onChange={() =>
                        setPolicies((p) => ({
                          ...p,
                          finishedGoodsQcRequired: !p.finishedGoodsQcRequired,
                        }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-6 py-4">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-ink">Require dispatch before invoicing</p>
                      <p className="mt-0.5 text-[12.5px] text-ink-subtle">
                        Sales Orders must have a posted delivery challan before generating an invoice.
                      </p>
                    </div>
                    <MercurySwitch
                      checked={policies.dispatchRequired}
                      disabled={!canEdit || !enabledModules.has('DISPATCH')}
                      label="Require dispatch before invoicing"
                      onChange={() =>
                        setPolicies((p) => ({ ...p, dispatchRequired: !p.dispatchRequired }))
                      }
                    />
                  </div>
                  {isPlatformAdmin && (
                    <div className="flex items-center justify-between gap-6 py-4">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-ink">Allow Org Admin self-customization</p>
                        <p className="mt-0.5 text-[12.5px] text-ink-subtle">
                          Let this organization&apos;s own Org Admin open and edit Flow Studio.
                        </p>
                      </div>
                      <MercurySwitch
                        checked={allowOrgAdmin}
                        label="Allow Org Admin self-customization"
                        onChange={() => setAllowOrgAdmin((v) => !v)}
                      />
                    </div>
                  )}
                </div>
              </section>

              {/* Validation policies */}
              <section className="space-y-2.5">
                <h3 className="text-[13px] font-medium text-ink">Validation policies</h3>
                <div className="rounded-xl border border-hairline bg-surface-1 p-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Customer credit limit"
                    disabled={!canEdit}
                    value={policies.creditCheckMode}
                    searchable={false}
                    options={[
                      { value: 'NONE', label: 'Off — allow orders without limit check' },
                      { value: 'WARN', label: 'Warn when over credit limit' },
                      { value: 'BLOCK', label: 'Block orders over credit limit' },
                    ]}
                    onChange={(val) =>
                      setPolicies((p) => ({
                        ...p,
                        creditCheckMode: val as FlowPolicies['creditCheckMode'],
                      }))
                    }
                  />
                  </div>
                </div>
              </section>
            </div>
          ) : activeTab === 'fields' ? (
            <div className="space-y-5">
              <SectionHeading
                title="Custom fields"
                description="Capture extra data tailored to this organization on Items, Customers, Leads, Purchase Orders, and Sales Orders."
                actions={
                  canEdit && (
                    <>
                      {fields.length > 0 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          isLoading={isBulkTogglingFields}
                          onClick={() =>
                            void handleBulkToggleFields(!fields.some((f) => f.active))
                          }
                        >
                          {fields.some((f) => f.active) ? 'Disable all' : 'Enable all'}
                        </Button>
                      )}
                      <Button variant="primary" size="sm" onClick={openAddField}>
                        <Plus className="h-3.5 w-3.5" />
                        Add field
                      </Button>
                    </>
                  )
                }
              />
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Label</TH>
                    <TH>Record</TH>
                    <TH>Key</TH>
                    <TH>Type</TH>
                    <TH className="text-right">Status</TH>
                    <TH className="w-[1%] text-right" aria-label="Actions" />
                  </tr>
                </THead>
                <TBody>
                  {fields.length === 0 ? (
                    <TR>
                      <TD colSpan={6} className="p-0">
                        <TableEmptyState
                          icon={<Database className="h-5 w-5" />}
                          title="No custom fields yet"
                          description="Add custom fields to capture extra attributes on this workspace's records."
                        />
                      </TD>
                    </TR>
                  ) : (
                    fields.map((f) => (
                      <TR
                        key={f.id}
                        clickable={canEdit}
                        onClick={canEdit ? () => openEditField(f) : undefined}
                        className={cn(!f.active && 'opacity-60')}
                      >
                        <TD>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-ink truncate">{f.label}</span>
                            {f.required && (
                              <Badge size="sm" variant="warning">Required</Badge>
                            )}
                          </div>
                        </TD>
                        <TD className="text-ink-subtle">{humanizeEntity(f.entityType)}</TD>
                        <TD className="text-ref text-ink-tertiary">{f.fieldKey}</TD>
                        <TD className="text-ink-subtle">
                          {humanizeEntity(f.fieldType)}
                          {f.options.length > 0 ? ` · ${f.options.join(', ')}` : ''}
                        </TD>
                        <TD className="whitespace-nowrap text-right">
                          <Badge size="sm" variant={f.active ? 'success' : 'neutral'}>
                            {f.active ? 'Active' : 'Disabled'}
                          </Badge>
                        </TD>
                        <TD className="w-[1%] whitespace-nowrap text-right">
                          {canEdit && (
                            <RowActions>
                              <RowActionButton
                                label="Edit field"
                                icon={<Pencil />}
                                onClick={() => openEditField(f)}
                              />
                              <RowActionButton
                                label={f.active ? 'Disable field' : 'Enable field'}
                                icon={f.active ? <Archive /> : <ArchiveRestore />}
                                tone={f.active ? 'default' : 'success'}
                                onClick={() => void handleToggleFieldActive(f)}
                              />
                              <RowActionButton
                                label="Delete field"
                                icon={<Trash2 />}
                                tone="destructive"
                                onClick={() =>
                                  void orgConfigService
                                    .deleteCustomField(f.id, scopedOrgId)
                                    .then(loadAll)
                                }
                              />
                            </RowActions>
                          )}
                        </TD>
                      </TR>
                    ))
                  )}
                </TBody>
              </Table>
            </div>
          ) : (
            <div className="space-y-5">
              <SectionHeading
                title="Custom metrics"
                description="Show live counts, sums, or averages on this workspace's Dashboard. Turn off any metric or disable all to hide them from Home."
                actions={
                  canEdit && (
                    <>
                      {metrics.length > 0 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          isLoading={isBulkTogglingMetrics}
                          onClick={() =>
                            void handleBulkToggleMetrics(!metrics.some((m) => m.active))
                          }
                        >
                          {metrics.some((m) => m.active) ? 'Disable all' : 'Enable all'}
                        </Button>
                      )}
                      <Button variant="primary" size="sm" onClick={openAddMetric}>
                        <Plus className="h-3.5 w-3.5" />
                        Add metric
                      </Button>
                    </>
                  )
                }
              />
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Metric name</TH>
                    <TH>Record</TH>
                    <TH>Formula</TH>
                    <TH>Filter</TH>
                    <TH className="text-right">Status</TH>
                    <TH className="w-[1%] text-right" aria-label="Actions" />
                  </tr>
                </THead>
                <TBody>
                  {metrics.length === 0 ? (
                    <TR>
                      <TD colSpan={6} className="p-0">
                        <TableEmptyState
                          icon={<BarChart3 className="h-5 w-5" />}
                          title="No custom metrics yet"
                          description="Add custom KPIs tailored to this organization's Dashboard."
                        />
                      </TD>
                    </TR>
                  ) : (
                    metrics.map((m) => (
                      <TR
                        key={m.id}
                        clickable={canEdit}
                        onClick={canEdit ? () => openEditMetric(m) : undefined}
                        className={cn(!m.active && 'opacity-60')}
                      >
                        <TD className="font-medium text-ink">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="truncate">{m.name}</span>
                            <span className="text-[11px] font-normal text-ink-tertiary shrink-0">
                              {humanizeEntity(m.format)}
                            </span>
                          </div>
                        </TD>
                        <TD className="text-ink-subtle">{humanizeEntity(m.entityType)}</TD>
                        <TD className="text-ink-subtle">
                          {m.aggregation}
                          {m.targetField ? `(${m.targetField})` : ''}
                        </TD>
                        <TD className="text-ink-tertiary">
                          {m.filterField ? `${m.filterField} ${m.filterOperator} ${m.filterValue}` : 'All records'}
                        </TD>
                        <TD className="whitespace-nowrap text-right">
                          <Badge size="sm" variant={m.active ? 'success' : 'neutral'}>
                            {m.active ? 'Shown' : 'Hidden'}
                          </Badge>
                        </TD>
                        <TD className="w-[1%] whitespace-nowrap text-right">
                          {canEdit && (
                            <RowActions>
                              <RowActionButton
                                label="Edit metric"
                                icon={<Pencil />}
                                onClick={() => openEditMetric(m)}
                              />
                              <RowActionButton
                                label={m.active ? 'Hide from dashboard' : 'Show on dashboard'}
                                icon={m.active ? <Archive /> : <ArchiveRestore />}
                                tone={m.active ? 'default' : 'success'}
                                onClick={() => void handleToggleMetricActive(m)}
                              />
                              <RowActionButton
                                label="Delete metric"
                                icon={<Trash2 />}
                                tone="destructive"
                                onClick={() =>
                                  void orgConfigService
                                    .deleteCustomMetric(m.id, scopedOrgId)
                                    .then(loadAll)
                                }
                              />
                            </RowActions>
                          )}
                        </TD>
                      </TR>
                    ))
                  )}
                </TBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      {/* Custom Field Modal */}
      <Modal
        isOpen={isFieldModalOpen}
        onClose={() => {
          setIsFieldModalOpen(false)
          setEditingField(null)
        }}
        className="!max-w-[540px]"
      >
        <form onSubmit={handleSaveField} className="space-y-4">
          <ModalHeader
            title={editingField ? 'Edit custom field' : 'Add custom field'}
            subtitle="Dynamically capture extra data on core records."
            onClose={() => {
              setIsFieldModalOpen(false)
              setEditingField(null)
            }}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Entity *"
              value={cfEntity}
              disabled={Boolean(editingField)}
              options={FIELD_ENTITY_OPTIONS}
              onChange={(v) => setCfEntity(v as CustomFieldEntityType)}
            />
            <Select
              label="Field type *"
              value={cfType}
              options={FIELD_TYPE_OPTIONS}
              onChange={(v) => setCfType(v as CustomFieldType)}
            />
            <Input
              label="Label *"
              value={cfLabel}
              onChange={(e) => {
                setCfLabel(e.target.value)
                if (!editingField && !cfKey) {
                  setCfKey(
                    e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
                  )
                }
              }}
              placeholder="e.g. License Number"
              required
            />
            <Input
              label="Key *"
              value={cfKey}
              disabled={Boolean(editingField)}
              onChange={(e) => setCfKey(e.target.value)}
              placeholder="e.g. license_number"
              required
            />
            {cfType === 'SELECT' && (
              <Input
                label="Options (comma-separated)"
                value={cfOptions}
                onChange={(e) => setCfOptions(e.target.value)}
                placeholder="Tier A, Tier B, Tier C"
                className="sm:col-span-2"
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Checkbox
              label="Required field"
              checked={cfRequired}
              onChange={(e) => setCfRequired(e.target.checked)}
            />
            <Checkbox
              label="Show in table / summary"
              checked={cfShowInTable}
              onChange={(e) => setCfShowInTable(e.target.checked)}
            />
            <Checkbox
              label="Active"
              checked={cfActive}
              onChange={(e) => setCfActive(e.target.checked)}
            />
          </div>
          <ModalFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsFieldModalOpen(false)
                setEditingField(null)
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingField ? 'Save changes' : 'Save field'}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* Custom Metric Modal */}
      <Modal
        isOpen={isMetricModalOpen}
        onClose={() => {
          setIsMetricModalOpen(false)
          setEditingMetric(null)
        }}
        className="!max-w-[540px]"
      >
        <form onSubmit={handleSaveMetric} className="space-y-4">
          <ModalHeader
            title={editingMetric ? 'Edit custom metric' : 'Add custom metric'}
            subtitle="Display live custom KPIs on the workspace Dashboard."
            onClose={() => {
              setIsMetricModalOpen(false)
              setEditingMetric(null)
            }}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Metric name *"
              value={cmName}
              onChange={(e) => setCmName(e.target.value)}
              placeholder="e.g. Open Sales Commitments"
              className="sm:col-span-2"
              required
            />
            <Select
              label="Entity *"
              value={cmEntity}
              options={[
                { value: 'SALES_ORDER', label: 'Sales Orders' },
                { value: 'PURCHASE_ORDER', label: 'Purchase Orders' },
                { value: 'PRODUCTION_ORDER', label: 'Production Orders' },
                { value: 'SALES_INVOICE', label: 'Sales Invoices' },
                { value: 'PURCHASE_INVOICE', label: 'Purchase Invoices' },
                { value: 'LEAD', label: 'CRM Leads' },
                { value: 'CUSTOMER', label: 'Customers' },
                { value: 'ITEM', label: 'Items' },
              ]}
              onChange={(v) => setCmEntity(v as CustomMetricDefinition['entityType'])}
            />
            <Select
              label="Aggregation *"
              value={cmAgg}
              options={[
                { value: 'COUNT', label: 'Count' },
                { value: 'SUM', label: 'Sum' },
                { value: 'AVG', label: 'Average' },
              ]}
              onChange={(v) => setCmAgg(v as CustomMetricDefinition['aggregation'])}
            />
            {cmAgg !== 'COUNT' && (
              <Input
                label="Target field *"
                value={cmTarget}
                onChange={(e) => setCmTarget(e.target.value)}
                placeholder="totalAmount or custom_fields.key"
              />
            )}
            <Select
              label="Format"
              value={cmFormat}
              options={[
                { value: 'CURRENCY', label: 'Currency' },
                { value: 'NUMBER', label: 'Number' },
              ]}
              onChange={(v) => setCmFormat(v as 'NUMBER' | 'CURRENCY')}
            />
            <Input
              label="Filter field (optional)"
              value={cmFilterField}
              onChange={(e) => setCmFilterField(e.target.value)}
              placeholder="status or custom_fields.zone"
            />
            <Input
              label="Filter value"
              value={cmFilterVal}
              onChange={(e) => setCmFilterVal(e.target.value)}
              placeholder="e.g. CONFIRMED"
            />
            {cmFilterField.trim() && (
              <Select
                label="Filter operator"
                value={cmFilterOp}
                options={[
                  { value: 'EQ', label: 'Equals' },
                  { value: 'NEQ', label: 'Not equals' },
                  { value: 'GT', label: 'Greater than' },
                ]}
                onChange={setCmFilterOp}
              />
            )}
          </div>
          <Checkbox
            label="Show on workspace dashboard"
            checked={cmActive}
            onChange={(e) => setCmActive(e.target.checked)}
          />
          <ModalFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsMetricModalOpen(false)
                setEditingMetric(null)
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingMetric ? 'Save changes' : 'Save metric'}
            </Button>
          </ModalFooter>
        </form>
      </Modal>
    </ContentCanvas>
  )
}
