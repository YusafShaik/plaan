import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  Plus,
  Save,
  Trash2,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { ActionTooltip } from '../../components/ui/Table'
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

const ENTITY_OPTIONS: Array<{
  value: ApprovalEntityType
  label: string
  shortLabel: string
  finishLabel: string
}> = [
  { value: 'PURCHASE_ORDER', label: 'Purchase Order', shortLabel: 'PO', finishLabel: 'Issue PO' },
  { value: 'PURCHASE_REQUISITION', label: 'Purchase Requisition', shortLabel: 'PR', finishLabel: 'Approve PR' },
  { value: 'SALES_ORDER', label: 'Sales Order', shortLabel: 'SO', finishLabel: 'Confirm SO' },
  { value: 'GOODS_RECEIPT', label: 'Goods Receipt (GRN)', shortLabel: 'GRN', finishLabel: 'Post Stock' },
  { value: 'EXPENSE', label: 'Expense Claim', shortLabel: 'Expense', finishLabel: 'Post Expense' },
  { value: 'ITEM', label: 'Catalog Item', shortLabel: 'Item', finishLabel: 'Activate Item' },
  { value: 'LEAD', label: 'CRM Lead', shortLabel: 'Lead', finishLabel: 'Approve Lead' },
]

const OPERATOR_LABELS: Record<string, string> = {
  ALWAYS: 'Every submission',
  GT: 'Amount >',
  GTE: 'Amount ≥',
  LT: 'Amount <',
  EQ: 'Equals',
}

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

function getEntityMeta(entityType: ApprovalEntityType) {
  return ENTITY_OPTIONS.find((e) => e.value === entityType) || ENTITY_OPTIONS[0]
}

