import { apiClient } from '../lib/api'
import type { PageResponse } from '../types/masterData'
import type {
  ConvertLeadPayload,
  CreateLeadActivityPayload,
  Lead,
  LeadFilterParams,
  LeadOwner,
  LeadSummary,
  SaveLeadPayload,
  UpdateLeadStagePayload,
} from '../types/crm'

export const crmService = {
  getLeads: async (params: LeadFilterParams = {}): Promise<PageResponse<Lead>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.stage) query.set('stage', params.stage)
    if (params.ownerId !== undefined) query.set('ownerId', String(params.ownerId))
    if (params.followUpScope) query.set('followUpScope', params.followUpScope)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    if (params.sortBy) query.set('sortBy', params.sortBy)
    if (params.direction) query.set('direction', params.direction)

    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<Lead>>(`/crm/leads${qs}`)
  },

  getNextLeadCode: async (): Promise<{ nextCode: string }> => {
    return apiClient<{ nextCode: string }>('/crm/leads/next-code')
  },

  getSummary: async (ownerId?: number): Promise<LeadSummary> => {
    const qs = ownerId !== undefined ? `?ownerId=${ownerId}` : ''
    return apiClient<LeadSummary>(`/crm/leads/summary${qs}`)
  },

  getOwners: async (): Promise<LeadOwner[]> => {
    return apiClient<LeadOwner[]>('/crm/leads/owners')
  },

  getLeadById: async (id: number): Promise<Lead> => {
    return apiClient<Lead>(`/crm/leads/${id}`)
  },

  createLead: async (payload: SaveLeadPayload): Promise<Lead> => {
    return apiClient<Lead>('/crm/leads', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateLead: async (id: number, payload: SaveLeadPayload): Promise<Lead> => {
    return apiClient<Lead>(`/crm/leads/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  updateStage: async (id: number, payload: UpdateLeadStagePayload): Promise<Lead> => {
    return apiClient<Lead>(`/crm/leads/${id}/stage`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  },

  reopenLead: async (id: number): Promise<Lead> => {
    return apiClient<Lead>(`/crm/leads/${id}/reopen`, {
      method: 'POST',
    })
  },

  addActivity: async (id: number, payload: CreateLeadActivityPayload): Promise<Lead> => {
    return apiClient<Lead>(`/crm/leads/${id}/activities`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  convertLead: async (id: number, payload: ConvertLeadPayload): Promise<Lead> => {
    return apiClient<Lead>(`/crm/leads/${id}/convert`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },
}
