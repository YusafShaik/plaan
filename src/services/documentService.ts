import { apiClient } from '../lib/api'
import type {
  DocumentAttachment,
  DocumentEntityType,
  PresignedUrlResponse,
} from '../types/documents'

export const documentService = {
  list: async (
    entityType: DocumentEntityType,
    entityId: number,
    latestOnly = false
  ): Promise<DocumentAttachment[]> => {
    return apiClient<DocumentAttachment[]>(
      `/documents?entityType=${entityType}&entityId=${entityId}&latestOnly=${latestOnly}`
    )
  },

  listProductionOrderDrawings: async (orderId: number): Promise<DocumentAttachment[]> => {
    return apiClient<DocumentAttachment[]>(`/documents/production-order/${orderId}/drawings`)
  },

  upload: async (
    entityType: DocumentEntityType,
    entityId: number,
    file: File,
    opts?: { drawingNumber?: string; revision?: string; notes?: string }
  ): Promise<DocumentAttachment> => {
    const form = new FormData()
    form.append('entityType', entityType)
    form.append('entityId', String(entityId))
    if (opts?.drawingNumber?.trim()) form.append('drawingNumber', opts.drawingNumber.trim())
    if (opts?.revision?.trim()) form.append('revision', opts.revision.trim())
    if (opts?.notes?.trim()) form.append('notes', opts.notes.trim())
    form.append('file', file)

    const token = localStorage.getItem('plaan_token')
    const res = await fetch('/api/v1/documents/upload', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: form,
    })
    const payload = await res.json().catch(() => null)
    if (!res.ok) {
      throw new Error(payload?.message || 'Failed to upload document.')
    }
    return payload?.data ?? payload
  },

  presignDownload: async (id: number, inline = false): Promise<PresignedUrlResponse> => {
    return apiClient<PresignedUrlResponse>(`/documents/${id}/presign-download?inline=${inline}`)
  },

  delete: async (id: number): Promise<void> => {
    return apiClient<void>(`/documents/${id}`, { method: 'DELETE' })
  },

  backfillLegacy: async (): Promise<{ purchaseInvoicesMigrated: number; expensesMigrated: number }> => {
    return apiClient('/documents/backfill-legacy', { method: 'POST' })
  },
}
