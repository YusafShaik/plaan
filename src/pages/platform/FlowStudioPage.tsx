import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  BarChart3,
  Database,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { PageHeader } from '../../components/ui/PageHeader'
import { UnderlineTabs } from '../../components/ui/Tabs'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Alert } from '../../components/ui/Alert'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Table, THead, TBody, TR, TH, TD, TableEmptyState } from '../../components/ui/Table'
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
  IndustryPackSummary,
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
  const [industryPacks, setIndustryPacks] = useState<IndustryPackSummary[]>([])
  const [isPackModalOpen, setIsPackModalOpen] = useState(false)
  const [selectedPackId, setSelectedPackId] = useState('')
  const [isApplyingPack, setIsApplyingPack] = useState(false)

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
  const [cfEntity, setCfEntity] = useState<CustomFieldEntityType>('CUSTOMER')
  const [cfKey, setCfKey] = useState('')
  const [cfLabel, setCfLabel] = useState('')
  const [cfType, setCfType] = useState<CustomFieldType>('TEXT')
  const [cfOptions, setCfOptions] = useState('')
  const [cfRequired, setCfRequired] = useState(false)
  const [cfShowInTable, setCfShowInTable] = useState(false)

  // Custom Metric Modal
  const [isMetricModalOpen, setIsMetricModalOpen] = useState(false)
  const [cmName, setCmName] = useState('')
  const [cmEntity, setCmEntity] = useState<CustomMetricDefinition['entityType']>('SALES_ORDER')
  const [cmAgg, setCmAgg] = useState<CustomMetricDefinition['aggregation']>('SUM')
  const [cmTarget, setCmTarget] = useState('totalAmount')
  const [cmFilterField, setCmFilterField] = useState('')
  const [cmFilterOp, setCmFilterOp] = useState('EQ')
  const [cmFilterVal, setCmFilterVal] = useState('')
  const [cmFormat, setCmFormat] = useState<'NUMBER' | 'CURRENCY'>('CURRENCY')

  const openPackModal = async () => {
    setError(null)
    try {
      const packs = await orgConfigService.listIndustryPacks()
      setIndustryPacks(packs)
      setSelectedPackId(packs[0]?.id ?? '')
      setIsPackModalOpen(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load industry packs')
    }
  }

  const handleApplyPack = async () => {
    if (!isPlatformAdmin || scopedOrgId === undefined || !selectedPackId) return
    setIsApplyingPack(true)
    setError(null)
    try {
      const result = await orgConfigService.applyIndustryPack(scopedOrgId, selectedPackId)
      toast.success(
        `${result.packLabel}: +${result.fieldsCreated} fields, +${result.metricsCreated} metrics`
      )
      setIsPackModalOpen(false)
      await loadAll()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to apply industry pack')
    } finally {
      setIsApplyingPack(false)
    }
  }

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

  const handleCreateField = async (e: FormEvent) => {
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
    }
    try {
      await orgConfigService.createCustomField(payload, scopedOrgId)
      toast.success('Custom field added')
      setIsFieldModalOpen(false)
      setCfKey('')
      setCfLabel('')
      setCfOptions('')
      void loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create custom field.')
    }
  }

  const handleCreateMetric = async (e: FormEvent) => {
    e.preventDefault()
    const payload: SaveCustomMetricPayload = {
      name: cmName.trim(),
      entityType: cmEntity,
      aggregation: cmAgg,
      targetField: cmAgg === 'COUNT' ? undefined : cmTarget.trim(),
      filterField: cmFilterField.trim() || undefined,
      filterOperator: cmFilterField.trim() ? cmFilterOp : undefined,
      filterValue: cmFilterField.trim() ? cmFilterVal.trim() : undefined,
      format: cmFormat,
    }
    try {
      await orgConfigService.createCustomMetric(payload, scopedOrgId)
      toast.success('Custom metric created')
      setIsMetricModalOpen(false)
      setCmName('')
      setCmFilterField('')
      setCmFilterVal('')
      void loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create metric.')
    }
  }

  const tabs = [
    { id: 'playground', label: 'Flow Playground' },
    { id: 'team', label: 'Team & Roles' },
    { id: 'modules', label: 'Modules & Policies' },
    { id: 'fields', label: 'Custom Fields' },
    { id: 'metrics', label: 'Custom Metrics' },
  ]

  return (
    <ContentCanvas className="space-y-5 pt-1">
      <PageHeader
        title={
          isPlatformAdmin
            ? `Flow Studio · ${config?.organizationName || 'Workspace'}`
            : 'Flow Studio'
        }
        description="Build custom-named approval flows with parallel and sequential steps, team roles, modules, and fields."
        actions={
          <div className="flex items-center gap-2">
            {onBack && (
              <Button variant="secondary" size="sm" onClick={onBack}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Organizations
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => void loadAll()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      {error && <Alert variant="destructive">{error}</Alert>}

      {!canEdit && (
        <Alert variant="info">
          This workspace&apos;s flows are currently read-only for Org Admins. A Platform Admin can enable self-customization at any time.
        </Alert>
      )}

      <UnderlineTabs
        items={tabs}
        value={activeTab}
        onChange={(id) =>
          setActiveTab(id as 'playground' | 'team' | 'modules' | 'fields' | 'metrics')
        }
      />

      {isLoading && !config ? (
        <div className="py-16 text-center rounded-lg border border-hairline bg-surface-1">
          <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
          <p className="text-xs text-ink-subtle">Loading Flow Studio...</p>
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
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-1 p-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">Active ERP Modules</h2>
              <p className="text-xs text-ink-subtle mt-0.5">
                Choose which areas are visible across this workspace and how QC &amp; customer credit behave.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isPlatformAdmin && scopedOrgId !== undefined && (
                <Button variant="secondary" size="sm" onClick={() => void openPackModal()}>
                  Apply industry pack
                </Button>
              )}
              {canEdit && (
                <Button variant="primary" size="sm" onClick={handleSaveModules} isLoading={isSavingModules}>
                  <Save className="h-3.5 w-3.5" />
                  Save Module Settings
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {WORKSPACE_MODULES.map((mod) => {
              const active = enabledModules.has(mod.key)
              const locked = mod.key === 'DASHBOARD' || mod.key === 'MASTER_DATA'
              return (
                <button
                  key={mod.key}
                  type="button"
                  disabled={!canEdit || locked}
                  onClick={() => toggleModule(mod.key)}
                  className={cn(
                    'flex items-center justify-between rounded-lg border p-3.5 text-left transition-colors cursor-pointer disabled:cursor-default',
                    active
                      ? 'border-hairline-strong bg-surface-1'
                      : 'border-hairline bg-surface-1/40 opacity-65'
                  )}
                >
                  <div>
                    <p className="text-xs font-medium text-ink">{mod.label}</p>
                    <p className="text-[11px] text-ink-subtle">{mod.category}</p>
                  </div>
                  <Badge variant={active ? 'success' : 'neutral'}>
                    {locked ? 'Core' : active ? 'Enabled' : 'Hidden'}
                  </Badge>
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-lg border border-hairline bg-surface-1 p-4">
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                Operational Rules
              </h3>
              <label className="flex items-center gap-2.5 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit || !enabledModules.has('QUALITY')}
                  checked={policies.incomingQcRequired}
                  onChange={(e) =>
                    setPolicies((p) => ({ ...p, incomingQcRequired: e.target.checked }))
                  }
                  className="h-4 w-4 accent-primary"
                />
                <span>Hold received goods (GRN) for Incoming QC inspection</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit || !enabledModules.has('QUALITY') || !enabledModules.has('MANUFACTURING')}
                  checked={policies.finishedGoodsQcRequired}
                  onChange={(e) =>
                    setPolicies((p) => ({ ...p, finishedGoodsQcRequired: e.target.checked }))
                  }
                  className="h-4 w-4 accent-primary"
                />
                <span>Hold finished production stock for QC release</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit || !enabledModules.has('DISPATCH')}
                  checked={policies.dispatchRequired}
                  onChange={(e) =>
                    setPolicies((p) => ({ ...p, dispatchRequired: e.target.checked }))
                  }
                  className="h-4 w-4 accent-primary"
                />
                <span>Require Dispatch before invoicing Sales Orders</span>
              </label>
            </div>

            <div className="space-y-3">
              <Select
                label="Customer Credit Limit Policy"
                disabled={!canEdit}
                value={policies.creditCheckMode}
                searchable={false}
                options={[
                  { value: 'NONE', label: 'Off (Allow orders without limit check)' },
                  { value: 'WARN', label: 'Warn when over customer credit limit' },
                  { value: 'BLOCK', label: 'Block orders over customer credit limit' },
                ]}
                onChange={(val) =>
                  setPolicies((p) => ({
                    ...p,
                    creditCheckMode: val as FlowPolicies['creditCheckMode'],
                  }))
                }
              />

              <Select
                label="Lot / batch tracking"
                disabled={!canEdit || !enabledModules.has('INVENTORY')}
                value={policies.lotTracking ?? 'NONE'}
                searchable={false}
                options={[
                  { value: 'NONE', label: 'Off (no lot or expiry on stock)' },
                  { value: 'OPTIONAL', label: 'Optional on GRN, opening stock & production receipt' },
                  { value: 'REQUIRED', label: 'Required lot + expiry on inbound stock' },
                ]}
                onChange={(val) =>
                  setPolicies((p) => ({
                    ...p,
                    lotTracking: val as NonNullable<FlowPolicies['lotTracking']>,
                  }))
                }
              />

              {isPlatformAdmin && (
                <label className="flex items-center gap-2.5 pt-2 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowOrgAdmin}
                    onChange={(e) => setAllowOrgAdmin(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>Allow this organization&apos;s Org Admin to open &amp; edit Flow Studio</span>
                </label>
              )}
            </div>
          </div>
        </div>
      ) : activeTab === 'fields' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-ink-subtle">
              Capture custom data fields on Items, Customers, Leads, POs, and Sales Orders.
            </p>
            {canEdit && (
              <Button variant="primary" size="sm" onClick={() => setIsFieldModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Add custom field
              </Button>
            )}
          </div>
          <div className="rounded-lg border border-hairline bg-surface-1">
            <Table variant="grid" className="border-0 rounded-none">
              <THead>
                <tr>
                  <TH>Entity</TH>
                  <TH>Field key</TH>
                  <TH>Label</TH>
                  <TH>Type</TH>
                  <TH>Required</TH>
                  <TH className="text-right">Action</TH>
                </tr>
              </THead>
              <TBody>
                {fields.length === 0 ? (
                  <TR>
                    <TD colSpan={6} className="p-0">
                      <TableEmptyState
                        icon={<Database className="h-5 w-5" />}
                        title="No custom fields defined"
                        description="Add custom fields tailored to this organization's records."
                      />
                    </TD>
                  </TR>
                ) : (
                  fields.map((f) => (
                    <TR key={f.id}>
                      <TD className="text-xs font-medium">{f.entityType}</TD>
                      <TD className="text-ref text-ink-subtle">{f.fieldKey}</TD>
                      <TD className="font-medium text-ink">{f.label}</TD>
                      <TD className="text-xs">
                        {f.fieldType}
                        {f.options.length > 0 ? ` (${f.options.join(', ')})` : ''}
                      </TD>
                      <TD>
                        <Badge size="sm" variant={f.required ? 'warning' : 'neutral'}>
                          {f.required ? 'Required' : 'Optional'}
                        </Badge>
                      </TD>
                      <TD className="text-right">
                        {canEdit && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void orgConfigService
                                .deleteCustomField(f.id, scopedOrgId)
                                .then(loadAll)
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        )}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-ink-subtle">
              Define custom Dashboard KPIs using live counts, sums, or averages across entities and custom fields.
            </p>
            {canEdit && (
              <Button variant="primary" size="sm" onClick={() => setIsMetricModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Add custom metric
              </Button>
            )}
          </div>
          <div className="rounded-lg border border-hairline bg-surface-1">
            <Table variant="grid" className="border-0 rounded-none">
              <THead>
                <tr>
                  <TH>Metric name</TH>
                  <TH>Entity</TH>
                  <TH>Aggregation</TH>
                  <TH>Filter</TH>
                  <TH>Format</TH>
                  <TH className="text-right">Action</TH>
                </tr>
              </THead>
              <TBody>
                {metrics.length === 0 ? (
                  <TR>
                    <TD colSpan={6} className="p-0">
                      <TableEmptyState
                        icon={<BarChart3 className="h-5 w-5" />}
                        title="No custom metrics configured"
                        description="Add custom Dashboard KPIs tailored to this workspace."
                      />
                    </TD>
                  </TR>
                ) : (
                  metrics.map((m) => (
                    <TR key={m.id}>
                      <TD className="font-medium text-ink">{m.name}</TD>
                      <TD className="text-xs">{m.entityType}</TD>
                      <TD className="text-xs">
                        {m.aggregation}
                        {m.targetField ? `(${m.targetField})` : ''}
                      </TD>
                      <TD className="text-xs text-ink-subtle">
                        {m.filterField ? `${m.filterField} ${m.filterOperator} ${m.filterValue}` : 'All rows'}
                      </TD>
                      <TD>
                        <Badge size="sm" variant="neutral">{m.format}</Badge>
                      </TD>
                      <TD className="text-right">
                        {canEdit && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void orgConfigService
                                .deleteCustomMetric(m.id, scopedOrgId)
                                .then(loadAll)
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        )}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </div>
        </div>
      )}

      {/* Custom Field Modal */}
      <Modal
        isOpen={isFieldModalOpen}
        onClose={() => setIsFieldModalOpen(false)}
        className="!max-w-[540px]"
      >
        <form onSubmit={handleCreateField} className="space-y-4">
          <ModalHeader
            title="Add custom field"
            subtitle="Dynamically capture extra data on core records."
            onClose={() => setIsFieldModalOpen(false)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Entity *"
              value={cfEntity}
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
                if (!cfKey) {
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
          <div className="flex items-center gap-6 text-xs text-ink">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cfRequired}
                onChange={(e) => setCfRequired(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Required field</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cfShowInTable}
                onChange={(e) => setCfShowInTable(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Show in table / summary</span>
            </label>
          </div>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setIsFieldModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">Save field</Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* Custom Metric Modal */}
      <Modal
        isOpen={isMetricModalOpen}
        onClose={() => setIsMetricModalOpen(false)}
        className="!max-w-[540px]"
      >
        <form onSubmit={handleCreateMetric} className="space-y-4">
          <ModalHeader
            title="Add custom metric"
            subtitle="Display live custom KPIs on the workspace Dashboard."
            onClose={() => setIsMetricModalOpen(false)}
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
                { value: 'SALES_INVOICE', label: 'Sales Invoices' },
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
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setIsMetricModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">Save metric</Button>
          </ModalFooter>
        </form>
      </Modal>

      <Modal
        isOpen={isPackModalOpen}
        onClose={() => setIsPackModalOpen(false)}
        className="!max-w-[520px]"
      >
        <div className="p-5 sm:p-6 space-y-4">
        <ModalHeader
          title="Apply industry pack"
          subtitle="Sets modules & policies from the pack preset, then seeds custom fields and metrics. Existing keys/names are skipped."
          onClose={() => setIsPackModalOpen(false)}
        />
        <div className="space-y-3">
          <Select
            label="Industry pack *"
            value={selectedPackId}
            onChange={setSelectedPackId}
            options={industryPacks.map((p) => ({
              value: p.id,
              label: p.label,
            }))}
            placeholder="Select a pack..."
          />
          {selectedPackId && (
            <p className="text-xs text-ink-subtle">
              {industryPacks.find((p) => p.id === selectedPackId)?.description}
              {' · '}
              {industryPacks.find((p) => p.id === selectedPackId)?.fieldCount ?? 0} fields
              {' · '}
              {industryPacks.find((p) => p.id === selectedPackId)?.metricCount ?? 0} metrics
            </p>
          )}
        </div>
        <ModalFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={isApplyingPack}
            onClick={() => setIsPackModalOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            isLoading={isApplyingPack}
            disabled={!selectedPackId}
            onClick={() => void handleApplyPack()}
          >
            Apply pack
          </Button>
        </ModalFooter>
        </div>
      </Modal>
    </ContentCanvas>
  )
}
