export type WorkCenterCalendarEntryType =
  | 'SHIFT_OVERRIDE'
  | 'HOLIDAY'
  | 'MAINTENANCE_BLACKOUT'

export interface WorkCenterLane {
  id: number
  code: string
  name: string
  shiftsPerDay: number
  hoursPerShift: number
  efficiencyPercent: number
  dailyCapacityHours: number
  equipmentCode?: string | null
  equipmentName?: string | null
  utilizationPercent: number
}

export interface ScheduledOperationBar {
  id: number
  productionOrderId: number
  orderNumber: string
  orderStatus: string
  productCode: string
  productName: string
  productionQuantity: number
  sequenceNo: number
  operationName: string
  workCenterCode?: string | null
  workCenterName?: string | null
  status: string
  durationMinutes: number
  scheduledStartAt?: string | null
  scheduledEndAt?: string | null
  predecessorOpId?: number | null
  hasConflict: boolean
  hasBlackoutOverlap: boolean
}

export interface BlackoutBlock {
  key: string
  calendarId?: number | null
  source: string
  entryType: WorkCenterCalendarEntryType
  workCenterCode?: string | null
  title: string
  startAt: string
  endAt: string
  editable: boolean
}

export interface SchedulingBoard {
  fromDate: string
  toDate: string
  workCenters: WorkCenterLane[]
  operations: ScheduledOperationBar[]
  blackouts: BlackoutBlock[]
  scheduledCount: number
  unscheduledCount: number
  conflictCount: number
}

export interface RescheduleOperationPayload {
  scheduledStartAt: string
  scheduledEndAt?: string | null
  workCenterCode?: string | null
  allowOverload?: boolean
}

export interface CalendarEntryPayload {
  workCenterId?: number | null
  entryType: WorkCenterCalendarEntryType
  title: string
  startAt: string
  endAt: string
  workdayStartHour?: number
  workdayEndHour?: number
}

export interface AtpCtpResult {
  itemId: number
  itemCode: string
  itemName: string
  requestedQuantity: number
  currentAvailableStock: number
  netToProduceQuantity: number
  availableToPromiseNow: boolean
  earliestCapableCompletionAt: string
  promisedDeliveryDate: string
  requestedDeliveryDate?: string | null
  meetsRequestedDate: boolean
  bottleneckWorkCenterCode?: string | null
  routingSteps: Array<{
    sequenceNo: number
    operationName: string
    workCenterCode: string
    estimatedMinutes: number
    startAt: string
    endAt: string
  }>
}
