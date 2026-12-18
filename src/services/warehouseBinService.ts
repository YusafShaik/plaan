import { apiClient } from '../lib/api'
import type {
  AbcClassificationRow,
  BinStockBalance,
  CycleCount,
  CycleCountStatus,
  GenerateCycleCountPayload,
  UpdateCycleCountItemsPayload,
  WarehouseBin,
  WarehouseBinPayload,
} from '../types/warehouseBins'

export const warehouseBinService = {
  listBins: async (warehouseId?: number | null, activeOnly = false): Promise<WarehouseBin[]> => {
    const q = new URLSearchParams()
    if (warehouseId != null) q.set('warehouseId', String(warehouseId))
    if (activeOnly) q.set('activeOnly', 'true')
    const qs = q.toString() ? `?${q.toString()}` : ''
    return apiClient<WarehouseBin[]>(`/inventory/bins${qs}`)
  },

  createBin: async (payload: WarehouseBinPayload): Promise<WarehouseBin> => {
    return apiClient<WarehouseBin>('/inventory/bins', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateBin: async (id: number, payload: WarehouseBinPayload): Promise<WarehouseBin> => {
    return apiClient<WarehouseBin>(`/inventory/bins/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  toggleBinStatus: async (id: number): Promise<WarehouseBin> => {
    return apiClient<WarehouseBin>(`/inventory/bins/${id}/status`, {
      method: 'PATCH',
    })
  },

  getBinBalances: async (params: {
    warehouseId?: number | null
    binId?: number | null
    zone?: string
  } = {}): Promise<BinStockBalance[]> => {
    const q = new URLSearchParams()
    if (params.warehouseId != null) q.set('warehouseId', String(params.warehouseId))
    if (params.binId != null) q.set('binId', String(params.binId))
    if (params.zone?.trim()) q.set('zone', params.zone.trim())
    const qs = q.toString() ? `?${q.toString()}` : ''
    return apiClient<BinStockBalance[]>(`/inventory/bins/balances${qs}`)
  },

  listCycleCounts: async (status?: CycleCountStatus): Promise<CycleCount[]> => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : ''
    return apiClient<CycleCount[]>(`/inventory/cycle-counts${qs}`)
  },

  getCycleCount: async (id: number): Promise<CycleCount> => {
    return apiClient<CycleCount>(`/inventory/cycle-counts/${id}`)
  },

  getAbcClassification: async (warehouseId?: number | null): Promise<AbcClassificationRow[]> => {
    const qs = warehouseId != null ? `?warehouseId=${warehouseId}` : ''
    return apiClient<AbcClassificationRow[]>(`/inventory/cycle-counts/abc-classification${qs}`)
  },

  generateCycleCount: async (payload: GenerateCycleCountPayload): Promise<CycleCount> => {
    return apiClient<CycleCount>('/inventory/cycle-counts/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  saveCounts: async (id: number, payload: UpdateCycleCountItemsPayload): Promise<CycleCount> => {
    return apiClient<CycleCount>(`/inventory/cycle-counts/${id}/counts`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  submitForApproval: async (id: number): Promise<CycleCount> => {
    return apiClient<CycleCount>(`/inventory/cycle-counts/${id}/submit`, {
      method: 'POST',
    })
  },

  approveAndPost: async (id: number): Promise<CycleCount> => {
    return apiClient<CycleCount>(`/inventory/cycle-counts/${id}/approve-post`, {
      method: 'POST',
    })
  },
}
