// Bill of Materials (BOM) & Manufacturing Types

export type BomStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE'

export interface BomItem {
  id: number
  materialId: number
  materialCode: string
  materialName: string
  quantity: number
  unitOfMeasure: string
  notes?: string | null
}

export interface Bom {
  id: number
  bomCode: string
  revision?: string
  effectiveFrom?: string | null
  effectiveTo?: string | null
  defaultBom?: boolean
  parentBomId?: number | null
  parentBomCode?: string | null
  productId: number
  productCode: string
  productName: string
  outputQuantity: number
  expectedYieldPercent?: number
  unitOfMeasure: string
  notes?: string | null
  status: BomStatus
  totalComponents: number
  createdAt: string
  updatedAt: string
  items: BomItem[]
}

export interface BomItemPayload {
  materialId: number
  quantity: number
  notes?: string
}

export interface CreateBomPayload {
  bomCode?: string
  productId: number
  outputQuantity: number
  expectedYieldPercent?: number
  notes?: string
  saveAndActivate?: boolean
  items: BomItemPayload[]
}

export interface UpdateBomPayload {
  productId?: number
  outputQuantity: number
  expectedYieldPercent?: number
  notes?: string
  saveAndActivate?: boolean
  items: BomItemPayload[]
}

export interface NextBomCodeResponse {
  nextCode: string
}

// Production Order Types

export type ProductionOrderStatus = 'DRAFT' | 'RELEASED' | 'IN_PROGRESS' | 'COMPLETED' | 'CLOSED' | 'CANCELLED'

export type OverallAvailability = 'ALL_MATERIALS_AVAILABLE' | 'MATERIAL_SHORTAGE'

export type MaterialAvailabilityStatus = 'AVAILABLE' | 'PARTIALLY_AVAILABLE' | 'NOT_AVAILABLE'

export interface MaterialAvailabilityItem {
  materialId: number
  materialCode: string
  materialName: string
  bomQuantity: number
  requiredQuantity: number
  issuedQuantity?: number
  consumedQuantity?: number
  returnedQuantity?: number
  remainingQuantity?: number
  pendingQuantity?: number
  onHandQuantity: number
  physicalOnHandQuantity?: number | null
  reservedQuantity?: number | null
  availableQuantity?: number | null
  shortageQuantity: number
  availabilityStatus: MaterialAvailabilityStatus
  unitOfMeasure: string
}

export interface ProductionOrderAvailability {
  productionOrderId: number
  orderNumber: string
  sourceWarehouseId: number
  sourceWarehouseCode: string
  sourceWarehouseName: string
  overallAvailability: OverallAvailability
  totalComponents: number
  shortageCount: number
  availableCount: number
  items: MaterialAvailabilityItem[]
}

export interface ProductionOrderItem {
  id: number
  materialId: number
  materialCode: string
  materialName: string
  bomQuantity: number
  requiredQuantity: number
  issuedQuantity?: number
  consumedQuantity?: number
  returnedQuantity?: number
  remainingQuantity?: number
  pendingQuantity?: number
  unitOfMeasure: string
  onHandQuantity?: number | null
  physicalOnHandQuantity?: number | null
  reservedQuantity?: number | null
  availableQuantity?: number | null
  shortageQuantity?: number | null
  availabilityStatus?: MaterialAvailabilityStatus | null
}

