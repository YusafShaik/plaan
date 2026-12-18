import { apiClient } from '../lib/api'

export type ProjectStatus = 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED'
export type WbsStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
export type ProjectDocumentType = 'SALES_ORDER' | 'PURCHASE_ORDER' | 'PRODUCTION_ORDER' | 'EXPENSE'

export interface EngineeringProject {
  id: number
  projectCode: string
  projectName: string
  customerId: number
  customerName: string
  contractValue: number
  status: ProjectStatus
  startDate: string
  targetEndDate: string | null
  managerName: string | null
  notes: string | null
  totalBudgetCost: number
  committedPoSpend: number
  actualMoCost: number
  actualExpenseCost: number
  billedToDate: number
  projectedMarginPercent: number
  wbsTasks: WbsTask[]
  milestones: ProjectMilestone[]
  linkedOrders: ProjectDocument[]
}

interface WbsTask {
  id: number
  wbsCode: string
  title: string
  rolledUpBudgetCost: number
  committedCost: number
  actualCost: number
  status: WbsStatus
  depth: number
}

interface ProjectMilestone {
  id: number
  title: string
  wbsCode: string | null
  dueDate: string | null
  billingAmount: number
  status: 'PLANNED' | 'READY_TO_BILL' | 'BILLED'
  salesInvoiceNumber: string | null
}

interface ProjectDocument {
  orderType: ProjectDocumentType | 'SALES_INVOICE'
  orderId: number
  orderNumber: string
  wbsCode: string | null
  partnerOrProduct: string | null
  status: string
  amountOrCost: number
}

function write<T>(path: string, method: 'POST' | 'PATCH', payload?: object) {
  return apiClient<T>(path, { method, body: payload ? JSON.stringify(payload) : undefined })
}

export const etoProjectService = {
  list: () => apiClient<EngineeringProject[]>('/projects'),
  get: (id: number) => apiClient<EngineeringProject>(`/projects/${id}`),
  create: (payload: {
    projectName: string; projectCode?: string; customerId: number; contractValue: number
    startDate?: string; targetEndDate?: string; managerName?: string; notes?: string
  }) => write<EngineeringProject>('/projects', 'POST', payload),
  setStatus: (id: number, status: ProjectStatus) =>
    write<EngineeringProject>(`/projects/${id}/status?status=${status}`, 'PATCH'),
  addTask: (id: number, payload: {
    wbsCode: string; title: string; parentTaskId?: number; budgetedCost: number
    plannedStartDate?: string; plannedEndDate?: string
  }) => write<EngineeringProject>(`/projects/${id}/wbs`, 'POST', payload),
  setTaskStatus: (id: number, taskId: number, status: WbsStatus) =>
    write<EngineeringProject>(`/projects/${id}/wbs/${taskId}/status?status=${status}`, 'PATCH'),
  addMilestone: (id: number, payload: {
    title: string; wbsTaskId?: number; billingPercent?: number; billingAmount?: number
    gstPercent?: number; sacCode?: string; dueDate?: string
  }) => write<EngineeringProject>(`/projects/${id}/milestones`, 'POST', payload),
  billMilestone: (id: number, milestoneId: number) =>
    write<{ invoiceNumber: string }>(`/projects/${id}/milestones/${milestoneId}/bill`, 'POST'),
  link: (id: number, orderType: ProjectDocumentType, orderId: number, wbsTaskId?: number) =>
    write<EngineeringProject>(`/projects/${id}/link`, 'POST', { orderType, orderId, wbsTaskId }),
}
