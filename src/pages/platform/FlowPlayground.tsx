import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  GitBranch,
  MoreHorizontal,
  Plus,
  Save,
  Shield,
  Sparkles,
  Trash2,
  User as UserIcon,
  Zap,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { orgConfigService } from '../../services/orgConfigService'
import { ROLE_COLOR_STYLES } from '../../lib/moduleAccess'
import { toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
import type {
  ApprovalEntityType,
  ApprovalRule,
  OrgRole,
  OrgUser,
  SaveApprovalRulePayload,
} from '../../types/config'

const ENTITY_OPTIONS: Array<{ value: ApprovalEntityType; label: string; finishLabel: string }> = [
  { value: 'PURCHASE_ORDER', label: 'Purchase Order', finishLabel: 'Issue Purchase Order' },
  { value: 'SALES_ORDER', label: 'Sales Order', finishLabel: 'Confirm Sales Order' },
  { value: 'GOODS_RECEIPT', label: 'Goods Receipt (GRN)', finishLabel: 'Post Stock Receipt' },
  { value: 'EXPENSE', label: 'Expense Claim', finishLabel: 'Post Expense' },
  { value: 'ITEM', label: 'Catalog Item', finishLabel: 'Activate Item' },
  { value: 'LEAD', label: 'CRM Lead', finishLabel: 'Mark Lead Approved' },
]

interface DraftNode {
  uid: string
  stepOrder: number
  stepName: string
  approverType: 'ORG_ROLE' | 'USER' | 'ROLE'
  approverOrgRoleId?: number | null
  approverOrgRoleName?: string | null
  approverUserId?: number | null
  approverRole?: string | null
}

function makeUid() {
  return `n_${Math.random().toString(36).slice(2, 9)}`
}

function buildInitialDraft(rules: ApprovalRule[], roles: OrgRole[]): {
  ruleId: number | 'new'
  flowName: string
  entityType: ApprovalEntityType
  conditionOperator: string
  conditionField: string
  conditionValue: string
  active: boolean
  priority: number
  nodes: DraftNode[]
} {
  if (rules.length > 0) {
    const r = rules[0]
    return {
      ruleId: r.id,
      flowName: r.name,
      entityType: r.entityType,
      conditionOperator: r.conditionOperator || 'ALWAYS',
      conditionField: r.conditionField || 'totalAmount',
      conditionValue: r.conditionValue || '',
      active: r.active,
      priority: r.priority,
      nodes: (r.steps || []).map((st, idx) => ({
        uid: `${r.id}_${idx}_${makeUid()}`,
        stepOrder: st.stepOrder || idx + 1,
        stepName: st.stepName,
        approverType:
          st.approverType === 'ORG_ROLE' || st.approverType === 'USER'
            ? st.approverType
            : 'ROLE',
        approverOrgRoleId: st.approverOrgRoleId ?? null,
        approverOrgRoleName: st.approverOrgRoleName ?? null,
        approverUserId: st.approverUserId ?? null,
        approverRole: st.approverRole ?? 'ROLE_ORG_ADMIN',
      })),
    }
  }
  const defaultRole = roles[0]
  return {
    ruleId: 'new',
    flowName: 'Purchase Order Flow',
    entityType: 'PURCHASE_ORDER',
    conditionOperator: 'ALWAYS',
    conditionField: 'totalAmount',
    conditionValue: '',
    active: true,
    priority: 10,
    nodes: [
      defaultRole
        ? {
            uid: makeUid(),
            stepOrder: 1,
            stepName: `${defaultRole.name} sign-off`,
            approverType: 'ORG_ROLE',
            approverOrgRoleId: defaultRole.id,
            approverOrgRoleName: defaultRole.name,
          }
        : {
            uid: makeUid(),
            stepOrder: 1,
            stepName: 'Manager review',
            approverType: 'ROLE',
            approverRole: 'ROLE_ORG_ADMIN',
          },
    ],
  }
}

function ParallelBranchConnector({
  side,
  index,
  total,
}: {
  side: 'left' | 'right'
  index: number
  total: number
}) {
  if (total <= 1) {
    return <div className="h-[2px] w-4 shrink-0 bg-brand/70" />
  }
  const isFirst = index === 0
  const isLast = index === total - 1
  const borderEdge = side === 'left' ? 'border-l-2' : 'border-r-2'
  const radiusCorner =
    side === 'left'
      ? isFirst
        ? 'rounded-tl-lg border-t-2'
        : isLast
          ? 'rounded-bl-lg border-b-2'
          : ''
      : isFirst
        ? 'rounded-tr-lg border-t-2'
        : isLast
          ? 'rounded-br-lg border-b-2'
          : ''

  return (
    <div className="relative w-5 self-stretch shrink-0">
      {/* Vertical rail (seamless across py-1.5 row padding) */}
      <div
        className={cn(
          'absolute border-brand/70',
          side === 'left' ? 'left-0 right-0' : 'left-0 right-0',
          borderEdge,
          radiusCorner,
          isFirst && 'top-1/2 bottom-0',
          isLast && 'top-0 bottom-1/2',
          !isFirst && !isLast && 'top-0 bottom-0'
        )}
      />
      {/* Middle horizontal tap */}
      {!isFirst && !isLast && (
        <div className="absolute left-0 right-0 top-1/2 h-[2px] -translate-y-1/2 bg-brand/70" />
      )}
    </div>
  )
}

export interface FlowPlaygroundProps {
  organizationId?: number
  canEdit: boolean
  rules: ApprovalRule[]
  roles: OrgRole[]
  users: OrgUser[]
  onSaved: () => Promise<void> | void
  onOpenTeamTab?: () => void
}

export function FlowPlayground({
  organizationId,
  canEdit,
  rules,
  roles,
  users,
  onSaved,
  onOpenTeamTab,
}: FlowPlaygroundProps) {
  const [initial] = useState(() => buildInitialDraft(rules, roles))
  const [selectedRuleId, setSelectedRuleId] = useState<number | 'new'>(initial.ruleId)
  const [flowName, setFlowName] = useState(initial.flowName)
  const [entityType, setEntityType] = useState<ApprovalEntityType>(initial.entityType)
  const [conditionOperator, setConditionOperator] = useState<string>(initial.conditionOperator)
  const [conditionField, setConditionField] = useState<string>(initial.conditionField)
  const [conditionValue, setConditionValue] = useState<string>(initial.conditionValue)
  const [active, setActive] = useState<boolean>(initial.active)
  const [priority, setPriority] = useState<number>(initial.priority)
  const [nodes, setNodes] = useState<DraftNode[]>(initial.nodes)
  const [selectedNodeUid, setSelectedNodeUid] = useState<string | null>(
    initial.nodes[0]?.uid ?? null
  )
  const [openMenu, setOpenMenu] = useState<{ uid: string; top: number; left: number } | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!openMenu) return
    const closeOnOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null)
      }
    }
    const closeOnKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null)
    }
    document.addEventListener('mousedown', closeOnOutside)
    window.addEventListener('keydown', closeOnKey)
    return () => {
      document.removeEventListener('mousedown', closeOnOutside)
      window.removeEventListener('keydown', closeOnKey)
    }
  }, [openMenu])

  const loadRuleIntoDraft = (rule: ApprovalRule) => {
    setSelectedRuleId(rule.id)
    setFlowName(rule.name)
    setEntityType(rule.entityType)
    setConditionOperator(rule.conditionOperator || 'ALWAYS')
    setConditionField(rule.conditionField || 'totalAmount')
    setConditionValue(rule.conditionValue || '')
    setActive(rule.active)
    setPriority(rule.priority)
    const mapped: DraftNode[] = (rule.steps || []).map((st, idx) => ({
      uid: `${rule.id}_${idx}_${makeUid()}`,
      stepOrder: st.stepOrder || idx + 1,
      stepName: st.stepName,
      approverType:
        st.approverType === 'ORG_ROLE' || st.approverType === 'USER'
          ? st.approverType
          : 'ROLE',
      approverOrgRoleId: st.approverOrgRoleId ?? null,
      approverOrgRoleName: st.approverOrgRoleName ?? null,
      approverUserId: st.approverUserId ?? null,
      approverRole: st.approverRole ?? 'ROLE_ORG_ADMIN',
    }))
    setNodes(mapped)
    setSelectedNodeUid(mapped[0]?.uid ?? null)
  }

  const startNewFlow = (docType: ApprovalEntityType = 'PURCHASE_ORDER') => {
    const defaultRole = roles[0]
    const firstNode: DraftNode = defaultRole
      ? {
          uid: makeUid(),
          stepOrder: 1,
          stepName: `${defaultRole.name} sign-off`,
          approverType: 'ORG_ROLE',
          approverOrgRoleId: defaultRole.id,
          approverOrgRoleName: defaultRole.name,
        }
      : {
          uid: makeUid(),
          stepOrder: 1,
          stepName: 'Manager review',
          approverType: 'ROLE',
          approverRole: 'ROLE_ORG_ADMIN',
        }
    setSelectedRuleId('new')
    setEntityType(docType)
    const docLabel = ENTITY_OPTIONS.find((e) => e.value === docType)?.label || 'Custom'
    setFlowName(`${docLabel} Approval Flow`)
    setConditionOperator('ALWAYS')
    setConditionField('totalAmount')
    setConditionValue('')
    setActive(true)
    setPriority(10)
    setNodes([firstNode])
    setSelectedNodeUid(firstNode.uid)
  }

  // Group nodes into ordered stages (nodes with equal stepOrder run in parallel)
  const stages = useMemo(() => {
    const map = new Map<number, DraftNode[]>()
    for (const node of nodes) {
      const list = map.get(node.stepOrder) || []
      list.push(node)
      map.set(node.stepOrder, list)
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([order, items]) => ({ stageOrder: order, items }))
  }, [nodes])

  const selectedNode = useMemo(
    () => nodes.find((n) => n.uid === selectedNodeUid) || null,
    [nodes, selectedNodeUid]
  )

  const addParallelBranch = (stageOrder: number) => {
    if (!canEdit) return
    const nextRole =
      roles.find((r) => !nodes.some((n) => n.stepOrder === stageOrder && n.approverOrgRoleId === r.id)) ||
      roles[0]
    const created: DraftNode = nextRole
      ? {
          uid: makeUid(),
          stepOrder: stageOrder,
          stepName: `${nextRole.name} sign-off`,
          approverType: 'ORG_ROLE',
          approverOrgRoleId: nextRole.id,
          approverOrgRoleName: nextRole.name,
        }
      : {
          uid: makeUid(),
          stepOrder: stageOrder,
          stepName: 'Parallel sign-off',
          approverType: 'ROLE',
          approverRole: 'ROLE_ORG_ADMIN',
        }
    setNodes((prev) => [...prev, created])
    setSelectedNodeUid(created.uid)
  }

  const addStageAfter = (afterStageOrder: number) => {
    if (!canEdit) return
    const newOrder = afterStageOrder + 1
    const defaultRole = roles[0]
    const created: DraftNode = defaultRole
      ? {
          uid: makeUid(),
          stepOrder: newOrder,
          stepName: `${defaultRole.name} approval`,
          approverType: 'ORG_ROLE',
          approverOrgRoleId: defaultRole.id,
          approverOrgRoleName: defaultRole.name,
        }
      : {
          uid: makeUid(),
          stepOrder: newOrder,
          stepName: `Stage ${newOrder} approval`,
          approverType: 'ROLE',
          approverRole: 'ROLE_ORG_ADMIN',
        }
    setNodes((prev) => [
      ...prev.map((n) =>
        n.stepOrder > afterStageOrder ? { ...n, stepOrder: n.stepOrder + 1 } : n
      ),
      created,
    ])
    setSelectedNodeUid(created.uid)
  }

  const updateSelectedNode = (patch: Partial<DraftNode>) => {
    if (!selectedNode) return
    setNodes((prev) =>
      prev.map((n) => (n.uid === selectedNode.uid ? { ...n, ...patch } : n))
    )
  }

  const removeNode = (uid: string) => {
    if (!canEdit || nodes.length <= 1) {
      toast.info('A flow must keep at least one approval step.')
      return
    }
    setNodes((prev) => {
      const remaining = prev.filter((n) => n.uid !== uid)
      const distinctOrders = Array.from(new Set(remaining.map((n) => n.stepOrder))).sort(
        (a, b) => a - b
      )
      const orderMap = new Map(distinctOrders.map((o, i) => [o, i + 1]))
      return remaining.map((n) => ({ ...n, stepOrder: orderMap.get(n.stepOrder) || 1 }))
    })
    if (selectedNodeUid === uid) setSelectedNodeUid(null)
    setOpenMenu(null)
  }

  const duplicateNode = (node: DraftNode) => {
    if (!canEdit) return
    const copy: DraftNode = {
      ...node,
      uid: makeUid(),
      stepName: `${node.stepName} (Copy)`,
    }
    setNodes((prev) => [...prev, copy])
    setSelectedNodeUid(copy.uid)
    setOpenMenu(null)
  }

  const moveNodeToNewNextStage = (node: DraftNode) => {
    if (!canEdit) return
    const nextOrder = Math.max(...nodes.map((n) => n.stepOrder), 0) + 1
    setNodes((prev) => prev.map((n) => (n.uid === node.uid ? { ...n, stepOrder: nextOrder } : n)))
    setSelectedNodeUid(node.uid)
    setOpenMenu(null)
  }

  const handleSaveFlow = async () => {
    if (!canEdit) return
    if (!flowName.trim()) {
      toast.error('Give your flow a name before saving.')
      return
    }
    if (nodes.length === 0) {
      toast.error('Add at least one approval step to the canvas.')
      return
    }
    for (const node of nodes) {
      if (!node.stepName.trim()) {
        toast.error('Every card on the canvas needs a step name.')
        return
      }
      if (node.approverType === 'ORG_ROLE' && !node.approverOrgRoleId) {
        toast.error(`Select a company role for "${node.stepName}".`)
        return
      }
      if (node.approverType === 'USER' && !node.approverUserId) {
        toast.error(`Select a team member for "${node.stepName}".`)
        return
      }
    }

    const sortedOrders = Array.from(new Set(nodes.map((n) => n.stepOrder))).sort((a, b) => a - b)
    const compactOrder = new Map(sortedOrders.map((o, idx) => [o, idx + 1]))

    const payload: SaveApprovalRulePayload = {
      entityType,
      name: flowName.trim(),
      conditionField: conditionOperator === 'ALWAYS' ? undefined : conditionField.trim() || 'totalAmount',
      conditionOperator,
      conditionValue: conditionOperator === 'ALWAYS' ? undefined : conditionValue.trim(),
      active,
      priority,
      steps: nodes
        .slice()
        .sort((a, b) => a.stepOrder - b.stepOrder)
        .map((n) => ({
          stepOrder: compactOrder.get(n.stepOrder) || 1,
          stepName: n.stepName.trim(),
          approverType: n.approverType,
          approverRole: n.approverType === 'ROLE' ? n.approverRole || 'ROLE_ORG_ADMIN' : undefined,
          approverUserId: n.approverType === 'USER' ? n.approverUserId || undefined : undefined,
          approverOrgRoleId:
            n.approverType === 'ORG_ROLE' ? n.approverOrgRoleId || undefined : undefined,
        })),
    }

    setIsSaving(true)
    try {
      let saved: ApprovalRule
      if (typeof selectedRuleId === 'number') {
        saved = await orgConfigService.updateApprovalRule(selectedRuleId, payload, organizationId)
        toast.success(`Saved "${saved.name}"`)
      } else {
        saved = await orgConfigService.createApprovalRule(payload, organizationId)
        toast.success(`Created "${saved.name}"`)
      }
      await onSaved()
      loadRuleIntoDraft(saved)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save flow.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteFlow = async () => {
    if (typeof selectedRuleId !== 'number' || !canEdit) return
    try {
      await orgConfigService.deleteApprovalRule(selectedRuleId, organizationId)
      toast.success('Flow deleted')
      await onSaved()
      startNewFlow(entityType)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete flow.')
    }
  }

  const docMeta = ENTITY_OPTIONS.find((e) => e.value === entityType) || ENTITY_OPTIONS[0]

  const resolveNodeVisuals = (node: DraftNode) => {
    if (node.approverType === 'ORG_ROLE') {
      const role = roles.find((r) => r.id === node.approverOrgRoleId)
      const label = role?.name || node.approverOrgRoleName || 'Select role'
      const colorKey = role?.color || 'brand'
      const style = ROLE_COLOR_STYLES[colorKey] || ROLE_COLOR_STYLES.brand
      return {
        badgeText: label.slice(0, 1).toUpperCase(),
        targetText: `Role · ${label}`,
        iconClass: style.iconBg,
      }
    }
    if (node.approverType === 'USER') {
      const usr = users.find((u) => u.id === node.approverUserId)
      return {
        badgeText: usr ? usr.fullName.slice(0, 1).toUpperCase() : 'U',
        targetText: usr ? `User · ${usr.fullName}` : 'Select user',
        iconClass: ROLE_COLOR_STYLES.sky.iconBg,
      }
    }
    const sysLabel =
      node.approverRole === 'ROLE_ORG_ADMIN'
        ? 'Org Admin'
        : node.approverRole === 'ROLE_ADMIN'
          ? 'Admin'
          : 'Any Team Member'
    return {
      badgeText: 'A',
      targetText: `System · ${sysLabel}`,
      iconClass: ROLE_COLOR_STYLES.emerald.iconBg,
    }
  }

  return (
    <div className="space-y-4">
      {/* Saved Custom Flows Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-surface-1 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle mr-1.5">
            Saved Flows
          </span>
          {rules.map((r) => {
            const isSelected = selectedRuleId === r.id
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => loadRuleIntoDraft(r)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  isSelected
                    ? 'border-brand bg-brand-soft text-ink'
                    : 'border-hairline bg-surface-2 text-ink-subtle hover:border-hairline-strong hover:text-ink'
                )}
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    r.active ? 'bg-success' : 'bg-ink-tertiary'
                  )}
                />
                <span>{r.name}</span>
                <span className="text-[10px] text-ink-subtle">
                  ({ENTITY_OPTIONS.find((e) => e.value === r.entityType)?.label.split(' ')[0]})
                </span>
              </button>
            )
          })}
          {canEdit && (
            <Button
              type="button"
              size="sm"
              variant={selectedRuleId === 'new' ? 'primary' : 'secondary'}
              onClick={() => startNewFlow(entityType)}
            >
              <Plus className="h-3.5 w-3.5" />
              New Custom Flow
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {typeof selectedRuleId === 'number' && canEdit && (
            <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={handleDeleteFlow}>
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          )}
          {canEdit && (
            <Button type="button" size="sm" variant="primary" onClick={handleSaveFlow} isLoading={isSaving}>
              <Save className="h-3.5 w-3.5" />
              {typeof selectedRuleId === 'number' ? 'Save Flow' : 'Create Flow'}
            </Button>
          )}
        </div>
      </div>

      {/* Flow Identity & Trigger Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 rounded-lg border border-hairline bg-surface-1 p-3.5">
        <div className="lg:col-span-4">
          <Input
            dense
            label="Flow name *"
            placeholder="e.g. Standard PO Approval, High Value Purchase"
            value={flowName}
            onChange={(e) => setFlowName(e.target.value)}
            disabled={!canEdit}
          />
        </div>
        <div className="lg:col-span-3">
          <Select
            dense
            label="Applies to document"
            value={entityType}
            searchable={false}
            options={ENTITY_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label }))}
            onChange={(val) => setEntityType(val as ApprovalEntityType)}
            disabled={!canEdit}
          />
        </div>
        <div className="lg:col-span-3">
          <Select
            dense
            label="When to run"
            value={conditionOperator}
            searchable={false}
            options={[
              { value: 'ALWAYS', label: 'Every record' },
              { value: 'GT', label: 'Amount greater than (>)' },
              { value: 'GTE', label: 'Amount at least (>=)' },
              { value: 'LT', label: 'Amount less than (<)' },
              { value: 'EQ', label: 'Field equals (=)' },
            ]}
            onChange={setConditionOperator}
            disabled={!canEdit}
          />
        </div>
        <div className="lg:col-span-2">
          {conditionOperator !== 'ALWAYS' ? (
            <Input
              dense
              label="Threshold value"
              placeholder="e.g. 50000"
              value={conditionValue}
              onChange={(e) => setConditionValue(e.target.value)}
              disabled={!canEdit}
            />
          ) : (
            <div className="w-full">
              <span className="mb-1 block text-xs font-medium text-ink-subtle">
                Flow status
              </span>
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => setActive((v) => !v)}
                className="flex h-9 w-full items-center justify-between rounded-md border border-hairline bg-surface-2 px-3 text-xs font-medium cursor-pointer hover:border-hairline-strong transition-colors"
              >
                <span className="text-ink-subtle">Enabled</span>
                <Badge variant={active ? 'success' : 'neutral'}>
                  {active ? 'Active' : 'Paused'}
                </Badge>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-Width Dotted Playground Canvas (header & footer pinned outside scroll area) */}
      <div
        className="w-full rounded-xl border border-hairline bg-canvas overflow-hidden"
        style={{
          backgroundImage:
            'radial-gradient(color-mix(in srgb, var(--hairline-strong) 85%, transparent) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      >
        {/* Pinned Canvas Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline/70 bg-canvas/75 backdrop-blur-xs px-5 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <GitBranch className="h-3.5 w-3.5 shrink-0 text-brand" />
            <span className="truncate text-xs font-medium text-ink">
              {flowName || 'Untitled Flow'}
            </span>
            <span className="text-[11px] text-ink-subtle whitespace-nowrap">
              · {stages.length} stage{stages.length === 1 ? '' : 's'} · {nodes.length} sign-off
              {nodes.length === 1 ? '' : 's'}
            </span>
          </div>
          <span className="text-[11px] text-ink-subtle">
            Nodes stacked vertically in the same stage run in parallel
          </span>
        </div>

        {/* Dedicated Horizontal Diagram Viewport */}
        <div className="w-full overflow-x-auto py-10">
          <div className="mx-auto flex items-center w-max min-w-full justify-center px-6">
            {/* Start Trigger Pill */}
            <div className="w-40 shrink-0 rounded-xl border border-hairline-strong bg-surface-1 px-3 py-2.5 shadow-card">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
                  <Zap className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-ink">{docMeta.label}</p>
                  <p className="truncate text-[11px] text-ink-subtle">
                    {conditionOperator === 'ALWAYS'
                      ? 'Submitted'
                      : `${conditionField} ${conditionOperator} ${conditionValue || '...'}`}
                  </p>
                </div>
              </div>
            </div>

            {/* Stages */}
            {stages.map((stage, stageIdx) => {
              const isParallel = stage.items.length > 1
              return (
                <div key={stage.stageOrder} className="flex items-center shrink-0">
                  {/* Connector into stage */}
                  <div className="relative flex items-center">
                    <div className="h-[2px] w-7 bg-brand/75" />
                    {stageIdx === 0 && canEdit && (
                      <button
                        type="button"
                        title="Insert stage before Stage 1"
                        onClick={() => addStageAfter(0)}
                        className="absolute left-1/2 -translate-x-1/2 flex h-5 w-5 items-center justify-center rounded-full border border-brand/45 bg-surface-1 text-brand hover:bg-brand hover:text-primary-foreground transition-colors shadow-xs cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {/* Stage Column */}
                  <div className="flex flex-col items-center">
                    <span className="mb-2 text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                      Stage {stageIdx + 1}
                      {isParallel ? ' · Parallel' : ''}
                    </span>

                    <div className="flex flex-col">
                      {stage.items.map((node, nodeIdx) => {
                        const selected = node.uid === selectedNodeUid
                        const vis = resolveNodeVisuals(node)
                        return (
                          <div key={node.uid} className="flex items-center py-1.5">
                            {isParallel && (
                              <ParallelBranchConnector
                                side="left"
                                index={nodeIdx}
                                total={stage.items.length}
                              />
                            )}
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={() => setSelectedNodeUid(node.uid)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault()
                                  setSelectedNodeUid(node.uid)
                                }
                              }}
                              className={cn(
                                'group w-52 rounded-xl border bg-surface-1 px-3 py-2.5 text-left transition-all cursor-pointer shadow-card',
                                selected
                                  ? 'border-brand ring-2 ring-brand/25'
                                  : 'border-brand/55 hover:border-brand'
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div
                                    className={cn(
                                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs font-semibold',
                                      vis.iconClass
                                    )}
                                  >
                                    {node.approverType === 'USER' ? (
                                      <UserIcon className="h-3.5 w-3.5" />
                                    ) : (
                                      vis.badgeText
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate text-[13px] font-medium text-ink leading-tight">
                                      {node.stepName}
                                    </p>
                                    <p className="truncate text-[11px] text-ink-subtle mt-0.5">
                                      {vis.targetText}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  aria-label={`Step actions for ${node.stepName}`}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedNodeUid(node.uid)
                                    const rect = e.currentTarget.getBoundingClientRect()
                                    setOpenMenu((prev) =>
                                      prev?.uid === node.uid
                                        ? null
                                        : {
                                            uid: node.uid,
                                            top: rect.bottom + 6,
                                            left: Math.min(rect.left, window.innerWidth - 220),
                                          }
                                    )
                                  }}
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                            {isParallel && (
                              <ParallelBranchConnector
                                side="right"
                                index={nodeIdx}
                                total={stage.items.length}
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => addParallelBranch(stage.stageOrder)}
                        className="mt-2 inline-flex items-center gap-1 rounded-full border border-dashed border-hairline-strong bg-surface-1/90 px-2.5 py-0.5 text-[11px] text-ink-subtle hover:border-brand hover:text-brand transition-colors cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        Add parallel sign-off
                      </button>
                    )}
                  </div>

                  {/* Connector after stage with + Add Stage */}
                  <div className="relative flex items-center">
                    <div className="h-[2px] w-10 bg-brand/75" />
                    {canEdit && (
                      <button
                        type="button"
                        title="Add next sequential stage"
                        onClick={() => addStageAfter(stage.stageOrder)}
                        className="absolute left-1/2 -translate-x-1/2 flex h-5 w-5 items-center justify-center rounded-full border border-brand/45 bg-surface-1 text-brand hover:bg-brand hover:text-primary-foreground transition-colors shadow-xs cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}

            {/* Final Completion Node */}
            <div className="flex items-center shrink-0">
              <div className="h-[2px] w-5 bg-gradient-to-r from-brand/75 to-success/75" />
              <div className="w-40 rounded-xl border border-success/40 bg-surface-1 px-3 py-2.5 shadow-card">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-success-soft text-success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink">Approved</p>
                    <p className="truncate text-[11px] text-ink-subtle">{docMeta.finishLabel}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Pinned Canvas Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline/70 bg-canvas/75 backdrop-blur-xs px-5 py-2.5 text-[11px] text-ink-subtle">
          <span>Click any step card above to configure who approves it.</span>
          {roles.length === 0 && onOpenTeamTab && (
            <button
              type="button"
              onClick={onOpenTeamTab}
              className="text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Shield className="h-3 w-3" />
              Create company roles (Manager, Sales Team) first →
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Step Configuration Strip Below Canvas */}
      <div className="rounded-xl border border-hairline bg-surface-1 p-4 space-y-4">
        {selectedNode ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-semibold text-ink">Step Configuration</span>
                <Badge variant="brand">
                  Stage {stages.findIndex((s) => s.stageOrder === selectedNode.stepOrder) + 1}
                  {(stages.find((s) => s.stageOrder === selectedNode.stepOrder)?.items.length || 0) > 1
                    ? ' · Parallel'
                    : ' · Sequential'}
                </Badge>
              </div>
              {canEdit && nodes.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => removeNode(selectedNode.uid)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove step
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-start">
              <div className="lg:col-span-3">
                <Input
                  dense
                  label="Step label on diagram *"
                  placeholder="e.g. Sales team approval"
                  value={selectedNode.stepName}
                  onChange={(e) => updateSelectedNode({ stepName: e.target.value })}
                  disabled={!canEdit}
                />
              </div>

              <div className="lg:col-span-3">
                <span className="mb-1 block text-xs font-medium text-ink-subtle">
                  Approver source
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'ORG_ROLE', label: 'Role' },
                      { id: 'USER', label: 'User' },
                      { id: 'ROLE', label: 'Admin' },
                    ] as const
                  ).map((mode) => {
                    const activeMode = selectedNode.approverType === mode.id
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => {
                          if (mode.id === 'ORG_ROLE') {
                            const r = roles[0]
                            updateSelectedNode({
                              approverType: 'ORG_ROLE',
                              approverOrgRoleId: r?.id ?? null,
                              approverOrgRoleName: r?.name ?? null,
                            })
                          } else if (mode.id === 'USER') {
                            const u = users[0]
                            updateSelectedNode({
                              approverType: 'USER',
                              approverUserId: u?.id ?? null,
                            })
                          } else {
                            updateSelectedNode({
                              approverType: 'ROLE',
                              approverRole: 'ROLE_ORG_ADMIN',
                            })
                          }
                        }}
                        className={cn(
                          'h-9 rounded-md border px-2 text-xs font-medium transition-colors cursor-pointer',
                          activeMode
                            ? 'border-brand bg-brand-soft text-ink'
                            : 'border-hairline bg-surface-2 text-ink-subtle hover:text-ink'
                        )}
                      >
                        {mode.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="lg:col-span-3">
                {selectedNode.approverType === 'ORG_ROLE' && (
                  <Select
                    dense
                    label="Company role"
                    placeholder="Choose a role..."
                    value={selectedNode.approverOrgRoleId ? String(selectedNode.approverOrgRoleId) : ''}
                    options={[
                      { value: '', label: 'Choose a role...' },
                      ...roles.map((r) => ({
                        value: String(r.id),
                        label: r.name,
                        meta: `${r.memberCount} member${r.memberCount === 1 ? '' : 's'}`,
                      })),
                    ]}
                    onChange={(val) => {
                      const id = val ? Number(val) : null
                      const found = id ? roles.find((r) => r.id === id) : undefined
                      updateSelectedNode({
                        approverOrgRoleId: found?.id ?? null,
                        approverOrgRoleName: found?.name ?? null,
                      })
                    }}
                    disabled={!canEdit}
                  />
                )}

                {selectedNode.approverType === 'USER' && (
                  <Select
                    dense
                    label="Team member"
                    placeholder="Choose a user..."
                    value={selectedNode.approverUserId ? String(selectedNode.approverUserId) : ''}
                    options={[
                      { value: '', label: 'Choose a user...' },
                      ...users.map((u) => ({
                        value: String(u.id),
                        label: u.fullName,
                        meta: u.orgRoleName || u.email,
                      })),
                    ]}
                    onChange={(val) =>
                      updateSelectedNode({
                        approverUserId: val ? Number(val) : null,
                      })
                    }
                    disabled={!canEdit}
                  />
                )}

                {selectedNode.approverType === 'ROLE' && (
                  <Select
                    dense
                    label="System privilege"
                    searchable={false}
                    value={selectedNode.approverRole || 'ROLE_ORG_ADMIN'}
                    options={[
                      { value: 'ROLE_ORG_ADMIN', label: 'Org Admin' },
                      { value: 'ROLE_USER', label: 'Any Workspace User' },
                    ]}
                    onChange={(val) => updateSelectedNode({ approverRole: val })}
                    disabled={!canEdit}
                  />
                )}
              </div>

              <div className="lg:col-span-3">
                <Select
                  dense
                  label="Execution stage (parallel if shared)"
                  searchable={false}
                  value={String(selectedNode.stepOrder)}
                  options={[
                    ...stages.map((st, idx) => ({
                      value: String(st.stageOrder),
                      label: `Stage ${idx + 1} (${st.items.length} node${st.items.length === 1 ? '' : 's'})`,
                    })),
                    {
                      value: String((stages[stages.length - 1]?.stageOrder || 0) + 1),
                      label: `New Stage ${stages.length + 1} (Sequential)`,
                    },
                  ]}
                  onChange={(val) => updateSelectedNode({ stepOrder: Number(val) })}
                  disabled={!canEdit}
                />
              </div>
            </div>

            {selectedNode.approverType === 'ORG_ROLE' && roles.length === 0 && (
              <p className="text-[11px] text-warning">
                No custom company roles exist yet.{' '}
                {onOpenTeamTab && (
                  <button
                    type="button"
                    onClick={onOpenTeamTab}
                    className="underline font-medium cursor-pointer"
                  >
                    Create roles in Team &amp; Roles first
                  </button>
                )}
              </p>
            )}

            <div className="flex items-center gap-2 rounded-md border border-hairline bg-surface-2 px-3 py-2 text-[11px] text-ink-subtle">
              <Check className="h-3.5 w-3.5 shrink-0 text-success" />
              <span>
                When a <strong>{docMeta.label}</strong> matches, stages execute left-to-right. Every branch inside the same stage runs simultaneously before advancing.
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-center gap-2 py-4 text-xs text-ink-subtle">
            <Sparkles className="h-4 w-4 text-brand" />
            <span>Click any step card on the dotted playground canvas above to configure it.</span>
          </div>
        )}
      </div>

      {openMenu &&
        (() => {
          const target = nodes.find((n) => n.uid === openMenu.uid)
          if (!target) return null
          return createPortal(
            <div
              ref={menuRef}
              role="menu"
              style={{ position: 'fixed', top: openMenu.top, left: openMenu.left }}
              className="z-[400] w-52 rounded-lg border border-hairline-strong bg-surface-1 dark:bg-surface-4 p-1 shadow-panel text-ink"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSelectedNodeUid(target.uid)
                  setOpenMenu(null)
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-ink hover:bg-surface-2 transition-colors cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-brand" />
                Configure step
              </button>
              {canEdit && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => duplicateNode(target)}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-ink hover:bg-surface-2 transition-colors cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5 text-ink-subtle" />
                    Duplicate in parallel
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => moveNodeToNewNextStage(target)}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-ink hover:bg-surface-2 transition-colors cursor-pointer"
                  >
                    <ArrowRight className="h-3.5 w-3.5 text-ink-subtle" />
                    Move to new stage
                  </button>
                  {nodes.length > 1 && (
                    <div className="my-1 border-t border-hairline" />
                  )}
                  {nodes.length > 1 && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => removeNode(target.uid)}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-destructive hover:bg-destructive-soft transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove step
                    </button>
                  )}
                </>
              )}
            </div>,
            document.body
          )
        })()}
    </div>
  )
}
