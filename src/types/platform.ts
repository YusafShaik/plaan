export interface OrganizationItem {
  id: number
  name: string
  slug: string
  country: string | null
  baseCurrency: string | null
  timeZone: string | null
  active: boolean
  adminName: string
  adminEmail: string
  createdAt: string
}

export interface CreateOrganizationPayload {
  organizationName: string
  country: string
  baseCurrency: string
  timeZone: string
  adminFullName: string
  adminEmail: string
  flowPreset?: string
  allowOrgAdminCustomization?: boolean
}

export type SalesInquiryStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CONVERTED' | 'CLOSED'

export interface SalesInquiryItem {
  id: number
  fullName: string
  workEmail: string
  company: string
  phone: string | null
  workflow: string | null
  teamSize: string | null
  notes: string | null
  status: SalesInquiryStatus
  ownerName: string | null
  internalNotes: string | null
  contactedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateSalesInquiryPayload {
  fullName: string
  workEmail: string
  company: string
  phone?: string
  workflow?: string
  teamSize?: string
  notes?: string
}

export interface UpdateSalesInquiryPayload {
  status?: SalesInquiryStatus
  ownerName?: string
  internalNotes?: string
}