function makeNode(
  stepOrder: number,
  stepName: string,
  roles: OrgRole[],
  existing?: DraftNode[]
): DraftNode {
  const role =
    roles.find(
      (r) => !existing?.some((n) => n.stepOrder === stepOrder && n.approverOrgRoleId === r.id)
    ) || roles[0]

  if (role) {
    return {
      uid: makeUid(),
      stepOrder,
      stepName,
      approverType: 'ORG_ROLE',
      approverOrgRoleId: role.id,
      approverOrgRoleName: role.name,
    }
  }
  return {
    uid: makeUid(),
    stepOrder,
    stepName,
    approverType: 'ROLE',
    approverRole: 'ROLE_ORG_ADMIN',
  }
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
  const [selectedRuleId, setSelectedRuleId] = useState<number | 'new'>(() =>
    rules.length > 0 ? rules[0].id : 'new'
  )
  const [flowName, setFlowName] = useState<string>(() =>
    rules.length > 0 ? rules[0].name : ''
  )
  const [entityType, setEntityType] = useState<ApprovalEntityType>(() =>
    rules.length > 0 ? rules[0].entityType : 'PURCHASE_ORDER'
  )
  const [conditionOperator, setConditionOperator] = useState<string>(() =>
    rules.length > 0 ? rules[0].conditionOperator || 'ALWAYS' : 'ALWAYS'
  )
  const [conditionField, setConditionField] = useState<string>(() =>
    rules.length > 0 ? rules[0].conditionField || 'totalAmount' : 'totalAmount'
  )
  const [conditionValue, setConditionValue] = useState<string>(() =>
    rules.length > 0 ? rules[0].conditionValue || '' : ''
  )
  const [active, setActive] = useState<boolean>(() =>
    rules.length > 0 ? rules[0].active : true
  )
  const [priority, setPriority] = useState<number>(() =>
    rules.length > 0 ? rules[0].priority : 10
  )
  const [nodes, setNodes] = useState<DraftNode[]>(() => {
    if (rules.length > 0) {
      return (rules[0].steps || []).map((st, idx) => ({
        uid: `${rules[0].id}_${idx}_${makeUid()}`,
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
    }
    return [makeNode(1, 'Approval step 1', roles)]
  })
  const [selection, setSelection] = useState<'trigger' | string>('trigger')
  const [isSaving, setIsSaving] = useState(false)

  const loadRule = (rule: ApprovalRule) => {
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
    const nextNodes = mapped.length > 0 ? mapped : [makeNode(1, 'Approval step 1', roles)]
    setNodes(nextNodes)
    setSelection(nextNodes[0].uid)
  }

  const startNewFlow = () => {
    const first = makeNode(1, 'Approval step 1', roles)
    setSelectedRuleId('new')
    setFlowName('')
    setEntityType('PURCHASE_ORDER')
    setConditionOperator('ALWAYS')
    setConditionField('totalAmount')
    setConditionValue('')
    setActive(true)
    setPriority(10)
    setNodes([first])
    setSelection('trigger')
  }

  const stages = useMemo(() => {
    const map = new Map<number, DraftNode[]>()
    for (const n of nodes) {
      const list = map.get(n.stepOrder) || []
      list.push(n)
      map.set(n.stepOrder, list)
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([order, items]) => ({ stageOrder: order, items }))
  }, [nodes])

  const selectedNode = useMemo(
    () => (selection === 'trigger' ? null : nodes.find((n) => n.uid === selection) || null),
    [nodes, selection]
  )

  const addCoApprover = (stageOrder: number) => {
    if (!canEdit) return
    const existingCount = nodes.filter((n) => n.stepOrder === stageOrder).length
    const created = makeNode(stageOrder, `Approver ${existingCount + 1}`, roles, nodes)
    setNodes((prev) => [...prev, created])
    setSelection(created.uid)
  }

  const addStepAfter = (afterStageOrder: number) => {
    if (!canEdit) return
    const newOrder = afterStageOrder + 1
    const created = makeNode(newOrder, `Approval step ${newOrder}`, roles)
    setNodes((prev) => [
      ...prev.map((n) => (n.stepOrder > afterStageOrder ? { ...n, stepOrder: n.stepOrder + 1 } : n)),
      created,
    ])
    setSelection(created.uid)
  }

  const updateSelectedNode = (patch: Partial<DraftNode>) => {
    if (!selectedNode) return
    setNodes((prev) => prev.map((n) => (n.uid === selectedNode.uid ? { ...n, ...patch } : n)))
  }

  const removeNode = (uid: string) => {
    if (!canEdit || nodes.length <= 1) {
      toast.info('A flow must keep at least one approval step.')
      return
    }
    setNodes((prev) => {
      const remaining = prev.filter((n) => n.uid !== uid)
      const distinct = Array.from(new Set(remaining.map((n) => n.stepOrder))).sort((a, b) => a - b)
      const map = new Map(distinct.map((o, i) => [o, i + 1]))
      return remaining.map((n) => ({ ...n, stepOrder: map.get(n.stepOrder) || 1 }))
    })
    if (selection === uid) setSelection('trigger')
  }

  const removeStage = (stageOrder: number) => {
    if (!canEdit || stages.length <= 1) {
      toast.info('A flow must keep at least one step.')
      return
    }
    const removedUids = new Set(nodes.filter((n) => n.stepOrder === stageOrder).map((n) => n.uid))
    setNodes((prev) => {
      const remaining = prev.filter((n) => n.stepOrder !== stageOrder)
      const distinct = Array.from(new Set(remaining.map((n) => n.stepOrder))).sort((a, b) => a - b)
      const map = new Map(distinct.map((o, i) => [o, i + 1]))
      return remaining.map((n) => ({ ...n, stepOrder: map.get(n.stepOrder) || 1 }))
    })
    if (selection !== 'trigger' && removedUids.has(selection)) {
      setSelection('trigger')
    }
  }

  const resolveVisuals = (node: DraftNode) => {
    if (node.approverType === 'ORG_ROLE') {
      const role = roles.find((r) => r.id === node.approverOrgRoleId)
      const label = role?.name || node.approverOrgRoleName || 'Select role'
      const style = ROLE_COLOR_STYLES[role?.color || 'brand'] || ROLE_COLOR_STYLES.brand
      return { badge: label.slice(0, 1).toUpperCase(), label, iconClass: style.iconBg }
    }
    if (node.approverType === 'USER') {
      const usr = users.find((u) => u.id === node.approverUserId)
      return {
        badge: usr ? usr.fullName.slice(0, 1).toUpperCase() : 'U',
        label: usr ? usr.fullName : 'Select person',
        iconClass: ROLE_COLOR_STYLES.sky.iconBg,
      }
    }
    const sys =
      node.approverRole === 'ROLE_ORG_ADMIN'
        ? 'Org Admin'
        : node.approverRole === 'ROLE_ADMIN'
          ? 'Admin'
          : 'Any team member'
    return { badge: 'A', label: sys, iconClass: ROLE_COLOR_STYLES.emerald.iconBg }
  }

  const handleSave = async () => {
    if (!canEdit) return
    if (!flowName.trim()) {
      toast.error('Enter a flow name before saving.')
      setSelection('trigger')
      return
    }
    if (conditionOperator !== 'ALWAYS' && !conditionValue.trim()) {
      toast.error('Enter a threshold value or switch to Every submission.')
      setSelection('trigger')
      return
    }
    for (const node of nodes) {
      if (!node.stepName.trim()) {
        toast.error('Every step needs a name.')
        setSelection(node.uid)
        return
      }
      if (node.approverType === 'ORG_ROLE' && !node.approverOrgRoleId) {
        toast.error(`Select a role for "${node.stepName}".`)
        setSelection(node.uid)
        return
      }
      if (node.approverType === 'USER' && !node.approverUserId) {
        toast.error(`Select a person for "${node.stepName}".`)
        setSelection(node.uid)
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
      const saved =
        typeof selectedRuleId === 'number'
          ? await orgConfigService.updateApprovalRule(selectedRuleId, payload, organizationId)
          : await orgConfigService.createApprovalRule(payload, organizationId)
      toast.success(typeof selectedRuleId === 'number' ? `Saved "${saved.name}"` : `Created "${saved.name}"`)
      await onSaved()
      loadRule(saved)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save flow.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (typeof selectedRuleId !== 'number' || !canEdit) return
    try {
      await orgConfigService.deleteApprovalRule(selectedRuleId, organizationId)
      toast.success('Flow deleted')
      await onSaved()
      startNewFlow()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete flow.')
    }
  }

  const docMeta = getEntityMeta(entityType)
  const triggerSubtitle =
    conditionOperator === 'ALWAYS'
      ? 'Every submission'
      : `${OPERATOR_LABELS[conditionOperator] || conditionOperator} ${conditionValue || '…'}`

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline/70 pb-4">
        <div className="min-w-0">
          <h2 className="text-[17px] font-medium tracking-[-0.015em] text-ink">
            Approval rules
          </h2>
          <p className="mt-1 text-[13px] text-ink-subtle">
            Select a card in the flow to configure its condition or approver.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => setActive((v) => !v)}
            className="inline-flex h-8 items-center gap-2 rounded-md border border-hairline bg-surface-1 px-2.5 text-[12.5px] font-normal text-ink hover:border-hairline-strong transition-colors cursor-pointer disabled:opacity-50"
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                active ? 'bg-success' : 'bg-ink-tertiary'
              )}
            />
            <span>{active ? 'Active' : 'Paused'}</span>
          </button>

          {typeof selectedRuleId === 'number' && canEdit && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => void handleDelete()}
            >
              Delete
            </Button>
          )}

          {canEdit && (
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => void handleSave()}
              isLoading={isSaving}
            >
              <Save className="h-3.5 w-3.5" />
              {typeof selectedRuleId === 'number' ? 'Save flow' : 'Create flow'}
            </Button>
          )}
        </div>
      </div>

      {/* Saved Flows Switcher */}
      <div className="flex flex-wrap items-center gap-1.5">
        {rules.map((r) => {
          const isSelected = selectedRuleId === r.id
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => loadRule(r)}
              className={cn(
                'inline-flex h-8 items-center gap-2 rounded-md border px-3 text-[12.5px] transition-colors cursor-pointer',
                isSelected
                  ? 'border-hairline-strong bg-surface-2 font-medium text-ink'
                  : 'border-hairline bg-surface-1 font-normal text-ink-subtle hover:border-hairline-strong hover:text-ink'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  r.active ? 'bg-success' : 'bg-ink-tertiary'
                )}
              />
              <span>{r.name}</span>
              <span className="text-[11px] text-ink-tertiary">
                {getEntityMeta(r.entityType).shortLabel}
              </span>
            </button>
          )
        })}
        {canEdit && (
          <Button type="button" size="sm" variant="ghost" onClick={startNewFlow}>
            <Plus className="h-3.5 w-3.5" />
            New flow
          </Button>
        )}
      </div>

      {/* Mercury Split Studio: Hugs content naturally, becomes scrollable only as steps/approvers grow */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_308px] gap-0 items-stretch rounded-lg border border-hairline bg-surface-1 overflow-hidden min-w-0">
        {/* LEFT: Vertical Flow Canvas (vertical = steps, horizontal = co-approvers) */}
        <div
          className="min-w-0 max-h-[calc(100vh-250px)] overflow-auto py-8 px-5 bg-[#fbfcfd] flex flex-col"
          style={{
            backgroundImage:
              'radial-gradient(color-mix(in srgb, var(--hairline-strong) 42%, transparent) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        >
          <div className="mx-auto my-auto flex w-max min-w-full flex-col items-center px-8">
          {/* Start Trigger Card */}
          <button
            type="button"
            onClick={() => setSelection('trigger')}
            className={cn(
              'w-[320px] shrink-0 rounded-xl border bg-surface-1 px-4 py-3 text-left transition-all cursor-pointer',
              selection === 'trigger'
                ? 'border-primary ring-2 ring-primary/15'
                : 'border-hairline hover:border-hairline-strong'
            )}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-primary-soft text-primary">
                <Zap className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-medium text-ink">
                  {docMeta.label} submitted
                </p>
                <p className="truncate text-[12px] text-ink-tertiary mt-0.5">
                  {triggerSubtitle}
                </p>
              </div>
            </div>
          </button>

          {/* Stages (Vertical = Sequential Steps, Horizontal = Co-approvers) */}
          {stages.map((stage, stageIdx) => {
            const isParallel = stage.items.length > 1
            return (
              <div key={stage.stageOrder} className="flex flex-col items-center">
                {/* Vertical connector + Insert step */}
                <div className="relative flex flex-col items-center h-8 justify-center hover:z-30 focus-within:z-30">
                  <div className="h-full w-px bg-hairline-strong" />
                  {canEdit && stageIdx === 0 && (
                    <button
                      type="button"
                      aria-label="Insert step before Step 1"
                      onClick={() => addStepAfter(0)}
                      className="group/btn absolute flex h-5 w-5 items-center justify-center rounded-full border border-hairline-strong bg-surface-1 text-ink-tertiary hover:border-primary hover:text-primary transition-colors cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <ActionTooltip label="Insert step before Step 1" align="center" />
                    </button>
                  )}
                </div>

                {/* Stage Group */}
                <div className="group/stage relative flex flex-col items-center hover:z-30 focus-within:z-30">
                  {/* Centered Stage Bar — label + inline Add approver + Delete step (never clipped) */}
                  <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-hairline/80 bg-surface-1 px-2.5 py-1 text-[11px] whitespace-nowrap shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    <span className="font-medium text-ink">Step {stageIdx + 1}</span>
                    {isParallel && (
                      <span className="text-ink-tertiary">
                        · Any 1 of {stage.items.length}
                      </span>
                    )}
                    {canEdit && (
                      <>
                        <span className="mx-0.5 h-3 w-px bg-hairline" aria-hidden />
                        <button
                          type="button"
                          onClick={() => addCoApprover(stage.stageOrder)}
                          aria-label={`Add approver to Step ${stageIdx + 1}`}
                          className="group/btn relative inline-flex items-center gap-0.5 rounded-sm px-1 py-0.5 text-ink-subtle hover:bg-surface-2 hover:text-primary transition-colors cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add approver</span>
                          <ActionTooltip label="Any one approver in this step can approve" align="center" />
                        </button>
                      </>
                    )}
                    {canEdit && stages.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeStage(stage.stageOrder)}
                        aria-label={`Delete Step ${stageIdx + 1}`}
                        className="group/btn relative inline-flex h-5 w-5 items-center justify-center rounded-sm text-ink-tertiary hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <ActionTooltip label={`Delete Step ${stageIdx + 1}`} tone="destructive" align="center" />
                      </button>
                    )}
                  </div>

                  {/* Horizontal approvers row — strictly centered on spine */}
                  <div className="flex items-stretch justify-center gap-3">
                    {stage.items.map((node, nodeIdx) => {
                      const selected = selection === node.uid
                      const vis = resolveVisuals(node)
                      const isFirst = nodeIdx === 0
                      const isLast = nodeIdx === stage.items.length - 1
                      return (
                        <div key={node.uid} className="group/card relative flex flex-col items-center">
                          {/* Top horizontal fork rail for co-approvers */}
                          {isParallel && (
                            <div className="relative w-full h-3">
                              <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-hairline-strong" />
                              <div
                                className={cn(
                                  'absolute top-0 h-px bg-hairline-strong',
                                  isFirst && 'left-1/2 -right-3',
                                  isLast && '-left-3 right-1/2',
                                  !isFirst && !isLast && '-left-3 -right-3'
                                )}
                              />
                            </div>
                          )}

                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setSelection(node.uid)}
                              className={cn(
                                'w-[300px] shrink-0 rounded-xl border bg-surface-1 px-3.5 py-3 text-left transition-all cursor-pointer',
                                canEdit && nodes.length > 1 && 'pr-8',
                                selected
                                  ? 'border-primary ring-2 ring-primary/15'
                                  : 'border-hairline hover:border-hairline-strong'
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className={cn(
                                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-[11.5px] font-medium',
                                    vis.iconClass
                                  )}
                                >
                                  {node.approverType === 'USER' ? (
                                    <UserIcon className="h-3.5 w-3.5" />
                                  ) : (
                                    vis.badge
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-medium text-ink leading-tight">
                                    {node.stepName || 'Untitled step'}
                                  </p>
                                  <p className="truncate text-[11.5px] text-ink-tertiary mt-0.5">
                                    {vis.label}
                                  </p>
                                </div>
                              </div>
                            </button>

                            {canEdit && nodes.length > 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  removeNode(node.uid)
                                }}
                                aria-label={`Remove ${node.stepName || 'approver'}`}
                                className="group/btn absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-sm text-ink-tertiary opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 hover:bg-destructive-soft hover:text-destructive transition-all cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                                <ActionTooltip label="Remove approver" tone="destructive" />
                              </button>
                            )}
                          </div>

                          {/* Bottom horizontal join rail for co-approvers */}
                          {isParallel && (
                            <div className="relative w-full h-3">
                              <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-hairline-strong" />
                              <div
                                className={cn(
                                  'absolute bottom-0 h-px bg-hairline-strong',
                                  isFirst && 'left-1/2 -right-3',
                                  isLast && '-left-3 right-1/2',
                                  !isFirst && !isLast && '-left-3 -right-3'
                                )}
                              />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Vertical connector after stage + Add next step */}
                <div className="relative flex flex-col items-center h-9 justify-center hover:z-30 focus-within:z-30">
                  <div className="h-full w-px bg-hairline-strong" />
                  {canEdit && (
                    <button
                      type="button"
                      aria-label="Add next step"
                      onClick={() => addStepAfter(stage.stageOrder)}
                      className="group/btn absolute flex h-5 w-5 items-center justify-center rounded-full border border-hairline-strong bg-surface-1 text-ink-tertiary hover:border-primary hover:text-primary transition-colors cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <ActionTooltip label="Add next step" align="center" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}

          {/* Completion Card */}
          <div className="w-[320px] shrink-0 rounded-xl border border-hairline bg-surface-1 px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-success-soft text-success">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-medium text-ink">Approved</p>
                <p className="truncate text-[12px] text-ink-tertiary mt-0.5">
                  {docMeta.finishLabel}
                </p>
              </div>
            </div>
          </div>
          </div>
        </div>

        {/* RIGHT: Clean Mercury Inspector — hugs height initially, scrolls if needed */}
        <aside className="xl:border-l border-t xl:border-t-0 border-hairline bg-surface-1 p-5 space-y-5 xl:max-h-[calc(100vh-250px)] overflow-y-auto min-w-0">
          {selection === 'trigger' ? (
            <>
              <div className="border-b border-hairline/70 pb-4">
                <p className="text-[11.5px] font-normal text-ink-tertiary">Start rule</p>
                <h3 className="mt-0.5 text-[15px] font-medium text-ink">
                  Trigger condition
                </h3>
              </div>

              <div className="space-y-4">
                <Input
                  label="Flow name"
                  placeholder="e.g. Purchase Order approval"
                  value={flowName}
                  onChange={(e) => setFlowName(e.target.value)}
                  disabled={!canEdit}
                />

                <Select
                  label="Document"
                  value={entityType}
                  searchable={false}
                  options={ENTITY_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label }))}
                  onChange={(val) => setEntityType(val as ApprovalEntityType)}
                  disabled={!canEdit}
                />

                <Select
                  label="When to run"
                  value={conditionOperator}
                  searchable={false}
                  options={[
                    { value: 'ALWAYS', label: 'Every submission' },
                    { value: 'GT', label: 'Amount greater than (>)' },
                    { value: 'GTE', label: 'Amount at least (≥)' },
                    { value: 'LT', label: 'Amount less than (<)' },
                    { value: 'EQ', label: 'Field equals (=)' },
                  ]}
                  onChange={setConditionOperator}
                  disabled={!canEdit}
                />

                {conditionOperator !== 'ALWAYS' && (
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Field"
                      value={conditionField}
                      placeholder="totalAmount"
                      onChange={(e) => setConditionField(e.target.value)}
                      disabled={!canEdit}
                    />
                    <Input
                      label="Threshold"
                      value={conditionValue}
                      placeholder="50000"
                      onChange={(e) => setConditionValue(e.target.value)}
                      disabled={!canEdit}
                    />
                  </div>
                )}
              </div>
            </>
          ) : selectedNode ? (
            <>
              <div className="flex items-start justify-between gap-2 border-b border-hairline/70 pb-4">
                <div className="min-w-0">
                  <p className="text-[11.5px] font-normal text-ink-tertiary">
                    Step {stages.findIndex((s) => s.stageOrder === selectedNode.stepOrder) + 1}
                  </p>
                  <h3 className="mt-0.5 truncate text-[15px] font-medium text-ink">
                    {selectedNode.stepName || 'Untitled step'}
                  </h3>
                </div>
                {canEdit && nodes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeNode(selectedNode.uid)}
                    aria-label="Remove approver"
                    className="group/btn relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-tertiary hover:bg-destructive-soft hover:text-destructive transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    <ActionTooltip label="Remove approver" tone="destructive" />
                  </button>
                )}
              </div>

              <div className="space-y-4">
                <Input
                  label="Step name"
                  placeholder="e.g. Manager review"
                  value={selectedNode.stepName}
                  onChange={(e) => updateSelectedNode({ stepName: e.target.value })}
                  disabled={!canEdit}
                />

                <div>
                  <span className="mb-1.5 block text-[12px] font-normal leading-none text-ink-subtle">
                    Approver type
                  </span>
                  <div className="grid grid-cols-3 rounded-md bg-surface-2/80 p-[3px] gap-0.5">
                    {(
                      [
                        { id: 'ORG_ROLE', label: 'Role' },
                        { id: 'USER', label: 'Person' },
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
                            'h-8 rounded-sm px-2 text-[12.5px] transition-all cursor-pointer',
                            activeMode
                              ? 'bg-surface-1 font-medium text-ink shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                              : 'font-normal text-ink-subtle hover:text-ink'
                          )}
                        >
                          {mode.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {selectedNode.approverType === 'ORG_ROLE' && (
                  <Select
                    label="Company role"
                    placeholder="Select role..."
                    value={selectedNode.approverOrgRoleId ? String(selectedNode.approverOrgRoleId) : ''}
                    options={[
                      { value: '', label: 'Select role...' },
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
                    label="Team member"
                    placeholder="Select person..."
                    value={selectedNode.approverUserId ? String(selectedNode.approverUserId) : ''}
                    options={[
                      { value: '', label: 'Select person...' },
                      ...users.map((u) => ({
                        value: String(u.id),
                        label: u.fullName,
                        meta: u.orgRoleName || u.email,
                      })),
                    ]}
                    onChange={(val) =>
                      updateSelectedNode({ approverUserId: val ? Number(val) : null })
                    }
                    disabled={!canEdit}
                  />
                )}

                {selectedNode.approverType === 'ROLE' && (
                  <Select
                    label="System role"
                    searchable={false}
                    value={selectedNode.approverRole || 'ROLE_ORG_ADMIN'}
                    options={[
                      { value: 'ROLE_ORG_ADMIN', label: 'Org Admin' },
                      { value: 'ROLE_USER', label: 'Any team member' },
                    ]}
                    onChange={(val) => updateSelectedNode({ approverRole: val })}
                    disabled={!canEdit}
                  />
                )}

                <Select
                  label="Order"
                  searchable={false}
                  value={String(selectedNode.stepOrder)}
                  options={[
                    ...stages.map((st, idx) => ({
                      value: String(st.stageOrder),
                      label:
                        st.items.length > 1
                          ? `Step ${idx + 1} (any 1 of ${st.items.length})`
                          : `Step ${idx + 1}`,
                    })),
                    {
                      value: String((stages[stages.length - 1]?.stageOrder || 0) + 1),
                      label: `New step ${stages.length + 1}`,
                    },
                  ]}
                  onChange={(val) => updateSelectedNode({ stepOrder: Number(val) })}
                  disabled={!canEdit}
                />

                {selectedNode.approverType === 'ORG_ROLE' && roles.length === 0 && onOpenTeamTab && (
                  <p className="text-[12px] text-ink-subtle">
                    No roles configured yet.{' '}
                    <button
                      type="button"
                      onClick={onOpenTeamTab}
                      className="text-primary hover:underline font-medium cursor-pointer"
                    >
                      Create roles
                    </button>
                  </p>
                )}
              </div>
            </>
          ) : null}

          <div className="border-t border-hairline/70 pt-4 flex items-center justify-between text-[12px] text-ink-tertiary">
            <span>
              {stages.length} step{stages.length === 1 ? '' : 's'} · {nodes.length} approver
              {nodes.length === 1 ? '' : 's'}
            </span>
            {typeof selectedRuleId !== 'number' && (
              <Badge variant="neutral" size="sm">Unsaved</Badge>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
