export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'ISSUED'
  | 'PARTIALLY_RECEIVED'
  | 'COMPLETED'
  | 'CANCELLED'

export interface PurchaseOrderItem {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  quantity: number
  unitPrice: number
  lineAmount: number
}

export interface PurchaseOrder {
  id: number
  poNumber: string
  supplierId: number
  supplierCode: string
  supplierName: string
  receivingWarehouseId: number
  warehouseCode: string
  warehouseName: string
  orderDate: string
  expectedDeliveryDate?: string
  notes?: string
  status: PurchaseOrderStatus
  approvalState?: string
  totalAmount: number
  currency: string
  itemsCount: number
  items: PurchaseOrderItem[]
  customFields?: Record<string, unknown>
  pendingGrnId?: number | null
  pendingGrnNumber?: string | null
  createdAt: string
  updatedAt: string
}

export interface CreatePurchaseOrderItemPayload {
  itemId: number
  quantity: number
  unitPrice: number
}

export interface CreatePurchaseOrderPayload {
  poNumber?: string
  supplierId: number
  receivingWarehouseId: number
  orderDate: string
  expectedDeliveryDate?: string
  notes?: string
  status?: PurchaseOrderStatus
  items: CreatePurchaseOrderItemPayload[]
  customFields?: Record<string, unknown>
}

export interface UpdatePurchaseOrderPayload {
  supplierId: number
  receivingWarehouseId: number
  orderDate: string
  expectedDeliveryDate?: string
  notes?: string
  status?: PurchaseOrderStatus
  items: CreatePurchaseOrderItemPayload[]
  customFields?: Record<string, unknown>
}

export interface PurchaseOrderSummary {
  totalOrders: number
  draftCount: number
  issuedCount: number
  partiallyReceivedCount?: number
  completedCount?: number
  cancelledCount: number
  totalValue: number
}

export interface PurchaseOrderFilterParams {
  search?: string
  status?: PurchaseOrderStatus
  overdue?: boolean
  page?: number
  size?: number
}

// ----------------- GOODS RECEIPT (GRN) TYPES -----------------

export type GoodsReceiptStatus = 'DRAFT' | 'POSTED' | 'CANCELLED'

export interface GoodsReceiptItem {
  id: number
  purchaseOrderItemId: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  orderedQuantity: number
  previouslyReceivedQuantity: number
  receivedQuantity: number
  remainingQuantity: number
  lotCode?: string | null
  expiryDate?: string | null
}

export interface GoodsReceipt {
  id: number
  grnNumber: string
  purchaseOrderId: number
  poNumber: string
  poStatus: PurchaseOrderStatus
  supplierId: number
  supplierCode: string
  supplierName: string
  warehouseId: number
  warehouseCode: string
  warehouseName: string
  receiptDate: string
  deliveryNoteNumber?: string
  notes?: string
  status: GoodsReceiptStatus
  approvalState?: 'NOT_REQUIRED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED'
  itemsCount: number
  items: GoodsReceiptItem[]
  createdAt: string
  updatedAt: string
}

export interface GoodsReceiptItemPayload {
  purchaseOrderItemId: number
  itemId: number
  receivedQuantity: number
  lotCode?: string | null
  expiryDate?: string | null
  serialNumbers?: string[]
  binId?: number | null
}

export interface CreateGoodsReceiptPayload {
  grnNumber?: string
  purchaseOrderId: number
  receiptDate: string
  deliveryNoteNumber?: string
  notes?: string
  status?: GoodsReceiptStatus
  items: GoodsReceiptItemPayload[]
}

export interface GoodsReceiptSummary {
  totalGrns: number
  draftCount: number
  postedCount: number
  totalItemsReceived: number
}

export interface GoodsReceiptFilterParams {
  search?: string
  status?: GoodsReceiptStatus
  page?: number
  size?: number
}

export interface StockMovement {
  id: number
  referenceNumber: string
  goodsReceiptId: number
  grnNumber: string
  purchaseOrderId: number
  poNumber: string
  itemId: number
  itemCode: string
  itemName: string
  warehouseId: number
  warehouseCode: string
  warehouseName: string
  movementType: string
  quantity: number
  unitOfMeasure: string
  movementDate: string
  createdAt: string
}

export interface PoLineItemForGrn {
  purchaseOrderItemId: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  orderedQuantity: number
  previouslyReceivedQuantity: number
  remainingQuantity: number
}

