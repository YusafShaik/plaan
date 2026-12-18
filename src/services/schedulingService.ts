import { apiClient } from '../lib/api'
import type {
  AtpCtpResult,
  BlackoutBlock,
  CalendarEntryPayload,
  RescheduleOperationPayload,
  ScheduledOperationBar,
  SchedulingBoard,
} from '../types/scheduling'

export const schedulingService = {
  getBoard: async (fromDate?: string, toDate?: string): Promise<SchedulingBoard> => {
    const q = new URLSearchParams()
    if (fromDate) q.set('fromDate', fromDate)
    if (toDate) q.set('toDate', toDate)
    const qs = q.toString() ? `?${q.toString()}` : ''
    return apiClient<SchedulingBoard>(`/scheduling/board${qs}`)
  },

  autoSchedule: async (fromDate?: string): Promise<SchedulingBoard> => {
    const qs = fromDate ? `?fromDate=${encodeURIComponent(fromDate)}` : ''
    return apiClient<SchedulingBoard>(`/scheduling/auto-schedule${qs}`, {
      method: 'POST',
    })
  },

  rescheduleOperation: async (
    id: number,
    payload: RescheduleOperationPayload
  ): Promise<ScheduledOperationBar> => {
    return apiClient<ScheduledOperationBar>(`/scheduling/operations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  },

  calculateAtpCtp: async (params: {
    itemId: number
    quantity: number
    requestedDate?: string
  }): Promise<AtpCtpResult> => {
    const q = new URLSearchParams()
    q.set('itemId', String(params.itemId))
    q.set('quantity', String(params.quantity))
    if (params.requestedDate) q.set('requestedDate', params.requestedDate)
    return apiClient<AtpCtpResult>(`/scheduling/atp-ctp?${q.toString()}`)
  },

  createCalendarEntry: async (payload: CalendarEntryPayload): Promise<BlackoutBlock> => {
    return apiClient<BlackoutBlock>('/scheduling/calendars', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  deleteCalendarEntry: async (id: number): Promise<void> => {
    return apiClient<void>(`/scheduling/calendars/${id}`, {
      method: 'DELETE',
    })
  },
}
