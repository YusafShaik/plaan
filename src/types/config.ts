export type FlowPreset =
  | 'FULL_MANUFACTURING'
  | 'AGRI_DISTRIBUTOR'
  | 'RETAIL_GROCERY'
  | 'CUSTOM'

export type ModuleKey =
  | 'DASHBOARD'
  | 'MASTER_DATA'
  | 'CRM'
  | 'PROCUREMENT'
  | 'INVENTORY'
  | 'MANUFACTURING'
  | 'QUALITY'
  | 'SALES'
  | 'DISPATCH'
  | 'FINANCE'
  | 'MAINTENANCE'
  | 'REPORTS'

export interface FlowPolicies {
  incomingQcRequired: boolean
  finishedGoodsQcRequired: boolean
  dispatchRequired: boolean
  creditCheckMode: 'NONE' | 'WARN' | 'BLOCK'
  lotTracking?: 'NONE' | 'OPTIONAL' | 'REQUIRED'
}

export type PdfStylePreset = 'MERCURY' | 'COMPACT' | 'CLASSIC'
export type PdfPageSize = 'A4' | 'LETTER'
export type PdfDensity = 'COMFORTABLE' | 'COMPACT'

export interface PdfTemplateConfig {
  stylePreset: PdfStylePreset
  accentColor: string
  pageSize: PdfPageSize
  density: PdfDensity
  customTitle?: string | null
  footerNote?: string | null
  showStatus: boolean
  showOrgMeta: boolean
  showHeroCallout: boolean
  showNotes: boolean
  showSignatures: boolean
}

export interface WorkspaceSettings {
  supplierCodePrefix: string
  warehouseCodePrefix: string
  taxEnabled: boolean
  gstin?: string | null
  defaultGstPercent?: number | null
  pdfTemplates?: Record<string, PdfTemplateConfig>
}

export interface OrgConfig {
  organizationId: number
  organizationName: string
  flowPreset: FlowPreset | string
  allowOrgAdminCustomization: boolean
  enabledModules: string[]
  flowPolicies: FlowPolicies
  flowGraph: Record<string, unknown>
  workspaceSettings?: WorkspaceSettings
}

export interface UpdateOrgConfigPayload {
  flowPreset?: string
  allowOrgAdminCustomization?: boolean
  enabledModules?: string[]
  flowPolicies?: FlowPolicies
  flowGraph?: Record<string, unknown>
  workspaceSettings?: WorkspaceSettings
}

export type ApprovalEntityType =
  | 'PURCHASE_ORDER'
  | 'SALES_ORDER'
  | 'ITEM'
  | 'EXPENSE'
  | 'GOODS_RECEIPT'
  | 'LEAD'
  | 'PURCHASE_REQUISITION'

export interface ApprovalStepDefinition {
  stepOrder: number
  stepName: string
  approverType: 'ORG_ROLE' | 'ROLE' | 'USER'
  approverRole?: string | null
  approverUserId?: number | null
  approverOrgRoleId?: number | null
  approverOrgRoleName?: string | null
}

export interface ApprovalRule {
  id: number
  entityType: ApprovalEntityType
  name: string
  conditionField?: string | null
  conditionOperator: string
  conditionValue?: string | null
  active: boolean
  priority: number
  steps: ApprovalStepDefinition[]
}

export interface SaveApprovalRulePayload {
  entityType: ApprovalEntityType
  name: string
  conditionField?: string
  conditionOperator: string
  conditionValue?: string
  active?: boolean
  priority?: number
  steps: Array<{
    stepOrder?: number
    stepName: string
    approverType: 'ORG_ROLE' | 'ROLE' | 'USER'
    approverRole?: string
    approverUserId?: number
    approverOrgRoleId?: number
    approverOrgRoleName?: string
  }>
}

export interface ApproverPerson {
  id: number
  fullName: string
  email?: string | null
}

export interface ApprovalStep {
  id: number
  stepOrder: number
  stepName: string
  approverType: string
  approverRole?: string
  approverUserId?: number
  approverOrgRoleId?: number
  approverOrgRoleName?: string
  status: 'WAITING' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SKIPPED'
  actedById?: number
  actedByName?: string
  actedAt?: string
  comments?: string
  approvers?: ApproverPerson[]
}

