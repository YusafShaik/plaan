import { apiClient } from '../lib/api'
import { downloadPdf } from '../lib/export'
import type { PageResponse } from '../types/masterData'
import type {
  SalesOrder,
  CreateSalesOrderPayload,
  UpdateSalesOrderPayload,
  SalesOrderFilterParams,
  SalesOrderSummary,
  SalesOrderStockAvailability,
  Quotation,
  QuotationStatus,
  QuotationSummary,
  CreateQuotationPayload,
  UpdateQuotationPayload,
  CreateMtoProductionOrderPayload,
} from '../types/sales'
import type { ProductionOrder } from '../types/manufacturing'

export const salesService = {
  getSalesOrders: async (params: SalesOrderFilterParams = {}): Promise<PageResponse<SalesOrder>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.customerId) query.set('customerId', String(params.customerId))
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    if (params.sortBy) query.set('sortBy', params.sortBy)
    if (params.direction) query.set('direction', params.direction)

    const queryString = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<SalesOrder>>(`/sales/orders${queryString}`)
  },

  getNextSalesOrderNumber: async (): Promise<{ nextCode: string }> => {
    return apiClient<{ nextCode: string }>('/sales/orders/next-number')
  },

  getSummary: async (): Promise<SalesOrderSummary> => {
    return apiClient<SalesOrderSummary>('/sales/orders/summary')
  },

  getSalesOrderById: async (id: number): Promise<SalesOrder> => {
    return apiClient<SalesOrder>(`/sales/orders/${id}`)
  },

  createSalesOrder: async (payload: CreateSalesOrderPayload): Promise<SalesOrder> => {
    return apiClient<SalesOrder>('/sales/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateSalesOrder: async (id: number, payload: UpdateSalesOrderPayload): Promise<SalesOrder> => {
    return apiClient<SalesOrder>(`/sales/orders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  confirmSalesOrder: async (id: number): Promise<SalesOrder> => {
    return apiClient<SalesOrder>(`/sales/orders/${id}/confirm`, {
      method: 'POST',
    })
  },

  cancelSalesOrder: async (id: number): Promise<SalesOrder> => {
    return apiClient<SalesOrder>(`/sales/orders/${id}/cancel`, {
      method: 'POST',
    })
  },

  deleteSalesOrder: async (id: number): Promise<void> => {
    return apiClient<void>(`/sales/orders/${id}`, {
      method: 'DELETE',
    })
  },

  getStockAvailability: async (id: number): Promise<SalesOrderStockAvailability> => {
    return apiClient<SalesOrderStockAvailability>(`/sales/orders/${id}/stock-availability`)
  },

  downloadSalesOrderPdf: async (id: number, orderNumber: string): Promise<void> => {
    return downloadPdf(
      `/sales/orders/${id}/pdf`,
      orderNumber || `sales-order-${id}`,
      'Failed to download sales order PDF.'
    )
  },

  createLinkedProductionOrder: async (
    salesOrderId: number,
    salesOrderItemId: number,
    payload: CreateMtoProductionOrderPayload = {}
  ): Promise<ProductionOrder> => {
    return apiClient<ProductionOrder>(
      `/sales/orders/${salesOrderId}/items/${salesOrderItemId}/create-production-order`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    )
  },

  // =================== QUOTATIONS ===================
  getQuotations: async (params: {
    search?: string
    status?: QuotationStatus | ''
    customerId?: number | null
    page?: number
    size?: number
  } = {}): Promise<PageResponse<Quotation>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.customerId) query.set('customerId', String(params.customerId))
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<Quotation>>(`/sales/quotations${qs}`)
  },

  getNextQuoteNumber: async (): Promise<{ nextCode: string }> => {
    return apiClient<{ nextCode: string }>('/sales/quotations/next-number')
  },

  getQuotationSummary: async (): Promise<QuotationSummary> => {
    return apiClient<QuotationSummary>('/sales/quotations/summary')
  },

  getQuotationById: async (id: number): Promise<Quotation> => {
    return apiClient<Quotation>(`/sales/quotations/${id}`)
  },

  createQuotation: async (payload: CreateQuotationPayload): Promise<Quotation> => {
    return apiClient<Quotation>('/sales/quotations', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateQuotation: async (id: number, payload: UpdateQuotationPayload): Promise<Quotation> => {
    return apiClient<Quotation>(`/sales/quotations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  updateQuotationStatus: async (id: number, status: QuotationStatus): Promise<Quotation> => {
    return apiClient<Quotation>(`/sales/quotations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    })
  },

  reviseQuotation: async (id: number): Promise<Quotation> => {
    return apiClient<Quotation>(`/sales/quotations/${id}/revise`, {
      method: 'POST',
    })
  },

  convertQuotationToSalesOrder: async (
    id: number,
    dispatchWarehouseId?: number
  ): Promise<SalesOrder> => {
    const qs = dispatchWarehouseId ? `?dispatchWarehouseId=${dispatchWarehouseId}` : ''
    return apiClient<SalesOrder>(`/sales/quotations/${id}/convert-to-sales-order${qs}`, {
      method: 'POST',
    })
  },

  deleteQuotation: async (id: number): Promise<void> => {
    return apiClient<void>(`/sales/quotations/${id}`, {
      method: 'DELETE',
    })
  },

  downloadQuotationPdf: async (
    id: number,
    quoteNumber: string,
    revisionNumber = 1
  ): Promise<void> => {
    return downloadPdf(
      `/sales/quotations/${id}/pdf`,
      `${quoteNumber}-rev${revisionNumber}.pdf`,
      'Failed to download quotation PDF.'
    )
  },
}
