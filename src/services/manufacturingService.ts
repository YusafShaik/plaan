import { apiClient } from '../lib/api'
import { downloadPdf } from '../lib/export'
import type { PageResponse } from '../types/masterData'
import type {
  Bom,
  BomStatus,
  CreateBomPayload,
  UpdateBomPayload,
  NextBomCodeResponse,
  ProductionOrder,
  ProductionOrderStatus,
  CreateProductionOrderPayload,
  UpdateProductionOrderPayload,
  MaterialRequirementPreview,
  NextProductionOrderNumberResponse,
  ProductionOrderAvailability,
  MaterialIssue,
  MaterialIssueStatus,
  CreateMaterialIssuePayload,
  UpdateMaterialIssuePayload,
  NextMaterialIssueNumberResponse,
  MaterialConsumption,
  CreateMaterialConsumptionPayload,
  UpdateMaterialConsumptionPayload,
  NextMaterialConsumptionNumberResponse,
  MaterialReturn,
  CreateMaterialReturnPayload,
  UpdateMaterialReturnPayload,
  NextMaterialReturnNumberResponse,
  MaterialTransaction,
  ProductionReceipt,
  CreateProductionReceiptPayload,
  UpdateProductionReceiptPayload,
  NextProductionReceiptNumberResponse,
  CloseProductionOrderPayload,
  ProductionOrderClosureValidation,
  SubcontractOrder,
  CreateSubcontractOrderPayload,
  UpdateSubcontractOrderPayload,
  ReceiveSubcontractOrderPayload,
  VendorStockAgingRow,
  WorkCenter,
  WorkCenterLoadRow,
  CreateWorkCenterPayload,
  StartOperationPayload,
  CompleteOperationPayload,
  Routing,
  RoutingStatus,
  CreateRoutingPayload,
  UpdateRoutingPayload,
  CompleteProductionOrderPayload,
  JobCostingReportRow,
  MrpRun,
  MrpSuggestion,
  ConvertMrpPoLinePayload,
  ConvertMrpMoLinePayload,
  CloneBomRevisionPayload,
  BomDiffResponse,
  EcoStatus,
  EngineeringChangeOrder,
  CreateEcoPayload,
} from '../types/manufacturing'
import type { PurchaseOrder } from '../types/procurement'

