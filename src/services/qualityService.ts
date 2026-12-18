import { apiClient } from '../lib/api'
import { downloadPdf } from '../lib/export'
import type { PageResponse } from '../types/masterData'
import type {
  CreateInspectionTemplatePayload,
  CreateNcrPayload,
  CreateRtvDebitNotePayload,
  FinishedGoodsInspection,
  FinishedGoodsInspectionFilterParams,
  InProcessInspection,
  IncomingInspection,
  IncomingInspectionFilterParams,
  InspectionTemplate,
  InspectionTemplateFilterParams,
  InspectionType,
  NcrSourceType,
  NcrStatus,
  NonConformanceReport,
  PurchaseDebitNote,
  RecordIpqcPayload,
  UpdateFinishedGoodsInspectionPayload,
  UpdateIncomingInspectionPayload,
  UpdateInspectionTemplatePayload,
  UpdateNcrCapaPayload,
} from '../types/quality'

export const qualityService = {
  getTemplates: async (
    params: InspectionTemplateFilterParams = {}
  ): Promise<PageResponse<InspectionTemplate>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.inspectionType) query.set('inspectionType', params.inspectionType)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<InspectionTemplate>>(`/quality/inspection-templates${qs}`)
  },

  getTemplateById: async (id: number): Promise<InspectionTemplate> => {
    return apiClient<InspectionTemplate>(`/quality/inspection-templates/${id}`)
  },

  getNextTemplateCode: async (): Promise<{ nextCode: string }> => {
    return apiClient<{ nextCode: string }>('/quality/inspection-templates/next-code')
  },

  getActiveTemplate: async (
    itemId: number,
    inspectionType: InspectionType
  ): Promise<InspectionTemplate> => {
    return apiClient<InspectionTemplate>(
      `/quality/inspection-templates/active?itemId=${itemId}&inspectionType=${inspectionType}`
    )
  },

  createTemplate: async (payload: CreateInspectionTemplatePayload): Promise<InspectionTemplate> => {
    return apiClient<InspectionTemplate>('/quality/inspection-templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateTemplate: async (
    id: number,
    payload: UpdateInspectionTemplatePayload
  ): Promise<InspectionTemplate> => {
    return apiClient<InspectionTemplate>(`/quality/inspection-templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  activateTemplate: async (id: number): Promise<InspectionTemplate> => {
    return apiClient<InspectionTemplate>(`/quality/inspection-templates/${id}/activate`, {
      method: 'POST',
    })
  },

  deactivateTemplate: async (id: number): Promise<InspectionTemplate> => {
    return apiClient<InspectionTemplate>(`/quality/inspection-templates/${id}/deactivate`, {
      method: 'POST',
    })
  },

  deleteDraftTemplate: async (id: number): Promise<void> => {
    return apiClient<void>(`/quality/inspection-templates/${id}`, {
      method: 'DELETE',
    })
  },

  getIncomingInspections: async (
    params: IncomingInspectionFilterParams = {}
  ): Promise<PageResponse<IncomingInspection>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<IncomingInspection>>(`/quality/incoming-inspections${qs}`)
  },

  getIncomingInspectionById: async (id: number): Promise<IncomingInspection> => {
    return apiClient<IncomingInspection>(`/quality/incoming-inspections/${id}`)
  },

  updateIncomingInspection: async (
    id: number,
    payload: UpdateIncomingInspectionPayload
  ): Promise<IncomingInspection> => {
    return apiClient<IncomingInspection>(`/quality/incoming-inspections/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  completeIncomingInspection: async (
    id: number,
    payload: UpdateIncomingInspectionPayload
  ): Promise<IncomingInspection> => {
    return apiClient<IncomingInspection>(`/quality/incoming-inspections/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  downloadIncomingInspectionPdf: async (id: number, inspectionNumber: string): Promise<void> => {
    return downloadPdf(
      `/quality/incoming-inspections/${id}/pdf`,
      inspectionNumber || `incoming-qc-${id}`,
      'Failed to download incoming inspection PDF.'
    )
  },

  getFinishedGoodsInspections: async (
    params: FinishedGoodsInspectionFilterParams = {}
  ): Promise<PageResponse<FinishedGoodsInspection>> => {
    const query = new URLSearchParams()
    if (params.search) query.set('search', params.search)
    if (params.status) query.set('status', params.status)
    if (params.page !== undefined) query.set('page', String(params.page))
    if (params.size !== undefined) query.set('size', String(params.size))
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient<PageResponse<FinishedGoodsInspection>>(
      `/quality/finished-goods-inspections${qs}`
    )
  },

  getFinishedGoodsInspectionById: async (id: number): Promise<FinishedGoodsInspection> => {
    return apiClient<FinishedGoodsInspection>(`/quality/finished-goods-inspections/${id}`)
  },

  updateFinishedGoodsInspection: async (
    id: number,
    payload: UpdateFinishedGoodsInspectionPayload
  ): Promise<FinishedGoodsInspection> => {
    return apiClient<FinishedGoodsInspection>(`/quality/finished-goods-inspections/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  completeFinishedGoodsInspection: async (
    id: number,
    payload: UpdateFinishedGoodsInspectionPayload
  ): Promise<FinishedGoodsInspection> => {
    return apiClient<FinishedGoodsInspection>(
      `/quality/finished-goods-inspections/${id}/complete`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    )
  },

  downloadFinishedGoodsInspectionPdf: async (
    id: number,
    inspectionNumber: string
  ): Promise<void> => {
    return downloadPdf(
      `/quality/finished-goods-inspections/${id}/pdf`,
      inspectionNumber || `fg-qc-${id}`,
      'Failed to download finished goods inspection PDF.'
    )
  },

  getIpqcRecords: async (productionOrderId?: number): Promise<InProcessInspection[]> => {
    const qs = productionOrderId ? `?productionOrderId=${productionOrderId}` : ''
    return apiClient<InProcessInspection[]>(`/quality/ipqc${qs}`)
  },

  recordIpqc: async (payload: RecordIpqcPayload): Promise<InProcessInspection> => {
    return apiClient<InProcessInspection>('/quality/ipqc', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  getNcrs: async (params?: { status?: NcrStatus; sourceType?: NcrSourceType }): Promise<NonConformanceReport[]> => {
    const query = new URLSearchParams()
    if (params?.status) query.set('status', params.status)
    if (params?.sourceType) query.set('sourceType', params.sourceType)
    const qs = query.toString() ? `?${query.toString()}` : ''
    return apiClient<NonConformanceReport[]>(`/quality/ncrs${qs}`)
  },

  createNcr: async (payload: CreateNcrPayload): Promise<NonConformanceReport> => {
    return apiClient<NonConformanceReport>('/quality/ncrs', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateNcrCapa: async (id: number, payload: UpdateNcrCapaPayload): Promise<NonConformanceReport> => {
    return apiClient<NonConformanceReport>(`/quality/ncrs/${id}/capa`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  closeNcr: async (id: number): Promise<NonConformanceReport> => {
    return apiClient<NonConformanceReport>(`/quality/ncrs/${id}/close`, {
      method: 'POST',
    })
  },

  getDebitNotes: async (): Promise<PurchaseDebitNote[]> => {
    return apiClient<PurchaseDebitNote[]>('/procurement/debit-notes')
  },

  createDebitNote: async (payload: CreateRtvDebitNotePayload): Promise<PurchaseDebitNote> => {
    return apiClient<PurchaseDebitNote>('/procurement/debit-notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  downloadDebitNotePdf: async (id: number, debitNoteNumber: string): Promise<void> => {
    return downloadPdf(
      `/procurement/debit-notes/${id}/pdf`,
      debitNoteNumber || `PDN-${id}`,
      'Failed to download purchase debit note PDF.'
    )
  },
}
