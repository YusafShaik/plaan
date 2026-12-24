export interface ItemType {
  id: number
  name: string
  description?: string
}

export type ItemTrackingMode = 'NONE' | 'LOT' | 'EXPIRY' | 'LOT_EXPIRY' | 'OPTIONAL' | 'SERIAL'

export interface Item {
  id: number
  itemCode: string
  name: string
  itemType: ItemType
  unitOfMeasure: string
  alternateUnitOfMeasure?: string | null
  unitsPerAlternate?: number | null
  hsnCode?: string | null
  defaultGstPercent?: number | null
  barcode?: string | null
  parentItemId?: number | null
  parentItemCode?: string | null
  variantAttributes?: Record<string, unknown>
  variantCount?: number
  description?: string
  reorderLevel?: number | null
  safetyStock?: number | null
  maxStockLevel?: number | null
  leadTimeDays?: number | null
  trackingMode?: ItemTrackingMode
  active: boolean
  sellingPrice?: number | null
  sellable?: boolean
  approvalState?: string
  customFields?: Record<string, unknown>
  createdAt: string
}

export interface CreateItemPayload {
  itemCode: string
  name: string
  itemTypeId?: number
  newItemTypeName?: string
  prefixId?: number
  newPrefix?: string
  unitOfMeasure: string
  alternateUnitOfMeasure?: string | null
  unitsPerAlternate?: number | null
  hsnCode?: string | null
  defaultGstPercent?: number | null
  barcode?: string | null
  description?: string
  reorderLevel?: number | null
  safetyStock?: number | null
  maxStockLevel?: number | null
  leadTimeDays?: number | null
  trackingMode?: ItemTrackingMode
  active?: boolean
  sellingPrice?: number | null
  sellable?: boolean
  customFields?: Record<string, unknown>
}

export type UpdateItemPayload = Omit<CreateItemPayload, 'itemCode' | 'prefixId' | 'newPrefix'>

export interface ItemPrefix {
  id: number
  prefix: string
  description?: string
  lastNumber: number
  paddingDigits: number
  nextCode: string
}

export interface CreateItemPrefixPayload {
  prefix: string
  description?: string
  initialNumber?: number
  paddingDigits?: number
}

export interface PageResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  first: boolean
  last: boolean
}

export interface ItemFilterParams {
  search?: string
  typeId?: number | null
  active?: boolean | null
  parentItemId?: number | null
  page?: number
  size?: number
}

export interface VariantAttributeAxis {
  name: string
  values: string[]
}

export interface GenerateItemVariantsPayload {
  attributes: VariantAttributeAxis[]
}

export interface ItemSummary {
  totalItems: number
  activeItems: number
  inactiveItems: number
}

// =================== SUPPLIER TYPES ===================

export interface Supplier {
  id: number
  supplierCode: string
  name: string
  contactPerson?: string
  phone?: string
  email?: string
  address?: string
  taxId?: string
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateSupplierPayload {
  supplierCode?: string
  name: string
  contactPerson?: string
  phone?: string
  email?: string
  address?: string
  taxId?: string
  active?: boolean
}

export interface UpdateSupplierPayload {
  name: string
  contactPerson?: string
  phone?: string
  email?: string
  address?: string
  taxId?: string
  active?: boolean
}

export interface SupplierFilterParams {
  search?: string
  active?: boolean | null
  page?: number
  size?: number
}

export interface SupplierSummary {
  totalSuppliers: number
  activeSuppliers: number
  inactiveSuppliers: number
}

// =================== WAREHOUSE TYPES ===================

export interface Warehouse {
  id: number
  warehouseCode: string
  name: string
  address?: string
  description?: string
  reorderLevel?: number | null
  safetyStock?: number | null
  maxStockLevel?: number | null
  leadTimeDays?: number | null
  trackingMode?: ItemTrackingMode
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateWarehousePayload {
  warehouseCode?: string
  name: string
  address?: string
  description?: string
  active?: boolean
}

export interface UpdateWarehousePayload {
  name: string
  address?: string
  description?: string
  active?: boolean
}

export interface WarehouseFilterParams {
  search?: string
  active?: boolean | null
  page?: number
  size?: number
}

export interface WarehouseSummary {
  totalWarehouses: number
  activeWarehouses: number
  inactiveWarehouses: number
}

// =================== CUSTOMER TYPES ===================

export interface Customer {
  id: number
  customerCode: string
  name: string
  contactPerson?: string
  phone?: string
  email?: string
  billingAddress?: string
  shippingAddress?: string
  taxId?: string
  active: boolean
  creditLimit?: number
  creditDays?: number
  interestRatePercent?: number
  graceDays?: number
  creditEnforcement?: string
  priceListId?: number | null
  priceListCode?: string | null
  priceListName?: string | null
  parentCustomerId?: number | null
  parentCustomerCode?: string | null
  parentCustomerName?: string | null
  territory?: string | null
  customFields?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export interface CreateCustomerPayload {
  customerCode?: string
  name: string
  contactPerson?: string
  phone: string
  email?: string
  billingAddress?: string
  shippingAddress?: string
  taxId?: string
  active?: boolean
  priceListId?: number | null
  parentCustomerId?: number | null
  territory?: string | null
  customFields?: Record<string, unknown>
}

export interface UpdateCustomerPayload {
  name: string
  contactPerson?: string
  phone: string
  email?: string
  billingAddress?: string
  shippingAddress?: string
  taxId?: string
  active?: boolean
  priceListId?: number | null
  parentCustomerId?: number | null
  territory?: string | null
  customFields?: Record<string, unknown>
}

export interface PriceListItem {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  unitPrice: number
}

export interface PriceList {
  id: number
  code: string
  name: string
  notes?: string | null
  active: boolean
  itemsCount: number
  items: PriceListItem[]
  createdAt: string
  updatedAt: string
}

export interface PriceListItemPayload {
  itemId: number
  unitPrice: number
}

export interface CreatePriceListPayload {
  code?: string
  name: string
  notes?: string
  active?: boolean
  items?: PriceListItemPayload[]
}

export interface UpdatePriceListPayload {
  name: string
  notes?: string
  active?: boolean
  items?: PriceListItemPayload[]
}

export interface ItemPriceLookup {
  itemId: number
  customerId: number
  priceListId?: number | null
  priceListCode?: string | null
  unitPrice?: number | null
  fromPriceList: boolean
}

export interface CustomerFilterParams {
  search?: string
  active?: boolean | null
  page?: number
  size?: number
}

export interface CustomerSummary {
  totalCustomers: number
  activeCustomers: number
  inactiveCustomers: number
}
