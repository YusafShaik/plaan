export type SalesOrderStatus =
  | 'DRAFT'
  | 'CONFIRMED'
  | 'PARTIALLY_DISPATCHED'
  | 'FULLY_DISPATCHED'
  | 'CANCELLED'

export type ProductionOrderBadgeStatus =
  | 'DRAFT'
  | 'RELEASED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CLOSED'
  | 'CANCELLED'

export interface LinkedProductionOrderSummary {
  id: number
  orderNumber: string
  productionQuantity: number
  receivedQuantity: number
  status: ProductionOrderBadgeStatus
}

export interface SalesOrderItem {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  hsnCode?: string | null
  orderedQuantity: number
  unitPrice: number
  discountPercent?: number
  discountAmount?: number
  taxableAmount?: number
  gstPercent?: number
  cgstAmount?: number
  sgstAmount?: number
  igstAmount?: number
  lineTotal?: number
  lineAmount: number
  dispatchedQuantity?: number
  pendingQuantity?: number
  hasActiveBom?: boolean
  linkedProductionOrders?: LinkedProductionOrderSummary[]
}

export interface SalesOrder {
  id: number
  orderNumber: string
  customerId: number
  customerCode: string
  customerName: string
  dispatchWarehouseId: number
  warehouseCode: string
  warehouseName: string
  orderDate: string
  expectedDeliveryDate?: string
  customerPoReference?: string
  billingAddress?: string
  shippingAddress?: string
  notes?: string
  status: SalesOrderStatus
  approvalState?: string
  totalAmount: number
  currency: string
  itemsCount: number
  items: SalesOrderItem[]
  customFields?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export interface CreateSalesOrderItemPayload {
  id?: number
  itemId: number
  orderedQuantity: number
  unitPrice: number
}

export interface CreateSalesOrderPayload {
  orderNumber?: string
  customerId: number
  dispatchWarehouseId: number
  orderDate: string
  expectedDeliveryDate?: string
  customerPoReference?: string
  billingAddress?: string
  shippingAddress?: string
  notes?: string
  status?: SalesOrderStatus
  items: CreateSalesOrderItemPayload[]
  customFields?: Record<string, unknown>
}

export interface UpdateSalesOrderPayload {
  customerId: number
  dispatchWarehouseId: number
  orderDate: string
  expectedDeliveryDate?: string
  customerPoReference?: string
  billingAddress?: string
  shippingAddress?: string
  notes?: string
  items: CreateSalesOrderItemPayload[]
  customFields?: Record<string, unknown>
}

export interface SalesOrderFilterParams {
  search?: string
  status?: SalesOrderStatus | ''
  customerId?: number | null
  page?: number
  size?: number
  sortBy?: string
  direction?: 'asc' | 'desc'
}

export interface SalesOrderSummary {
  totalOrders: number
  draftOrders: number
  confirmedOrders: number
  cancelledOrders: number
  totalValue: number
}

export type StockAvailabilityStatus = 'AVAILABLE' | 'PARTIALLY_AVAILABLE' | 'NOT_AVAILABLE'

export interface SalesOrderStockAvailabilityItem {
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  orderedQuantity: number
  onHandQuantity: number
  physicalOnHandQuantity?: number | null
  reservedQuantity?: number | null
  availableQuantity?: number | null
  shortageQuantity: number
  status: StockAvailabilityStatus
}

export interface SalesOrderStockAvailability {
  salesOrderId: number
  orderNumber: string
  dispatchWarehouseId: number
  dispatchWarehouseCode: string
  dispatchWarehouseName: string
  overallStatus: 'AVAILABLE' | 'STOCK_SHORTAGE'
  totalItems: number
  availableItems: number
  shortageItems: number
  items: SalesOrderStockAvailabilityItem[]
}

export type QuotationStatus =
  | 'DRAFT'
  | 'SENT'
  | 'REVISED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CONVERTED'

export interface QuotationItem {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  hsnCode?: string | null
  quantity: number
  unitPrice: number
  discountPercent: number
  discountAmount: number
  taxableAmount: number
  gstPercent: number
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  lineTotal: number
  lineAmount: number
}

export interface Quotation {
  id: number
  quoteNumber: string
  revisionNumber: number
  parentQuotationId?: number | null
  customerId: number
  customerCode: string
  customerName: string
  dispatchWarehouseId?: number | null
  dispatchWarehouseCode?: string | null
  dispatchWarehouseName?: string | null
  quoteDate: string
  validUntil?: string | null
  customerReference?: string | null
  billingAddress?: string | null
  shippingAddress?: string | null
  paymentTerms?: string | null
  notes?: string | null
  status: QuotationStatus
  subtotal: number
  discountAmount: number
  taxAmount: number
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  gstMode?: string | null
  totalAmount: number
  currency: string
  convertedSalesOrderId?: number | null
  convertedSalesOrderNumber?: string | null
  itemsCount: number
  items: QuotationItem[]
  createdAt: string
  updatedAt: string
}

export interface QuotationSummary {
  totalQuotations: number
  draftCount: number
  sentCount: number
  acceptedCount: number
  convertedCount: number
  openPipelineValue: number
}

export interface QuotationItemPayload {
  itemId: number
  quantity: number
  unitPrice: number
  discountPercent?: number
  gstPercent?: number
  hsnCode?: string | null
}

export interface CreateQuotationPayload {
  quoteNumber?: string
  customerId: number
  dispatchWarehouseId?: number | null
  quoteDate: string
  validUntil?: string
  customerReference?: string
  billingAddress?: string
  shippingAddress?: string
  paymentTerms?: string
  notes?: string
  status?: QuotationStatus
  items: QuotationItemPayload[]
}

export type UpdateQuotationPayload = Omit<CreateQuotationPayload, 'quoteNumber' | 'status'>

export interface CreateMtoProductionOrderPayload {
  productionQuantity?: number
  releaseImmediately?: boolean
  notes?: string
}

