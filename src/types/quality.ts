export type InspectionType = 'INCOMING' | 'FINISHED_GOODS'
export type InspectionTemplateStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE'

export interface InspectionTemplateParameter {
  id: number
  parameterName: string
  acceptanceCriteria: string
  sortOrder: number
}

export interface InspectionTemplate {
  id: number
  templateCode: string
  templateName: string
  itemId: number
  itemCode: string
  itemName: string
  inspectionType: InspectionType
  status: InspectionTemplateStatus
  notes?: string
  parametersCount: number
  parameters: InspectionTemplateParameter[]
  createdAt: string
  updatedAt: string
}

export interface InspectionTemplateParameterPayload {
  parameterName: string
  acceptanceCriteria: string
}

export interface CreateInspectionTemplatePayload {
  templateCode?: string
  templateName: string
  itemId: number
  inspectionType: InspectionType
  notes?: string
  activate?: boolean
  parameters: InspectionTemplateParameterPayload[]
}

export interface UpdateInspectionTemplatePayload {
  templateName: string
  itemId: number
  inspectionType: InspectionType
  notes?: string
  activate?: boolean
  parameters: InspectionTemplateParameterPayload[]
}

export interface InspectionTemplateFilterParams {
  search?: string
  status?: InspectionTemplateStatus
  inspectionType?: InspectionType
  page?: number
  size?: number
}

export type IncomingInspectionStatus = 'PENDING' | 'DRAFT' | 'COMPLETED'
export type InspectionParameterResult = 'PASS' | 'FAIL'

export interface IncomingInspectionParameter {
  id: number
  parameterName: string
  acceptanceCriteria: string
  result: InspectionParameterResult | null
  sortOrder: number
}

export interface IncomingInspection {
  id: number
  inspectionNumber: string
  goodsReceiptId: number
  grnNumber: string
  goodsReceiptItemId: number
  supplierId: number
  supplierCode: string
  supplierName: string
  itemId: number
  itemCode: string
  itemName: string
  warehouseId: number
  warehouseCode: string
  warehouseName: string
  receivedQuantity: number
  unitOfMeasure: string
  templateId: number | null
  templateCode: string | null
  templateName: string | null
  inspectionDate: string | null
  acceptedQuantity: number | null
  rejectedQuantity: number | null
  rtvReturnedQuantity?: number | null
  remarks: string | null
  inspectedById: number | null
  inspectedByName: string | null
  status: IncomingInspectionStatus
  parameters: IncomingInspectionParameter[]
  createdAt: string
  updatedAt: string
}

export interface IncomingInspectionParameterResultPayload {
  parameterId: number
  result: InspectionParameterResult | null
}

export interface UpdateIncomingInspectionPayload {
  inspectionDate?: string | null
  acceptedQuantity?: number | null
  remarks?: string | null
  complete?: boolean
  parameterResults?: IncomingInspectionParameterResultPayload[]
}

export interface IncomingInspectionFilterParams {
  search?: string
  status?: IncomingInspectionStatus
  page?: number
  size?: number
}

export type FinishedGoodsInspectionStatus = 'PENDING' | 'DRAFT' | 'COMPLETED'

export interface FinishedGoodsInspectionParameter {
  id: number
  parameterName: string
  acceptanceCriteria: string
  result: InspectionParameterResult | null
  sortOrder: number
}

export interface FinishedGoodsInspection {
  id: number
  inspectionNumber: string
  productionOrderId: number
  productionOrderNumber: string
  productionReceiptId: number
  productionReceiptNumber: string
  itemId: number
  itemCode: string
  itemName: string
  warehouseId: number
  warehouseCode: string
  warehouseName: string
  receivedQuantity: number
  unitOfMeasure: string
  templateId: number | null
  templateCode: string | null
  templateName: string | null
  inspectionDate: string | null
  acceptedQuantity: number | null
  rejectedQuantity: number | null
  rtvReturnedQuantity?: number | null
  remarks: string | null
  inspectedById: number | null
  inspectedByName: string | null
  status: FinishedGoodsInspectionStatus
  parameters: FinishedGoodsInspectionParameter[]
  createdAt: string
  updatedAt: string
}