export const manufacturingService = {
  // BOM APIs
  getBoms: async (params: {
    search?: string
    status?: BomStatus | ''
    page?: number
    size?: number
    sortBy?: string
    direction?: string
  } = {}): Promise<PageResponse<Bom>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    if (params.sortBy) query.set('sortBy', params.sortBy)
    if (params.direction) query.set('direction', params.direction)

    const queryString = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<Bom>>(`/manufacturing/boms${queryString}`)
  },

  getBomById: async (id: number): Promise<Bom> => {
    return apiClient<Bom>(`/manufacturing/boms/${id}`)
  },

  getNextBomCode: async (): Promise<NextBomCodeResponse> => {
    return apiClient<NextBomCodeResponse>('/manufacturing/boms/next-code')
  },

  getActiveBomForProduct: async (productId: number): Promise<Bom | null> => {
    return apiClient<Bom | null>(`/manufacturing/boms/active-for-product/${productId}`)
  },

  createBom: async (payload: CreateBomPayload): Promise<Bom> => {
    return apiClient<Bom>('/manufacturing/boms', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateBom: async (id: number, payload: UpdateBomPayload): Promise<Bom> => {
    return apiClient<Bom>(`/manufacturing/boms/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  activateBom: async (id: number): Promise<Bom> => {
    return apiClient<Bom>(`/manufacturing/boms/${id}/activate`, {
      method: 'POST',
    })
  },

  deactivateBom: async (id: number): Promise<Bom> => {
    return apiClient<Bom>(`/manufacturing/boms/${id}/deactivate`, {
      method: 'POST',
    })
  },

  deleteDraftBom: async (id: number): Promise<void> => {
    return apiClient<void>(`/manufacturing/boms/${id}`, {
      method: 'DELETE',
    })
  },

  // Production Order APIs
  getProductionOrders: async (params: {
    search?: string
    status?: ProductionOrderStatus | ''
    page?: number
    size?: number
    sortBy?: string
    direction?: string
  } = {}): Promise<PageResponse<ProductionOrder>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    if (params.sortBy) query.set('sortBy', params.sortBy)
    if (params.direction) query.set('direction', params.direction)

    const queryString = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<ProductionOrder>>(`/manufacturing/production-orders${queryString}`)
  },

  getProductionOrderById: async (id: number): Promise<ProductionOrder> => {
    return apiClient<ProductionOrder>(`/manufacturing/production-orders/${id}`)
  },

  getNextProductionOrderNumber: async (): Promise<NextProductionOrderNumberResponse> => {
    return apiClient<NextProductionOrderNumberResponse>('/manufacturing/production-orders/next-number')
  },

  previewRequirements: async (
    productId: number,
    productionQuantity: number
  ): Promise<MaterialRequirementPreview> => {
    const query = new URLSearchParams()
    query.set('productId', String(productId))
    query.set('productionQuantity', String(productionQuantity))
    return apiClient<MaterialRequirementPreview>(
      `/manufacturing/production-orders/preview-requirements?${query.toString()}`
    )
  },

  createProductionOrder: async (
    payload: CreateProductionOrderPayload
  ): Promise<ProductionOrder> => {
    return apiClient<ProductionOrder>('/manufacturing/production-orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateProductionOrder: async (
    id: number,
    payload: UpdateProductionOrderPayload
  ): Promise<ProductionOrder> => {
    return apiClient<ProductionOrder>(`/manufacturing/production-orders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  releaseProductionOrder: async (id: number): Promise<ProductionOrder> => {
    return apiClient<ProductionOrder>(`/manufacturing/production-orders/${id}/release`, {
      method: 'POST',
    })
  },

  cancelProductionOrder: async (id: number): Promise<ProductionOrder> => {
    return apiClient<ProductionOrder>(`/manufacturing/production-orders/${id}/cancel`, {
      method: 'POST',
    })
  },

  deleteDraftProductionOrder: async (id: number): Promise<void> => {
    return apiClient<void>(`/manufacturing/production-orders/${id}`, {
      method: 'DELETE',
    })
  },

  getMaterialAvailability: async (id: number): Promise<ProductionOrderAvailability> => {
    return apiClient<ProductionOrderAvailability>(`/manufacturing/production-orders/${id}/availability`)
  },

  downloadProductionOrderPdf: async (id: number, orderNumber: string): Promise<void> => {
    return downloadPdf(
      `/manufacturing/production-orders/${id}/pdf`,
      orderNumber || `job-traveler-${id}`,
      'Failed to download job traveler PDF.'
    )
  },

  // Material Issue APIs
  getMaterialIssues: async (params: {
    productionOrderId?: number
    status?: MaterialIssueStatus | ''
    page?: number
    size?: number
    sortBy?: string
    direction?: string
  } = {}): Promise<PageResponse<MaterialIssue>> => {
    const query = new URLSearchParams()
    if (params.productionOrderId) query.set('productionOrderId', String(params.productionOrderId))
    if (params.status) query.set('status', params.status)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    if (params.sortBy) query.set('sortBy', params.sortBy)
    if (params.direction) query.set('direction', params.direction)

    const queryString = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<MaterialIssue>>(`/manufacturing/material-issues${queryString}`)
  },

  getMaterialIssueById: async (id: number): Promise<MaterialIssue> => {
    return apiClient<MaterialIssue>(`/manufacturing/material-issues/${id}`)
  },

  getNextMaterialIssueNumber: async (): Promise<NextMaterialIssueNumberResponse> => {
    return apiClient<NextMaterialIssueNumberResponse>('/manufacturing/material-issues/next-number')
  },

  getMaterialIssuesByProductionOrder: async (productionOrderId: number): Promise<MaterialIssue[]> => {
    return apiClient<MaterialIssue[]>(`/manufacturing/material-issues/by-production-order/${productionOrderId}`)
  },

  createMaterialIssue: async (payload: CreateMaterialIssuePayload): Promise<MaterialIssue> => {
    return apiClient<MaterialIssue>('/manufacturing/material-issues', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateMaterialIssue: async (id: number, payload: UpdateMaterialIssuePayload): Promise<MaterialIssue> => {
    return apiClient<MaterialIssue>(`/manufacturing/material-issues/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  postMaterialIssue: async (id: number): Promise<MaterialIssue> => {
    return apiClient<MaterialIssue>(`/manufacturing/material-issues/${id}/post`, {
      method: 'POST',
    })
  },

  deleteDraftMaterialIssue: async (id: number): Promise<void> => {
    return apiClient<void>(`/manufacturing/material-issues/${id}`, {
      method: 'DELETE',
    })
  },

  // Material Consumption APIs
  getNextMaterialConsumptionNumber: async (): Promise<NextMaterialConsumptionNumberResponse> => {
    return apiClient<NextMaterialConsumptionNumberResponse>('/manufacturing/material-consumptions/next-number')
  },

  getMaterialConsumptionsByProductionOrder: async (productionOrderId: number): Promise<MaterialConsumption[]> => {
    return apiClient<MaterialConsumption[]>(`/manufacturing/material-consumptions/by-production-order/${productionOrderId}`)
  },

  getMaterialConsumptionById: async (id: number): Promise<MaterialConsumption> => {
    return apiClient<MaterialConsumption>(`/manufacturing/material-consumptions/${id}`)
  },

  createMaterialConsumption: async (payload: CreateMaterialConsumptionPayload): Promise<MaterialConsumption> => {
    return apiClient<MaterialConsumption>('/manufacturing/material-consumptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateMaterialConsumption: async (id: number, payload: UpdateMaterialConsumptionPayload): Promise<MaterialConsumption> => {
    return apiClient<MaterialConsumption>(`/manufacturing/material-consumptions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  postMaterialConsumption: async (id: number): Promise<MaterialConsumption> => {
    return apiClient<MaterialConsumption>(`/manufacturing/material-consumptions/${id}/post`, {
      method: 'POST',
    })
  },

  deleteDraftMaterialConsumption: async (id: number): Promise<void> => {
    return apiClient<void>(`/manufacturing/material-consumptions/${id}`, {
      method: 'DELETE',
    })
  },

  // Material Return APIs
  getNextMaterialReturnNumber: async (): Promise<NextMaterialReturnNumberResponse> => {
    return apiClient<NextMaterialReturnNumberResponse>('/manufacturing/material-returns/next-number')
  },

  getMaterialReturnsByProductionOrder: async (productionOrderId: number): Promise<MaterialReturn[]> => {
    return apiClient<MaterialReturn[]>(`/manufacturing/material-returns/by-production-order/${productionOrderId}`)
  },

  getMaterialReturnById: async (id: number): Promise<MaterialReturn> => {
    return apiClient<MaterialReturn>(`/manufacturing/material-returns/${id}`)
  },

  createMaterialReturn: async (payload: CreateMaterialReturnPayload): Promise<MaterialReturn> => {
    return apiClient<MaterialReturn>('/manufacturing/material-returns', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateMaterialReturn: async (id: number, payload: UpdateMaterialReturnPayload): Promise<MaterialReturn> => {
    return apiClient<MaterialReturn>(`/manufacturing/material-returns/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  postMaterialReturn: async (id: number): Promise<MaterialReturn> => {
    return apiClient<MaterialReturn>(`/manufacturing/material-returns/${id}/post`, {
      method: 'POST',
    })
  },

  deleteDraftMaterialReturn: async (id: number): Promise<void> => {
    return apiClient<void>(`/manufacturing/material-returns/${id}`, {
      method: 'DELETE',
    })
  },

  // Unified Material Transactions
  getMaterialTransactions: async (productionOrderId: number): Promise<MaterialTransaction[]> => {
    return apiClient<MaterialTransaction[]>(`/manufacturing/production-orders/${productionOrderId}/transactions`)
  },

  // Production Receipt APIs
  getNextProductionReceiptNumber: async (): Promise<NextProductionReceiptNumberResponse> => {
    return apiClient<NextProductionReceiptNumberResponse>('/manufacturing/production-receipts/next-number')
  },

  getProductionReceiptsByProductionOrder: async (productionOrderId: number): Promise<ProductionReceipt[]> => {
    return apiClient<ProductionReceipt[]>(`/manufacturing/production-receipts/by-production-order/${productionOrderId}`)
  },

  getProductionReceiptById: async (id: number): Promise<ProductionReceipt> => {
    return apiClient<ProductionReceipt>(`/manufacturing/production-receipts/${id}`)
  },

  createProductionReceipt: async (payload: CreateProductionReceiptPayload): Promise<ProductionReceipt> => {
    return apiClient<ProductionReceipt>('/manufacturing/production-receipts', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateProductionReceipt: async (id: number, payload: UpdateProductionReceiptPayload): Promise<ProductionReceipt> => {
    return apiClient<ProductionReceipt>(`/manufacturing/production-receipts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  postProductionReceipt: async (id: number): Promise<ProductionReceipt> => {
    return apiClient<ProductionReceipt>(`/manufacturing/production-receipts/${id}/post`, {
      method: 'POST',
    })
  },

  deleteDraftProductionReceipt: async (id: number): Promise<void> => {
    return apiClient<void>(`/manufacturing/production-receipts/${id}`, {
      method: 'DELETE',
    })
  },

  // Completion & Closure APIs
  completeProductionOrder: async (
    id: number,
    payload?: CompleteProductionOrderPayload
  ): Promise<ProductionOrder> => {
    return apiClient<ProductionOrder>(`/manufacturing/production-orders/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    })
  },

  getJobCostingReport: async (params: {
    fromDate?: string
    toDate?: string
    status?: ProductionOrderStatus | ''
  } = {}): Promise<JobCostingReportRow[]> => {
    const query = new URLSearchParams()
    if (params.fromDate) query.set('fromDate', params.fromDate)
    if (params.toDate) query.set('toDate', params.toDate)
    if (params.status) query.set('status', params.status)
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient<JobCostingReportRow[]>(`/manufacturing/production-orders/job-costing-report${qs}`)
  },

  closeProductionOrder: async (id: number, payload?: CloseProductionOrderPayload): Promise<ProductionOrder> => {
    return apiClient<ProductionOrder>(`/manufacturing/production-orders/${id}/close`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    })
  },

  getClosureValidation: async (id: number): Promise<ProductionOrderClosureValidation> => {
    return apiClient<ProductionOrderClosureValidation>(`/manufacturing/production-orders/${id}/closure-validation`)
  },

  getSubcontractOrders: async (params: {
    search?: string
    status?: string
    page?: number
    size?: number
  } = {}): Promise<PageResponse<SubcontractOrder>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient(`/manufacturing/subcontract-orders${qs}`)
  },

  getNextSubcontractJobNumber: async (): Promise<{ nextCode: string }> => {
    return apiClient('/manufacturing/subcontract-orders/next-number')
  },

  getSubcontractOrder: async (id: number): Promise<SubcontractOrder> => {
    return apiClient(`/manufacturing/subcontract-orders/${id}`)
  },

  createSubcontractOrder: async (payload: CreateSubcontractOrderPayload): Promise<SubcontractOrder> => {
    return apiClient('/manufacturing/subcontract-orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateSubcontractOrder: async (
    id: number,
    payload: UpdateSubcontractOrderPayload
  ): Promise<SubcontractOrder> => {
    return apiClient(`/manufacturing/subcontract-orders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  issueSubcontractOrder: async (id: number): Promise<SubcontractOrder> => {
    return apiClient(`/manufacturing/subcontract-orders/${id}/issue`, { method: 'POST' })
  },

  receiveSubcontractOrder: async (
    id: number,
    payload: ReceiveSubcontractOrderPayload
  ): Promise<SubcontractOrder> => {
    return apiClient(`/manufacturing/subcontract-orders/${id}/receive`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  cancelSubcontractOrder: async (id: number): Promise<void> => {
    await apiClient(`/manufacturing/subcontract-orders/${id}/cancel`, { method: 'POST' })
  },

  generateSubcontractServicePo: async (
    id: number,
    serviceChargePerUnit?: number
  ): Promise<SubcontractOrder> => {
    return apiClient(`/manufacturing/subcontract-orders/${id}/service-po`, {
      method: 'POST',
      body: JSON.stringify(
        serviceChargePerUnit !== undefined ? { serviceChargePerUnit } : {}
      ),
    })
  },

  getVendorStockAgingReport: async (): Promise<VendorStockAgingRow[]> => {
    return apiClient<VendorStockAgingRow[]>('/manufacturing/subcontract-orders/vendor-aging')
  },

  downloadSec143ChallanPdf: async (id: number, challanNumber?: string | null): Promise<void> => {
    return downloadPdf(
      `/manufacturing/subcontract-orders/${id}/challan-pdf`,
      challanNumber || `sec143-challan-${id}`,
      'Failed to download Sec. 143 challan PDF.'
    )
  },

  // Work centers
  getWorkCenters: async (params: {
    search?: string
    active?: boolean
    page?: number
    size?: number
  } = {}): Promise<PageResponse<WorkCenter>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.active !== undefined) query.set('active', String(params.active))
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient(`/manufacturing/work-centers${qs}`)
  },

  listActiveWorkCenters: async (): Promise<WorkCenter[]> => {
    return apiClient('/manufacturing/work-centers/active')
  },

  createWorkCenter: async (payload: CreateWorkCenterPayload): Promise<WorkCenter> => {
    return apiClient('/manufacturing/work-centers', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  getWorkCenterLoadReport: async (days = 7): Promise<WorkCenterLoadRow[]> => {
    return apiClient(`/manufacturing/work-centers/load-report?days=${days}`)
  },

  // Routings
  getRoutings: async (params: {
    search?: string
    status?: RoutingStatus | ''
    page?: number
    size?: number
  } = {}): Promise<PageResponse<Routing>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient(`/manufacturing/routings${qs}`)
  },

  getRoutingById: async (id: number): Promise<Routing> => {
    return apiClient(`/manufacturing/routings/${id}`)
  },

  getNextRoutingCode: async (): Promise<{ nextCode: string }> => {
    return apiClient('/manufacturing/routings/next-code')
  },

  createRouting: async (payload: CreateRoutingPayload): Promise<Routing> => {
    return apiClient('/manufacturing/routings', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateRouting: async (id: number, payload: UpdateRoutingPayload): Promise<Routing> => {
    return apiClient(`/manufacturing/routings/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  activateRouting: async (id: number): Promise<Routing> => {
    return apiClient(`/manufacturing/routings/${id}/activate`, { method: 'POST' })
  },

  deactivateRouting: async (id: number): Promise<Routing> => {
    return apiClient(`/manufacturing/routings/${id}/deactivate`, { method: 'POST' })
  },

  deleteDraftRouting: async (id: number): Promise<void> => {
    await apiClient(`/manufacturing/routings/${id}`, { method: 'DELETE' })
  },

  startProductionOrderOperation: async (
    orderId: number,
    operationId: number,
    payload?: StartOperationPayload
  ): Promise<ProductionOrder> => {
    return apiClient(`/manufacturing/production-orders/${orderId}/operations/${operationId}/start`, {
      method: 'POST',
      body: payload ? JSON.stringify(payload) : undefined,
    })
  },

  pauseProductionOrderOperation: async (
    orderId: number,
    operationId: number
  ): Promise<ProductionOrder> => {
    return apiClient(`/manufacturing/production-orders/${orderId}/operations/${operationId}/pause`, {
      method: 'POST',
    })
  },

  completeProductionOrderOperation: async (
    orderId: number,
    operationId: number,
    payload?: CompleteOperationPayload
  ): Promise<ProductionOrder> => {
    return apiClient(`/manufacturing/production-orders/${orderId}/operations/${operationId}/complete`, {
      method: 'POST',
      body: payload ? JSON.stringify(payload) : undefined,
    })
  },

  // MRP Planning Engine (YUS-20)
  executeMrpRun: async (horizonDays = 30): Promise<MrpRun> => {
    return apiClient<MrpRun>('/mrp/runs', {
      method: 'POST',
      body: JSON.stringify({ horizonDays }),
    })
  },

  listMrpRuns: async (): Promise<MrpRun[]> => {
    return apiClient<MrpRun[]>('/mrp/runs')
  },

  getMrpRunById: async (id: number): Promise<MrpRun> => {
    return apiClient<MrpRun>(`/mrp/runs/${id}`)
  },

  convertMrpToPurchaseOrders: async (
    lines: ConvertMrpPoLinePayload[]
  ): Promise<PurchaseOrder[]> => {
    return apiClient<PurchaseOrder[]>('/mrp/suggestions/convert-purchase-orders', {
      method: 'POST',
      body: JSON.stringify(lines),
    })
  },

  convertMrpToProductionOrders: async (
    lines: ConvertMrpMoLinePayload[]
  ): Promise<ProductionOrder[]> => {
    return apiClient<ProductionOrder[]>('/mrp/suggestions/convert-production-orders', {
      method: 'POST',
      body: JSON.stringify(lines),
    })
  },

  dismissMrpSuggestion: async (suggestionId: number): Promise<MrpSuggestion> => {
    return apiClient<MrpSuggestion>(`/mrp/suggestions/${suggestionId}/dismiss`, {
      method: 'POST',
    })
  },

  // BOM Versioning & Engineering Change Orders (YUS-21)
  getBomRevisionsForProduct: async (productId: number): Promise<Bom[]> => {
    return apiClient<Bom[]>(`/manufacturing/boms/product/${productId}/revisions`)
  },

  diffBoms: async (fromBomId: number, toBomId: number): Promise<BomDiffResponse> => {
    return apiClient<BomDiffResponse>(
      `/manufacturing/boms/diff?fromBomId=${fromBomId}&toBomId=${toBomId}`
    )
  },

  cloneBomRevision: async (
    bomId: number,
    payload?: CloneBomRevisionPayload
  ): Promise<Bom> => {
    return apiClient<Bom>(`/manufacturing/boms/${bomId}/clone-revision`, {
      method: 'POST',
      body: payload ? JSON.stringify(payload) : undefined,
    })
  },

  listEcos: async (status?: EcoStatus | ''): Promise<EngineeringChangeOrder[]> => {
    const q = status ? `?status=${status}` : ''
    return apiClient<EngineeringChangeOrder[]>(`/manufacturing/ecos${q}`)
  },

  getEcoById: async (id: number): Promise<EngineeringChangeOrder> => {
    return apiClient<EngineeringChangeOrder>(`/manufacturing/ecos/${id}`)
  },

  createEco: async (payload: CreateEcoPayload): Promise<EngineeringChangeOrder> => {
    return apiClient<EngineeringChangeOrder>('/manufacturing/ecos', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  submitEco: async (id: number): Promise<EngineeringChangeOrder> => {
    return apiClient<EngineeringChangeOrder>(`/manufacturing/ecos/${id}/submit`, {
      method: 'POST',
    })
  },

  approveEco: async (id: number): Promise<EngineeringChangeOrder> => {
    return apiClient<EngineeringChangeOrder>(`/manufacturing/ecos/${id}/approve`, {
      method: 'POST',
    })
  },

  rejectEco: async (id: number, reason?: string): Promise<EngineeringChangeOrder> => {
    return apiClient<EngineeringChangeOrder>(`/manufacturing/ecos/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason ?? '' }),
    })
  },

  implementEco: async (
    id: number,
    effectiveDate?: string
  ): Promise<EngineeringChangeOrder> => {
    return apiClient<EngineeringChangeOrder>(`/manufacturing/ecos/${id}/implement`, {
      method: 'POST',
      body: JSON.stringify(effectiveDate ? { effectiveDate } : {}),
    })
  },
}
