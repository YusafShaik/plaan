export type LeadStage =
  | 'NEW'
  | 'QUALIFIED'
  | 'PROPOSAL'
  | 'NEGOTIATION'
  | 'WON'
  | 'LOST'

export const LEAD_STAGE_BADGE: Record<
  LeadStage,
  { variant: 'neutral' | 'info' | 'brand' | 'warning' | 'success' | 'destructive'; label: string }
> = {
  NEW: { variant: 'neutral', label: 'New' },
  QUALIFIED: { variant: 'info', label: 'Qualified' },
  PROPOSAL: { variant: 'brand', label: 'Proposal' },
  NEGOTIATION: { variant: 'warning', label: 'Negotiation' },
  WON: { variant: 'success', label: 'Won' },
  LOST: { variant: 'destructive', label: 'Lost' },
}

export type LeadSource =
  | 'INBOUND'
  | 'OUTBOUND'
  | 'REFERRAL'
  | 'TRADE_SHOW'
  | 'WEBSITE'
  | 'PARTNER'
  | 'OTHER'

export type LeadActivityType =
  | 'CALL'
  | 'EMAIL'
  | 'MEETING'
  | 'QUOTE_SENT'
  | 'SAMPLE_SENT'
  | 'NOTE'
  | 'STAGE_CHANGE'

export interface LeadOwner {
  id: number
  email: string
  fullName: string
  role: string
  organizationId: number
}

export interface LeadItem {
  id: number
  itemId?: number
  itemCode?: string
  itemName?: string
  unitOfMeasure?: string
  itemDescription: string
  estimatedQuantity: number
  targetUnitPrice: number
}

export interface LeadActivity {
  id: number
  type: LeadActivityType
  summary: string
  nextFollowUpDate?: string
  createdById?: number
  createdByName?: string
  createdAt: string
}

export interface Lead {
  id: number
  leadCode: string
  companyName: string
  contactPerson?: string
  phone?: string
  email?: string
  taxId?: string
  billingAddress?: string
  shippingAddress?: string
  stage: LeadStage
  source?: LeadSource
  ownerId: number
  ownerName: string
  estimatedValue?: number
  currency: string
  expectedCloseDate?: string
  nextFollowUpDate?: string
  nextActionNote?: string
  notes?: string
  lostReason?: string
  lostNotes?: string
  convertedCustomerId?: number
  convertedCustomerCode?: string
  convertedCustomerName?: string
  convertedSalesOrderId?: number
  convertedSalesOrderNumber?: string
  convertedAt?: string
  itemsCount: number
  items: LeadItem[]
  activities: LeadActivity[]
  customFields?: Record<string, unknown>
  version?: number
  createdAt: string
  updatedAt: string
}

export interface LeadSummary {
  openLeads: number
  dueTodayOrOverdue: number
  overdueFollowUps: number
  openPipelineValue: number
}

export interface LeadFilterParams {
  search?: string
  stage?: LeadStage | ''
  ownerId?: number
  followUpScope?: 'ALL' | 'OPEN' | 'DUE_TODAY' | 'OVERDUE' | 'DUE_OR_OVERDUE'
  page?: number
  size?: number
  sortBy?: string
  direction?: 'asc' | 'desc'
}

export interface LeadItemPayload {
  id?: number
  itemId?: number
  itemDescription?: string
  estimatedQuantity: number
  targetUnitPrice?: number
}

export interface SaveLeadPayload {
  leadCode?: string
  companyName: string
  contactPerson?: string
  phone?: string
  email?: string
  taxId?: string
  billingAddress?: string
  shippingAddress?: string
  source?: LeadSource
  ownerId?: number
  estimatedValue?: number
  expectedCloseDate?: string
  nextFollowUpDate?: string
  nextActionNote?: string
  notes?: string
  items?: LeadItemPayload[]
  version?: number
  customFields?: Record<string, unknown>
}

export interface UpdateLeadStagePayload {
  stage: LeadStage
  lostReason?: string
  lostNotes?: string
  version?: number
}

export interface CreateLeadActivityPayload {
  type: LeadActivityType
  summary: string
  nextFollowUpDate?: string
  nextActionNote?: string
}

export interface ConvertLeadPayload {
  mode: 'CREATE_NEW' | 'LINK_EXISTING'
  existingCustomerId?: number
  customerName?: string
  contactPerson?: string
  phone?: string
  email?: string
  taxId?: string
  billingAddress?: string
  shippingAddress?: string
  createSalesOrder: boolean
  dispatchWarehouseId?: number
  orderDate?: string
  expectedDeliveryDate?: string
  salesOrderNotes?: string
  salesOrderItems?: Array<{
    itemId: number
    orderedQuantity: number
    unitPrice: number
  }>
  version?: number
}
