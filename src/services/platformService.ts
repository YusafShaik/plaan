import { apiClient } from '../lib/api'
import type {
  OrganizationItem,
  CreateOrganizationPayload,
  SalesInquiryItem,
  CreateSalesInquiryPayload,
  UpdateSalesInquiryPayload,
} from '../types/platform'

export const platformService = {
  getOrganizations: async (): Promise<OrganizationItem[]> => {
    return apiClient<OrganizationItem[]>('/platform/organizations')
  },

  createOrganization: async (
    payload: CreateOrganizationPayload
  ): Promise<OrganizationItem> => {
    return apiClient<OrganizationItem>('/platform/organizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateStatus: async (
    id: number,
    active: boolean
  ): Promise<OrganizationItem> => {
    return apiClient<OrganizationItem>(`/platform/organizations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    })
  },

  submitSalesInquiry: async (
    payload: CreateSalesInquiryPayload
  ): Promise<void> => {
    const response = await apiClient<{ success: boolean } | null>('/public/sales-inquiries', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    if (response?.success !== true) {
      throw new Error('The server could not confirm your inquiry. Please try again.')
    }
  },

  getSalesInquiries: async (): Promise<SalesInquiryItem[]> => {
    return apiClient<SalesInquiryItem[]>('/platform/sales-inquiries')
  },

  updateSalesInquiry: async (
    id: number,
    payload: UpdateSalesInquiryPayload
  ): Promise<SalesInquiryItem> => {
    return apiClient<SalesInquiryItem>(`/platform/sales-inquiries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  },
}