export interface ProductionOrder {
  id: number
  orderNumber: string
  orderDate: string
  productId: number
  productCode: string
  productName: string
  bomId: number
  bomCode: string
  bomRevision?: string | null
  bomOutputQuantity: number
  productionQuantity: number
  expectedYieldPercent?: number
  expectedOutputQuantity?: number
  actualYieldPercent?: number
  receivedQuantity?: number
  pendingProductionQuantity?: number
  productionProgress?: number
  qualityPendingQuantity?: number
  qualityAcceptedQuantity?: number
  qualityRejectedQuantity?: number
  unitOfMeasure: string
  plannedStartDate?: string | null
  plannedEndDate?: string | null
  sourceWarehouseId: number
  sourceWarehouseCode: string
  sourceWarehouseName: string
  finishedGoodsWarehouseId: number
  finishedGoodsWarehouseCode: string
  finishedGoodsWarehouseName: string
  status: ProductionOrderStatus
  notes?: string | null
  salesOrderId?: number | null
  salesOrderNumber?: string | null
  salesOrderItemId?: number | null
  completedDate?: string | null
  completedBy?: string | null
  closedDate?: string | null
  closedBy?: string | null
  closureNotes?: string | null
  plannedMaterialCost?: number
  actualMaterialCost?: number
  plannedLaborCost?: number
  actualLaborCost?: number
  overheadCost?: number
  totalActualCost?: number
  unitManufacturedCost?: number
  scrapQuantity?: number
  scrapReason?: string | null
  shortClosed?: boolean
  totalComponents: number
  overallAvailability?: OverallAvailability | null
  shortageCount?: number
  createdAt: string
  updatedAt: string
  items: ProductionOrderItem[]
  operations?: ProductionOrderOperation[]
}

export type ProductionOrderOperationStatus = 'PENDING' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED'

export interface ProductionOrderOperation {
  id: number
  sequenceNo: number
  operationName: string
  workCenterCode?: string | null
  workCenterName?: string | null
  standardMinutes: number
  status: ProductionOrderOperationStatus
  enforceSequence?: boolean
  ipqcRequired?: boolean
  latestIpqcDisposition?: string | null
  startedAt?: string | null
  pausedAt?: string | null
  accumulatedMinutes?: number
  setupMinutes?: number
  actualMinutes?: number | null
  scrapQty?: number
  operatorId?: number | null
  operatorName?: string | null
  completedAt?: string | null
  completedBy?: string | null
}

export type RoutingStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE'

export interface WorkCenter {
  id: number
  code: string
  name: string
  description?: string | null
  hourlyRate?: number
  overheadRatePerHour?: number
  shiftsPerDay?: number
  hoursPerShift?: number
  efficiencyPercent?: number
  dailyCapacityHours?: number
  equipmentId?: number | null
  equipmentCode?: string | null
  equipmentName?: string | null
  active: boolean
  createdAt: string
}

export interface RoutingOperation {
  id: number
  sequenceNo: number
  operationName: string
  workCenterId: number
  workCenterCode: string
  workCenterName: string
  standardMinutes: number
  ipqcRequired?: boolean
  notes?: string | null
}

export interface Routing {
  id: number
  routingCode: string
  productId: number
  productCode: string
  productName: string
  status: RoutingStatus
  enforceSequence?: boolean
  notes?: string | null
  totalOperations: number
  createdAt: string
  updatedAt: string
  operations: RoutingOperation[]
}

export interface RoutingOperationPayload {
  sequenceNo?: number
  operationName: string
  workCenterId: number
  standardMinutes?: number
  ipqcRequired?: boolean
  notes?: string
}

export interface CreateRoutingPayload {
  routingCode?: string
  productId: number
  notes?: string
  saveAndActivate?: boolean
  enforceSequence?: boolean
  operations: RoutingOperationPayload[]
}

export interface UpdateRoutingPayload {
  productId: number
  notes?: string
  saveAndActivate?: boolean
  enforceSequence?: boolean
  operations: RoutingOperationPayload[]
}

export interface CreateWorkCenterPayload {
  code?: string
  name: string
  description?: string
  hourlyRate?: number
  overheadRatePerHour?: number
  shiftsPerDay?: number
  hoursPerShift?: number
  efficiencyPercent?: number
  equipmentId?: number | null
}

export interface WorkCenterLoadRow {
  workCenterId: number
  workCenterCode: string
  workCenterName: string
  equipmentCode?: string | null
  equipmentName?: string | null
  shiftsPerDay: number
  hoursPerShift: number
  efficiencyPercent: number
  periodCapacityHours: number
  plannedHours: number
  actualHours: number
  utilizationPercent: number
  measuredEfficiencyPercent: number
  openOperationCount: number
  completedOperationCount: number
  totalScrapQty: number
}