export interface UpdateFinishedGoodsInspectionPayload {
  inspectionDate?: string | null
  acceptedQuantity?: number | null
  remarks?: string | null
  complete?: boolean
  parameterResults?: IncomingInspectionParameterResultPayload[]
}

export interface FinishedGoodsInspectionFilterParams {
  search?: string
  status?: FinishedGoodsInspectionStatus
  page?: number
  size?: number
}

export type IpqcDisposition = 'PENDING' | 'PASSED' | 'FAILED' | 'REWORK' | 'NCR_RAISED'

export interface InProcessInspection {
  id: number
  inspectionNumber: string
  productionOrderId: number
  orderNumber: string
  operationId: number
  sequenceNo: number
  operationName: string
  itemId: number
  itemCode: string
  itemName: string
  inspectionDate: string
  sampleSize: number
  inspectedQty: number
  passedQty: number
  failedQty: number
  reworkQty: number
  checkpointParameters: string | null
  measuredValues: string | null
  disposition: IpqcDisposition
  inspectorName: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface RecordIpqcPayload {
  productionOrderId: number
  operationId: number
  inspectionDate?: string
  sampleSize?: number
  inspectedQty?: number
  passedQty?: number
  failedQty?: number
  reworkQty?: number
  checkpointParameters?: string
  measuredValues?: string
  disposition: IpqcDisposition
  notes?: string
}

export type NcrSourceType = 'IQC' | 'IPQC' | 'FQC' | 'CUSTOMER_RETURN' | 'OTHER'
export type NcrSeverity = 'MINOR' | 'MAJOR' | 'CRITICAL'
export type NcrStatus = 'OPEN' | 'IN_ANALYSIS' | 'CAPA_IMPLEMENTED' | 'CLOSED'

export interface NonConformanceReport {
  id: number
  ncrNumber: string
  sourceType: NcrSourceType
  sourceId: number | null
  sourceRefNumber: string | null
  itemId: number
  itemCode: string
  itemName: string
  lotNumber: string | null
  defectQty: number
  severity: NcrSeverity
  defectDescription: string | null
  rootCause: string | null
  correctiveAction: string | null
  preventiveAction: string | null
  ownerId: number | null
  ownerName: string | null
  status: NcrStatus
  closedAt: string | null
  closedBy: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateNcrPayload {
  sourceType: NcrSourceType
  sourceId?: number
  sourceRefNumber?: string
  itemId: number
  lotNumber?: string
  defectQty?: number
  severity?: NcrSeverity
  defectDescription?: string
  ownerId?: number
  ownerName?: string
}

export interface UpdateNcrCapaPayload {
  rootCause?: string
  correctiveAction?: string
  preventiveAction?: string
  ownerId?: number
  ownerName?: string
  status?: NcrStatus
}

export type PurchaseDebitNoteStatus = 'DRAFT' | 'POSTED' | 'CANCELLED'

export interface PurchaseDebitNoteLine {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  hsnCode: string | null
  quantity: number
  unitPrice: number
  unitOfMeasure: string
  taxableAmount: number
  gstPercent: number
  taxAmount: number
  lineTotal: number
}

export interface PurchaseDebitNote {
  id: number
  debitNoteNumber: string
  debitNoteDate: string
  supplierId: number
  supplierCode: string
  supplierName: string
  purchaseInvoiceId: number | null
  purchaseInvoiceNumber: string | null
  goodsReceiptId: number | null
  incomingInspectionId: number | null
  warehouseId: number | null
  warehouseName: string | null
  reason: string
  notes: string | null
  subtotal: number
  taxAmount: number
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  gstMode: string | null
  totalAmount: number
  status: PurchaseDebitNoteStatus
  items: PurchaseDebitNoteLine[]
  createdAt: string
  updatedAt: string
}

export interface CreateRtvDebitNotePayload {
  debitNoteDate?: string
  supplierId?: number
  purchaseInvoiceId?: number
  incomingInspectionId?: number
  warehouseId?: number
  reason: string
  notes?: string
  items: Array<{
    itemId: number
    purchaseInvoiceItemId?: number
    quantity: number
    unitPrice?: number
    gstPercent?: number
    hsnCode?: string
  }>
}