export interface PoEligibleForGrn {
  id: number
  poNumber: string
  status: PurchaseOrderStatus
  supplierId: number
  supplierCode: string
  supplierName: string
  warehouseId: number
  warehouseCode: string
  warehouseName: string
  orderDate: string
  expectedDeliveryDate?: string
  items: PoLineItemForGrn[]
}

// ----------------- PURCHASE REQUISITIONS & RFQ (YUS-24) -----------------

export type PurchaseRequisitionStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'RFQ_SENT'
  | 'ORDERED'
  | 'REJECTED'
  | 'CANCELLED'

export interface PurchaseRequisitionItem {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  hsnCode?: string | null
  quantity: number
  estimatedUnitPrice: number
  unitOfMeasure: string
  notes?: string | null
}

export interface PurchaseRequisition {
  id: number
  prNumber: string
  requestedBy: string
  department?: string | null
  requiredByDate?: string | null
  receivingWarehouseId: number
  warehouseCode: string
  warehouseName: string
  notes?: string | null
  status: PurchaseRequisitionStatus
  approvalState: string
  estimatedTotal: number
  items: PurchaseRequisitionItem[]
  createdAt: string
  updatedAt: string
}

export interface CreatePurchaseRequisitionPayload {
  department?: string
  requiredByDate?: string
  receivingWarehouseId: number
  notes?: string
  items: Array<{
    itemId: number
    quantity: number
    estimatedUnitPrice?: number
    notes?: string
  }>
}

export type SupplierRfqStatus = 'OPEN' | 'QUOTING' | 'AWARDED' | 'CLOSED'

export interface SupplierRfq {
  id: number
  rfqNumber: string
  requisitionId: number
  prNumber: string
  title: string
  issueDate: string
  responseDeadline?: string | null
  notes?: string | null
  status: SupplierRfqStatus
  vendors: Array<{
    supplierId: number
    supplierCode: string
    supplierName: string
    status: string
    sentAt: string
  }>
  quotes: Array<{
    id: number
    supplierId: number
    supplierCode: string
    supplierName: string
    quoteNumber?: string | null
    quoteDate: string
    validUntil?: string | null
    paymentTerms?: string | null
    remarks?: string | null
    totalLandedCost: number
    status: string
    items: Array<{
      id: number
      itemId: number
      itemCode: string
      itemName: string
      requisitionItemId?: number | null
      quantity: number
      unitPrice: number
      gstPercent: number
      freightOrOtherCharges: number
      lineSubtotal: number
      lineTaxAmount: number
      landedTotal: number
      leadTimeDays: number
      remarks?: string | null
      awarded: boolean
      purchaseOrderId?: number | null
    }>
  }>
  createdAt: string
  updatedAt: string
}

export interface CreateRfqPayload {
  requisitionId: number
  title: string
  responseDeadline?: string
  notes?: string
  supplierIds: number[]
}

export interface RecordSupplierQuotePayload {
  supplierId: number
  quoteNumber?: string
  validUntil?: string
  paymentTerms?: string
  remarks?: string
  items: Array<{
    itemId: number
    requisitionItemId?: number
    quantity: number
    unitPrice: number
    gstPercent?: number
    freightOrOtherCharges?: number
    leadTimeDays?: number
    remarks?: string
  }>
}

export interface RfqComparisonMatrix {
  rfqId: number
  rfqNumber: string
  title: string
  requisitionId: number
  prNumber: string
  suppliers: Array<{
    supplierId: number
    supplierCode: string
    supplierName: string
    quoteId: number
    quoteNumber?: string | null
    totalLandedCost: number
    paymentTerms?: string | null
  }>
  rows: Array<{
    itemId: number
    itemCode: string
    itemName: string
    unitOfMeasure: string
    requestedQuantity: number
    lowestCostQuoteItemId?: number | null
    fastestLeadQuoteItemId?: number | null
    cells: Array<{
      quoteItemId: number
      supplierId: number
      supplierName: string
      unitPrice: number
      gstPercent: number
      lineTaxAmount: number
      freightOrOtherCharges: number
      landedTotal: number
      leadTimeDays: number
      lowestCost: boolean
      fastestLead: boolean
      awarded: boolean
      purchaseOrderId?: number | null
    }>
  }>
}