export interface StartOperationPayload {
  operatorId?: number | null
  operatorName?: string
}

export interface CompleteOperationPayload {
  setupMinutes?: number
  actualMinutes?: number
  scrapQty?: number
  operatorId?: number | null
  operatorName?: string
}

export interface CompleteProductionOrderPayload {
  shortClose?: boolean
  scrapQuantity?: number
  scrapReason?: string
  overrideIncompleteOperations?: boolean
}

export interface JobCostingReportRow {
  productionOrderId: number
  orderNumber: string
  orderDate: string
  productCode: string
  productName: string
  status: ProductionOrderStatus
  productionQuantity: number
  receivedQuantity: number
  scrapQuantity: number
  shortClosed: boolean
  plannedMaterialCost: number
  actualMaterialCost: number
  materialVariance: number
  plannedLaborCost: number
  actualLaborCost: number
  laborVariance: number
  overheadCost: number
  totalPlannedCost: number
  totalActualCost: number
  totalVariance: number
  unitManufacturedCost: number
  salesOrderId?: number | null
  salesOrderNumber?: string | null
  salesRevenue?: number | null
  grossMarginAmount?: number | null
  grossMarginPercent?: number | null
  currency: string
}

export type MrpRunStatus = 'COMPLETED' | 'FAILED'
export type MrpSuggestionType = 'PURCHASE_ORDER' | 'PRODUCTION_ORDER'
export type MrpSuggestionStatus = 'OPEN' | 'CONVERTED' | 'DISMISSED'

export interface MrpSuggestion {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  suggestionType: MrpSuggestionType
  grossReqQty: number
  onHandQty: number
  reservedQty: number
  onOrderQty: number
  safetyStockQty: number
  netShortageQty: number
  requiredByDate: string
  suggestedOrderDate: string
  preferredSupplierId?: number | null
  preferredSupplierName?: string | null
  leadTimeDays?: number | null
  status: MrpSuggestionStatus
  convertedRefId?: number | null
  convertedRefNumber?: string | null
}

export interface MrpRun {
  id: number
  runNumber: string
  runDate: string
  horizonDays: number
  status: MrpRunStatus
  triggeredBy?: string | null
  totalItemsEvaluated: number
  purchaseSuggestionsCount: number
  productionSuggestionsCount: number
  suggestions: MrpSuggestion[]
}

export interface ConvertMrpPoLinePayload {
  suggestionId: number
  supplierId?: number | null
  quantity?: number
  unitPrice?: number
  receivingWarehouseId?: number | null
}

export interface ConvertMrpMoLinePayload {
  suggestionId: number
  quantity?: number
  sourceWarehouseId?: number | null
  finishedGoodsWarehouseId?: number | null
}

export interface CreateProductionOrderPayload {
  orderNumber?: string
  orderDate: string
  productId: number
  productionQuantity: number
  plannedStartDate?: string
  plannedEndDate?: string
  sourceWarehouseId: number
  finishedGoodsWarehouseId: number
  notes?: string
  releaseImmediately?: boolean
}

export interface UpdateProductionOrderPayload {
  orderDate: string
  productId: number
  productionQuantity: number
  plannedStartDate?: string
  plannedEndDate?: string
  sourceWarehouseId: number
  finishedGoodsWarehouseId: number
  notes?: string
  releaseImmediately?: boolean
}

export interface MaterialRequirementPreview {
  bomId: number
  bomCode: string
  bomRevision?: string | null
  bomOutputQuantity: number
  productionQuantity: number
  receivedQuantity?: number
  pendingProductionQuantity?: number
  productionProgress?: number
  unitOfMeasure: string
  items: ProductionOrderItem[]
}

export interface NextProductionOrderNumberResponse {
  nextCode: string
}

// Material Issue Types
export type MaterialIssueStatus = 'DRAFT' | 'POSTED'

export interface MaterialIssueItem {
  id: number
  materialId: number
  materialCode: string
  materialName: string
  productionOrderItemId?: number
  requiredQuantity?: number
  issuedQuantityBefore?: number
  pendingQuantityBefore?: number
  issueQuantity: number
  lotCode?: string | null
  serialNumbers?: string[]
  unitOfMeasure: string
}

