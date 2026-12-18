import { apiClient } from '../lib/api'
import type {
  ApprovalEntityType,
  ApprovalRequest,
  ApprovalRule,
  ApplyIndustryPackResult,
  AuditEventRecord,
  CustomerCreditSummary,
  CustomerInterestCharge,
  CustomFieldDefinition,
  CustomMetricDefinition,
  CustomMetricValue,
  IndustryPackSummary,
  OrgConfig,
  OrgRole,
  OrgUser,
  SaveApprovalRulePayload,
  SaveCustomFieldPayload,
  SaveCustomMetricPayload,
  SaveOrgRolePayload,
  SaveOrgUserPayload,
  UpdateCustomerCreditPayload,
  UpdateOrgConfigPayload,
} from '../types/config'

const orgQuery = (orgId?: number) => (orgId !== undefined ? `?organizationId=${orgId}` : '')

export const orgConfigService = {
  getOwnConfig: async (): Promise<OrgConfig> => {
    return apiClient<OrgConfig>('/org/config')
  },

  updateOwnConfig: async (payload: UpdateOrgConfigPayload): Promise<OrgConfig> => {
    return apiClient<OrgConfig>('/org/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  getPlatformOrgConfig: async (orgId: number): Promise<OrgConfig> => {
    return apiClient<OrgConfig>(`/platform/organizations/${orgId}/config`)
  },

  updatePlatformOrgConfig: async (
    orgId: number,
    payload: UpdateOrgConfigPayload
  ): Promise<OrgConfig> => {
    return apiClient<OrgConfig>(`/platform/organizations/${orgId}/config`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  listIndustryPacks: async (): Promise<IndustryPackSummary[]> => {
    return apiClient<IndustryPackSummary[]>('/platform/organizations/industry-packs')
  },

  applyIndustryPack: async (
    orgId: number,
    packId: string
  ): Promise<ApplyIndustryPackResult> => {
    return apiClient<ApplyIndustryPackResult>(
      `/platform/organizations/${orgId}/industry-packs/${encodeURIComponent(packId)}/apply`,
      { method: 'POST' }
    )
  },

  getApprovalRules: async (orgId?: number): Promise<ApprovalRule[]> => {
    return apiClient<ApprovalRule[]>(`/approvals/rules${orgQuery(orgId)}`)
  },

  createApprovalRule: async (
    payload: SaveApprovalRulePayload,
    orgId?: number
  ): Promise<ApprovalRule> => {
    return apiClient<ApprovalRule>(`/approvals/rules${orgQuery(orgId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateApprovalRule: async (
    ruleId: number,
    payload: SaveApprovalRulePayload,
    orgId?: number
  ): Promise<ApprovalRule> => {
    return apiClient<ApprovalRule>(`/approvals/rules/${ruleId}${orgQuery(orgId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteApprovalRule: async (ruleId: number, orgId?: number): Promise<void> => {
    return apiClient<void>(`/approvals/rules/${ruleId}${orgQuery(orgId)}`, {
      method: 'DELETE',
    })
  },

  getApprovalInbox: async (): Promise<ApprovalRequest[]> => {
    return apiClient<ApprovalRequest[]>('/approvals/inbox')
  },

  getApprovalRequests: async (params?: {
    status?: string
    entityType?: ApprovalEntityType
  }): Promise<ApprovalRequest[]> => {
    const query = new URLSearchParams()
    if (params?.status) query.set('status', params.status)
    if (params?.entityType) query.set('entityType', params.entityType)
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient<ApprovalRequest[]>(`/approvals/requests${qs}`)
  },

  approveRequest: async (
    requestId: number,
    comments?: string,
    stepId?: number
  ): Promise<ApprovalRequest> => {
    return apiClient<ApprovalRequest>(`/approvals/requests/${requestId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ comments, stepId }),
    })
  },

  rejectRequest: async (
    requestId: number,
    comments?: string,
    stepId?: number
  ): Promise<ApprovalRequest> => {
    return apiClient<ApprovalRequest>(`/approvals/requests/${requestId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ comments, stepId }),
    })
  },

  getOrgRoles: async (orgId?: number): Promise<OrgRole[]> => {
    return apiClient<OrgRole[]>(`/org/roles${orgQuery(orgId)}`)
  },

  createOrgRole: async (payload: SaveOrgRolePayload, orgId?: number): Promise<OrgRole> => {
    return apiClient<OrgRole>(`/org/roles${orgQuery(orgId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateOrgRole: async (
    roleId: number,
    payload: SaveOrgRolePayload,
    orgId?: number
  ): Promise<OrgRole> => {
    return apiClient<OrgRole>(`/org/roles/${roleId}${orgQuery(orgId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteOrgRole: async (roleId: number, orgId?: number): Promise<void> => {
    return apiClient<void>(`/org/roles/${roleId}${orgQuery(orgId)}`, {
      method: 'DELETE',
    })
  },

  getOrgUsers: async (orgId?: number): Promise<OrgUser[]> => {
    return apiClient<OrgUser[]>(`/org/users${orgQuery(orgId)}`)
  },

  createOrgUser: async (payload: SaveOrgUserPayload, orgId?: number): Promise<OrgUser> => {
    return apiClient<OrgUser>(`/org/users${orgQuery(orgId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateOrgUser: async (
    userId: number,
    payload: SaveOrgUserPayload,
    orgId?: number
  ): Promise<OrgUser> => {
    return apiClient<OrgUser>(`/org/users/${userId}${orgQuery(orgId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  getCustomFields: async (
    entityType?: string,
    orgId?: number
  ): Promise<CustomFieldDefinition[]> => {
    const query = new URLSearchParams()
    if (entityType) query.set('entityType', entityType)
    if (orgId !== undefined) query.set('organizationId', String(orgId))
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient<CustomFieldDefinition[]>(`/org/custom-fields${qs}`)
  },

  createCustomField: async (
    payload: SaveCustomFieldPayload,
    orgId?: number
  ): Promise<CustomFieldDefinition> => {
    return apiClient<CustomFieldDefinition>(`/org/custom-fields${orgQuery(orgId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateCustomField: async (
    id: number,
    payload: SaveCustomFieldPayload,
    orgId?: number
  ): Promise<CustomFieldDefinition> => {
    return apiClient<CustomFieldDefinition>(`/org/custom-fields/${id}${orgQuery(orgId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteCustomField: async (id: number, orgId?: number): Promise<void> => {
    return apiClient<void>(`/org/custom-fields/${id}${orgQuery(orgId)}`, {
      method: 'DELETE',
    })
  },

  getCustomMetrics: async (orgId?: number): Promise<CustomMetricDefinition[]> => {
    return apiClient<CustomMetricDefinition[]>(`/org/custom-metrics${orgQuery(orgId)}`)
  },

  evaluateCustomMetrics: async (): Promise<CustomMetricValue[]> => {
    return apiClient<CustomMetricValue[]>('/org/custom-metrics/values')
  },

  createCustomMetric: async (
    payload: SaveCustomMetricPayload,
    orgId?: number
  ): Promise<CustomMetricDefinition> => {
    return apiClient<CustomMetricDefinition>(`/org/custom-metrics${orgQuery(orgId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateCustomMetric: async (
    id: number,
    payload: SaveCustomMetricPayload,
    orgId?: number
  ): Promise<CustomMetricDefinition> => {
    return apiClient<CustomMetricDefinition>(`/org/custom-metrics/${id}${orgQuery(orgId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteCustomMetric: async (id: number, orgId?: number): Promise<void> => {
    return apiClient<void>(`/org/custom-metrics/${id}${orgQuery(orgId)}`, {
      method: 'DELETE',
    })
  },

  getCustomerCreditSummaries: async (search?: string): Promise<CustomerCreditSummary[]> => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : ''
    return apiClient<CustomerCreditSummary[]>(`/finance/customer-credit${qs}`)
  },

  getCustomerCreditSummary: async (customerId: number): Promise<CustomerCreditSummary> => {
    return apiClient<CustomerCreditSummary>(`/finance/customer-credit/${customerId}`)
  },

  updateCustomerCredit: async (
    customerId: number,
    payload: UpdateCustomerCreditPayload
  ): Promise<CustomerCreditSummary> => {
    return apiClient<CustomerCreditSummary>(`/master-data/customers/${customerId}/credit-limit`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  },

  getInterestCharges: async (customerId?: number): Promise<CustomerInterestCharge[]> => {
    const qs = customerId !== undefined ? `?customerId=${customerId}` : ''
    return apiClient<CustomerInterestCharge[]>(`/finance/customer-credit/charges${qs}`)
  },

  calculateInterest: async (
    customerId: number,
    payload?: { asOfDate?: string; notes?: string }
  ): Promise<CustomerInterestCharge[]> => {
    return apiClient<CustomerInterestCharge[]>(
      `/finance/customer-credit/${customerId}/calculate-interest`,
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }
    )
  },

  waiveInterestCharge: async (chargeId: number): Promise<CustomerInterestCharge> => {
    return apiClient<CustomerInterestCharge>(
      `/finance/customer-credit/charges/${chargeId}/waive`,
      {
        method: 'POST',
      }
    )
  },

  getAuditLogs: async (params?: {
    module?: string
    entityType?: string
    actorUserId?: number
    fromDate?: string
    toDate?: string
    page?: number
    size?: number
  }): Promise<{
    content: AuditEventRecord[]
    page: number
    size: number
    totalElements: number
    totalPages: number
  }> => {
    const query = new URLSearchParams()
    if (params?.module) query.set('module', params.module)
    if (params?.entityType) query.set('entityType', params.entityType)
    if (params?.actorUserId != null) query.set('actorUserId', String(params.actorUserId))
    if (params?.fromDate) query.set('fromDate', params.fromDate)
    if (params?.toDate) query.set('toDate', params.toDate)
    if (params?.page != null) query.set('page', String(params.page))
    if (params?.size != null) query.set('size', String(params.size))
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient(`/org/audit-logs${qs}`)
  },
}
