import { manufacturingService } from '../services/manufacturingService'
import { dispatchService } from '../services/dispatchService'

export type KioskActionInput =
  | { type: 'START_OP'; orderId: number; opId: number }
  | { type: 'PAUSE_OP'; orderId: number; opId: number }
  | { type: 'COMPLETE_OP'; orderId: number; opId: number; scrapQty?: number }
  | { type: 'POST_DISPATCH'; dispatchId: number }

export type KioskQueuedAction = KioskActionInput & { id: string; createdAt: string }

const STORAGE_KEY = 'plaan_kiosk_offline_queue'

export function readKioskQueue(): KioskQueuedAction[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as KioskQueuedAction[]) : []
  } catch {
    return []
  }
}

export function enqueueKioskAction(action: KioskActionInput): KioskQueuedAction[] {
  const next: KioskQueuedAction[] = [
    ...readKioskQueue(),
    { ...action, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, createdAt: new Date().toISOString() },
  ]
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  return next
}

export async function flushKioskQueue(): Promise<{ synced: number; remaining: KioskQueuedAction[] }> {
  const queue = readKioskQueue()
  const remaining: KioskQueuedAction[] = []
  let synced = 0

  for (const item of queue) {
    try {
      if (item.type === 'START_OP') {
        await manufacturingService.startProductionOrderOperation(item.orderId, item.opId)
      } else if (item.type === 'PAUSE_OP') {
        await manufacturingService.pauseProductionOrderOperation(item.orderId, item.opId)
      } else if (item.type === 'COMPLETE_OP') {
        await manufacturingService.completeProductionOrderOperation(item.orderId, item.opId, {
          scrapQty: item.scrapQty && item.scrapQty > 0 ? item.scrapQty : undefined,
        })
      } else if (item.type === 'POST_DISPATCH') {
        await dispatchService.postDispatchOrder(item.dispatchId)
      }
      synced++
    } catch (err: unknown) {
      // Drop permanent 4xx client/permission errors; only retry network or 5xx failures
      const status = (err as { status?: number })?.status
      if (!status || status >= 500) {
        remaining.push(item)
      }
    }
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining))
  return { synced, remaining }
}
