export interface WarehouseBin {
  id: number
  warehouseId: number
  warehouseCode: string
  warehouseName: string
  zone?: string | null
  rack?: string | null
  binCode: string
  fullLocationCode: string
  description?: string | null
  active: boolean
  createdAt: string
}

export interface WarehouseBinPayload {
  warehouseId: number
  zone?: string | null
  rack?: string | null
  binCode: string
  description?: string | null
  active?: boolean
}

export interface BinStockBalance {
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  warehouseId: number
  warehouseCode: string
  warehouseName: string
  binId: number
  zone?: string | null
  rack?: string | null
  binCode: string
  quantityOnHand: number
}

export type CycleCountStatus =
  | 'DRAFT'
  | 'IN_PROGRESS'
  | 'PENDING_APPROVAL'
  | 'POSTED'
  | 'CANCELLED'

export interface CycleCountItem {
  id: number
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  binId?: number | null
  zone?: string | null
  rack?: string | null
  binCode?: string | null
  abcClass: 'A' | 'B' | 'C' | string
  systemQty: number
  countedQty?: number | null
  varianceQty: number
  unitCostSnapshot: number
  varianceValue: number
  notes?: string | null
}

export interface CycleCount {
  id: number
  countNumber: string
  warehouseId: number
  warehouseCode: string
  warehouseName: string
  zone?: string | null
  abcClass?: string | null
  countDate: string
  status: CycleCountStatus
  notes?: string | null
  approvedBy?: string | null
  postedAdjustmentId?: number | null
  postedAdjustmentNumber?: string | null
  totalLines: number
  varianceLines: number
  totalVarianceValue: number
  createdAt: string
  items: CycleCountItem[]
}

export interface GenerateCycleCountPayload {
  warehouseId: number
  zone?: string | null
  abcClass?: 'ALL' | 'A' | 'B' | 'C'
  binId?: number | null
  countDate?: string
  notes?: string
}

export interface UpdateCycleCountItemsPayload {
  items: Array<{
    cycleCountItemId: number
    countedQty?: number | null
    notes?: string
  }>
  notes?: string
}

export interface AbcClassificationRow {
  itemId: number
  itemCode: string
  itemName: string
  unitOfMeasure: string
  warehouseId: number
  warehouseName: string
  onHandQty: number
  totalValue: number
  cumulativeSharePercent: number
  abcClass: 'A' | 'B' | 'C' | string
}