export interface MaterialIssue {
  id: number
  issueNumber: string
  issueDate: string
  productionOrderId: number
  productionOrderNumber: string
  orderStatus: string
  productId: number
  productCode: string
  productName: string
  sourceWarehouseId: number
  sourceWarehouseCode: string
  sourceWarehouseName: string
  status: MaterialIssueStatus
  notes?: string | null
  totalItems: number
  totalQuantity: number
  createdAt: string
  updatedAt: string
  items: MaterialIssueItem[]
}

export interface CreateMaterialIssuePayload {
  issueNumber?: string
  issueDate: string
  productionOrderId: number
  notes?: string
  postImmediately?: boolean
  items: Array<{
    materialId: number
    issueQuantity: number
    lotCode?: string | null
    serialNumbers?: string[]
    binId?: number | null
  }>
}

export interface UpdateMaterialIssuePayload {
  issueDate: string
  notes?: string
  postImmediately?: boolean
  items: Array<{
    materialId: number
    issueQuantity: number
    lotCode?: string | null
    serialNumbers?: string[]
    binId?: number | null
  }>
}

export interface NextMaterialIssueNumberResponse {
  nextCode: string
}

// Material Consumption Types
export type MaterialConsumptionStatus = 'DRAFT' | 'POSTED'

export interface MaterialConsumptionItem {
  id: number
  materialId: number
  materialCode: string
  materialName: string
  productionOrderItemId?: number
  availableInProduction?: number
  consumedQuantity: number
  remainingInProduction?: number
  unitOfMeasure: string
}

export interface MaterialConsumption {
  id: number
  consumptionNumber: string
  consumptionDate: string
  productionOrderId: number
  productionOrderNumber: string
  orderStatus: string
  productId: number
  productCode: string
  productName: string
  status: MaterialConsumptionStatus
  notes?: string | null
  totalItems: number
  totalQuantity: number
  createdAt: string
  updatedAt: string
  items: MaterialConsumptionItem[]
}

export interface CreateMaterialConsumptionPayload {
  consumptionNumber?: string
  consumptionDate: string
  productionOrderId: number
  notes?: string
  postImmediately?: boolean
  items: Array<{
    materialId: number
    consumedQuantity: number
  }>
}

export interface UpdateMaterialConsumptionPayload {
  consumptionDate: string
  notes?: string
  postImmediately?: boolean
  items: Array<{
    materialId: number
    consumedQuantity: number
  }>
}

export interface NextMaterialConsumptionNumberResponse {
  nextCode: string
}

// Material Return Types
export type MaterialReturnStatus = 'DRAFT' | 'POSTED'

export interface MaterialReturnItem {
  id: number
  materialId: number
  materialCode: string
  materialName: string
  productionOrderItemId?: number
  returnableQuantity?: number
  returnQuantity: number
  remainingInProduction?: number
  unitOfMeasure: string
}

export interface MaterialReturn {
  id: number
  returnNumber: string
  returnDate: string
  productionOrderId: number
  productionOrderNumber: string
  orderStatus: string
  productId: number
  productCode: string
  productName: string
  returnWarehouseId: number
  returnWarehouseCode: string
  returnWarehouseName: string
  status: MaterialReturnStatus
  notes?: string | null
  totalItems: number
  totalQuantity: number
  createdAt: string
  updatedAt: string
  items: MaterialReturnItem[]
}

export interface CreateMaterialReturnPayload {
  returnNumber?: string
  returnDate: string
  productionOrderId: number
  returnWarehouseId?: number
  notes?: string
  postImmediately?: boolean
  items: Array<{
    materialId: number
    returnQuantity: number
  }>
}

export interface UpdateMaterialReturnPayload {
  returnDate: string
  returnWarehouseId?: number
  notes?: string
  postImmediately?: boolean
  items: Array<{
    materialId: number
    returnQuantity: number
  }>
}

export interface NextMaterialReturnNumberResponse {
  nextCode: string
}

