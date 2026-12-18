import { apiClient } from '../lib/api'
import type {
  BackwardTraceResponse,
  ForwardTraceResponse,
  StockSerial,
  StockSerialStatus,
} from '../types/traceability'

export const traceabilityService = {
  listSerials: async (params?: {
    itemId?: number
    warehouseId?: number
    status?: StockSerialStatus
  }): Promise<StockSerial[]> => {
    const q = new URLSearchParams()
    if (params?.itemId) q.set('itemId', String(params.itemId))
    if (params?.warehouseId) q.set('warehouseId', String(params.warehouseId))
    if (params?.status) q.set('status', params.status)
    const qs = q.toString() ? `?${q.toString()}` : ''
    return apiClient<StockSerial[]>(`/inventory/traceability/serials${qs}`)
  },

  generateSerials: async (
    itemId: number,
    count: number,
    prefix?: string
  ): Promise<string[]> => {
    const q = new URLSearchParams({ itemId: String(itemId), count: String(count) })
    if (prefix) q.set('prefix', prefix)
    return apiClient<string[]>(`/inventory/traceability/serials/generate?${q.toString()}`, {
      method: 'POST',
    })
  },

  backwardTrace: async (serialNumber: string, itemId?: number): Promise<BackwardTraceResponse> => {
    const q = new URLSearchParams({ serialNumber })
    if (itemId) q.set('itemId', String(itemId))
    return apiClient<BackwardTraceResponse>(`/inventory/traceability/backward?${q.toString()}`)
  },

  forwardTrace: async (params: {
    lotCode?: string
    serialNumber?: string
  }): Promise<ForwardTraceResponse> => {
    const q = new URLSearchParams()
    if (params.lotCode) q.set('lotCode', params.lotCode)
    if (params.serialNumber) q.set('serialNumber', params.serialNumber)
    return apiClient<ForwardTraceResponse>(`/inventory/traceability/forward?${q.toString()}`)
  },
}
