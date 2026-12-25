import { apiClient } from '../lib/api'
import { downloadPdf } from '../lib/export'
import type { PageResponse } from '../types/masterData'
import type {
  PurchaseOrder,
  CreatePurchaseOrderPayload,
  UpdatePurchaseOrderPayload,
  PurchaseOrderSummary,
  PurchaseOrderFilterParams,
  PurchaseOrderStatus,
  GoodsReceipt,
  CreateGoodsReceiptPayload,
  GoodsReceiptSummary,
  GoodsReceiptFilterParams,
  StockMovement,
  PoEligibleForGrn,
  PurchaseRequisition,
  PurchaseRequisitionStatus,
  CreatePurchaseRequisitionPayload,
  SupplierRfq,
  CreateRfqPayload,
  RecordSupplierQuotePayload,
  RfqComparisonMatrix,
} from '../types/procurement'

export const procurementService = {
  // ----------------- PURCHASE ORDERS -----------------
  getPurchaseOrders: async (
    params: PurchaseOrderFilterParams = {}
  ): Promise<PageResponse<PurchaseOrder>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.overdue !== undefined) query.set('overdue', String(params.overdue))
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))

    const queryString = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<PurchaseOrder>>(`/procurement/purchase-orders${queryString}`)
  },

  getPurchaseOrderById: async (id: number): Promise<PurchaseOrder> => {
    return apiClient<PurchaseOrder>(`/procurement/purchase-orders/${id}`)
  },

  getNextPoNumber: async (): Promise<{ nextCode: string }> => {
    return apiClient<{ nextCode: string }>('/procurement/purchase-orders/next-number')
  },

  getSummary: async (): Promise<PurchaseOrderSummary> => {
    return apiClient<PurchaseOrderSummary>('/procurement/purchase-orders/summary')
  },

  createPurchaseOrder: async (
    payload: CreatePurchaseOrderPayload
  ): Promise<PurchaseOrder> => {
    return apiClient<PurchaseOrder>('/procurement/purchase-orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updatePurchaseOrder: async (
    id: number,
    payload: UpdatePurchaseOrderPayload
  ): Promise<PurchaseOrder> => {
    return apiClient<PurchaseOrder>(`/procurement/purchase-orders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  updateStatus: async (
    id: number,
    status: PurchaseOrderStatus
  ): Promise<PurchaseOrder> => {
    return apiClient<PurchaseOrder>(`/procurement/purchase-orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    })
  },

  downloadPurchaseOrderPdf: async (id: number, poNumber: string): Promise<void> => {
    return downloadPdf(
      `/procurement/purchase-orders/${id}/pdf`,
      poNumber || 'purchase-order',
      'Failed to download purchase order PDF.'
    )
  },

  // ----------------- GOODS RECEIPTS (GRN) -----------------
  getGoodsReceipts: async (
    params: GoodsReceiptFilterParams = {}
  ): Promise<PageResponse<GoodsReceipt>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))

    const queryString = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<GoodsReceipt>>(`/procurement/goods-receipts${queryString}`)
  },

  getNextGrnNumber: async (): Promise<{ nextCode: string }> => {
    return apiClient<{ nextCode: string }>('/procurement/goods-receipts/next-number')
  },

  getGoodsReceiptSummary: async (): Promise<GoodsReceiptSummary> => {
    return apiClient<GoodsReceiptSummary>('/procurement/goods-receipts/summary')
  },

  getGoodsReceiptById: async (id: number): Promise<GoodsReceipt> => {
    return apiClient<GoodsReceipt>(`/procurement/goods-receipts/${id}`)
  },

  getEligiblePurchaseOrders: async (): Promise<PoEligibleForGrn[]> => {
    return apiClient<PoEligibleForGrn[]>('/procurement/goods-receipts/eligible-pos')
  },

  getPurchaseOrderDetailsForGrn: async (poId: number): Promise<PoEligibleForGrn> => {
    return apiClient<PoEligibleForGrn>(`/procurement/goods-receipts/po-details/${poId}`)
  },

  createGoodsReceipt: async (
    payload: CreateGoodsReceiptPayload
  ): Promise<GoodsReceipt> => {
    return apiClient<GoodsReceipt>('/procurement/goods-receipts', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  postGoodsReceipt: async (id: number): Promise<GoodsReceipt> => {
    return apiClient<GoodsReceipt>(`/procurement/goods-receipts/${id}/post`, {
      method: 'POST',
    })
  },

  cancelGoodsReceipt: async (id: number): Promise<GoodsReceipt> => {
    return apiClient<GoodsReceipt>(`/procurement/goods-receipts/${id}/cancel`, {
      method: 'POST',
    })
  },

  getStockMovements: async (params: {
    search?: string
    page?: number
    size?: number
  } = {}): Promise<PageResponse<StockMovement>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))

    const queryString = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<StockMovement>>(`/procurement/goods-receipts/movements${queryString}`)
  },

  getStockMovementsForPo: async (poId: number): Promise<StockMovement[]> => {
    return apiClient<StockMovement[]>(`/procurement/goods-receipts/movements/po/${poId}`)
  },

  downloadGoodsReceiptPdf: async (id: number, grnNumber: string): Promise<void> => {
    return downloadPdf(
      `/procurement/goods-receipts/${id}/pdf`,
      grnNumber || 'goods-receipt',
      'Failed to download goods receipt PDF.'
    )
  },

  // ----------------- PR & MULTI-SUPPLIER RFQ (YUS-24) -----------------
  listRequisitions: async (status?: PurchaseRequisitionStatus | ''): Promise<PurchaseRequisition[]> => {
    const qs = status ? `?status=${status}` : ''
    return apiClient<PurchaseRequisition[]>(`/procurement/requisitions${qs}`)
  },

  createRequisition: async (
    payload: CreatePurchaseRequisitionPayload
  ): Promise<PurchaseRequisition> => {
    return apiClient<PurchaseRequisition>('/procurement/requisitions', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateRequisition: async (
    id: number,
    payload: CreatePurchaseRequisitionPayload
  ): Promise<PurchaseRequisition> => {
    return apiClient<PurchaseRequisition>(`/procurement/requisitions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  submitRequisition: async (id: number): Promise<PurchaseRequisition> => {
    return apiClient<PurchaseRequisition>(`/procurement/requisitions/${id}/submit`, {
      method: 'POST',
    })
  },

  cancelRequisition: async (id: number): Promise<PurchaseRequisition> => {
    return apiClient<PurchaseRequisition>(`/procurement/requisitions/${id}/cancel`, {
      method: 'POST',
    })
  },

  listRfqs: async (): Promise<SupplierRfq[]> => {
    return apiClient<SupplierRfq[]>('/procurement/rfqs')
  },

  createRfq: async (payload: CreateRfqPayload): Promise<SupplierRfq> => {
    return apiClient<SupplierRfq>('/procurement/rfqs', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  inviteRfqVendors: async (rfqId: number, supplierIds: number[]): Promise<SupplierRfq> => {
    return apiClient<SupplierRfq>(`/procurement/rfqs/${rfqId}/vendors`, {
      method: 'POST',
      body: JSON.stringify({ supplierIds }),
    })
  },

  recordRfqQuote: async (
    rfqId: number,
    payload: RecordSupplierQuotePayload
  ): Promise<SupplierRfq> => {
    return apiClient<SupplierRfq>(`/procurement/rfqs/${rfqId}/quotes`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  getRfqMatrix: async (rfqId: number): Promise<RfqComparisonMatrix> => {
    return apiClient<RfqComparisonMatrix>(`/procurement/rfqs/${rfqId}/matrix`)
  },

  awardRfqLines: async (
    rfqId: number,
    quoteItemIds: number[],
    receivingWarehouseId?: number
  ): Promise<PurchaseOrder[]> => {
    return apiClient<PurchaseOrder[]>(`/procurement/rfqs/${rfqId}/award`, {
      method: 'POST',
      body: JSON.stringify({ quoteItemIds, receivingWarehouseId }),
    })
  },

  downloadRfqVendorPdf: async (
    rfqId: number,
    supplierId: number,
    rfqNumber: string
  ): Promise<void> => {
    return downloadPdf(
      `/procurement/rfqs/${rfqId}/suppliers/${supplierId}/pdf`,
      `${rfqNumber}-vendor-${supplierId}`,
      'Failed to download RFQ PDF.'
    )
  },
}