// Unified Material Transaction
export interface MaterialTransaction {
  id: number
  transactionType: 'MATERIAL_ISSUE' | 'MATERIAL_CONSUMPTION' | 'MATERIAL_RETURN'
  transactionTypeLabel: string
  referenceNumber: string
  transactionDate: string
  status: 'DRAFT' | 'POSTED'
  totalItems: number
  totalQuantity: number
  notes?: string | null
  createdAt: string
}

// Production Receipt Types
export type ProductionReceiptStatus = 'DRAFT' | 'POSTED'

export interface ProductionReceipt {
  id: number
  receiptNumber: string
  receiptDate: string
  productionOrderId: number
  productionOrderNumber: string
  productId: number
  productCode: string
  productName: string
  receivingWarehouseId: number
  receivingWarehouseCode: string
  receivingWarehouseName: string
  receiptQuantity: number
  unitOfMeasure: string
  status: ProductionReceiptStatus
  notes?: string | null
  lotCode?: string | null
  expiryDate?: string | null
  serialNumbers?: string[]
  createdAt: string
  updatedAt: string
}

export interface CreateProductionReceiptPayload {
  receiptNumber?: string
  receiptDate: string
  productionOrderId: number
  receiptQuantity: number
  notes?: string
  lotCode?: string | null
  expiryDate?: string | null
  serialNumbers?: string[]
  postImmediately?: boolean
}

export interface UpdateProductionReceiptPayload {
  receiptDate: string
  receiptQuantity: number
  notes?: string
  lotCode?: string | null
  expiryDate?: string | null
  serialNumbers?: string[]
  postImmediately?: boolean
}

export interface NextProductionReceiptNumberResponse {
  nextCode: string
}

// Production Order Closure Types
export interface CloseProductionOrderPayload {
  closureNotes?: string
}

export interface MaterialReconciliationItem {
  materialId: number
  materialCode: string
  materialName: string
  issuedQuantity: number
  consumedQuantity: number
  returnedQuantity: number
  remainingQuantity: number
  unitOfMeasure: string
  reconciled: boolean
}

export interface ProductionOrderClosureValidation {
  productionOrderId: number
  orderNumber: string
  status: string
  plannedQuantity: number
  receivedQuantity: number
  unitOfMeasure: string
  productionCompleted: boolean
  allPlannedQuantitiesReceived: boolean
  allMaterialsReconciled: boolean
  noPendingDraftTransactions: boolean
  allQualityInspectionsCompleted: boolean
  canClose: boolean
  pendingDraftTransactionsCount: number
  unreconciledMaterialsCount: number
  pendingQualityInspectionsCount: number
  materials: MaterialReconciliationItem[]
}

export type SubcontractOrderStatus =
  | 'DRAFT'
  | 'ISSUED'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'COMPLETED'
  | 'CANCELLED'

export interface SubcontractMaterialLine {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  quantity: number
  unitOfMeasure: string
  lotNumber?: string | null
  expiryDate?: string | null
}

export interface SubcontractOutputLine {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  expectedQuantity: number
  receivedQuantity?: number | null
  rejectedQuantity?: number | null
  scrapQuantity?: number | null
  remainingQuantity?: number | null
  unitOfMeasure: string
}

export interface SubcontractReceiptSummary {
  id: number
  receiptNumber: string
  receivedDate: string
  lotNumber?: string | null
  expiryDate?: string | null
  notes?: string | null
  items: Array<{
    id: number
    outputLineId: number
    itemId: number
    itemCode: string
    itemName: string
    receivedQuantity: number
    rejectedQuantity: number
    scrapQuantity: number
    lotNumber?: string | null
    expiryDate?: string | null
  }>
}

