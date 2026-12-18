export type DocumentEntityType =
  | 'ITEM'
  | 'BOM'
  | 'ROUTING'
  | 'PRODUCTION_ORDER'
  | 'PURCHASE_ORDER'
  | 'PURCHASE_INVOICE'
  | 'EXPENSE'
  | 'INCOMING_INSPECTION'
  | 'FINISHED_GOODS_INSPECTION'
  | 'IPQC'
  | 'EQUIPMENT'
  | 'ECO'

export interface DocumentAttachment {
  id: number
  entityType: DocumentEntityType
  entityId: number
  drawingNumber: string | null
  revision: string
  latest: boolean
  fileName: string
  contentType: string
  sizeBytes: number
  storageKey: string
  storageProvider: string
  checksumSha256: string | null
  notes: string | null
  uploadedBy: string | null
  downloadUrl: string
  previewUrl: string
  createdAt: string
}

export interface PresignedUrlResponse {
  url: string
  method: string
  storageKey: string
  storageProvider: string
  expiresAt: string
}