export interface OrgRole {
  id: number
  name: string
  description?: string | null
  color: 'brand' | 'emerald' | 'amber' | 'sky' | 'rose' | string
  allowedModules: string[]
  permissions?: string[]
  active: boolean
  memberCount: number
}

export interface SaveOrgRolePayload {
  name: string
  description?: string
  color?: string
  allowedModules: string[]
  permissions?: string[]
  active?: boolean
}

export interface OrgUser {
  id: number
  fullName: string
  email: string
  role: string
  orgRoleId?: number | null
  orgRoleName?: string | null
  orgRoleColor?: string | null
  allowedModules?: string[] | null
  permissions?: string[]
  active: boolean
  createdAt?: string
}

export interface AuditEventRecord {
  id: number
  actorUserId?: number | null
  actorEmail?: string | null
  module: string
  entityType: string
  entityId?: number | null
  entityCode?: string | null
  action: string
  summary?: string | null
  beforeJson?: Record<string, unknown> | null
  afterJson?: Record<string, unknown> | null
  createdAt: string
}

export interface SaveOrgUserPayload {
  fullName: string
  email: string
  password?: string
  role?: string
  orgRoleId?: number | null
  active?: boolean
}

export interface ApprovalRequest {
  id: number
  entityType: ApprovalEntityType
  entityId: number
  entityCode: string
  summary?: string
  amount?: number
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
  currentStepOrder: number
  requestedById?: number
  requestedByName?: string
  resolvedAt?: string
  createdAt: string
  steps: ApprovalStep[]
}

export type CustomFieldEntityType =
  | 'ITEM'
  | 'CUSTOMER'
  | 'LEAD'
  | 'PURCHASE_ORDER'
  | 'SALES_ORDER'

export type CustomFieldType = 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'BOOLEAN'

export interface CustomFieldDefinition {
  id: number
  entityType: CustomFieldEntityType
  fieldKey: string
  label: string
  fieldType: CustomFieldType
  options: string[]
  required: boolean
  showInTable: boolean
  active: boolean
  displayOrder: number
}

export interface SaveCustomFieldPayload {
  entityType: CustomFieldEntityType
  fieldKey: string
  label: string
  fieldType: CustomFieldType
  options?: string[]
  required?: boolean
  showInTable?: boolean
  active?: boolean
  displayOrder?: number
}

export interface CustomMetricDefinition {
  id: number
  name: string
  module?: string
  entityType:
    | 'LEAD'
    | 'SALES_ORDER'
    | 'PURCHASE_ORDER'
    | 'SALES_INVOICE'
    | 'PURCHASE_INVOICE'
    | 'CUSTOMER'
    | 'ITEM'
    | 'PRODUCTION_ORDER'
  aggregation: 'COUNT' | 'SUM' | 'AVG'
  targetField?: string
  filterField?: string
  filterOperator?: string
  filterValue?: string
  format: 'NUMBER' | 'CURRENCY'
  active: boolean
}

export interface SaveCustomMetricPayload {
  name: string
  module?: string
  entityType: CustomMetricDefinition['entityType']
  aggregation: CustomMetricDefinition['aggregation']
  targetField?: string
  filterField?: string
  filterOperator?: string
  filterValue?: string
  format?: 'NUMBER' | 'CURRENCY'
  active?: boolean
}

export interface CustomMetricValue {
  id: number
  name: string
  module?: string
  entityType: string
  aggregation: string
  format: 'NUMBER' | 'CURRENCY'
  value: number
}

export interface CustomerCreditSummary {
  customerId: number
  customerCode: string
  customerName: string
  creditLimit?: number
  creditDays?: number
  interestRatePercent?: number
  graceDays?: number
  creditEnforcement?: string
  openOrderCommitment: number
  outstandingInvoiceAmount: number
  creditUsed: number
  availableCredit?: number
  accruedInterest: number
  overdueInvoiceCount: number
}

export interface UpdateCustomerCreditPayload {
  creditLimit?: number
  creditDays?: number
  interestRatePercent?: number
  graceDays?: number
  creditEnforcement?: string
}

export interface CustomerInterestCharge {
  id: number
  customerId: number
  customerCode: string
  customerName: string
  salesInvoiceId: number
  invoiceNumber: string
  asOfDate: string
  overdueDays: number
  principalAmount: number
  ratePercent: number
  interestAmount: number
  status: 'ACCRUED' | 'POSTED' | 'WAIVED'
  notes?: string
}