export interface SubcontractOrder {
  id: number
  jobNumber: string
  supplierId: number
  supplierCode: string
  supplierName: string
  issueWarehouseId: number
  issueWarehouseCode: string
  issueWarehouseName: string
  receiveWarehouseId: number
  receiveWarehouseCode: string
  receiveWarehouseName: string
  jobDate: string
  expectedReturnDate?: string | null
  notes?: string | null
  status: SubcontractOrderStatus
  serviceChargePerUnit?: number
  linkedPurchaseOrderId?: number | null
  linkedPurchaseInvoiceId?: number | null
  challanNumber?: string | null
  challanDate?: string | null
  issuedLotNumber?: string | null
  issuedExpiryDate?: string | null
  issuedAt?: string | null
  receivedAt?: string | null
  materials: SubcontractMaterialLine[]
  outputs: SubcontractOutputLine[]
  receipts?: SubcontractReceiptSummary[]
  createdAt: string
  updatedAt: string
}

export interface SubcontractLinePayload {
  itemId: number
  quantity: number
  lotNumber?: string
  expiryDate?: string
}

export interface CreateSubcontractOrderPayload {
  jobNumber?: string
  supplierId: number
  issueWarehouseId: number
  receiveWarehouseId: number
  jobDate: string
  expectedReturnDate?: string
  notes?: string
  serviceChargePerUnit?: number
  issuedLotNumber?: string
  materials: SubcontractLinePayload[]
  outputs: SubcontractLinePayload[]
}

export interface UpdateSubcontractOrderPayload {
  supplierId: number
  issueWarehouseId: number
  receiveWarehouseId: number
  jobDate: string
  expectedReturnDate?: string
  notes?: string
  serviceChargePerUnit?: number
  issuedLotNumber?: string
  materials: SubcontractLinePayload[]
  outputs: SubcontractLinePayload[]
}

export interface ReceiveSubcontractOrderPayload {
  receivedDate?: string
  lotNumber?: string
  expiryDate?: string
  notes?: string
  outputs: Array<{
    outputLineId: number
    receivedQuantity: number
    rejectedQuantity?: number
    scrapQuantity?: number
    lotNumber?: string
    expiryDate?: string
  }>
}

export interface VendorStockAgingRow {
  subcontractOrderId: number
  jobNumber: string
  challanNumber?: string | null
  supplierId: number
  supplierCode: string
  supplierName: string
  issuedDate: string
  daysHeld: number
  ageBucket: string
  exceedsSec143Limit: boolean
  itemId: number
  itemCode: string
  itemName: string
  issuedQuantity: number
  pendingReturnRatio: number
  estimatedMaterialHeldQty: number
  unitOfMeasure: string
  lotNumber?: string | null
}

export interface CloneBomRevisionPayload {
  revision?: string
  effectiveFrom?: string
  notes?: string
}

export type BomDiffType = 'ADDED' | 'REMOVED' | 'CHANGED' | 'UNCHANGED'

export interface BomDiffLine {
  materialId: number
  materialCode: string
  materialName: string
  unitOfMeasure: string
  changeType: BomDiffType
  fromQuantity: number
  toQuantity: number
  deltaQuantity: number
}

export interface BomDiffResponse {
  fromBomId: number
  fromBomCode: string
  fromRevision: string
  fromOutputQuantity: number
  fromExpectedYieldPercent: number
  toBomId: number
  toBomCode: string
  toRevision: string
  toOutputQuantity: number
  toExpectedYieldPercent: number
  addedCount: number
  removedCount: number
  changedCount: number
  unchangedCount: number
  lines: BomDiffLine[]
}

export type EcoStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'IMPLEMENTED' | 'REJECTED'

export interface EngineeringChangeOrder {
  id: number
  ecoNumber: string
  itemId: number
  itemCode: string
  itemName: string
  fromBomId?: number | null
  fromBomCode?: string | null
  fromRevision?: string | null
  toBomId: number
  toBomCode: string
  toRevision?: string | null
  reason: string
  changeSummary?: string | null
  impactNotes?: string | null
  status: EcoStatus
  effectiveDate?: string | null
  approvedBy?: string | null
  approvedAt?: string | null
  implementedBy?: string | null
  implementedAt?: string | null
  rejectedReason?: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateEcoPayload {
  itemId: number
  fromBomId?: number | null
  toBomId: number
  reason: string
  changeSummary?: string
  impactNotes?: string
  effectiveDate?: string
}
